import { Injectable, NotFoundException } from "@nestjs/common"
import { Prisma, SurveyStatus } from "@prisma/client"

import { matchRegisteredLocale, type RegisteredLocale } from "../common/locale"
import { isUniqueViolation, nowSeconds } from "../common/utils"
import { findClientVersionSortKey, findRegisteredLocales } from "../database/client-preferences"
import { PrismaService } from "../database/prisma.service"
import { ProjectResolverService } from "../database/project-resolver.service"
import { PublicCacheService } from "../database/public-cache.service"
import { resolveAppVersion } from "../events/app-version"
import { EventsIngestService } from "../events/events-ingest.service"
import { ClientOriginService, type SubmissionRequest } from "../geo/client-origin.service"
import { DAY_SECONDS } from "../stats/bucket-utils"
import type { QueryPublicSurveysDto, SubmitSurveyResponseDto } from "./dto/public-survey.dto"
import { normalizeAnswers } from "./survey-answers"
import {
  localizeQuestions,
  type SurveyQuestion,
  type SurveyQuestionTranslations,
} from "./survey-questions"
import {
  hasVersionRange,
  isSampled,
  isWithinWindow,
  matchesCountry,
  matchesLocale,
  matchesPlatform,
  matchesVersion,
  toPublicQuestions,
  type PublicSurveyQuestion,
} from "./survey-targeting"
import { toTriggerItem, type SurveyTriggerItem } from "./survey-trigger"

/** 客户端缓存清单的时长（秒）。 */
export const SURVEY_LIST_TTL_SECONDS = 3600
/** 单次最多返回的调查数。 */
export const MAX_PUBLIC_SURVEYS = 20

export type PublicSurveyItem = {
  id: string
  key: string
  title: string
  description: string | null
  /** 实际返回的是哪个语言的译文；null 表示默认内容。 */
  locale: string | null
  trigger: SurveyTriggerItem
  questions: PublicSurveyQuestion[]
}

export type PublicSurveyList = {
  ttl_seconds: number
  /** 两次自动弹出之间的最短间隔，0 表示不限。 */
  cooldown_seconds: number
  data: PublicSurveyItem[]
}

type SurveyDefinition = Prisma.SurveyGetPayload<{ include: { translations: true } }>

type ProjectSurveys = {
  cooldownSeconds: number
  locales: RegisteredLocale[]
  surveys: SurveyDefinition[]
}

/** 客户端侧的调查清单与答卷提交。 */
@Injectable()
export class SurveysPublicService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly projectResolver: ProjectResolverService,
    private readonly cache: PublicCacheService,
    private readonly clientOrigin: ClientOriginService,
    private readonly events: EventsIngestService,
  ) {}

  /**
   * 列出该使用者此刻可以看到的调查，按创建时间升序。
   *
   * 设了定向而客户端对应信息未知时不返回；命中退出信号时返回空清单。
   */
  async list(
    projectKey: string,
    query: QueryPublicSurveysDto,
    request: SubmissionRequest,
    doNotTrack: boolean,
  ): Promise<PublicSurveyList> {
    const key = await this.projectResolver.resolveCanonicalKeyOrThrow(projectKey)
    const project = await this.cache.remember(["surveys", key], () => this.loadDefinitions(key))
    const locale = matchRegisteredLocale(project.locales, query.locale)

    const surveys = doNotTrack
      ? []
      : await this.selectEligible(key, project.surveys, query, locale, request)

    return {
      ttl_seconds: SURVEY_LIST_TTL_SECONDS,
      cooldown_seconds: project.cooldownSeconds,
      data: surveys
        .slice(0, MAX_PUBLIC_SURVEYS)
        .map((survey) => toPublicItem(survey, locale, query.distinct_id)),
    }
  }

  /**
   * 收下一份答卷。
   *
   * 调查不存在、属于别的项目或仍是草稿抛 404；答案不合法抛 400；
   * 其余不再收集的情形（已停止、重复、收满、退出信号、新标识超额）返回 accepted: false 且不落库。
   */
  async submit(
    projectKey: string,
    surveyId: string,
    dto: SubmitSurveyResponseDto,
    request: SubmissionRequest,
    doNotTrack: boolean,
  ): Promise<{ accepted: boolean }> {
    const key = await this.projectResolver.resolveCanonicalKeyOrThrow(projectKey)
    const survey = await this.prisma.survey.findFirst({
      where: { id: surveyId, projectKey: key, status: { not: SurveyStatus.DRAFT } },
      include: { project: { select: { eventNewIdsPerIpDaily: true } } },
    })
    if (!survey) {
      throw new NotFoundException("Survey not found")
    }

    const now = nowSeconds()
    if (doNotTrack || survey.status !== SurveyStatus.ACTIVE || !isWithinWindow(survey, now)) {
      return { accepted: false }
    }

    const answers = normalizeAnswers(survey.questions as SurveyQuestion[], dto.answers)

    // 先排除重复提交，再解析来源：归属地查询可能走外部接口，重复的提交也不该占新标识额度。
    const answered = await this.prisma.surveyResponse.findUnique({
      where: { surveyId_distinctId: { surveyId, distinctId: dto.distinct_id } },
      select: { id: true },
    })
    if (answered) {
      return { accepted: false }
    }

    const origin = await this.clientOrigin.describe(request)
    const admitted = await this.events.admitIdentity(
      key,
      dto.distinct_id,
      origin.ip,
      survey.project.eventNewIdsPerIpDaily,
      now,
    )
    if (!admitted) {
      return { accepted: false }
    }

    const locale = dto.locale
      ? matchRegisteredLocale(await findRegisteredLocales(this.prisma, key), dto.locale)
      : null

    return {
      accepted: await this.store(survey.maxResponses !== null, {
        surveyId,
        projectKey: key,
        distinctId: dto.distinct_id,
        answers,
        locale,
        appVersion: resolveAppVersion(dto.app_version, origin.userAgent),
        platform: origin.platform,
        platformVersion: origin.platformVersion,
        countryCode: origin.countryCode,
        countryName: origin.countryName,
        regionName: origin.regionName,
        createdAt: now,
      }),
    }
  }

  /**
   * 写入答卷，返回是否落库。
   *
   * 有上限的调查锁住调查行再计数，保证不超收，收满即转为 ENDED；没有上限的直接写入。
   * 同一标识的并发重复由唯一索引拦下。
   */
  private async store(
    capped: boolean,
    data: Prisma.SurveyResponseUncheckedCreateInput,
  ): Promise<boolean> {
    try {
      if (!capped) {
        await this.prisma.surveyResponse.create({ data })
        return true
      }
      return await this.prisma.$transaction((tx) => this.storeCapped(tx, data))
    } catch (error: unknown) {
      if (isUniqueViolation(error)) {
        return false
      }
      // 读取之后调查被删除。
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2003") {
        throw new NotFoundException("Survey not found")
      }
      throw error
    }
  }

  private async storeCapped(
    tx: Prisma.TransactionClient,
    data: Prisma.SurveyResponseUncheckedCreateInput,
  ): Promise<boolean> {
    const { surveyId } = data
    const [survey] = await tx.$queryRaw<Array<{ status: string; max: number | null }>>`
      SELECT "status"::text AS status, "maxResponses" AS max
      FROM "Survey"
      WHERE "id" = ${surveyId}
      FOR NO KEY UPDATE
    `
    if (survey?.status !== SurveyStatus.ACTIVE) {
      return false
    }

    const remaining =
      survey.max === null
        ? Number.POSITIVE_INFINITY
        : survey.max - (await tx.surveyResponse.count({ where: { surveyId } }))
    if (remaining > 0) {
      await tx.surveyResponse.create({ data })
    }
    if (remaining <= 1) {
      await tx.survey.update({
        where: { id: surveyId },
        data: { status: SurveyStatus.ENDED, updatedAt: nowSeconds() },
      })
    }
    return remaining > 0
  }

  /** 读取项目下仍在投放或将要投放的调查。结果会被缓存共享，不得修改。 */
  private async loadDefinitions(projectKey: string): Promise<ProjectSurveys> {
    const [project, locales, surveys] = await Promise.all([
      this.prisma.project.findUnique({
        where: { projectKey },
        select: { surveyCooldownDays: true },
      }),
      findRegisteredLocales(this.prisma, projectKey),
      this.prisma.survey.findMany({
        where: {
          projectKey,
          status: SurveyStatus.ACTIVE,
          OR: [{ endsAt: null }, { endsAt: { gt: nowSeconds() } }],
        },
        orderBy: [{ createdAt: "asc" }, { id: "asc" }],
        include: { translations: true },
      }),
    ])
    if (!project) {
      throw new NotFoundException("Project not found")
    }

    return { cooldownSeconds: project.surveyCooldownDays * DAY_SECONDS, locales, surveys }
  }

  /** 依次按时间窗、平台、语言、采样、版本、是否答过与上限、国家筛选；查库与归属地解析只在需要时进行。 */
  private async selectEligible(
    projectKey: string,
    surveys: SurveyDefinition[],
    query: QueryPublicSurveysDto,
    locale: string | null,
    request: SubmissionRequest,
  ): Promise<SurveyDefinition[]> {
    const now = nowSeconds()
    const { platform } = this.clientOrigin.resolveClientPlatform(request)
    let candidates = surveys.filter(
      (survey) =>
        isWithinWindow(survey, now) &&
        matchesPlatform(survey, platform) &&
        matchesLocale(survey, locale) &&
        isSampled(survey.id, query.distinct_id, survey.samplePercent),
    )

    if (candidates.some(hasVersionRange)) {
      const sortKey = await findClientVersionSortKey(this.prisma, projectKey, query.version)
      candidates = candidates.filter((survey) => matchesVersion(survey, sortKey))
    }

    candidates = await this.excludeClosed(candidates, query.distinct_id)

    if (candidates.some((survey) => survey.countries.length > 0)) {
      const country = await this.clientOrigin.resolveCountryCode(request)
      candidates = candidates.filter((survey) => matchesCountry(survey, country))
    }
    return candidates
  }

  /** 去掉该使用者已经答过的，以及已经收满的。 */
  private async excludeClosed(
    surveys: SurveyDefinition[],
    distinctId: string,
  ): Promise<SurveyDefinition[]> {
    if (surveys.length === 0) {
      return surveys
    }

    const capped = surveys.filter((survey) => survey.maxResponses !== null)
    const [answered, totals] = await Promise.all([
      this.prisma.surveyResponse.findMany({
        where: { distinctId, surveyId: { in: surveys.map((survey) => survey.id) } },
        select: { surveyId: true },
      }),
      capped.length > 0
        ? this.prisma.surveyResponse.groupBy({
            by: ["surveyId"],
            where: { surveyId: { in: capped.map((survey) => survey.id) } },
            _count: { _all: true },
          })
        : [],
    ])

    const answeredIds = new Set(answered.map((row) => row.surveyId))
    const counts = new Map(totals.map((row) => [row.surveyId, row._count._all]))
    return surveys.filter(
      (survey) =>
        !answeredIds.has(survey.id) &&
        (survey.maxResponses === null || (counts.get(survey.id) ?? 0) < survey.maxResponses),
    )
  }
}

function toPublicItem(
  survey: SurveyDefinition,
  locale: string | null,
  distinctId: string,
): PublicSurveyItem {
  const translation = locale
    ? survey.translations.find((item) => item.locale === locale)
    : undefined
  const questions = localizeQuestions(
    survey.questions as SurveyQuestion[],
    (translation?.questions ?? null) as SurveyQuestionTranslations | null,
  )

  return {
    id: survey.id,
    key: survey.key,
    title: translation?.title ?? survey.title,
    description: translation?.description ?? survey.description,
    locale: translation?.locale ?? null,
    trigger: toTriggerItem(survey),
    questions: toPublicQuestions(questions, survey.id, distinctId),
  }
}
