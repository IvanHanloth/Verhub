import { isComparableVersion } from "@/lib/comparable-version"
import type { Platform } from "@/lib/platform"
import type {
  SurveyItem,
  SurveyMutationInput,
  SurveyPropertyValue,
  SurveyQuestion,
  SurveyQuestionTranslation,
  SurveyQuestionType,
  SurveyTranslation,
  SurveyTriggerType,
} from "@/lib/surveys-api"

/** 调查编辑器的表单状态，以及它与接口载荷之间的换算和校验。 */

export const MAX_TITLE_LENGTH = 128
export const MAX_DESCRIPTION_LENGTH = 1000
export const MAX_QUESTIONS = 3
export const MIN_OPTIONS = 2
export const MAX_OPTIONS = 10
export const MAX_TRIGGER_PROPERTIES = 5

const SURVEY_KEY_PATTERN = /^[a-z0-9][a-z0-9_-]{0,63}$/
const ITEM_KEY_PATTERN = /^[a-z0-9][a-z0-9_-]{0,31}$/
const EVENT_NAME_PATTERN = /^[a-z0-9_.:-]{1,64}$/
/** 调查自身产生的事件，不能用来触发调查。 */
export const RESERVED_EVENT_NAMES = ["survey_shown", "survey_dismissed", "survey_submitted"]

export type OptionDraft = {
  /** 仅用于界面：列表渲染与译文都按它对应，改 key 不影响已填的译文。 */
  uid: string
  key: string
  label: string
}

/** 题目草稿。保留全部题型的字段，来回切换题型时已填内容不丢。 */
export type QuestionDraft = {
  /** 仅用于界面，作用同 OptionDraft.uid。 */
  uid: string
  key: string
  type: SurveyQuestionType
  title: string
  description: string
  required: boolean
  true_label: string
  false_label: string
  min: string
  max: string
  min_label: string
  max_label: string
  options: OptionDraft[]
  shuffle: boolean
  max_selections: string
  max_length: string
  placeholder: string
}

/** 题目里可以翻译的单行字段。选项另存。 */
export type QuestionTextField =
  | "title"
  | "description"
  | "true_label"
  | "false_label"
  | "min_label"
  | "max_label"
  | "placeholder"

export type QuestionTranslationDraft = Partial<Record<QuestionTextField, string>> & {
  /** 选项 uid 到译文。 */
  options?: Record<string, string>
}

export type TranslationDraft = {
  title: string
  description: string
  /** 题目 uid 到译文。 */
  questions: Record<string, QuestionTranslationDraft>
}

export type PropertyDraft = {
  uid: string
  name: string
  type: "string" | "number" | "boolean"
  value: string
}

export type SurveyFormState = {
  key: string
  title: string
  description: string
  questions: QuestionDraft[]
  trigger_type: SurveyTriggerType
  trigger_event: string
  trigger_count: string
  trigger_properties: PropertyDraft[]
  delay_seconds: string
  platforms: Platform[]
  min_comparable_version: string
  max_comparable_version: string
  locales: string[]
  countries: string[]
  sample_percent: string
  max_responses: string
  starts_at: string
  ends_at: string
  translations: Record<string, TranslationDraft>
}

export const emptyTranslation: TranslationDraft = { title: "", description: "", questions: {} }

let uidCounter = 0

export function nextUid(): string {
  uidCounter += 1
  return `u${uidCounter}`
}

/** 取第一个没被占用的 `<prefix><序号>`。 */
export function nextKey(prefix: string, used: string[]): string {
  let index = 1
  while (used.includes(`${prefix}${index}`)) {
    index += 1
  }
  return `${prefix}${index}`
}

export function createOption(used: string[]): OptionDraft {
  return { uid: nextUid(), key: nextKey("o", used), label: "" }
}

export function createQuestion(used: string[], type: SurveyQuestionType = "rating"): QuestionDraft {
  return {
    uid: nextUid(),
    key: nextKey("q", used),
    type,
    title: "",
    description: "",
    required: type !== "text",
    true_label: "",
    false_label: "",
    min: "1",
    max: "5",
    min_label: "",
    max_label: "",
    options: [createOption([]), createOption(["o1"])],
    shuffle: false,
    max_selections: "",
    max_length: "500",
    placeholder: "",
  }
}

/** 新建时的默认内容：一道评分题，启动时弹出，不限定向，直接提交即可用。 */
export function createEmptyForm(): SurveyFormState {
  return {
    key: `survey-${Math.random().toString(36).slice(2, 8).padEnd(6, "0")}`,
    title: "满意度调查",
    description: "",
    questions: [
      {
        ...createQuestion([]),
        title: "你对我们的产品满意吗？",
        min_label: "非常不满意",
        max_label: "非常满意",
      },
    ],
    trigger_type: "startup",
    trigger_event: "",
    trigger_count: "1",
    trigger_properties: [],
    delay_seconds: "0",
    platforms: [],
    min_comparable_version: "",
    max_comparable_version: "",
    locales: [],
    countries: [],
    sample_percent: "100",
    max_responses: "",
    starts_at: "",
    ends_at: "",
    translations: {},
  }
}

/** 是否设置过任何定向条件。 */
export function hasTargeting(form: SurveyFormState): boolean {
  return (
    form.platforms.length > 0 ||
    form.locales.length > 0 ||
    form.countries.length > 0 ||
    form.sample_percent.trim() !== "100" ||
    [
      form.min_comparable_version,
      form.max_comparable_version,
      form.max_responses,
      form.starts_at,
      form.ends_at,
    ].some((value) => value.trim() !== "")
  )
}

/** 交换相邻两项；越界时原样返回。 */
export function moveItem<T>(items: T[], index: number, step: -1 | 1): T[] {
  const current = items[index]
  const target = items[index + step]
  if (current === undefined || target === undefined) {
    return items
  }
  const next = [...items]
  next[index] = target
  next[index + step] = current
  return next
}

/** 某题型下可翻译的单行字段，按界面顺序。 */
export function translatableFields(type: SurveyQuestionType): QuestionTextField[] {
  switch (type) {
    case "boolean":
      return ["title", "description", "true_label", "false_label"]
    case "rating":
      return ["title", "description", "min_label", "max_label"]
    case "text":
      return ["title", "description", "placeholder"]
    default:
      return ["title", "description"]
  }
}

export function isChoice(type: SurveyQuestionType): boolean {
  return type === "single_choice" || type === "multiple_choice"
}

// ---- 时间 ----

/** Unix 秒转 datetime-local 控件的值，空值得空串。 */
export function toDateTimeLocal(value: number | null): string {
  if (value === null) {
    return ""
  }
  const date = new Date(value * 1000)
  if (Number.isNaN(date.getTime())) {
    return ""
  }
  return new Date(date.getTime() - date.getTimezoneOffset() * 60_000).toISOString().slice(0, 16)
}

/** datetime-local 控件的值转 Unix 秒，空串与非法值得 null。 */
export function fromDateTimeLocal(value: string): number | null {
  const time = value ? new Date(value).getTime() : Number.NaN
  return Number.isNaN(time) ? null : Math.floor(time / 1000)
}

// ---- 接口 → 表单 ----

function toQuestionDraft(question: SurveyQuestion): QuestionDraft {
  const draft: QuestionDraft = {
    ...createQuestion([], question.type),
    key: question.key,
    title: question.title,
    description: question.description ?? "",
    required: question.required,
  }

  switch (question.type) {
    case "boolean":
      return {
        ...draft,
        true_label: question.true_label ?? "",
        false_label: question.false_label ?? "",
      }
    case "rating":
      return {
        ...draft,
        min: String(question.min),
        max: String(question.max),
        min_label: question.min_label ?? "",
        max_label: question.max_label ?? "",
      }
    case "single_choice":
    case "multiple_choice":
      return {
        ...draft,
        options: question.options.map((option) => ({ uid: nextUid(), ...option })),
        shuffle: question.shuffle,
        max_selections:
          question.type === "multiple_choice" && question.max_selections !== null
            ? String(question.max_selections)
            : "",
      }
    case "text":
      return {
        ...draft,
        max_length: String(question.max_length),
        placeholder: question.placeholder ?? "",
      }
  }
}

function toTranslationDraft(
  translation: SurveyTranslation,
  questions: QuestionDraft[],
): TranslationDraft {
  const drafts: TranslationDraft["questions"] = {}
  for (const question of questions) {
    const source = translation.questions?.[question.key]
    if (!source) {
      continue
    }
    const { options, ...texts } = source
    drafts[question.uid] = {
      ...texts,
      options: Object.fromEntries(
        question.options.flatMap((option) => {
          const label = options?.[option.key]
          return label === undefined ? [] : [[option.uid, label]]
        }),
      ),
    }
  }
  return {
    title: translation.title ?? "",
    description: translation.description ?? "",
    questions: drafts,
  }
}

export function toFormState(survey: SurveyItem): SurveyFormState {
  const questions = survey.questions.map(toQuestionDraft)
  return {
    key: survey.key,
    title: survey.title,
    description: survey.description ?? "",
    questions,
    trigger_type: survey.trigger.type,
    trigger_event: survey.trigger.event ?? "",
    trigger_count: String(survey.trigger.count),
    trigger_properties: Object.entries(survey.trigger.properties ?? {}).map(([name, value]) => ({
      uid: nextUid(),
      name,
      type: typeof value as PropertyDraft["type"],
      value: String(value),
    })),
    delay_seconds: String(survey.trigger.delay_seconds),
    platforms: survey.platforms,
    min_comparable_version: survey.min_comparable_version ?? "",
    max_comparable_version: survey.max_comparable_version ?? "",
    locales: survey.locales,
    countries: survey.countries,
    sample_percent: String(survey.sample_percent),
    max_responses: survey.max_responses === null ? "" : String(survey.max_responses),
    starts_at: toDateTimeLocal(survey.starts_at),
    ends_at: toDateTimeLocal(survey.ends_at),
    translations: Object.fromEntries(
      survey.translations.map((item) => [item.locale, toTranslationDraft(item, questions)]),
    ),
  }
}

// ---- 表单 → 接口 ----

/** 题目草稿转接口形状，只带该题型的字段。 */
export function toQuestionPayload(draft: QuestionDraft): SurveyQuestion {
  const base = {
    key: draft.key.trim(),
    title: draft.title.trim(),
    description: draft.description.trim() || null,
    required: draft.required,
  }
  const options = draft.options.map((option) => ({
    key: option.key.trim(),
    label: option.label.trim(),
  }))

  switch (draft.type) {
    case "boolean":
      return {
        ...base,
        type: "boolean",
        true_label: draft.true_label.trim() || null,
        false_label: draft.false_label.trim() || null,
      }
    case "rating":
      return {
        ...base,
        type: "rating",
        min: Number(draft.min),
        max: Number(draft.max),
        min_label: draft.min_label.trim() || null,
        max_label: draft.max_label.trim() || null,
      }
    case "single_choice":
      return { ...base, type: "single_choice", options, shuffle: draft.shuffle }
    case "multiple_choice":
      return {
        ...base,
        type: "multiple_choice",
        options,
        shuffle: draft.shuffle,
        max_selections: draft.max_selections.trim() ? Number(draft.max_selections) : null,
      }
    case "text":
      return {
        ...base,
        type: "text",
        max_length: Number(draft.max_length),
        placeholder: draft.placeholder.trim() || null,
      }
  }
}

/** 译文草稿转接口形状，丢掉留空的字段；整个语言都没填时不产生条目。 */
export function toTranslationList(form: SurveyFormState): SurveyTranslation[] {
  return Object.entries(form.translations).flatMap(([locale, draft]) => {
    const questions: Record<string, SurveyQuestionTranslation> = {}

    for (const question of form.questions) {
      const source = draft.questions[question.uid]
      if (!source) {
        continue
      }
      const item: SurveyQuestionTranslation = {}
      for (const field of translatableFields(question.type)) {
        const value = source[field]?.trim()
        if (value) {
          item[field] = value
        }
      }
      if (isChoice(question.type)) {
        const options = question.options.flatMap((option) => {
          const label = source.options?.[option.uid]?.trim()
          return label ? [[option.key.trim(), label] as const] : []
        })
        if (options.length > 0) {
          item.options = Object.fromEntries(options)
        }
      }
      if (Object.keys(item).length > 0) {
        questions[question.key.trim()] = item
      }
    }

    const title = draft.title.trim() || null
    const description = draft.description.trim() || null
    const hasQuestions = Object.keys(questions).length > 0
    return title || description || hasQuestions
      ? [{ locale, title, description, questions: hasQuestions ? questions : null }]
      : []
  })
}

function toPropertyValue(draft: PropertyDraft): SurveyPropertyValue {
  switch (draft.type) {
    case "number":
      return Number(draft.value)
    case "boolean":
      return draft.value === "true"
    default:
      return draft.value
  }
}

/**
 * 表单转接口载荷。调用前先用 validateSurveyForm 校验。
 *
 * 触发类型用不到的字段归位：非 event 清空事件条件，manual 的延迟归零。
 */
export function toMutationInput(form: SurveyFormState): SurveyMutationInput {
  const isEvent = form.trigger_type === "event"
  const properties = Object.fromEntries(
    form.trigger_properties.map((item) => [item.name.trim(), toPropertyValue(item)]),
  )

  return {
    key: form.key.trim().toLowerCase(),
    title: form.title.trim(),
    description: form.description.trim() || null,
    questions: form.questions.map(toQuestionPayload),
    trigger: {
      type: form.trigger_type,
      event: isEvent ? form.trigger_event.trim().toLowerCase() : null,
      count: isEvent ? Number(form.trigger_count) : 1,
      properties: isEvent && form.trigger_properties.length > 0 ? properties : null,
      delay_seconds: form.trigger_type === "manual" ? 0 : Number(form.delay_seconds),
    },
    platforms: form.platforms,
    min_comparable_version: form.min_comparable_version.trim() || null,
    max_comparable_version: form.max_comparable_version.trim() || null,
    locales: form.locales,
    countries: form.countries,
    sample_percent: Number(form.sample_percent),
    max_responses: form.max_responses.trim() ? Number(form.max_responses) : null,
    starts_at: fromDateTimeLocal(form.starts_at),
    ends_at: fromDateTimeLocal(form.ends_at),
    translations: toTranslationList(form),
  }
}

/**
 * 编辑时的载荷。与打开时相比没变化的译文和起止时间不带，服务端保持原样
 * （时间控件只到分钟，原样回传会丢掉秒）；译文有变化时去掉已注销的语言，
 * 它们会被服务端拒绝。
 *
 * registeredLocales 为 null 表示语言清单没拉到，此时不做过滤。
 */
export function toUpdateInput(
  form: SurveyFormState,
  initial: SurveyFormState,
  registeredLocales: string[] | null,
): Partial<SurveyMutationInput> {
  const input: Partial<SurveyMutationInput> = toMutationInput(form)
  if (form.starts_at === initial.starts_at) {
    delete input.starts_at
  }
  if (form.ends_at === initial.ends_at) {
    delete input.ends_at
  }
  if (JSON.stringify(input.translations) === JSON.stringify(toTranslationList(initial))) {
    delete input.translations
  } else if (registeredLocales !== null) {
    input.translations = input.translations?.filter((item) =>
      registeredLocales.includes(item.locale),
    )
  }
  return input
}

// ---- 校验 ----

/** 是否为闭区间内的整数。空串不算。 */
function isIntegerIn(value: string, min: number, max: number): boolean {
  const parsed = Number(value)
  return value.trim() !== "" && Number.isInteger(parsed) && parsed >= min && parsed <= max
}

function findDuplicate(values: string[]): string | undefined {
  return values.find((value, index) => values.indexOf(value) !== index)
}

function validateQuestion(question: QuestionDraft, name: string): string | null {
  if (!question.title.trim()) {
    return `${name}还没有填题目。`
  }
  if (!ITEM_KEY_PATTERN.test(question.key.trim())) {
    return `${name}的 key 只能用小写字母、数字、- 和 _，以字母或数字开头，最长 32 个字符。`
  }

  if (question.type === "rating") {
    if (!["0", "1"].includes(question.min.trim())) {
      return `${name}的最低分只能是 0 或 1。`
    }
    if (!isIntegerIn(question.max, 2, 10)) {
      return `${name}的最高分需为 2-10 之间的整数。`
    }
  }

  if (question.type === "text" && !isIntegerIn(question.max_length, 1, 1000)) {
    return `${name}的字数上限需为 1-1000 之间的整数。`
  }

  if (isChoice(question.type)) {
    if (question.options.length < MIN_OPTIONS || question.options.length > MAX_OPTIONS) {
      return `${name}需要 ${MIN_OPTIONS}-${MAX_OPTIONS} 个选项。`
    }
    if (question.options.some((option) => !option.label.trim())) {
      return `${name}有选项没填文字。`
    }
    if (question.options.some((option) => !ITEM_KEY_PATTERN.test(option.key.trim()))) {
      return `${name}的选项 key 只能用小写字母、数字、- 和 _，以字母或数字开头，最长 32 个字符。`
    }
    const duplicate = findDuplicate(question.options.map((option) => option.key.trim()))
    if (duplicate) {
      return `${name}的选项 key「${duplicate}」重复了。`
    }
    if (
      question.type === "multiple_choice" &&
      question.max_selections.trim() &&
      !isIntegerIn(question.max_selections, 1, question.options.length)
    ) {
      return `${name}的最多可选数需为 1-${question.options.length} 之间的整数，或留空表示不限。`
    }
  }

  return null
}

function validateTrigger(form: SurveyFormState): string | null {
  if (form.trigger_type === "manual") {
    return null
  }
  if (!isIntegerIn(form.delay_seconds, 0, 600)) {
    return "弹出延迟需为 0-600 之间的整数秒。"
  }
  if (form.trigger_type !== "event") {
    return null
  }

  const event = form.trigger_event.trim().toLowerCase()
  if (!event) {
    return "请填写触发事件名。"
  }
  if (!EVENT_NAME_PATTERN.test(event)) {
    return "触发事件名只能用字母、数字和 _ . : -，最长 64 个字符。"
  }
  if (RESERVED_EVENT_NAMES.includes(event)) {
    return `${event} 是调查自身的事件，不能用来触发调查。`
  }
  if (!isIntegerIn(form.trigger_count, 1, 100)) {
    return "触发次数需为 1-100 之间的整数。"
  }
  if (form.trigger_properties.some((item) => !item.name.trim())) {
    return "有属性条件没填属性名。"
  }
  const duplicate = findDuplicate(form.trigger_properties.map((item) => item.name.trim()))
  if (duplicate) {
    return `属性条件「${duplicate}」重复了。`
  }
  const badNumber = form.trigger_properties.find(
    (item) =>
      item.type === "number" && (!item.value.trim() || !Number.isFinite(Number(item.value))),
  )
  return badNumber ? `属性条件「${badNumber.name.trim()}」的值不是数字。` : null
}

/** 校验整份表单，返回第一条错误，全部通过返回 null。 */
export function validateSurveyForm(form: SurveyFormState): string | null {
  if (!form.title.trim()) {
    return "请填写调查标题。"
  }
  if (!SURVEY_KEY_PATTERN.test(form.key.trim().toLowerCase())) {
    return "调查 key 只能用小写字母、数字、- 和 _，以字母或数字开头，最长 64 个字符。"
  }
  if (form.questions.length < 1 || form.questions.length > MAX_QUESTIONS) {
    return `题目需为 1-${MAX_QUESTIONS} 道。`
  }

  for (const [index, question] of form.questions.entries()) {
    const error = validateQuestion(question, `第 ${index + 1} 题`)
    if (error) {
      return error
    }
  }
  const duplicate = findDuplicate(form.questions.map((question) => question.key.trim()))
  if (duplicate) {
    return `题目 key「${duplicate}」重复了。`
  }

  const triggerError = validateTrigger(form)
  if (triggerError) {
    return triggerError
  }

  for (const [label, value] of [
    ["最低版本", form.min_comparable_version],
    ["最高版本", form.max_comparable_version],
  ] as const) {
    if (value.trim() && !isComparableVersion(value)) {
      return `${label}格式不合法：应为 1.2.3 / 1.2.3-alpha / 1.2.3-rc.2。`
    }
  }
  if (!isIntegerIn(form.sample_percent, 1, 100)) {
    return "抽样比例需为 1-100 之间的整数。"
  }
  if (form.max_responses.trim() && !isIntegerIn(form.max_responses, 1, 2_147_483_647)) {
    return "答卷上限需为正整数，或留空表示不限。"
  }

  const startsAt = fromDateTimeLocal(form.starts_at)
  const endsAt = fromDateTimeLocal(form.ends_at)
  return startsAt !== null && endsAt !== null && startsAt >= endsAt
    ? "开始时间必须早于结束时间。"
    : null
}
