import { BadRequestException } from "@nestjs/common"

/** 一份调查的题目数上限。 */
export const MAX_SURVEY_QUESTIONS = 3
export const MIN_SURVEY_OPTIONS = 2
export const MAX_SURVEY_OPTIONS = 10
/** 文本题字数的上限与默认值。 */
export const MAX_SURVEY_TEXT_LENGTH = 1000
export const DEFAULT_SURVEY_TEXT_LENGTH = 500

const MAX_TITLE_LENGTH = 200
const MAX_DESCRIPTION_LENGTH = 500
const MAX_LABEL_LENGTH = 50
const MAX_OPTION_LABEL_LENGTH = 100
const MAX_PLACEHOLDER_LENGTH = 100

/** 题目 key 与选项 key 的格式。 */
const QUESTION_KEY_PATTERN = /^[a-z0-9][a-z0-9_-]{0,31}$/

export const SURVEY_QUESTION_TYPES = [
  "boolean",
  "rating",
  "single_choice",
  "multiple_choice",
  "text",
] as const

type QuestionBase = {
  key: string
  title: string
  description: string | null
  required: boolean
}

export type SurveyOption = { key: string; label: string }

export type BooleanQuestion = QuestionBase & {
  type: "boolean"
  true_label: string | null
  false_label: string | null
}

export type RatingQuestion = QuestionBase & {
  type: "rating"
  min: number
  max: number
  min_label: string | null
  max_label: string | null
}

export type SingleChoiceQuestion = QuestionBase & {
  type: "single_choice"
  options: SurveyOption[]
  shuffle: boolean
}

export type MultipleChoiceQuestion = QuestionBase & {
  type: "multiple_choice"
  options: SurveyOption[]
  shuffle: boolean
  max_selections: number | null
}

export type TextQuestion = QuestionBase & {
  type: "text"
  max_length: number
  placeholder: string | null
}

/** 存储与管理端输出共用的题目形态：只含该类型相关的字段，且字段总是齐全。 */
export type SurveyQuestion =
  | BooleanQuestion
  | RatingQuestion
  | SingleChoiceQuestion
  | MultipleChoiceQuestion
  | TextQuestion

/** 单题译文。没有出现的字段回落默认文案。 */
export type SurveyQuestionTranslation = {
  title?: string
  description?: string
  true_label?: string
  false_label?: string
  min_label?: string
  max_label?: string
  placeholder?: string
  options?: Record<string, string>
}

/** 以题目 key 为键的译文集合。 */
export type SurveyQuestionTranslations = Record<string, SurveyQuestionTranslation>

type JsonObject = Record<string, unknown>

const BASE_FIELDS = ["key", "type", "title", "description", "required"]
const TYPE_FIELDS: Record<SurveyQuestion["type"], string[]> = {
  boolean: ["true_label", "false_label"],
  rating: ["min", "max", "min_label", "max_label"],
  single_choice: ["options", "shuffle"],
  multiple_choice: ["options", "shuffle", "max_selections"],
  text: ["max_length", "placeholder"],
}

/** 各类型可翻译的单值文案字段及其长度上限；选项文案另行处理。 */
const TRANSLATABLE_FIELDS: Record<SurveyQuestion["type"], Record<string, number>> = {
  boolean: { true_label: MAX_LABEL_LENGTH, false_label: MAX_LABEL_LENGTH },
  rating: { min_label: MAX_LABEL_LENGTH, max_label: MAX_LABEL_LENGTH },
  single_choice: {},
  multiple_choice: {},
  text: { placeholder: MAX_PLACEHOLDER_LENGTH },
}

/**
 * 校验并补全提交的题目。
 *
 * @returns 可直接存储的题目数组；任何一处不合法都抛 400 并指明位置。
 */
export function normalizeQuestions(raw: unknown): SurveyQuestion[] {
  if (!Array.isArray(raw) || raw.length < 1 || raw.length > MAX_SURVEY_QUESTIONS) {
    throw new BadRequestException(`questions 必须包含 1 到 ${MAX_SURVEY_QUESTIONS} 道题`)
  }

  const questions = raw.map((item, index) => normalizeQuestion(item, `questions[${index}]`))
  assertUniqueKeys(questions, "questions")
  return questions
}

function normalizeQuestion(raw: unknown, path: string): SurveyQuestion {
  const source = asObject(raw, path)
  const type = source.type as SurveyQuestion["type"]
  if (!SURVEY_QUESTION_TYPES.includes(type)) {
    throw new BadRequestException(`${path}.type 必须是 ${SURVEY_QUESTION_TYPES.join(" / ")} 之一`)
  }
  assertKnownFields(source, [...BASE_FIELDS, ...TYPE_FIELDS[type]], path)

  const base = {
    key: readKey(source.key, `${path}.key`),
    title: readRequiredText(source.title, MAX_TITLE_LENGTH, `${path}.title`),
    description: readText(source.description, MAX_DESCRIPTION_LENGTH, `${path}.description`),
    required: readBoolean(source.required, type !== "text", `${path}.required`),
  }

  switch (type) {
    case "boolean":
      return {
        ...base,
        type,
        true_label: readText(source.true_label, MAX_LABEL_LENGTH, `${path}.true_label`),
        false_label: readText(source.false_label, MAX_LABEL_LENGTH, `${path}.false_label`),
      }
    case "rating":
      return {
        ...base,
        type,
        min: readInteger(source.min, 0, 1, 1, `${path}.min`),
        max: readInteger(source.max, 2, 10, 5, `${path}.max`),
        min_label: readText(source.min_label, MAX_LABEL_LENGTH, `${path}.min_label`),
        max_label: readText(source.max_label, MAX_LABEL_LENGTH, `${path}.max_label`),
      }
    case "single_choice":
      return { ...base, type, ...readChoices(source, path) }
    case "multiple_choice": {
      const choices = readChoices(source, path)
      return {
        ...base,
        type,
        ...choices,
        max_selections: isEmpty(source.max_selections)
          ? null
          : readInteger(
              source.max_selections,
              1,
              choices.options.length,
              1,
              `${path}.max_selections`,
            ),
      }
    }
    case "text":
      return {
        ...base,
        type,
        max_length: readInteger(
          source.max_length,
          1,
          MAX_SURVEY_TEXT_LENGTH,
          DEFAULT_SURVEY_TEXT_LENGTH,
          `${path}.max_length`,
        ),
        placeholder: readText(source.placeholder, MAX_PLACEHOLDER_LENGTH, `${path}.placeholder`),
      }
  }
}

function readChoices(source: JsonObject, path: string) {
  const raw = source.options
  if (!Array.isArray(raw) || raw.length < MIN_SURVEY_OPTIONS || raw.length > MAX_SURVEY_OPTIONS) {
    throw new BadRequestException(
      `${path}.options 必须包含 ${MIN_SURVEY_OPTIONS} 到 ${MAX_SURVEY_OPTIONS} 个选项`,
    )
  }

  const options = raw.map((item, index): SurveyOption => {
    const optionPath = `${path}.options[${index}]`
    const option = asObject(item, optionPath)
    assertKnownFields(option, ["key", "label"], optionPath)
    return {
      key: readKey(option.key, `${optionPath}.key`),
      label: readRequiredText(option.label, MAX_OPTION_LABEL_LENGTH, `${optionPath}.label`),
    }
  })
  assertUniqueKeys(options, `${path}.options`)

  return { options, shuffle: readBoolean(source.shuffle, false, `${path}.shuffle`) }
}

/** 两组题目除文案以外是否完全一致。发布后的调查只允许这种改动。 */
export function hasSameStructure(left: SurveyQuestion[], right: SurveyQuestion[]): boolean {
  return JSON.stringify(left.map(structureOf)) === JSON.stringify(right.map(structureOf))
}

function structureOf(question: SurveyQuestion): unknown[] {
  const base = [question.key, question.type, question.required]
  switch (question.type) {
    case "boolean":
      return base
    case "rating":
      return [...base, question.min, question.max]
    case "single_choice":
      return [...base, question.shuffle, question.options.map((option) => option.key)]
    case "multiple_choice":
      return [
        ...base,
        question.shuffle,
        question.max_selections,
        question.options.map((option) => option.key),
      ]
    case "text":
      return [...base, question.max_length]
  }
}

/**
 * 校验某个语言的题目译文。空串与 null 视为没填。
 *
 * @returns 归一化后的译文；一项有效文案都没有时返回 null。未知的题目、选项或字段抛 400。
 */
export function normalizeQuestionTranslations(
  raw: unknown,
  questions: SurveyQuestion[],
  path = "translations.questions",
): SurveyQuestionTranslations | null {
  if (isEmpty(raw)) {
    return null
  }

  const byKey = new Map(questions.map((question) => [question.key, question]))
  const result = new Map<string, SurveyQuestionTranslation>()

  for (const [key, value] of Object.entries(asObject(raw, path))) {
    const question = byKey.get(key)
    if (!question) {
      throw new BadRequestException(`${path} 含有未知题目 "${key}"`)
    }
    const translation = normalizeQuestionTranslation(value, question, `${path}.${key}`)
    if (Object.keys(translation).length > 0) {
      result.set(key, translation)
    }
  }

  return result.size > 0 ? Object.fromEntries(result) : null
}

function translatableFields(question: SurveyQuestion): Record<string, number> {
  return {
    title: MAX_TITLE_LENGTH,
    description: MAX_DESCRIPTION_LENGTH,
    ...TRANSLATABLE_FIELDS[question.type],
  }
}

function normalizeQuestionTranslation(
  raw: unknown,
  question: SurveyQuestion,
  path: string,
): SurveyQuestionTranslation {
  const source = asObject(raw, path)
  const fields = translatableFields(question)
  const hasOptions = "options" in question
  assertKnownFields(source, [...Object.keys(fields), ...(hasOptions ? ["options"] : [])], path)

  const translation: JsonObject = {}
  for (const [field, maxLength] of Object.entries(fields)) {
    const text = readText(source[field], maxLength, `${path}.${field}`)
    if (text) {
      translation[field] = text
    }
  }

  if (hasOptions && !isEmpty(source.options)) {
    const known = new Set(question.options.map((option) => option.key))
    const labels = new Map<string, string>()
    for (const [key, value] of Object.entries(asObject(source.options, `${path}.options`))) {
      if (!known.has(key)) {
        throw new BadRequestException(`${path}.options 含有未知选项 "${key}"`)
      }
      const label = readText(value, MAX_OPTION_LABEL_LENGTH, `${path}.options.${key}`)
      if (label) {
        labels.set(key, label)
      }
    }
    if (labels.size > 0) {
      translation.options = Object.fromEntries(labels)
    }
  }

  return translation as SurveyQuestionTranslation
}

/** 题目改动后，去掉已有译文里对不上新题目的部分；一项不剩时返回 null。 */
export function pruneQuestionTranslations(
  translations: SurveyQuestionTranslations | null,
  questions: SurveyQuestion[],
): SurveyQuestionTranslations | null {
  const result = new Map<string, SurveyQuestionTranslation>()

  for (const question of questions) {
    const source = own(translations, question.key)
    if (!source) {
      continue
    }

    const fields = Object.keys(translatableFields(question))
    const kept: JsonObject = Object.fromEntries(
      Object.entries(source).filter(([field]) => fields.includes(field)),
    )
    if ("options" in question && source.options) {
      const known = new Set(question.options.map((option) => option.key))
      const labels = Object.entries(source.options).filter(([key]) => known.has(key))
      if (labels.length > 0) {
        kept.options = Object.fromEntries(labels)
      }
    }
    if (Object.keys(kept).length > 0) {
      result.set(question.key, kept as SurveyQuestionTranslation)
    }
  }

  return result.size > 0 ? Object.fromEntries(result) : null
}

/** 把译文逐字段覆盖到题目上，缺的沿用默认文案。不修改入参。 */
export function localizeQuestions(
  questions: SurveyQuestion[],
  translations: SurveyQuestionTranslations | null,
): SurveyQuestion[] {
  return questions.map((question) => {
    const translation = own(translations, question.key)
    if (!translation) {
      return question
    }
    const { options: labels, ...texts } = translation
    if (!("options" in question)) {
      return { ...question, ...texts } as SurveyQuestion
    }
    return {
      ...question,
      ...texts,
      options: question.options.map((option) => ({
        key: option.key,
        label: own(labels, option.key) ?? option.label,
      })),
    } as SurveyQuestion
  })
}

/** 只取对象自身的键：题目 key 可以叫 constructor，不能取到原型成员。 */
function own<T>(source: Record<string, T> | null | undefined, key: string): T | undefined {
  return source && Object.hasOwn(source, key) ? source[key] : undefined
}

function isEmpty(value: unknown): value is null | undefined {
  return value === undefined || value === null
}

function asObject(value: unknown, path: string): JsonObject {
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    throw new BadRequestException(`${path} 必须是对象`)
  }
  return value as JsonObject
}

function assertKnownFields(source: JsonObject, allowed: string[], path: string): void {
  const unknown = Object.keys(source).find((field) => !allowed.includes(field))
  if (unknown !== undefined) {
    throw new BadRequestException(`${path} 不支持字段 "${unknown}"`)
  }
}

function assertUniqueKeys(items: Array<{ key: string }>, path: string): void {
  const seen = new Set<string>()
  for (const { key } of items) {
    if (seen.has(key)) {
      throw new BadRequestException(`${path} 的 key "${key}" 重复`)
    }
    seen.add(key)
  }
}

function readKey(value: unknown, path: string): string {
  // 请求体转换会丢弃名为 constructor 的字段，用它作 key 的题目收不到答案。
  if (value === "constructor") {
    throw new BadRequestException(`${path} 不能是 constructor`)
  }
  if (typeof value !== "string" || !QUESTION_KEY_PATTERN.test(value)) {
    throw new BadRequestException(
      `${path} 必须以小写字母或数字开头，只含小写字母、数字、下划线、连字符，最长 32 字符`,
    )
  }
  return value
}

function readText(value: unknown, maxLength: number, path: string): string | null {
  if (isEmpty(value)) {
    return null
  }
  if (typeof value !== "string" || value.includes("\0")) {
    throw new BadRequestException(`${path} 必须是文本`)
  }
  const text = value.trim()
  if (text.length > maxLength) {
    throw new BadRequestException(`${path} 不能超过 ${maxLength} 个字符`)
  }
  return text || null
}

function readRequiredText(value: unknown, maxLength: number, path: string): string {
  const text = readText(value, maxLength, path)
  if (!text) {
    throw new BadRequestException(`${path} 不能为空`)
  }
  return text
}

function readBoolean(value: unknown, fallback: boolean, path: string): boolean {
  if (isEmpty(value)) {
    return fallback
  }
  if (typeof value !== "boolean") {
    throw new BadRequestException(`${path} 必须是布尔值`)
  }
  return value
}

function readInteger(
  value: unknown,
  min: number,
  max: number,
  fallback: number,
  path: string,
): number {
  if (isEmpty(value)) {
    return fallback
  }
  if (!Number.isInteger(value) || (value as number) < min || (value as number) > max) {
    throw new BadRequestException(`${path} 必须是 ${min} 到 ${max} 之间的整数`)
  }
  return value as number
}
