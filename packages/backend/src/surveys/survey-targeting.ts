import { createHash } from "node:crypto"

import type { Platform } from "@prisma/client"

import type { SurveyOption, SurveyQuestion } from "./survey-questions"

/** 定向条件，字段名同 Survey 表；空数组与 null 表示不限。 */
export type SurveyTargeting = {
  platforms: Platform[]
  minComparableVersionSort: string | null
  maxComparableVersionSort: string | null
  locales: string[]
  countries: string[]
}

/** 调查此刻是否处于投放时间窗内。起点含，终点不含。 */
export function isWithinWindow(
  survey: { startsAt: number | null; endsAt: number | null },
  now: number,
): boolean {
  return (
    (survey.startsAt === null || survey.startsAt <= now) &&
    (survey.endsAt === null || now < survey.endsAt)
  )
}

/** 平台是否命中；有限定而平台未知时不命中。 */
export function matchesPlatform(
  survey: Pick<SurveyTargeting, "platforms">,
  platform: Platform | null,
): boolean {
  return survey.platforms.length === 0 || (platform !== null && survey.platforms.includes(platform))
}

type VersionRange = Pick<SurveyTargeting, "minComparableVersionSort" | "maxComparableVersionSort">

/** 是否限定了版本范围。 */
export function hasVersionRange(survey: VersionRange): boolean {
  return survey.minComparableVersionSort !== null || survey.maxComparableVersionSort !== null
}

/** 版本排序键是否落在范围内（两端均含）；有限定而版本未知时不命中。 */
export function matchesVersion(survey: VersionRange, sortKey: string | null): boolean {
  if (!hasVersionRange(survey)) {
    return true
  }
  const { minComparableVersionSort: min, maxComparableVersionSort: max } = survey
  return sortKey !== null && (min === null || min <= sortKey) && (max === null || sortKey <= max)
}

/** 语言主标签是否命中；有限定而语言未知或未注册时不命中。 */
export function matchesLocale(
  survey: Pick<SurveyTargeting, "locales">,
  locale: string | null,
): boolean {
  return survey.locales.length === 0 || (locale !== null && survey.locales.includes(locale))
}

/** 国家码是否命中；有限定而国家未知时不命中。 */
export function matchesCountry(
  survey: Pick<SurveyTargeting, "countries">,
  countryCode: string | null,
): boolean {
  return (
    survey.countries.length === 0 ||
    (countryCode !== null && survey.countries.includes(countryCode))
  )
}

/** 该使用者是否落在采样比例内。同一组 (调查, 标识) 的结果恒定。 */
export function isSampled(surveyId: string, distinctId: string, samplePercent: number): boolean {
  const bucket = createHash("sha256").update(`${surveyId}:${distinctId}`).digest().readUInt32BE(0)
  return bucket % 100 < samplePercent
}

/** 公开端的题目形态：选项已排好序，不含 shuffle。 */
export type PublicSurveyQuestion = Omit<SurveyQuestion, "shuffle">

/** 打乱开启了 shuffle 的选项并去掉该字段。同一使用者每次拿到的顺序相同。 */
export function toPublicQuestions(
  questions: SurveyQuestion[],
  surveyId: string,
  distinctId: string,
): PublicSurveyQuestion[] {
  return questions.map((question) => {
    if (!("shuffle" in question)) {
      return question
    }
    const { shuffle, ...rest } = question
    return shuffle
      ? {
          ...rest,
          options: shuffleOptions(question.options, `${surveyId}:${question.key}`, distinctId),
        }
      : rest
  })
}

function shuffleOptions(
  options: SurveyOption[],
  prefix: string,
  distinctId: string,
): SurveyOption[] {
  return options
    .map((option) => ({
      option,
      rank: createHash("sha256").update(`${prefix}:${option.key}:${distinctId}`).digest("hex"),
    }))
    .sort((left, right) => (left.rank < right.rank ? -1 : 1))
    .map(({ option }) => option)
}
