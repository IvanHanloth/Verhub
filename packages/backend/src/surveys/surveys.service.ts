import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from "@nestjs/common"
import { Prisma, SurveyStatus } from "@prisma/client"

import { fromPlatforms, toUniquePlatforms, type PlatformValue } from "../common/platform"
import { searchContains } from "../common/query-filters"
import { isUniqueViolation, nowSeconds } from "../common/utils"
import {
  findRegisteredLocales,
  mapTranslations,
  requireRegisteredLocale,
} from "../database/client-preferences"
import { PrismaService } from "../database/prisma.service"
import { ProjectResolverService } from "../database/project-resolver.service"
import {
  compareComparableVersions,
  toComparableVersionSortKey,
} from "../versions/version-comparator"
import {
  MAX_SURVEY_KEY_LENGTH,
  type CreateSurveyDto,
  type SurveyTranslationDto,
} from "./dto/create-survey.dto"
import type { QuerySurveysDto } from "./dto/query-surveys.dto"
import type { UpdateSurveyDto } from "./dto/update-survey.dto"
import {
  hasSameStructure,
  normalizeQuestions,
  normalizeQuestionTranslations,
  pruneQuestionTranslations,
  type SurveyQuestion,
  type SurveyQuestionTranslations,
} from "./survey-questions"
import {
  canTransition,
  fromSurveyStatus,
  toSurveyStatus,
  type SurveyStatusValue,
} from "./survey-status"
import {
  SURVEY_EVENTS,
  toTriggerColumns,
  toTriggerItem,
  type SurveyTriggerItem,
} from "./survey-trigger"

type SurveyTranslationItem = {
  locale: string
  title: string | null
  description: string | null
  questions: SurveyQuestionTranslations | null
}

export type SurveyItem = {
  id: string
  key: string
  title: string
  description: string | null
  status: SurveyStatusValue
  questions: SurveyQuestion[]
  trigger: SurveyTriggerItem
  platforms: PlatformValue[]
  min_comparable_version: string | null
  max_comparable_version: string | null
  locales: string[]
  countries: string[]
  sample_percent: number
  max_responses: number | null
  starts_at: number | null
  ends_at: number | null
  response_count: number
  /** 发布过之后题目结构锁定，只能改文案。 */
  questions_locked: boolean
  translations: SurveyTranslationItem[]
  published_at: number | null
  created_at: number
  updated_at: number
}

const SURVEY_INCLUDE = {
  translations: { orderBy: { locale: "asc" } },
  _count: { select: { responses: true } },
} as const satisfies Prisma.SurveyInclude

type SurveyRow = Prisma.SurveyGetPayload<{ include: typeof SURVEY_INCLUDE }>

/** 复制时同名 key 的重试次数，只在并发复制撞上唯一索引时用到。 */
const DUPLICATE_ATTEMPTS = 5

/** 调查定义的管理端读写。 */
@Injectable()
export class SurveysService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly projectResolver: ProjectResolverService,
  ) {}

  /** 分页列出项目的调查，按创建时间倒序。 */
  async findAll(
    projectKey: string,
    query: QuerySurveysDto,
  ): Promise<{ total: number; data: SurveyItem[] }> {
    const key = await this.projectResolver.resolveCanonicalKeyOrThrow(projectKey)
    const where: Prisma.SurveyWhereInput = {
      projectKey: key,
      status: query.status && toSurveyStatus(query.status),
      ...(query.search
        ? { OR: [{ title: searchContains(query.search) }, { key: searchContains(query.search) }] }
        : {}),
    }

    const [total, rows] = await this.prisma.$transaction([
      this.prisma.survey.count({ where }),
      this.prisma.survey.findMany({
        where,
        take: query.limit,
        skip: query.offset,
        orderBy: [{ createdAt: "desc" }, { id: "desc" }],
        include: SURVEY_INCLUDE,
      }),
    ])

    return { total, data: rows.map((row) => toSurveyItem(row)) }
  }

  /** 读取单个调查；不存在或属于别的项目时抛 404。 */
  async findOne(projectKey: string, id: string): Promise<SurveyItem> {
    const key = await this.projectResolver.resolveCanonicalKeyOrThrow(projectKey)
    return toSurveyItem(await this.findRow(key, id))
  }

  /** 创建调查。status 给 active 即创建并发布。 */
  async create(projectKey: string, dto: CreateSurveyDto): Promise<SurveyItem> {
    const status = toSurveyStatus(dto.status ?? "draft")
    if (status !== SurveyStatus.DRAFT && status !== SurveyStatus.ACTIVE) {
      throw new BadRequestException("创建时 status 只能是 draft 或 active")
    }
    assertValidRanges({
      min: dto.min_comparable_version ?? null,
      max: dto.max_comparable_version ?? null,
      startsAt: dto.starts_at ?? null,
      endsAt: dto.ends_at ?? null,
    })

    const questions = normalizeQuestions(dto.questions)
    const trigger = toTriggerColumns(dto.trigger ?? { type: "manual" })
    const key = await this.projectResolver.resolveCanonicalKeyOrThrow(projectKey)
    const { locales, translations } = await this.resolveLocales(key, dto, questions)
    const publish = status === SurveyStatus.ACTIVE

    return this.insert(
      {
        projectKey: key,
        key: dto.key,
        title: dto.title,
        description: dto.description || null,
        status,
        questions,
        ...trigger,
        platforms: toUniquePlatforms(dto.platforms ?? []),
        minComparableVersion: dto.min_comparable_version ?? null,
        maxComparableVersion: dto.max_comparable_version ?? null,
        minComparableVersionSort: toComparableVersionSortKey(dto.min_comparable_version) ?? null,
        maxComparableVersionSort: toComparableVersionSortKey(dto.max_comparable_version) ?? null,
        locales: locales ?? [],
        countries: [...new Set(dto.countries ?? [])],
        samplePercent: dto.sample_percent,
        maxResponses: dto.max_responses ?? null,
        startsAt: dto.starts_at ?? null,
        endsAt: dto.ends_at ?? null,
        publishedAt: publish ? nowSeconds() : null,
        ...(translations ? { translations: { create: translations } } : {}),
      },
      publish,
    )
  }

  /**
   * 部分更新，含状态流转。范围类校验按合并后的值进行；
   * 进行中的调查答卷数已达新的 max_responses 时自动结束。
   *
   * 发布过的调查改动题目结构、或不允许的状态流转抛 409。
   */
  async update(projectKey: string, id: string, dto: UpdateSurveyDto): Promise<SurveyItem> {
    const key = await this.projectResolver.resolveCanonicalKeyOrThrow(projectKey)
    const survey = await this.findRow(key, id)

    assertValidRanges({
      min: merged(dto.min_comparable_version, survey.minComparableVersion),
      max: merged(dto.max_comparable_version, survey.maxComparableVersion),
      startsAt: merged(dto.starts_at, survey.startsAt),
      endsAt: merged(dto.ends_at, survey.endsAt),
    })

    const current = survey.questions as SurveyQuestion[]
    const questions = dto.questions === undefined ? undefined : normalizeQuestions(dto.questions)
    const restructured = questions !== undefined && !hasSameStructure(current, questions)
    if (restructured && survey.publishedAt !== null) {
      throw new ConflictException("调查已发布过，题目只能修改文案；需要调整结构请复制为新调查")
    }

    const maxResponses = merged(dto.max_responses, survey.maxResponses)
    let status = dto.status === undefined ? undefined : toSurveyStatus(dto.status)
    if (status) {
      assertTransition(survey, status, maxResponses)
    }
    // 进行中的调查把上限改到已收数量以下，等同收满。
    if (
      (status ?? survey.status) === SurveyStatus.ACTIVE &&
      maxResponses !== null &&
      survey._count.responses >= maxResponses
    ) {
      status = SurveyStatus.ENDED
    }
    const publish = status === SurveyStatus.ACTIVE && survey.publishedAt === null

    const resolved = await this.resolveLocales(key, dto, questions ?? current)
    const translations =
      resolved.translations ??
      (restructured ? pruneTranslations(survey.translations, questions) : undefined)

    const update = this.prisma.survey.update({
      where: { id },
      data: {
        key: dto.key,
        title: dto.title,
        description: dto.description === undefined ? undefined : dto.description || null,
        status,
        questions,
        ...(dto.trigger ? toTriggerColumns(dto.trigger) : {}),
        platforms: dto.platforms && toUniquePlatforms(dto.platforms),
        minComparableVersion: dto.min_comparable_version,
        maxComparableVersion: dto.max_comparable_version,
        minComparableVersionSort: toComparableVersionSortKey(dto.min_comparable_version),
        maxComparableVersionSort: toComparableVersionSortKey(dto.max_comparable_version),
        locales: resolved.locales,
        countries: dto.countries && [...new Set(dto.countries)],
        samplePercent: dto.sample_percent,
        maxResponses: dto.max_responses,
        startsAt: dto.starts_at,
        endsAt: dto.ends_at,
        publishedAt: publish ? nowSeconds() : undefined,
        updatedAt: nowSeconds(),
        ...(translations ? { translations: { deleteMany: {}, create: translations } } : {}),
      },
      include: SURVEY_INCLUDE,
    })

    return this.write(key, update, publish)
  }

  /** 删除调查，连同译文与全部答卷。 */
  async remove(projectKey: string, id: string): Promise<void> {
    const key = await this.projectResolver.resolveCanonicalKeyOrThrow(projectKey)
    const { count } = await this.prisma.survey.deleteMany({ where: { id, projectKey: key } })
    if (count === 0) {
      throw new NotFoundException("Survey not found")
    }
  }

  /**
   * 复制成新草稿，key 依次取 `<key>-copy`、`<key>-copy-2`……中第一个可用的。
   *
   * 题目、译文、触发与定向原样保留；状态、发布时间与起止时间清空，答卷不复制。
   */
  async duplicate(projectKey: string, id: string): Promise<SurveyItem> {
    const key = await this.projectResolver.resolveCanonicalKeyOrThrow(projectKey)
    const source = await this.findRow(key, id)

    for (let attempt = 1; ; attempt += 1) {
      try {
        return await this.insert(
          {
            projectKey: key,
            key: await this.nextCopyKey(key, source.key),
            title: source.title,
            description: source.description,
            questions: source.questions as Prisma.InputJsonValue,
            trigger: source.trigger,
            triggerEvent: source.triggerEvent,
            triggerCount: source.triggerCount,
            triggerProperties: toJsonColumn(source.triggerProperties),
            delaySeconds: source.delaySeconds,
            platforms: source.platforms,
            minComparableVersion: source.minComparableVersion,
            maxComparableVersion: source.maxComparableVersion,
            minComparableVersionSort: source.minComparableVersionSort,
            maxComparableVersionSort: source.maxComparableVersionSort,
            locales: source.locales,
            countries: source.countries,
            samplePercent: source.samplePercent,
            maxResponses: source.maxResponses,
            translations: {
              create: source.translations.map((item) => ({
                locale: item.locale,
                title: item.title,
                description: item.description,
                questions: toJsonColumn(item.questions),
              })),
            },
          },
          false,
        )
      } catch (error: unknown) {
        if (!(error instanceof ConflictException) || attempt >= DUPLICATE_ATTEMPTS) {
          throw error
        }
      }
    }
  }

  private async findRow(projectKey: string, id: string): Promise<SurveyRow> {
    const survey = await this.prisma.survey.findFirst({
      where: { id, projectKey },
      include: SURVEY_INCLUDE,
    })
    if (!survey) {
      throw new NotFoundException("Survey not found")
    }
    return survey
  }

  private insert(data: Prisma.SurveyUncheckedCreateInput, publish: boolean): Promise<SurveyItem> {
    return this.write(
      data.projectKey,
      this.prisma.survey.create({ data, include: SURVEY_INCLUDE }),
      publish,
    )
  }

  /**
   * 执行一次写入；首次发布时在同一事务里登记调查事件，使事件白名单模式也能收到它们。
   * 已登记过的事件定义保持不动。
   */
  private async write(
    projectKey: string,
    operation: Prisma.PrismaPromise<SurveyRow>,
    publish: boolean,
  ): Promise<SurveyItem> {
    try {
      if (!publish) {
        return toSurveyItem(await operation)
      }
      const [row] = await this.prisma.$transaction([
        operation,
        this.prisma.eventDefinition.createMany({
          data: Object.entries(SURVEY_EVENTS).map(([name, displayName]) => ({
            projectKey,
            name,
            displayName,
          })),
          skipDuplicates: true,
        }),
      ])
      return toSurveyItem(row)
    } catch (error: unknown) {
      if (isUniqueViolation(error)) {
        throw new ConflictException("Survey key already exists in this project")
      }
      throw error
    }
  }

  private async nextCopyKey(projectKey: string, sourceKey: string): Promise<string> {
    // 后缀最长按 "-copy-" 加四位序号预留，保证拼出来的 key 不超过长度上限。
    const base = `${sourceKey.slice(0, MAX_SURVEY_KEY_LENGTH - "-copy-9999".length)}-copy`
    const taken = await this.prisma.survey.findMany({
      where: { projectKey, key: { startsWith: base } },
      select: { key: true },
    })

    const keys = new Set(taken.map((item) => item.key))
    if (!keys.has(base)) {
      return base
    }
    let index = 2
    while (keys.has(`${base}-${index}`)) {
      index += 1
    }
    return `${base}-${index}`
  }

  /** 把定向语言与译文归一到项目注册的主标签；没提交的部分返回 undefined，表示不动。 */
  private async resolveLocales(
    projectKey: string,
    dto: Pick<UpdateSurveyDto, "locales" | "translations">,
    questions: SurveyQuestion[],
  ) {
    const registered =
      dto.locales?.length || dto.translations?.length
        ? await findRegisteredLocales(this.prisma, projectKey)
        : []

    return {
      locales: dto.locales && [
        ...new Set(dto.locales.map((locale) => requireRegisteredLocale(registered, locale))),
      ],
      translations:
        dto.translations &&
        mapTranslations(registered, dto.translations, (item, locale) =>
          toTranslationInput(item, locale, questions),
        ),
    }
  }
}

type TranslationInput = Prisma.SurveyTranslationUncheckedCreateWithoutSurveyInput

function toTranslationInput(
  item: SurveyTranslationDto,
  locale: string,
  questions: SurveyQuestion[],
): TranslationInput {
  const title = item.title?.trim() || null
  const description = item.description?.trim() || null
  const translated = normalizeQuestionTranslations(
    item.questions,
    questions,
    `translations.${locale}.questions`,
  )
  if (!title && !description && !translated) {
    throw new BadRequestException(
      `Translation for locale "${item.locale}" sets nothing. Provide a title, a description, or questions.`,
    )
  }
  return { locale, title, description, questions: translated ?? Prisma.DbNull }
}

/** 题目结构变了而没有提交译文时，去掉已有译文里对不上的部分，空行整行去掉。 */
function pruneTranslations(
  translations: SurveyRow["translations"],
  questions: SurveyQuestion[],
): TranslationInput[] {
  return translations.flatMap((item) => {
    const kept = pruneQuestionTranslations(
      item.questions as SurveyQuestionTranslations | null,
      questions,
    )
    return item.title || item.description || kept
      ? [
          {
            locale: item.locale,
            title: item.title,
            description: item.description,
            questions: kept ?? Prisma.DbNull,
          },
        ]
      : []
  })
}

function assertValidRanges(range: {
  min: string | null
  max: string | null
  startsAt: number | null
  endsAt: number | null
}): void {
  if (range.min && range.max && compareComparableVersions(range.min, range.max) > 0) {
    throw new BadRequestException(
      "min_comparable_version must not be greater than max_comparable_version",
    )
  }
  if (range.startsAt !== null && range.endsAt !== null && range.startsAt >= range.endsAt) {
    throw new BadRequestException("starts_at must be earlier than ends_at")
  }
}

function assertTransition(
  survey: SurveyRow,
  status: SurveyStatus,
  maxResponses: number | null,
): void {
  if (!canTransition(survey.status, status)) {
    throw new ConflictException(
      `调查不能从 ${fromSurveyStatus(survey.status)} 变更为 ${fromSurveyStatus(status)}`,
    )
  }
  if (
    status === SurveyStatus.ACTIVE &&
    survey.status !== SurveyStatus.ACTIVE &&
    maxResponses !== null &&
    survey._count.responses >= maxResponses
  ) {
    throw new ConflictException("已达到答卷数上限，请先提高 max_responses 再发布")
  }
}

/** 没提交（undefined）沿用现值，null 表示清空。 */
function merged<T>(next: T | null | undefined, current: T | null): T | null {
  return next === undefined ? current : next
}

function toJsonColumn(value: Prisma.JsonValue): Prisma.InputJsonValue | typeof Prisma.DbNull {
  return value === null ? Prisma.DbNull : (value as Prisma.InputJsonValue)
}

function toSurveyItem(survey: SurveyRow): SurveyItem {
  return {
    id: survey.id,
    key: survey.key,
    title: survey.title,
    description: survey.description,
    status: fromSurveyStatus(survey.status),
    questions: survey.questions as SurveyQuestion[],
    trigger: toTriggerItem(survey),
    platforms: fromPlatforms(survey.platforms),
    min_comparable_version: survey.minComparableVersion,
    max_comparable_version: survey.maxComparableVersion,
    locales: survey.locales,
    countries: survey.countries,
    sample_percent: survey.samplePercent,
    max_responses: survey.maxResponses,
    starts_at: survey.startsAt,
    ends_at: survey.endsAt,
    response_count: survey._count.responses,
    questions_locked: survey.publishedAt !== null,
    translations: survey.translations.map((item) => ({
      locale: item.locale,
      title: item.title,
      description: item.description,
      questions: item.questions as SurveyQuestionTranslations | null,
    })),
    published_at: survey.publishedAt,
    created_at: survey.createdAt,
    updated_at: survey.updatedAt,
  }
}
