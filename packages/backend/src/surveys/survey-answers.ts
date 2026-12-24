import { BadRequestException } from "@nestjs/common"

import type { SurveyQuestion } from "./survey-questions"

export type SurveyAnswerValue = boolean | number | string | string[]

/** 以题目 key 为键的答案，没答的题不出现。 */
export type SurveyAnswers = Record<string, SurveyAnswerValue>

/**
 * 校验并归一化一份答卷。
 *
 * null、空文本与空多选视为没答；文本去首尾空白，多选去重并按选项定义顺序排列。
 * 未知题目、必答缺失、取值不合法或整份为空时抛 400。
 */
export function normalizeAnswers(
  questions: SurveyQuestion[],
  raw: Record<string, unknown>,
): SurveyAnswers {
  const submitted = new Map(Object.entries(raw))
  const known = new Set(questions.map((question) => question.key))
  for (const key of submitted.keys()) {
    if (!known.has(key)) {
      throw new BadRequestException(`answers 含有未知题目 "${key}"`)
    }
  }

  const answers = new Map<string, SurveyAnswerValue>()
  for (const question of questions) {
    const value = submitted.get(question.key)
    const answer = value === undefined || value === null ? null : normalizeAnswer(question, value)
    if (answer !== null) {
      answers.set(question.key, answer)
    } else if (question.required) {
      throw new BadRequestException(`answers.${question.key} 为必答题`)
    }
  }

  if (answers.size === 0) {
    throw new BadRequestException("answers 不能全部为空")
  }
  return Object.fromEntries(answers)
}

/** 返回 null 表示没答。 */
function normalizeAnswer(question: SurveyQuestion, value: unknown): SurveyAnswerValue | null {
  const path = `answers.${question.key}`

  switch (question.type) {
    case "boolean":
      if (typeof value !== "boolean") {
        throw new BadRequestException(`${path} 必须是布尔值`)
      }
      return value

    case "rating":
      if (
        !Number.isInteger(value) ||
        (value as number) < question.min ||
        (value as number) > question.max
      ) {
        throw new BadRequestException(
          `${path} 必须是 ${question.min} 到 ${question.max} 之间的整数`,
        )
      }
      return value as number

    case "single_choice":
      if (!question.options.some((option) => option.key === value)) {
        throw new BadRequestException(`${path} 不是有效选项`)
      }
      return value as string

    case "multiple_choice": {
      if (!Array.isArray(value)) {
        throw new BadRequestException(`${path} 必须是选项 key 数组`)
      }
      const selected = new Set<unknown>(value)
      const ordered = question.options
        .map((option) => option.key)
        .filter((key) => selected.has(key))
      if (ordered.length !== selected.size) {
        throw new BadRequestException(`${path} 含有无效选项`)
      }
      if (question.max_selections !== null && ordered.length > question.max_selections) {
        throw new BadRequestException(`${path} 最多选择 ${question.max_selections} 项`)
      }
      return ordered.length > 0 ? ordered : null
    }

    case "text": {
      if (typeof value !== "string") {
        throw new BadRequestException(`${path} 必须是文本`)
      }
      const text = toStorableText(value).trim()
      if (Array.from(text).length > question.max_length) {
        throw new BadRequestException(`${path} 不能超过 ${question.max_length} 个字符`)
      }
      return text || null
    }
  }
}

/** Postgres 的 jsonb 拒收 NUL 与不成对的代理项，前者去掉，后者换成替换符。 */
function toStorableText(value: string): string {
  return value.replaceAll("\0", "").replace(/\p{Surrogate}/gu, "\uFFFD")
}
