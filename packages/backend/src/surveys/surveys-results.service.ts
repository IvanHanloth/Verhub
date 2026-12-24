import { BadRequestException, Injectable, NotFoundException } from "@nestjs/common"
import { Prisma } from "@prisma/client"

import { fromPlatform, toPlatform, type PlatformValue } from "../common/platform"
import { PrismaService } from "../database/prisma.service"
import { ProjectResolverService } from "../database/project-resolver.service"
import type { QuerySurveyResponsesDto, SurveyResponseFilterDto } from "./dto/query-surveys.dto"
import type { SurveyAnswers } from "./survey-answers"
import type { SurveyQuestion } from "./survey-questions"

export type SurveyDistributionItem = {
  value: boolean | number | string
  label: string
  count: number
}

export type SurveyQuestionResult = {
  key: string
  type: SurveyQuestion["type"]
  title: string
  /** 回答了本题的答卷数。 */
  answered: number
  /** 平均分，保留两位小数；仅评分题且有人回答时非空。 */
  average: number | null
  /** 净推荐值（-100..100，保留一位小数）；仅 0 到 10 分的评分题且有人回答时非空。 */
  nps: number | null
  /** 按定义顺序列出全部取值，没人选的计 0；文本题为空数组。 */
  distribution: SurveyDistributionItem[]
}

export type SurveyResults = {
  survey_id: string
  total_responses: number
  shown: number
  dismissed: number
  questions: SurveyQuestionResult[]
  dimensions: {
    platforms: Array<{ value: PlatformValue; count: number }>
    app_versions: Array<{ value: string; count: number }>
    countries: Array<{ value: string; label: string; count: number }>
  }
}

export type SurveyResponseItem = {
  id: string
  distinct_id: string
  answers: SurveyAnswers
  locale: string | null
  app_version: string | null
  platform: PlatformValue | null
  platform_version: string | null
  country_code: string | null
  country_name: string | null
  region_name: string | null
  created_at: number
}

/** 应用版本下拉最多列出的个数，按答卷数取前若干。 */
const MAX_APP_VERSION_OPTIONS = 100

/** 调查结果的统计与答卷明细。 */
@Injectable()
export class SurveysResultsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly projectResolver: ProjectResolverService,
  ) {}

  /**
   * 汇总一份调查的结果。
   *
   * 展示与关闭数取自事件明细，按匿名标识去重，因此受事件保留期影响。
   * dimensions 不受筛选影响，供后台填充筛选下拉。
   */
  async getResults(
    projectKey: string,
    id: string,
    filter: SurveyResponseFilterDto,
  ): Promise<SurveyResults> {
    assertTimeRange(filter)
    const survey = await this.findSurvey(projectKey, id)
    const condition = Prisma.join(
      [Prisma.sql`"surveyId" = ${id}`, ...filterConditions(filter, Prisma.sql`"createdAt"`)],
      " AND ",
    )

    const [total, reach, questions, dimensions] = await Promise.all([
      this.prisma.surveyResponse.count({ where: toWhere(id, filter) }),
      this.countReach(survey.projectKey, id, filter),
      Promise.all(
        (survey.questions as SurveyQuestion[]).map((question) =>
          this.summarize(question, condition),
        ),
      ),
      this.listDimensions(id),
    ])

    return { survey_id: id, total_responses: total, ...reach, questions, dimensions }
  }

  /** 分页列出答卷，按提交时间倒序。 */
  async findResponses(
    projectKey: string,
    id: string,
    query: QuerySurveyResponsesDto,
  ): Promise<{ total: number; data: SurveyResponseItem[] }> {
    assertTimeRange(query)
    await this.findSurvey(projectKey, id)
    const where = toWhere(id, query)

    const [total, rows] = await this.prisma.$transaction([
      this.prisma.surveyResponse.count({ where }),
      this.prisma.surveyResponse.findMany({
        where,
        take: query.limit,
        skip: query.offset,
        orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      }),
    ])

    return {
      total,
      data: rows.map((row) => ({
        id: row.id,
        distinct_id: row.distinctId,
        answers: row.answers as SurveyAnswers,
        locale: row.locale,
        app_version: row.appVersion,
        platform: fromPlatform(row.platform),
        platform_version: row.platformVersion,
        country_code: row.countryCode,
        country_name: row.countryName,
        region_name: row.regionName,
        created_at: row.createdAt,
      })),
    }
  }

  private async findSurvey(projectKey: string, id: string) {
    const key = await this.projectResolver.resolveCanonicalKeyOrThrow(projectKey)
    const survey = await this.prisma.survey.findFirst({
      where: { id, projectKey: key },
      select: { projectKey: true, questions: true },
    })
    if (!survey) {
      throw new NotFoundException("Survey not found")
    }
    return survey
  }

  /** 看到与关闭过这份调查的人数。 */
  private async countReach(
    projectKey: string,
    id: string,
    filter: SurveyResponseFilterDto,
  ): Promise<{ shown: number; dismissed: number }> {
    const condition = Prisma.join(
      [
        Prisma.sql`"projectKey" = ${projectKey}`,
        Prisma.sql`"eventName" IN ('survey_shown', 'survey_dismissed')`,
        Prisma.sql`"properties" @> ${JSON.stringify({ survey_id: id })}::jsonb`,
        ...filterConditions(filter, Prisma.sql`"occurredAt"`),
      ],
      " AND ",
    )
    const rows = await this.prisma.$queryRaw<Array<{ name: string; people: bigint }>>`
      SELECT "eventName" AS name, COUNT(DISTINCT "distinctId") AS people
      FROM "EventRecord"
      WHERE ${condition}
      GROUP BY "eventName"
    `

    const people = new Map(rows.map((row) => [row.name, Number(row.people)]))
    return {
      shown: people.get("survey_shown") ?? 0,
      dismissed: people.get("survey_dismissed") ?? 0,
    }
  }

  private async summarize(
    question: SurveyQuestion,
    condition: Prisma.Sql,
  ): Promise<SurveyQuestionResult> {
    const base = {
      key: question.key,
      type: question.type,
      title: question.title,
      average: null,
      nps: null,
    }

    if (question.type === "text") {
      return {
        ...base,
        answered: await this.countAnswered(question.key, condition),
        distribution: [],
      }
    }

    if (question.type === "multiple_choice") {
      const [answered, counts] = await Promise.all([
        this.countAnswered(question.key, condition),
        this.countSelections(question.key, condition),
      ])
      return { ...base, answered, distribution: toDistribution(question, counts) }
    }

    const counts = await this.countValues(question.key, condition)
    const distribution = toDistribution(question, counts)
    const answered = distribution.reduce((sum, item) => sum + item.count, 0)
    return question.type === "rating"
      ? { ...base, answered, distribution, ...scoreRating(question, distribution, answered) }
      : { ...base, answered, distribution }
  }

  private async countAnswered(key: string, condition: Prisma.Sql): Promise<number> {
    const [row] = await this.prisma.$queryRaw<Array<{ count: bigint }>>`
      SELECT COUNT(*) AS count
      FROM "SurveyResponse"
      WHERE ${condition} AND ("answers" -> ${key}::text) IS NOT NULL
    `
    return Number(row?.count ?? 0)
  }

  /** 单值题按答案分组计数。 */
  private async countValues(key: string, condition: Prisma.Sql): Promise<Map<string, number>> {
    return toCounts(
      await this.prisma.$queryRaw<ValueCount[]>`
        SELECT "answers" ->> ${key}::text AS value, COUNT(*) AS count
        FROM "SurveyResponse"
        WHERE ${condition} AND ("answers" -> ${key}::text) IS NOT NULL
        GROUP BY 1
      `,
    )
  }

  /** 多选题展开后按选项计数。 */
  private async countSelections(key: string, condition: Prisma.Sql): Promise<Map<string, number>> {
    return toCounts(
      await this.prisma.$queryRaw<ValueCount[]>`
        SELECT selected.value AS value, COUNT(*) AS count
        FROM (
          SELECT "answers" -> ${key}::text AS picked
          FROM "SurveyResponse"
          WHERE ${condition}
        ) AS answered
        CROSS JOIN LATERAL jsonb_array_elements_text(
          CASE WHEN jsonb_typeof(answered.picked) = 'array' THEN answered.picked ELSE '[]'::jsonb END
        ) AS selected(value)
        GROUP BY 1
      `,
    )
  }

  private async listDimensions(surveyId: string): Promise<SurveyResults["dimensions"]> {
    const [platforms, versions, countries] = await Promise.all([
      this.prisma.surveyResponse.groupBy({
        by: ["platform"],
        where: { surveyId, platform: { not: null } },
        _count: { _all: true },
      }),
      this.prisma.surveyResponse.groupBy({
        by: ["appVersion"],
        where: { surveyId, appVersion: { not: null } },
        _count: { _all: true },
        orderBy: { _count: { appVersion: "desc" } },
        take: MAX_APP_VERSION_OPTIONS,
      }),
      this.prisma.surveyResponse.groupBy({
        by: ["countryCode"],
        where: { surveyId, countryCode: { not: null } },
        _count: { _all: true },
        _max: { countryName: true },
      }),
    ])

    return {
      platforms: byCount(
        platforms.map((row) => ({ value: fromPlatform(row.platform)!, count: row._count._all })),
      ),
      app_versions: byCount(
        versions.map((row) => ({ value: row.appVersion!, count: row._count._all })),
      ),
      countries: byCount(
        countries.map((row) => ({
          value: row.countryCode!,
          label: row._max.countryName ?? row.countryCode!,
          count: row._count._all,
        })),
      ),
    }
  }
}

type ValueCount = { value: string; count: bigint }

function toCounts(rows: ValueCount[]): Map<string, number> {
  return new Map(rows.map((row) => [row.value, Number(row.count)]))
}

/** 计数从多到少，同数按值排，保证输出稳定。 */
function byCount<T extends { value: string; count: number }>(items: T[]): T[] {
  return items.sort(
    (left, right) => right.count - left.count || left.value.localeCompare(right.value),
  )
}

/** 按题目定义列出全部取值并补零。 */
function toDistribution(
  question: Exclude<SurveyQuestion, { type: "text" }>,
  counts: Map<string, number>,
): SurveyDistributionItem[] {
  return listValues(question).map((item) => ({
    ...item,
    count: counts.get(String(item.value)) ?? 0,
  }))
}

function listValues(
  question: Exclude<SurveyQuestion, { type: "text" }>,
): Array<{ value: boolean | number | string; label: string }> {
  switch (question.type) {
    case "boolean":
      return [
        { value: true, label: question.true_label ?? "是" },
        { value: false, label: question.false_label ?? "否" },
      ]
    case "rating":
      return Array.from({ length: question.max - question.min + 1 }, (_unused, index) => ({
        value: question.min + index,
        label: String(question.min + index),
      }))
    case "single_choice":
    case "multiple_choice":
      return question.options.map((option) => ({ value: option.key, label: option.label }))
  }
}

/** 平均分与 NPS。NPS = 9 分及以上占比减去 6 分及以下占比。 */
function scoreRating(
  question: { min: number; max: number },
  distribution: SurveyDistributionItem[],
  answered: number,
): { average: number | null; nps: number | null } {
  if (answered === 0) {
    return { average: null, nps: null }
  }

  let sum = 0
  let balance = 0
  for (const item of distribution) {
    const score = Number(item.value)
    sum += score * item.count
    balance += score >= 9 ? item.count : score <= 6 ? -item.count : 0
  }
  const isNps = question.min === 0 && question.max === 10

  return {
    average: round(sum / answered, 2),
    nps: isNps ? round((balance / answered) * 100, 1) : null,
  }
}

function round(value: number, digits: number): number {
  const factor = 10 ** digits
  return Math.round(value * factor) / factor
}

function assertTimeRange(filter: SurveyResponseFilterDto): void {
  if (
    filter.start_time !== undefined &&
    filter.end_time !== undefined &&
    filter.start_time > filter.end_time
  ) {
    throw new BadRequestException("start_time must not be greater than end_time")
  }
}

function toWhere(
  surveyId: string,
  filter: SurveyResponseFilterDto,
): Prisma.SurveyResponseWhereInput {
  return {
    surveyId,
    platform: toPlatform(filter.platform),
    appVersion: filter.app_version,
    countryCode: filter.country_code,
    createdAt: { gte: filter.start_time, lte: filter.end_time },
  }
}

/** 与 toWhere 等价的 SQL 条件，答卷表与事件明细表的同名列通用，只有时间列不同。 */
function filterConditions(filter: SurveyResponseFilterDto, time: Prisma.Sql): Prisma.Sql[] {
  const conditions: Prisma.Sql[] = []
  const platform = toPlatform(filter.platform)
  if (platform) {
    conditions.push(Prisma.sql`"platform" = ${platform}::"Platform"`)
  }
  if (filter.app_version !== undefined) {
    conditions.push(Prisma.sql`"appVersion" = ${filter.app_version}`)
  }
  if (filter.country_code !== undefined) {
    conditions.push(Prisma.sql`"countryCode" = ${filter.country_code}`)
  }
  if (filter.start_time !== undefined) {
    conditions.push(Prisma.sql`${time} >= ${filter.start_time}`)
  }
  if (filter.end_time !== undefined) {
    conditions.push(Prisma.sql`${time} <= ${filter.end_time}`)
  }
  return conditions
}
