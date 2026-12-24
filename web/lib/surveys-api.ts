import { buildListQuery, requestJson } from "@/lib/api-client"
import type { Platform } from "@/lib/platform"

export const SURVEY_STATUSES = ["draft", "active", "paused", "ended"] as const
export type SurveyStatus = (typeof SURVEY_STATUSES)[number]

export const SURVEY_STATUS_LABELS: Record<SurveyStatus, string> = {
  draft: "草稿",
  active: "进行中",
  paused: "已暂停",
  ended: "已结束",
}

export const SURVEY_TRIGGER_TYPES = ["startup", "event", "manual"] as const
export type SurveyTriggerType = (typeof SURVEY_TRIGGER_TYPES)[number]

export const SURVEY_TRIGGER_LABELS: Record<SurveyTriggerType, string> = {
  startup: "启动时",
  event: "事件发生时",
  manual: "主动入口",
}

export const SURVEY_QUESTION_TYPES = [
  "rating",
  "single_choice",
  "multiple_choice",
  "boolean",
  "text",
] as const
export type SurveyQuestionType = (typeof SURVEY_QUESTION_TYPES)[number]

export const SURVEY_QUESTION_TYPE_LABELS: Record<SurveyQuestionType, string> = {
  rating: "评分",
  single_choice: "单选",
  multiple_choice: "多选",
  boolean: "是 / 否",
  text: "文本",
}

export type SurveyOption = { key: string; label: string }

type SurveyQuestionBase = {
  /** 调查内唯一，答案与译文都以它为键。 */
  key: string
  title: string
  description: string | null
  required: boolean
}

export type SurveyBooleanQuestion = SurveyQuestionBase & {
  type: "boolean"
  true_label: string | null
  false_label: string | null
}

export type SurveyRatingQuestion = SurveyQuestionBase & {
  type: "rating"
  min: number
  max: number
  min_label: string | null
  max_label: string | null
}

export type SurveySingleChoiceQuestion = SurveyQuestionBase & {
  type: "single_choice"
  options: SurveyOption[]
  shuffle: boolean
}

export type SurveyMultipleChoiceQuestion = SurveyQuestionBase & {
  type: "multiple_choice"
  options: SurveyOption[]
  shuffle: boolean
  /** null 表示不限。 */
  max_selections: number | null
}

export type SurveyTextQuestion = SurveyQuestionBase & {
  type: "text"
  max_length: number
  placeholder: string | null
}

export type SurveyQuestion =
  | SurveyBooleanQuestion
  | SurveyRatingQuestion
  | SurveySingleChoiceQuestion
  | SurveyMultipleChoiceQuestion
  | SurveyTextQuestion

export type SurveyPropertyValue = string | number | boolean

export type SurveyTrigger = {
  type: SurveyTriggerType
  /** 仅 event 有值。 */
  event: string | null
  /** 第几次命中起弹出，1 到 100。 */
  count: number
  /** 全部满足才算命中，最多 5 个键。 */
  properties: Record<string, SurveyPropertyValue> | null
  delay_seconds: number
}

/** 单题译文，缺的字段回落默认内容。 */
export type SurveyQuestionTranslation = {
  title?: string
  description?: string
  true_label?: string
  false_label?: string
  min_label?: string
  max_label?: string
  placeholder?: string
  /** 选项 key 到译文。 */
  options?: Record<string, string>
}

export type SurveyTranslation = {
  locale: string
  title: string | null
  description: string | null
  /** 题目 key 到译文。 */
  questions: Record<string, SurveyQuestionTranslation> | null
}

export type SurveyItem = {
  id: string
  key: string
  title: string
  description: string | null
  status: SurveyStatus
  questions: SurveyQuestion[]
  trigger: SurveyTrigger
  platforms: Platform[]
  min_comparable_version: string | null
  max_comparable_version: string | null
  locales: string[]
  countries: string[]
  sample_percent: number
  max_responses: number | null
  starts_at: number | null
  ends_at: number | null
  response_count: number
  /** 首次发布后为 true，此后题目只能改文案。 */
  questions_locked: boolean
  translations: SurveyTranslation[]
  published_at: number | null
  created_at: number
  updated_at: number
}

export type ListSurveysResponse = {
  total: number
  data: SurveyItem[]
}

export type ListSurveysParams = {
  limit: number
  offset: number
  status?: SurveyStatus
  /** 匹配标题与 key。 */
  search?: string
}

/** 可空字段传 null 表示清空；trigger 与 translations 传了就整体替换。 */
export type SurveyMutationInput = {
  key: string
  title: string
  description: string | null
  status?: SurveyStatus
  questions: SurveyQuestion[]
  trigger: SurveyTrigger
  platforms: Platform[]
  min_comparable_version: string | null
  max_comparable_version: string | null
  locales: string[]
  countries: string[]
  sample_percent: number
  max_responses: number | null
  starts_at: number | null
  ends_at: number | null
  translations?: SurveyTranslation[]
}

/** 结果统计与答卷列表共用的筛选条件，时间为 Unix 秒。 */
export type SurveyResultFilters = {
  platform?: string
  app_version?: string
  country_code?: string
  start_time?: number
  end_time?: number
}

export type SurveyDistributionItem = {
  value: string | number | boolean
  label: string | null
  count: number
}

export type SurveyQuestionResult = {
  key: string
  type: SurveyQuestionType
  title: string
  /** 回答了这一题的份数。 */
  answered: number
  /** 仅评分题。 */
  average: number | null
  /** 仅 0 到 10 的评分题，取值 -100 到 100。 */
  nps: number | null
  /** 文本题为空数组。 */
  distribution: SurveyDistributionItem[]
}

export type SurveyResults = {
  survey_id: string
  total_responses: number
  shown: number
  dismissed: number
  questions: SurveyQuestionResult[]
  /** 供筛选下拉用，不受当前筛选影响。 */
  dimensions: {
    platforms: Array<{ value: string; count: number }>
    app_versions: Array<{ value: string; count: number }>
    countries: Array<{ value: string; label: string | null; count: number }>
  }
}

export type SurveyAnswerValue = boolean | number | string | string[]

export type SurveyResponseItem = {
  id: string
  distinct_id: string
  answers: Record<string, SurveyAnswerValue>
  locale: string | null
  app_version: string | null
  platform: string | null
  platform_version: string | null
  country_code: string | null
  country_name: string | null
  region_name: string | null
  created_at: number
}

export type ListSurveyResponsesResponse = {
  total: number
  data: SurveyResponseItem[]
}

function surveyPath(projectKey: string, id?: string, action?: string): string {
  return [`/admin/projects/${projectKey}/surveys`, id, action].filter(Boolean).join("/")
}

/** 拼接查询串；没有参数时不带问号。 */
function withQuery(path: string, query: string): string {
  return query ? `${path}?${query}` : path
}

export async function listSurveys(
  token: string,
  projectKey: string,
  params: ListSurveysParams,
  signal?: AbortSignal,
): Promise<ListSurveysResponse> {
  return requestJson<ListSurveysResponse>(
    withQuery(surveyPath(projectKey), buildListQuery({ ...params })),
    { token, signal },
  )
}

export async function createSurvey(
  token: string,
  projectKey: string,
  input: SurveyMutationInput,
): Promise<SurveyItem> {
  return requestJson<SurveyItem>(surveyPath(projectKey), { method: "POST", token, body: input })
}

/** 部分更新，没传的字段保持原样。 */
export async function updateSurvey(
  token: string,
  projectKey: string,
  id: string,
  input: Partial<SurveyMutationInput>,
): Promise<SurveyItem> {
  return requestJson<SurveyItem>(surveyPath(projectKey, id), {
    method: "PATCH",
    token,
    body: input,
  })
}

/** 连同全部答卷一起删除。 */
export async function deleteSurvey(
  token: string,
  projectKey: string,
  id: string,
): Promise<{ success: true }> {
  return requestJson<{ success: true }>(surveyPath(projectKey, id), { method: "DELETE", token })
}

/** 复制成新草稿，返回新调查。 */
export async function duplicateSurvey(
  token: string,
  projectKey: string,
  id: string,
): Promise<SurveyItem> {
  return requestJson<SurveyItem>(surveyPath(projectKey, id, "duplicate"), {
    method: "POST",
    token,
  })
}

export async function getSurveyResults(
  token: string,
  projectKey: string,
  id: string,
  filters: SurveyResultFilters = {},
  signal?: AbortSignal,
): Promise<SurveyResults> {
  return requestJson<SurveyResults>(
    withQuery(surveyPath(projectKey, id, "results"), buildListQuery({ ...filters })),
    { token, signal },
  )
}

/** 答卷明细，按提交时间倒序。 */
export async function listSurveyResponses(
  token: string,
  projectKey: string,
  id: string,
  params: SurveyResultFilters & { limit: number; offset: number },
  signal?: AbortSignal,
): Promise<ListSurveyResponsesResponse> {
  return requestJson<ListSurveyResponsesResponse>(
    withQuery(surveyPath(projectKey, id, "responses"), buildListQuery({ ...params })),
    { token, signal },
  )
}
