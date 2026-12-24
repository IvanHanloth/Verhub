import { VerhubApiError, VerhubAuthError, VerhubConnectionError, VerhubError } from "./errors"
import type { Platform } from "./models"
import { VERHUB_SDK_VERSION } from "./version"

/** 客户端平台声明头。仅用于服务端请求统计，不影响接口返回内容。 */
export const PLATFORM_HEADER = "x-verhub-platform"

/** 客户端系统版本明细头，如 `11` / `ubuntu 24.04`；超过 32 字符会被服务端丢弃。 */
export const PLATFORM_VERSION_HEADER = "x-verhub-platform-version"

/** 客户端本地时间头；服务端从偏移取时区，从时刻算设备时钟偏差。 */
export const CLIENT_TIME_HEADER = "x-verhub-client-time"

/** 系统版本明细的长度上限，与服务端一致。 */
const MAX_PLATFORM_VERSION_LENGTH = 32

/**
 * 把系统版本明细规整成能进 HTTP 头的形式。
 *
 * 非可打印 ASCII 一律替换成空格，折叠连续空白，按
 * {@link MAX_PLATFORM_VERSION_LENGTH} 截断。四个语言的 SDK 规则相同。
 *
 * @param value 原始声明
 * @returns 清洗后的值；空串表示无从得知
 */
export function sanitizePlatformVersion(value: string): string {
  return value
    .replace(/[^\x21-\x7e]/g, " ")
    .trim()
    .replace(/\s+/g, " ")
    .slice(0, MAX_PLATFORM_VERSION_LENGTH)
    .trimEnd()
}

/** {@link sanitizePlatformVersion} 的 null 版：洗完是空串则返回 null。 */
function headerSafe(value: string | null): string | null {
  return value ? sanitizePlatformVersion(value) || null : null
}

/**
 * 把时刻格式化成带显式偏移的本地时间，如 `2026-09-24T10:00:00.123+08:00`。
 *
 * 偏移恒为 `±HH:MM`（UTC 也写 `+00:00`），四个语言的 SDK 输出形状相同。只用
 * `Date` 本身而不依赖 Intl，部分精简运行时没有完整的时区数据。
 *
 * @param date 要格式化的时刻，默认当前时刻
 * @returns 格式化结果；无法得出合规值时为 null
 */
export function formatClientTime(date: Date = new Date()): string | null {
  try {
    // getTimezoneOffset 是「UTC 减本地」，符号与 ISO 偏移相反。
    const offset = -date.getTimezoneOffset()
    const year = date.getFullYear()
    // 历史日期可能得到秒级的地方平时偏移，写不成 ±HH:MM 又不失真，干脆不报。
    if (!Number.isInteger(offset) || !Number.isInteger(year) || year < 0 || year > 9999) {
      return null
    }
    const pad = (value: number, width = 2) => String(value).padStart(width, "0")
    const abs = Math.abs(offset)
    return (
      `${pad(year, 4)}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}` +
      `T${pad(date.getHours())}:${pad(date.getMinutes())}:${pad(date.getSeconds())}` +
      `.${pad(date.getMilliseconds(), 3)}` +
      `${offset < 0 ? "-" : "+"}${pad(Math.floor(abs / 60))}:${pad(abs % 60)}`
    )
  } catch {
    return null
  }
}

/** 默认重试次数。 */
const DEFAULT_RETRIES = 3

/** 会触发重试的服务端状态码。 */
const RETRY_STATUS = new Set([502, 503, 504])

/** 会自动重试的幂等方法；其余方法一律不重试。 */
const IDEMPOTENT_METHODS = new Set(["GET", "HEAD"])

/** 调试日志钩子收到的事件。 */
export type VerhubLogEvent = {
  /** HTTP 方法。 */
  method: string
  /** 完整请求 URL。 */
  url: string
  /** 已收到响应时的状态码；请求未到达服务端时为 undefined。 */
  status?: number
  /** 本次为第几次尝试，从 1 开始。 */
  attempt: number
}

export type QueryValue = string | number | boolean | null | undefined
export type RequestQuery = Record<string, QueryValue>

export type VerhubClientOptions = {
  /** API 根地址，须包含 `/api/v1` 前缀。 */
  baseUrl: string
  /** 绑定的项目标识；项目作用域的方法默认用它。 */
  projectKey?: string
  /** 管理员 JWT 或 API Key；只调 public 接口时不用给。 */
  token?: string
  /** 平台声明；省略则按运行环境自动探测，传 null 则不声明。不影响系统版本明细。 */
  platform?: Platform | null
  /** 系统版本明细；省略则自动提取（`platform` 被显式关成 null 时除外），传 null 则不声明。 */
  platformVersion?: string | null
  /**
   * 是否在每个请求上带 `x-verhub-client-time`（设备本地时间与 UTC 偏移），默认 true。
   * 服务端用它按用户当地时间统计、校正设备时钟偏差；传 false 则不发。
   */
  sendClientTime?: boolean
  /** 单次请求超时（毫秒），默认 15000；传 0 表示不超时。 */
  timeoutMs?: number
  /** GET / HEAD 在连接失败与 502/503/504 时的自动重试次数，默认 3；传 0 关闭。 */
  retries?: number
  /** 自定义 fetch 实现，可用于注入代理、埋点或测试桩。 */
  fetch?: typeof globalThis.fetch
  /** 附加到每个请求上的头。 */
  headers?: Record<string, string>
  /**
   * 应用标识，形如 `MyApp/1.2`。版本部分随事件上报，供后台「按版本对比」；服务端
   * 运行时还会追加到默认 User-Agent 之后（浏览器禁止脚本改写 UA）。
   */
  appIdentifier?: string
  /** 调试日志钩子；默认不打日志，传入后每次请求/响应回调一次。 */
  logger?: (event: VerhubLogEvent) => void
}

type NodeLikeProcess = {
  versions?: { node?: string }
  platform?: string
  getBuiltinModule?: (id: string) => unknown
}
type DenoGlobal = { build?: { os?: string } }

/** 宿主系统名 → 契约平台值。表里没有的一律 `others`。 */
const OS_TO_PLATFORM: Record<string, Platform> = {
  win32: "windows",
  windows: "windows",
  darwin: "macos",
  linux: "linux",
  android: "android",
}

/** Windows NT 内核号 → 市场版本号。10.0 不在表内，另按构建号区分。 */
const WINDOWS_NT_TO_MARKET: Record<string, string> = {
  "6.1": "7",
  "6.2": "8",
  "6.3": "8.1",
}

/** Darwin 内核大版本 → macOS 市场版本号。 */
const DARWIN_TO_MACOS: Record<string, string> = {
  "25": "26",
  "24": "15",
  "23": "14",
  "22": "13",
  "21": "12",
  "20": "11",
  "19": "10.15",
  "18": "10.14",
  "17": "10.13",
  "16": "10.12",
}

/** 运行在服务端 JS 运行时（Node / Bun / Deno）时返回宿主系统名，浏览器返回 undefined。 */
function hostOsName(): string | undefined {
  const proc = (globalThis as { process?: NodeLikeProcess }).process
  if (proc?.versions?.node && proc.platform) {
    return proc.platform
  }

  return (globalThis as { Deno?: DenoGlobal }).Deno?.build?.os
}

/** 同步取 Node 内建模块；浏览器里取不到，返回 undefined。 */
function loadNodeBuiltin(name: string): unknown {
  const proc = (globalThis as { process?: NodeLikeProcess }).process
  try {
    if (typeof proc?.getBuiltinModule === "function") {
      return proc.getBuiltinModule(name)
    }
  } catch {
    /* 取不到就当没有 */
  }
  try {
    const req = (globalThis as { require?: (id: string) => unknown }).require
    if (typeof req === "function") {
      return req(name)
    }
  } catch {
    /* 同上 */
  }
  return undefined
}

/**
 * 探测当前运行平台，用于填充 {@link PLATFORM_HEADER}。
 *
 * 浏览器与 Worker 记作 `web`，识别不出的宿主系统记作 `others`。
 */
export function detectPlatform(): Platform {
  const os = hostOsName()
  if (os === undefined) {
    return typeof navigator === "undefined" ? "others" : "web"
  }

  return OS_TO_PLATFORM[os] ?? "others"
}

/** 读 /etc/os-release，拼成 `发行版 版本号`（如 `ubuntu 24.04`）。 */
function linuxDistroVersion(): string {
  const fs = loadNodeBuiltin("node:fs") as { readFileSync?: (p: string, e: string) => string }
  if (typeof fs?.readFileSync !== "function") {
    return ""
  }
  try {
    const text = fs.readFileSync("/etc/os-release", "utf8")
    const unquote = (value: string | undefined) => (value ?? "").trim().replace(/^["']|["']$/g, "")
    const id = unquote(/^ID=(.*)$/m.exec(text)?.[1]).toLowerCase()
    const version = unquote(/^VERSION_ID=(.*)$/m.exec(text)?.[1])
    return sanitizePlatformVersion(`${id} ${version}`)
  } catch {
    return ""
  }
}

/**
 * 探测系统版本明细，用于填充 {@link PLATFORM_VERSION_HEADER}。
 *
 * Windows 与 macOS 给市场版本号（`11` / `15` / `10.15`），Linux 给
 * `发行版 版本号`。浏览器与取不到系统信息时返回空串。
 */
export function detectPlatformVersion(): string {
  const os = hostOsName()
  if (os === undefined) {
    return ""
  }

  const nodeOs = loadNodeBuiltin("node:os") as { release?: () => string }
  if (typeof nodeOs?.release !== "function") {
    return ""
  }

  try {
    const release = String(nodeOs.release() || "")
    if (os === "win32" || os === "windows") {
      const win10 = /^10\.0\.(\d+)/.exec(release)
      if (win10) {
        return Number(win10[1]) >= 22000 ? "11" : "10"
      }
      const nt = /^(\d+\.\d+)/.exec(release)?.[1]
      return (nt && WINDOWS_NT_TO_MARKET[nt]) || ""
    }
    if (os === "darwin") {
      const major = /^(\d+)/.exec(release)?.[1]
      return (major && DARWIN_TO_MACOS[major]) || ""
    }
    if (os === "linux" || os === "android") {
      return linuxDistroVersion()
    }
  } catch {
    /* 探测失败时不声明版本 */
  }

  return ""
}

/**
 * 丢掉值为 `undefined` 的字段，保留显式的 `null`。
 *
 * @param input 原始字段表
 */
export function compact<T extends Record<string, unknown>>(input: T): Partial<T> {
  const out: Record<string, unknown> = {}
  for (const [key, value] of Object.entries(input)) {
    if (value !== undefined) {
      out[key] = value
    }
  }
  return out as Partial<T>
}

/**
 * 去掉首尾空白与末尾斜杠；不含 `/api/v` 时 `console.warn` 一次，不抛错。
 *
 * @param baseUrl 原始根地址
 */
function normalizeBaseUrl(baseUrl: string): string {
  const normalized = baseUrl.trim().replace(/\/+$/, "")
  if (!normalized.includes("/api/v")) {
    console.warn(
      `verhub: baseUrl 通常应以 /api/v1 结尾，当前为 "${normalized}"；若非有意为之，请求可能全部 404`,
    )
  }
  return normalized
}

export type RequestOptions = {
  pathParams?: Record<string, string>
  query?: RequestQuery
  body?: unknown
  auth?: boolean
}

/**
 * 从应用标识（`MyApp/1.2`）里取版本，随事件上报供「按版本对比」；没带版本返回 null。
 *
 * 四个语言的 SDK 与服务端（packages/backend/src/events/app-version.ts）同一条规则。
 */
export function appVersionOf(appIdentifier: string | undefined): string | null {
  return (
    /^[^/]+\/v?([0-9A-Za-z][0-9A-Za-z.+_-]{0,63})( |$)/.exec(appIdentifier?.trim() ?? "")?.[1] ??
    null
  )
}

/** 底层 HTTP 客户端，两个命名空间共用一份连接、凭据与来源声明。 */
export class HttpClient {
  private baseUrl: string
  private projectKey?: string
  private token: string
  private platform: Platform | null
  private platformVersion: string | null
  private readonly sendClientTime: boolean
  private readonly timeoutMs: number
  private readonly retries: number
  private readonly userAgent: string | null
  private readonly appVersion: string | null
  private readonly fetcher: typeof globalThis.fetch
  private readonly extraHeaders: Record<string, string>
  private readonly logger?: (event: VerhubLogEvent) => void
  private projectKeyListener?: () => void

  /**
   * @param options 客户端配置
   */
  constructor(options: VerhubClientOptions) {
    this.baseUrl = normalizeBaseUrl(options.baseUrl)
    this.projectKey = options.projectKey
    this.token = options.token ?? ""
    this.sendClientTime = options.sendClientTime !== false
    this.timeoutMs = options.timeoutMs ?? 15000
    this.retries = options.retries ?? DEFAULT_RETRIES
    this.extraHeaders = options.headers ?? {}
    this.logger = options.logger

    const appId = options.appIdentifier?.trim()
    this.userAgent = hostOsName()
      ? `verhub-sdk-js/${VERHUB_SDK_VERSION}${appId ? ` ${appId}` : ""}`
      : null
    this.appVersion = appVersionOf(appId)

    this.platform = options.platform === undefined ? detectPlatform() : options.platform

    if (options.platformVersion === undefined) {
      this.platformVersion = this.platform ? headerSafe(detectPlatformVersion()) : null
    } else {
      this.platformVersion = headerSafe(options.platformVersion)
    }

    const fetcher = options.fetch ?? globalThis.fetch
    if (typeof fetcher !== "function") {
      throw new TypeError("当前环境没有全局 fetch，请通过 options.fetch 传入实现")
    }
    // 部分实现要求 fetch 以全局对象为 this。
    this.fetcher = fetcher.bind(globalThis)
  }

  /**
   * @param token 管理员 JWT 或 API Key
   */
  setToken(token: string): void {
    this.token = token
  }

  /** 清除当前凭据，之后调用 admin 接口会抛 {@link VerhubAuthError}。 */
  clearToken(): void {
    this.token = ""
  }

  /**
   * @param projectKey 新的绑定项目标识
   */
  setProjectKey(projectKey: string): void {
    const changed = projectKey !== this.projectKey
    this.projectKey = projectKey
    if (changed) {
      this.projectKeyListener?.()
    }
  }

  /**
   * 登记换绑项目后的回调，后登记的覆盖先登记的。
   *
   * @param listener 绑定的项目真正变化后调用
   */
  onProjectKeyChange(listener: () => void): void {
    this.projectKeyListener = listener
  }

  /**
   * @param platform 平台声明；传 null 则不再声明平台
   */
  setPlatform(platform: Platform | null): void {
    this.platform = platform
  }

  /**
   * @param platformVersion 系统版本明细；传 null 则不再声明
   */
  setPlatformVersion(platformVersion: string | null): void {
    this.platformVersion = headerSafe(platformVersion)
  }

  /** 当前绑定的项目标识。 */
  getProjectKey(): string | undefined {
    return this.projectKey
  }

  /** 规范化后的根地址。 */
  getBaseUrl(): string {
    return this.baseUrl
  }

  /**
   * 拼出可直接交给 `navigator.sendBeacon` 的请求地址。
   *
   * @param pathTemplate 形如 `/public/{projectKey}/events` 的路径模板
   * @param pathParams 路径参数
   */
  resolveUrl(pathTemplate: string, pathParams?: Record<string, string>): string {
    return `${this.baseUrl}${this.resolvePath(pathTemplate, pathParams)}`
  }

  /** 当前的平台声明；未声明时为 null。 */
  getPlatform(): Platform | null {
    return this.platform
  }

  /** 当前的系统版本明细；未声明时为 null。 */
  getPlatformVersion(): string | null {
    return this.platformVersion
  }

  /** 应用标识里的版本；没设标识或标识不带版本时为 null。 */
  getAppVersion(): string | null {
    return this.appVersion
  }

  /**
   * @returns 绑定的项目标识
   * @throws VerhubError 未绑定 projectKey
   */
  requireProjectKey(): string {
    if (!this.projectKey) {
      throw new VerhubError("未设置 projectKey：请在创建客户端时传入，或调用 setProjectKey()")
    }
    return this.projectKey
  }

  /**
   * @param method HTTP 方法
   * @param pathTemplate 形如 `/public/{projectKey}` 的路径模板
   * @param options 路径参数、查询参数、请求体与鉴权开关
   */
  async request<T>(method: string, pathTemplate: string, options: RequestOptions = {}): Promise<T> {
    const url = this.buildUrl(this.resolvePath(pathTemplate, options.pathParams), options.query)

    const headers: Record<string, string> = {
      Accept: "application/json",
      // 浏览器会丢弃脚本设置的 User-Agent，只在服务端运行时带上。
      ...(this.userAgent ? { "User-Agent": this.userAgent } : {}),
      ...this.extraHeaders,
    }
    if (this.platform) {
      headers[PLATFORM_HEADER] = this.platform
    }
    if (this.platformVersion) {
      headers[PLATFORM_VERSION_HEADER] = this.platformVersion
    }

    if (options.auth) {
      if (!this.token) {
        throw new VerhubAuthError("缺少凭据：请先设置 token")
      }
      headers.Authorization = `Bearer ${this.token}`
    }

    let payload: string | undefined
    if (options.body !== undefined) {
      headers["Content-Type"] = "application/json"
      payload = JSON.stringify(options.body)
    }

    const canRetry = IDEMPOTENT_METHODS.has(method) && this.retries > 0
    const maxAttempts = canRetry ? this.retries + 1 : 1

    for (let attempt = 1; attempt <= maxAttempts; attempt += 1) {
      this.logger?.({ method, url, attempt })

      // 每次尝试现取：服务端拿它与收到请求的时刻比，重试前的等待不能算进去。
      const clientTime = this.sendClientTime ? formatClientTime() : null
      const attemptHeaders = clientTime ? { ...headers, [CLIENT_TIME_HEADER]: clientTime } : headers

      let response: Response
      try {
        response = await this.fetchOnce(method, url, attemptHeaders, payload)
      } catch (cause) {
        if (canRetry && attempt < maxAttempts) {
          await this.backoff(attempt)
          continue
        }
        throw cause
      }

      this.logger?.({ method, url, status: response.status, attempt })

      if (RETRY_STATUS.has(response.status) && canRetry && attempt < maxAttempts) {
        await this.backoff(attempt)
        continue
      }

      const raw = await response.text()
      const parsed = this.parseJson(raw)
      if (!response.ok) {
        const message = this.errorMessage(parsed) ?? `请求失败，HTTP ${response.status}`
        throw new VerhubApiError(message, response.status, parsed)
      }
      return parsed as T
    }

    // 循环必然 return 或 throw，这行只为类型收敛。
    throw new VerhubConnectionError(`请求 ${method} ${url} 失败：重试耗尽`, undefined)
  }

  /** 发一次请求，带独立的超时控制；失败按连接错误抛出。 */
  private async fetchOnce(
    method: string,
    url: string,
    headers: Record<string, string>,
    payload: string | undefined,
  ): Promise<Response> {
    const controller = this.timeoutMs > 0 ? new AbortController() : undefined
    const timer = controller ? setTimeout(() => controller.abort(), this.timeoutMs) : undefined

    try {
      return await this.fetcher(url, { method, headers, body: payload, signal: controller?.signal })
    } catch (cause) {
      const reason = controller?.signal.aborted ? `超时（${this.timeoutMs}ms）` : String(cause)
      throw new VerhubConnectionError(`请求 ${method} ${url} 失败：${reason}`, cause)
    } finally {
      if (timer !== undefined) {
        clearTimeout(timer)
      }
    }
  }

  /** 指数退避：第 n 次重试前等 300 * 2^(n-1) 毫秒。 */
  private backoff(attempt: number): Promise<void> {
    const ms = 300 * 2 ** (attempt - 1)
    return new Promise((resolve) => setTimeout(resolve, ms))
  }

  /**
   * @param template 路径模板
   * @param params 路径参数
   */
  private resolvePath(template: string, params?: Record<string, string>): string {
    return template.replace(/\{([^}]+)\}/g, (_match, key: string) => {
      const value = params?.[key]
      if (value === undefined || value === "") {
        throw new TypeError(`缺少路径参数：${key}`)
      }
      return encodeURIComponent(value)
    })
  }

  /**
   * @param path 已填充的路径
   * @param query 查询参数，值为 null / undefined 的项会被丢弃
   */
  private buildUrl(path: string, query?: RequestQuery): string {
    if (!query) {
      return `${this.baseUrl}${path}`
    }

    const params = new URLSearchParams()
    for (const [key, value] of Object.entries(query)) {
      if (value === undefined || value === null) {
        continue
      }
      params.set(key, String(value))
    }

    const queryString = params.toString()
    return queryString ? `${this.baseUrl}${path}?${queryString}` : `${this.baseUrl}${path}`
  }

  /**
   * @param raw 原始响应文本
   * @returns 解析结果；不是 JSON 时原样返回文本
   */
  private parseJson(raw: string): unknown {
    if (!raw) {
      return {}
    }

    try {
      return JSON.parse(raw)
    } catch {
      return raw
    }
  }

  /**
   * @param body 已解析的响应体；NestJS 校验失败时 message 是字符串数组
   */
  private errorMessage(body: unknown): string | null {
    if (!body || typeof body !== "object") {
      return null
    }

    const message = (body as { message?: unknown }).message
    if (typeof message === "string") {
      return message
    }
    if (Array.isArray(message) && message.length > 0) {
      return message.map((item) => String(item)).join("; ")
    }

    return null
  }
}

export { VERHUB_SDK_VERSION }
