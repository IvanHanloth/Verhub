import type { AnalyticsStorage, EventQueue } from "./analytics"
import { VerhubApiError, VerhubError } from "./errors"
import { compact, type HttpClient } from "./http"
import type { SurveyAnswers, SurveyQuestion, SurveyTrigger } from "./models"

/** 一条可以展示给使用者的调查。 */
export type Survey = {
  readonly id: string
  /** 后台填写的调查标识，{@link PublicApi.getSurvey} 用它取调查。 */
  readonly key: string
  readonly title: string
  readonly description: string | null
  /** 文案实际来自哪个语言；null 表示默认文案。 */
  readonly locale: string | null
  /** 题目，1 到 3 道，按顺序展示。按 `type` 判断后可取到该题型自己的字段。 */
  readonly questions: readonly SurveyQuestion[]
  /**
   * 提交答案。断网或服务端暂时不可用时自动存到本地稍后补发，同样视为成功；
   * 成功后再次调用是空操作。
   *
   * @param answers 以题目 `key` 为键的答案，没答的题可以不写
   * @throws {VerhubApiError} 答案不合法（`status` 为 400），改正后可再次提交；
   *   服务端拒绝接收（403 等其他不可重试的 4xx）时同样抛出
   */
  submit(answers: SurveyAnswers): Promise<void>
  /** 使用者关掉了调查。不抛错；已提交或重复调用时是空操作。关掉之后仍可 submit()。 */
  dismiss(): void
}

/** {@link PublicApi.onSurvey} 的回调，负责把调查显示出来。 */
export type SurveyHandler = (survey: Survey) => void | Promise<void>

/** 取调查时的可选项；省略的项沿用上一次给的值。 */
export type SurveyOptions = {
  /** 调查文案的语言，如 `zh-CN`。 */
  locale?: string
  /** 应用版本号，默认取 `appIdentifier` 里的版本。 */
  version?: string
}

/** 接入方登记的回调与选项，换绑项目后继续有效。 */
export type SurveyRegistration = {
  handler: SurveyHandler | null
  options: SurveyOptions
  /** 已经做过启动触发匹配的项目。 */
  startedProjects: Set<string>
}

/** 清单接口返回的一条调查。 */
type SurveyDefinition = {
  id: string
  key: string
  title: string
  description: string | null
  locale: string | null
  trigger: SurveyTrigger
  questions: SurveyQuestion[]
}

/** 本地缓存的清单。 */
type SurveyCache = {
  /** 拉取时的上下文，与当前不同即失效。 */
  context: string
  expires_at: number
  cooldown_seconds: number
  data: SurveyDefinition[]
}

type SurveyState = {
  shown: string[]
  /** 已提交或已关闭的调查。 */
  closed: string[]
  /** 各调查的事件命中次数。 */
  counts: Record<string, number>
  last_shown_at: number | null
}

/** 一份待补发的答卷。 */
type OutboxEntry = {
  project_key: string
  survey_id: string
  body: { distinct_id: string; [field: string]: unknown }
}

type SurveyContext = {
  distinctId: string
  version: string | undefined
  locale: string | undefined
  platform: string | undefined
  /** 上述各项与项目标识拼成的比较键。 */
  id: string
}

const CACHE_KEY = "survey_cache"
const STATE_KEY = "survey_state"
const OUTBOX_KEY = "survey_outbox"

const DEFAULT_TTL_SECONDS = 3600
const MIN_TTL_SECONDS = 60
const MAX_TTL_SECONDS = 86_400

/** 拉取失败后多久内不再请求（秒）。 */
const RETRY_AFTER_SECONDS = 60

const OUTBOX_LIMIT = 20
const HISTORY_LIMIT = 200

/** 当前 Unix 秒。 */
function nowSeconds(): number {
  return Math.floor(Date.now() / 1000)
}

/** 解析 JSON，为空或不合法时返回 null。 */
function parseJson(raw: string | null): unknown {
  if (!raw) {
    return null
  }
  try {
    return JSON.parse(raw)
  } catch {
    return null
  }
}

/** 是否为普通对象。 */
function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value)
}

/** 取数组里的字符串项，不是数组时为空。 */
function stringList(value: unknown): string[] {
  return Array.isArray(value) ? value.filter((item) => typeof item === "string") : []
}

/** 在末尾追加一个不重复的 id，超出上限丢最旧的。 */
function remember(list: string[], id: string): string[] {
  return list.includes(id) ? list : [...list, id].slice(-HISTORY_LIMIT)
}

/** 剔除缺少必要字段的清单项。 */
function readDefinitions(value: unknown): SurveyDefinition[] {
  return (Array.isArray(value) ? value : []).filter(
    (item) =>
      isRecord(item) &&
      typeof item.id === "string" &&
      typeof item.key === "string" &&
      isRecord(item.trigger) &&
      Array.isArray(item.questions),
  )
}

/** 失败是否值得稍后重发：没到服务端、408、429 与 5xx。 */
function isRetryable(error: unknown): boolean {
  return (
    !(error instanceof VerhubApiError) ||
    error.status === 408 ||
    error.status === 429 ||
    error.status >= 500
  )
}

/** 属性条件是否全部满足：同类型且相等，缺少的键不满足。 */
function matchesProperties(
  conditions: Record<string, unknown> | null | undefined,
  properties: Record<string, unknown>,
): boolean {
  return Object.entries(conditions ?? {}).every(
    ([key, expected]) =>
      Object.prototype.hasOwnProperty.call(properties, key) && properties[key] === expected,
  )
}

/**
 * 给存储加一层内存兜底：写不进去或抛错时，本进程内仍能读到最新值。
 *
 * @param storage 实际的存储
 */
function withFallback(storage: AnalyticsStorage): AnalyticsStorage {
  const overlay = new Map<string, string | null>()
  const readSafe = (key: string): string | null => {
    try {
      return storage.read(key)
    } catch {
      return null
    }
  }
  const apply = (key: string, value: string | null, action: () => void): void => {
    try {
      action()
    } catch {
      /* 由下面的回读判断是否写入 */
    }
    if (readSafe(key) === value) {
      overlay.delete(key)
    } else {
      overlay.set(key, value)
    }
  }
  return {
    read: (key) => (overlay.has(key) ? (overlay.get(key) ?? null) : readSafe(key)),
    write: (key, value) => apply(key, value, () => storage.write(key, value)),
    remove: (key) => apply(key, null, () => storage.remove(key)),
  }
}

/**
 * 快速调查：拉取清单、匹配触发条件、决定何时展示，并负责提交与补发。
 *
 * 一个实例对应一个项目；换绑项目时 {@link SurveyManager.dispose} 后重建。
 */
export class SurveyManager {
  private readonly storage: AnalyticsStorage
  private cache: SurveyCache | null = null
  private inflight: { context: string; promise: Promise<void> } | null = null
  private failure: { context: string; at: number } | null = null
  private waiting: ReturnType<typeof setTimeout> | null = null
  private draining: Promise<void> | null = null
  /** 大于 0 时不补发。 */
  private paused = 0
  private readonly submitted = new Set<string>()
  private readonly submitting = new Map<string, Promise<void>>()
  /** 提交途中收到的关闭，提交被拒时再记录。 */
  private readonly closing = new Set<string>()
  /** 每次退出采集加一，退出前发生的事件不再参与匹配。 */
  private generation = 0
  private disposed = false

  /**
   * @param http 底层 HTTP 客户端
   * @param queue 事件队列，提供匿名标识、采集状态与本地存储
   * @param projectKey 绑定的项目标识；未绑定时不发任何请求
   * @param registration 接入方登记的回调与选项
   */
  constructor(
    private readonly http: HttpClient,
    private readonly queue: EventQueue,
    private readonly projectKey: string | undefined,
    private readonly registration: SurveyRegistration,
  ) {
    this.storage = withFallback(queue.surveyStorage())
  }

  /** 是否仍对应给定的队列与项目。 */
  boundTo(queue: EventQueue, projectKey: string | undefined): boolean {
    return this.queue === queue && this.projectKey === projectKey
  }

  /** 停用本实例：取消等待中的展示，之后不再匹配与拉取。已交出去的调查仍可提交。 */
  dispose(): void {
    this.disposed = true
    this.cancelWaiting()
  }

  /** 补发待发答卷、拉取清单并匹配启动触发；未登记回调或采集未激活时是空操作。 */
  async start(): Promise<void> {
    if (!this.registration.handler || !this.active()) {
      return
    }
    void this.drain()

    await this.list()
  }

  /** 用就绪的清单匹配启动触发；没登记回调或该项目已匹配过时是空操作。 */
  private matchStartup(list: SurveyCache): void {
    const { handler, startedProjects } = this.registration
    if (!handler || !this.active() || !this.projectKey || startedProjects.has(this.projectKey)) {
      return
    }
    startedProjects.add(this.projectKey)
    this.offer(
      list.data.filter((survey) => survey.trigger.type === "startup"),
      list.cooldown_seconds,
    )
  }

  /**
   * 用一次事件匹配调查，立即返回。清单还在加载时会等加载完再匹配。
   *
   * @param name 事件名，比较前去首尾空白并转小写
   * @param properties 事件属性
   */
  onEvent(name: string, properties?: Record<string, unknown>): void {
    if (!this.registration.handler || !this.active()) {
      return
    }
    void this.matchEvent(name.trim().toLowerCase(), { ...properties })
  }

  /**
   * @param key 调查标识，比较前去首尾空白并转小写
   * @returns 可以展示的调查；没有资格、已提交、已关闭或取不到清单时为 null
   */
  async get(key: string): Promise<Survey | null> {
    const wanted = key.trim().toLowerCase()
    const survey = (await this.list())?.data.find((item) => item.key === wanted)
    if (!survey || !this.active() || this.readState().closed.includes(survey.id)) {
      return null
    }
    return this.present(survey)
  }

  /** 取消等待中的延迟展示。 */
  cancelWaiting(): void {
    if (this.waiting) {
      clearTimeout(this.waiting)
      this.waiting = null
    }
  }

  /** 退出采集或撤回同意：删除调查的全部本地状态。 */
  wipe(): void {
    this.generation += 1
    this.cancelWaiting()
    this.submitted.clear()
    this.resetIdentity()
    this.storage.remove(STATE_KEY)
  }

  /** 匿名标识已更换：丢弃清单与待发答卷，保留展示记录。 */
  resetIdentity(): void {
    this.cache = null
    this.storage.remove(CACHE_KEY)
    this.storage.remove(OUTBOX_KEY)
  }

  /** 丢弃待发答卷。 */
  clearOutbox(): void {
    this.storage.remove(OUTBOX_KEY)
  }

  /** 补发待发答卷。遇到暂时性失败即停，其余失败的答卷直接丢弃。 */
  drain(): Promise<void> {
    this.draining ??= this.sendOutbox().finally(() => {
      this.draining = null
    })
    return this.draining
  }

  /**
   * 执行 `request`，期间不补发答卷；开始前等正在发送的那一份结束。
   *
   * @param request 要执行的请求
   */
  async withoutResend<T>(request: () => Promise<T>): Promise<T> {
    this.paused += 1
    try {
      if (this.draining) {
        await this.draining
      }
      return await request()
    } finally {
      this.paused -= 1
    }
  }

  /** 从最旧的一份开始逐份补发。 */
  private async sendOutbox(): Promise<void> {
    while (this.active() && this.paused === 0) {
      const entry = this.readOutbox()[0]
      if (!entry) {
        return
      }
      try {
        await this.post(entry)
      } catch (error) {
        if (isRetryable(error)) {
          return
        }
      }
      this.writeOutbox(
        this.readOutbox().filter(
          (item) =>
            item.survey_id !== entry.survey_id || item.body.distinct_id !== entry.body.distinct_id,
        ),
      )
    }
  }

  /** 当前是否可以拉取与展示。 */
  private active(): boolean {
    return !this.disposed && Boolean(this.projectKey) && this.queue.active()
  }

  /** 拼出拉取清单用的上下文。 */
  private context(distinctId: string): SurveyContext {
    const version = this.registration.options.version || this.http.getAppVersion() || undefined
    const locale = this.registration.options.locale
    const platform = this.http.getPlatform() ?? undefined
    return {
      distinctId,
      version,
      locale,
      platform,
      id: JSON.stringify([this.projectKey, distinctId, version, locale, platform]),
    }
  }

  /** 取当前可用的清单，就绪时顺带匹配启动触发；取不到时为 null。 */
  private async list(): Promise<SurveyCache | null> {
    const list = await this.loadList()
    if (list) {
      this.matchStartup(list)
    }
    return list
  }

  /**
   * 取当前可用的清单，缓存缺失、过期或上下文变化时才请求，并发共用同一个请求。
   *
   * @returns 清单；采集未激活，或拉取失败又没有旧缓存时为 null
   */
  private async loadList(): Promise<SurveyCache | null> {
    for (;;) {
      const distinctId = this.active() ? this.queue.currentDistinctId() : null
      if (!distinctId) {
        return null
      }
      const context = this.context(distinctId)
      const cache = this.readCache(context.id)
      const now = nowSeconds()
      if (cache && now < cache.expires_at && cache.expires_at - now <= MAX_TTL_SECONDS) {
        return cache
      }
      if (
        this.failure?.context === context.id &&
        Math.abs(now - this.failure.at) < RETRY_AFTER_SECONDS
      ) {
        return cache
      }
      if (this.inflight?.context !== context.id) {
        this.inflight = { context: context.id, promise: this.fetchList(context) }
      }
      await this.inflight.promise
    }
  }

  /** 拉一次清单并写入缓存；失败只做记录，不抛错。 */
  private async fetchList(context: SurveyContext): Promise<void> {
    try {
      const response = await this.http.request<unknown>("GET", "/public/{projectKey}/surveys", {
        pathParams: { projectKey: this.projectKey ?? "" },
        query: {
          distinct_id: context.distinctId,
          version: context.version,
          locale: context.locale,
          platform: context.platform,
        },
      })
      if (!isRecord(response) || !Array.isArray(response.data)) {
        throw new VerhubError("调查清单的响应格式不正确")
      }
      this.failure = null
      // 途中退出采集、换了标识或换绑项目的结果不再有效。
      if (!this.active() || this.currentContextId() !== context.id) {
        return
      }
      const ttl =
        typeof response.ttl_seconds === "number" ? response.ttl_seconds : DEFAULT_TTL_SECONDS
      this.cache = {
        context: context.id,
        expires_at:
          nowSeconds() + Math.floor(Math.min(Math.max(ttl, MIN_TTL_SECONDS), MAX_TTL_SECONDS)),
        cooldown_seconds: Number(response.cooldown_seconds) || 0,
        data: readDefinitions(response.data),
      }
      this.storage.write(CACHE_KEY, JSON.stringify(this.cache))
      this.pruneCounts(this.cache.data)
      void this.drain()
    } catch {
      this.failure = { context: context.id, at: nowSeconds() }
    } finally {
      if (this.inflight?.context === context.id) {
        this.inflight = null
      }
    }
  }

  /** 当前上下文的比较键；采集未激活时为 null。 */
  private currentContextId(): string | null {
    const distinctId = this.queue.currentDistinctId()
    return distinctId ? this.context(distinctId).id : null
  }

  /** 等清单就绪后累计命中次数，达到次数的交给展示判定。 */
  private async matchEvent(name: string, properties: Record<string, unknown>): Promise<void> {
    const generation = this.generation
    const list = await this.list()
    if (!list || !this.registration.handler || generation !== this.generation) {
      return
    }

    const state = this.readState()
    const matched = list.data.filter(
      ({ id, trigger }) =>
        !state.shown.includes(id) &&
        !state.closed.includes(id) &&
        trigger.type === "event" &&
        trigger.event === name &&
        matchesProperties(trigger.properties, properties),
    )
    if (matched.length === 0) {
      return
    }

    for (const survey of matched) {
      state.counts[survey.id] = (state.counts[survey.id] ?? 0) + 1
    }
    this.writeState(state)

    this.offer(
      matched.filter((survey) => (state.counts[survey.id] ?? 0) >= (survey.trigger.count ?? 1)),
      list.cooldown_seconds,
    )
  }

  /** 从同时命中的调查里取第一条可展示的，按其延迟展示。 */
  private offer(candidates: SurveyDefinition[], cooldownSeconds: number): void {
    if (this.waiting || !this.active()) {
      return
    }
    const state = this.readState()
    const survey = candidates.find((item) => this.canShow(item, state, cooldownSeconds))
    if (!survey) {
      return
    }

    const delaySeconds = survey.trigger.delay_seconds ?? 0
    if (delaySeconds <= 0) {
      this.show(survey, cooldownSeconds)
      return
    }
    this.waiting = setTimeout(() => {
      this.waiting = null
      this.show(survey, cooldownSeconds)
    }, delaySeconds * 1000)
    // Node 下等待展示不应吊住进程退出。
    ;(this.waiting as { unref?: () => void }).unref?.()
  }

  /** 是否满足自动展示的全部条件：没展示过、没关闭过、不在冷却中。 */
  private canShow(survey: SurveyDefinition, state: SurveyState, cooldownSeconds: number): boolean {
    if (!this.registration.handler || !this.active()) {
      return false
    }
    if (state.shown.includes(survey.id) || state.closed.includes(survey.id)) {
      return false
    }
    const elapsed = state.last_shown_at === null ? -1 : nowSeconds() - state.last_shown_at
    return elapsed < 0 || elapsed >= cooldownSeconds
  }

  /** 重新读取本地状态再判定一次，通过则记录展示并调用回调。 */
  private show(survey: SurveyDefinition, cooldownSeconds: number): void {
    const state = this.readState()
    const { handler } = this.registration
    if (!handler || !this.canShow(survey, state, cooldownSeconds)) {
      return
    }
    state.shown = remember(state.shown, survey.id)
    state.last_shown_at = nowSeconds()
    this.writeState(state)
    this.report("survey_shown", survey)

    const onError = (error: unknown): void => {
      console.error("verhub: onSurvey 回调抛错", error)
    }
    try {
      Promise.resolve(handler(this.present(survey))).catch(onError)
    } catch (error) {
      onError(error)
    }
  }

  /** 包装成交给接入方的调查对象，方法可以脱离对象单独调用。 */
  private present(survey: SurveyDefinition): Survey {
    const { id, key, title, questions } = survey
    const context = { ...this.registration.options }
    return {
      id,
      key,
      title,
      description: survey.description ?? null,
      locale: survey.locale ?? null,
      questions,
      submit: (answers) => this.submit(survey, answers, context),
      dismiss: () => this.dismiss(survey),
    }
  }

  /** 提交答案，进行中的重复提交共用同一个结果。 */
  private submit(
    survey: SurveyDefinition,
    answers: SurveyAnswers,
    context: SurveyOptions,
  ): Promise<void> {
    const pending = this.submitting.get(survey.id)
    if (pending) {
      return pending
    }
    const promise = this.sendAnswers(survey, answers, context).finally(() => {
      this.submitting.delete(survey.id)
      // 提交成功时已记为关闭，这里只对被拒的提交生效。
      if (this.closing.delete(survey.id)) {
        this.dismiss(survey)
      }
    })
    this.submitting.set(survey.id, promise)
    return promise
  }

  /** 发送答案；暂时性失败转为待发，答案不合法时抛错。 */
  private async sendAnswers(
    survey: SurveyDefinition,
    answers: SurveyAnswers,
    context: SurveyOptions,
  ): Promise<void> {
    const distinctId = this.queue.currentDistinctId()
    if (!distinctId || !this.projectKey || this.submitted.has(survey.id)) {
      return
    }
    const entry: OutboxEntry = {
      project_key: this.projectKey,
      survey_id: survey.id,
      // 固定成当下的内容，之后改动 answers 不影响补发。
      body: JSON.parse(
        JSON.stringify(
          compact({
            distinct_id: distinctId,
            answers,
            locale: context.locale,
            app_version: this.http.getAppVersion() ?? context.version,
          }),
        ),
      ) as OutboxEntry["body"],
    }
    this.reportShownOnce(survey)

    try {
      await this.post(entry)
    } catch (error) {
      if (isRetryable(error)) {
        // 途中退出或换了标识时不再留存答卷。
        if (this.queue.currentDistinctId() === distinctId) {
          this.writeOutbox([...this.readOutbox(), entry])
        }
      } else if ((error as VerhubApiError).status !== 404) {
        throw error
      }
    }

    if (this.queue.active()) {
      this.submitted.add(survey.id)
      this.close(survey)
      this.report("survey_submitted", survey)
    }
  }

  /** 记录关闭。 */
  private dismiss(survey: SurveyDefinition): void {
    if (this.submitting.has(survey.id)) {
      this.closing.add(survey.id)
      return
    }
    if (!this.queue.active() || this.readState().closed.includes(survey.id)) {
      return
    }
    this.reportShownOnce(survey)
    this.close(survey)
    this.report("survey_dismissed", survey)
  }

  /** 发送一份答卷；成功状态但响应体没有 accepted 时按暂时性失败抛错。 */
  private async post(entry: OutboxEntry): Promise<void> {
    const response = await this.http.request<unknown>(
      "POST",
      "/public/{projectKey}/surveys/{surveyId}/responses",
      {
        pathParams: { projectKey: entry.project_key, surveyId: entry.survey_id },
        body: entry.body,
      },
    )
    if (!isRecord(response) || typeof response.accepted !== "boolean") {
      throw new VerhubError("答卷提交的响应格式不正确")
    }
  }

  /** 把调查记为已提交或已关闭。 */
  private close(survey: SurveyDefinition): void {
    const state = this.readState()
    state.closed = remember(state.closed, survey.id)
    this.writeState(state)
  }

  /** 还没报过展示的调查补报一次。 */
  private reportShownOnce(survey: SurveyDefinition): void {
    const state = this.readState()
    if (state.shown.includes(survey.id)) {
      return
    }
    state.shown = remember(state.shown, survey.id)
    this.writeState(state)
    this.report("survey_shown", survey)
  }

  /** 上报一条调查事件；已换绑项目时不报，队列里的事件会发往新项目。 */
  private report(name: string, survey: SurveyDefinition): void {
    if (!this.disposed) {
      this.queue.track(name, { survey_id: survey.id, survey_key: survey.key })
    }
  }

  /** 读取上下文相符的缓存，可能已过期；没有则为 null。 */
  private readCache(context: string): SurveyCache | null {
    if (this.cache?.context === context && nowSeconds() < this.cache.expires_at) {
      return this.cache
    }
    const stored = parseJson(this.storage.read(CACHE_KEY))
    if (
      isRecord(stored) &&
      stored.context === context &&
      typeof stored.expires_at === "number" &&
      typeof stored.cooldown_seconds === "number"
    ) {
      this.cache = {
        context,
        expires_at: stored.expires_at,
        cooldown_seconds: stored.cooldown_seconds,
        data: readDefinitions(stored.data),
      }
    }
    return this.cache?.context === context ? this.cache : null
  }

  /** 读取展示记录，内容不合法的部分按空处理。 */
  private readState(): SurveyState {
    const stored = parseJson(this.storage.read(STATE_KEY))
    const raw = isRecord(stored) ? stored : {}
    const counts = isRecord(raw.counts) ? Object.entries(raw.counts) : []
    return {
      shown: stringList(raw.shown),
      closed: stringList(raw.closed),
      counts: Object.fromEntries(
        counts.filter((item): item is [string, number] => typeof item[1] === "number"),
      ),
      last_shown_at: typeof raw.last_shown_at === "number" ? raw.last_shown_at : null,
    }
  }

  /** 写入展示记录。 */
  private writeState(state: SurveyState): void {
    this.storage.write(STATE_KEY, JSON.stringify(state))
  }

  /** 清掉清单里已不存在的调查的计数。 */
  private pruneCounts(surveys: SurveyDefinition[]): void {
    const state = this.readState()
    const stale = Object.keys(state.counts).filter((id) => !surveys.some((item) => item.id === id))
    if (stale.length === 0) {
      return
    }
    for (const id of stale) {
      delete state.counts[id]
    }
    this.writeState(state)
  }

  /** 读取待发答卷，按存入顺序。 */
  private readOutbox(): OutboxEntry[] {
    const stored = parseJson(this.storage.read(OUTBOX_KEY))
    return (Array.isArray(stored) ? stored : []).filter(
      (item) =>
        isRecord(item) &&
        typeof item.project_key === "string" &&
        typeof item.survey_id === "string" &&
        isRecord(item.body),
    )
  }

  /** 写入待发答卷，超出上限丢最旧的。 */
  private writeOutbox(entries: OutboxEntry[]): void {
    if (entries.length === 0) {
      this.storage.remove(OUTBOX_KEY)
    } else {
      this.storage.write(OUTBOX_KEY, JSON.stringify(entries.slice(-OUTBOX_LIMIT)))
    }
  }
}
