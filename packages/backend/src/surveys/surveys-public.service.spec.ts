import { BadRequestException, NotFoundException } from "@nestjs/common"
import { Platform, Prisma } from "@prisma/client"

import { passthroughCache } from "../../test/public-cache.testkit"
import { ClientOriginService } from "../geo/client-origin.service"
import { toComparableVersionSortKey } from "../versions/version-comparator"
import { normalizeQuestions } from "./survey-questions"
import { SurveysPublicService } from "./surveys-public.service"

const NOW = 1_800_000_000
const UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64)"
const REQUEST = { headers: { "user-agent": UA }, ip: "203.0.113.7" }
const UNKNOWN_CLIENT = { headers: {}, ip: "203.0.113.7" }

function definition(overrides: Record<string, unknown> = {}) {
  return {
    id: "s1",
    projectKey: "demo",
    key: "nps",
    title: "标题",
    description: "说明",
    status: "ACTIVE",
    questions: normalizeQuestions([{ key: "score", type: "rating", title: "打分" }]),
    trigger: "STARTUP",
    triggerEvent: null,
    triggerCount: 1,
    triggerProperties: null,
    delaySeconds: 3,
    platforms: [] as Platform[],
    minComparableVersionSort: null as string | null,
    maxComparableVersionSort: null as string | null,
    locales: [] as string[],
    countries: [] as string[],
    samplePercent: 100,
    maxResponses: null as number | null,
    startsAt: null as number | null,
    endsAt: null as number | null,
    translations: [] as Array<Record<string, unknown>>,
    project: { eventNewIdsPerIpDaily: 200 },
    ...overrides,
  }
}

function build(surveys = [definition()]) {
  const prisma = {
    project: { findUnique: jest.fn().mockResolvedValue({ surveyCooldownDays: 7 }) },
    projectLocale: {
      findMany: jest.fn().mockResolvedValue([{ locale: "en", aliases: ["en-US"] }]),
    },
    version: { findFirst: jest.fn().mockResolvedValue(null) },
    survey: {
      findMany: jest.fn().mockResolvedValue(surveys),
      findFirst: jest.fn().mockResolvedValue(surveys[0] ?? null),
      update: jest.fn().mockResolvedValue({}),
    },
    surveyResponse: {
      findMany: jest.fn().mockResolvedValue([]),
      findUnique: jest.fn().mockResolvedValue(null),
      groupBy: jest.fn().mockResolvedValue([]),
      count: jest.fn().mockResolvedValue(0),
      create: jest.fn().mockResolvedValue({}),
    },
    $queryRaw: jest.fn().mockResolvedValue([{ status: "ACTIVE", max: 10 }]),
    $transaction: jest.fn(),
  }
  prisma.$transaction.mockImplementation((run: (tx: typeof prisma) => unknown) => run(prisma))
  const resolver = { resolveCanonicalKeyOrThrow: jest.fn().mockResolvedValue("demo") }
  const geo = {
    resolve: jest.fn().mockResolvedValue({
      countryCode: "CN",
      countryName: "中国",
      regionName: "广东省",
      city: "深圳",
      regionCode: null,
      cityCode: null,
    }),
  }
  const events = { admitIdentity: jest.fn().mockResolvedValue(true) }
  const service = new SurveysPublicService(
    prisma as never,
    resolver as never,
    passthroughCache,
    new ClientOriginService(geo as never),
    events as never,
  )
  return { prisma, geo, events, service }
}

describe("SurveysPublicService", () => {
  beforeEach(() => jest.useFakeTimers().setSystemTime(NOW * 1000))
  afterEach(() => jest.useRealTimers())

  describe("list", () => {
    const query = { distinct_id: "u1" }

    async function ids(
      surveys: ReturnType<typeof definition>[],
      extra: object = {},
      request: object = REQUEST,
    ) {
      const { data } = await build(surveys).service.list(
        "demo",
        { ...query, ...extra },
        request as never,
        false,
      )
      return data.map((item) => item.id)
    }

    it("returns the public shape", async () => {
      const { service, prisma } = build()
      expect(await service.list("demo", query, REQUEST, false)).toEqual({
        ttl_seconds: 3600,
        cooldown_seconds: 7 * 86_400,
        data: [
          {
            id: "s1",
            key: "nps",
            title: "标题",
            description: "说明",
            locale: null,
            trigger: { type: "startup", event: null, count: 1, properties: null, delay_seconds: 3 },
            questions: definition().questions,
          },
        ],
      })
      expect(prisma.survey.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: {
            projectKey: "demo",
            status: "ACTIVE",
            OR: [{ endsAt: null }, { endsAt: { gt: NOW } }],
          },
          orderBy: [{ createdAt: "asc" }, { id: "asc" }],
        }),
      )
    })

    it("answers the opt-out signal with an empty list and resolves nothing about the caller", async () => {
      const { service, prisma, geo } = build([definition({ countries: ["CN"] })])
      const result = await service.list("demo", query, REQUEST, true)

      expect(result.data).toEqual([])
      expect(geo.resolve).not.toHaveBeenCalled()
      expect(prisma.surveyResponse.findMany).not.toHaveBeenCalled()
    })

    it("applies the time window to the cached definitions", async () => {
      expect(await ids([definition({ startsAt: NOW + 1 })])).toEqual([])
      expect(await ids([definition({ endsAt: NOW })])).toEqual([])
      expect(await ids([definition({ startsAt: NOW, endsAt: NOW + 1 })])).toEqual(["s1"])
    })

    it("matches the declared platform before the User-Agent", async () => {
      const survey = [definition({ platforms: [Platform.IOS] })]
      expect(await ids(survey)).toEqual([])
      expect(
        await ids(survey, {}, { headers: { ...REQUEST.headers, "x-verhub-platform": "ios" } }),
      ).toEqual(["s1"])
      expect(await ids(survey, {}, UNKNOWN_CLIENT)).toEqual([])
    })

    it("matches the version, falling back to the version table", async () => {
      const survey = [definition({ minComparableVersionSort: toComparableVersionSortKey("2.0.0") })]
      expect(await ids(survey)).toEqual([])
      expect(await ids(survey, { version: "1.9" })).toEqual([])
      expect(await ids(survey, { version: "2.1" })).toEqual(["s1"])
      expect(await ids(survey, { version: "Spring" })).toEqual([])

      const { service, prisma } = build(survey)
      prisma.version.findFirst.mockResolvedValue({
        comparableVersionSort: toComparableVersionSortKey("3.0.0"),
      })
      const { data } = await service.list("demo", { ...query, version: "Spring" }, REQUEST, false)
      expect(data).toHaveLength(1)
    })

    it("matches the locale through its registered aliases", async () => {
      const survey = [definition({ locales: ["en"] })]
      expect(await ids(survey)).toEqual([])
      expect(await ids(survey, { locale: "fr" })).toEqual([])
      expect(await ids(survey, { locale: "en_us" })).toEqual(["s1"])
    })

    it("looks the country up only for surveys that still need it", async () => {
      const plain = build()
      await plain.service.list("demo", query, REQUEST, false)
      expect(plain.geo.resolve).not.toHaveBeenCalled()

      const filtered = build([definition({ countries: ["CN"], platforms: [Platform.IOS] })])
      await filtered.service.list("demo", query, REQUEST, false)
      expect(filtered.geo.resolve).not.toHaveBeenCalled()

      expect(await ids([definition({ countries: ["CN"] })])).toEqual(["s1"])
      expect(await ids([definition({ countries: ["US"] })])).toEqual([])
    })

    it.each(["UNKNOWN", "LOCAL"])("treats the %s country as no match", async (countryCode) => {
      const { service, geo } = build([definition({ countries: ["CN"] })])
      geo.resolve.mockResolvedValue({ countryCode })
      expect((await service.list("demo", query, REQUEST, false)).data).toEqual([])
    })

    it("leaves out answered, full and unsampled surveys", async () => {
      const { service, prisma } = build([
        definition({ id: "answered" }),
        definition({ id: "full", maxResponses: 5 }),
        definition({ id: "open", maxResponses: 6 }),
        definition({ id: "unsampled", samplePercent: 0 }),
      ])
      prisma.surveyResponse.findMany.mockResolvedValue([{ surveyId: "answered" }])
      prisma.surveyResponse.groupBy.mockResolvedValue([
        { surveyId: "full", _count: { _all: 5 } },
        { surveyId: "open", _count: { _all: 5 } },
      ])

      const { data } = await service.list("demo", query, REQUEST, false)
      expect(data.map((item) => item.id)).toEqual(["open"])
    })

    it("caps the list at 20", async () => {
      const many = Array.from({ length: 25 }, (_unused, index) => definition({ id: `s${index}` }))
      expect(await ids(many)).toEqual(many.slice(0, 20).map((survey) => survey.id))
    })

    it("overlays the translation field by field", async () => {
      const { service } = build([
        definition({
          translations: [
            {
              locale: "en",
              title: "Title",
              description: null,
              questions: { score: { title: "Score" } },
            },
          ],
        }),
      ])
      const { data } = await service.list("demo", { ...query, locale: "en-US" }, REQUEST, false)
      expect(data[0]).toMatchObject({
        title: "Title",
        description: "说明",
        locale: "en",
        questions: [{ key: "score", title: "Score" }],
      })
    })
  })

  describe("submit", () => {
    const body = { distinct_id: "u1", answers: { score: 4 } }

    it("stores the answers with the resolved origin but no address", async () => {
      const { service, prisma, events } = build()
      const result = await service.submit(
        "demo",
        "s1",
        { ...body, app_version: "1.2.0", locale: "en_US" },
        REQUEST,
        false,
      )

      expect(result).toEqual({ accepted: true })
      expect(events.admitIdentity).toHaveBeenCalledWith("demo", "u1", "203.0.113.7", 200, NOW)
      expect(prisma.surveyResponse.create).toHaveBeenCalledWith({
        data: {
          surveyId: "s1",
          projectKey: "demo",
          distinctId: "u1",
          answers: { score: 4 },
          locale: "en",
          appVersion: "1.2.0",
          platform: "WINDOWS",
          platformVersion: "10",
          countryCode: "CN",
          countryName: "中国",
          regionName: "广东省",
          createdAt: NOW,
        },
      })
    })

    it("stores an unregistered locale as null and reads the version from the SDK agent", async () => {
      const { service, prisma } = build()
      await service.submit(
        "demo",
        "s1",
        { ...body, locale: "fr" },
        { headers: { "user-agent": "verhub-sdk-rust/0.2.9 App/3.1" }, ip: "203.0.113.7" },
        false,
      )
      expect(prisma.surveyResponse.create.mock.calls[0]![0].data).toMatchObject({
        locale: null,
        appVersion: "3.1",
      })
    })

    it("answers 404 for drafts, other projects and unknown ids", async () => {
      const { service, prisma } = build()
      prisma.survey.findFirst.mockResolvedValue(null)
      await expect(service.submit("demo", "s1", body, REQUEST, true)).rejects.toThrow(
        NotFoundException,
      )
      expect(prisma.survey.findFirst).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { id: "s1", projectKey: "demo", status: { not: "DRAFT" } },
        }),
      )
    })

    it.each([
      ["paused", { status: "PAUSED" }, false],
      ["ended", { status: "ENDED" }, false],
      ["not started", { startsAt: NOW + 1 }, false],
      ["expired", { endsAt: NOW }, false],
      ["opted out of", {}, true],
    ])("declines a survey that is %s before validating", async (_name, overrides, doNotTrack) => {
      const { service, prisma, geo } = build([definition(overrides)])
      const result = await service.submit(
        "demo",
        "s1",
        { distinct_id: "u1", answers: { nope: 1 } },
        REQUEST,
        doNotTrack,
      )
      expect(result).toEqual({ accepted: false })
      expect(geo.resolve).not.toHaveBeenCalled()
      expect(prisma.surveyResponse.create).not.toHaveBeenCalled()
    })

    it("rejects invalid answers before looking for duplicates", async () => {
      const { service, prisma } = build()
      await expect(
        service.submit("demo", "s1", { ...body, answers: { score: 9 } }, REQUEST, false),
      ).rejects.toThrow(BadRequestException)
      expect(prisma.surveyResponse.findUnique).not.toHaveBeenCalled()
    })

    it("declines a repeat without spending the identity quota", async () => {
      const { service, prisma, events } = build()
      prisma.surveyResponse.findUnique.mockResolvedValue({ id: "r1" })
      expect(await service.submit("demo", "s1", body, REQUEST, false)).toEqual({ accepted: false })
      expect(events.admitIdentity).not.toHaveBeenCalled()
    })

    it("declines when the identity quota is used up", async () => {
      const { service, prisma, events } = build()
      events.admitIdentity.mockResolvedValue(false)
      expect(await service.submit("demo", "s1", body, REQUEST, false)).toEqual({ accepted: false })
      expect(prisma.surveyResponse.create).not.toHaveBeenCalled()
    })

    it.each([null, 10])("turns a concurrent duplicate into a refusal (limit %s)", async (limit) => {
      const { service, prisma } = build([definition({ maxResponses: limit })])
      prisma.surveyResponse.create.mockRejectedValue(
        new Prisma.PrismaClientKnownRequestError("dup", { code: "P2002", clientVersion: "test" }),
      )
      expect(await service.submit("demo", "s1", body, REQUEST, false)).toEqual({ accepted: false })
      expect(prisma.survey.update).not.toHaveBeenCalled()
    })

    it("answers 404 when the survey disappears mid-way, and passes other errors on", async () => {
      const { service, prisma } = build()
      prisma.surveyResponse.create.mockRejectedValueOnce(
        new Prisma.PrismaClientKnownRequestError("fk", { code: "P2003", clientVersion: "test" }),
      )
      await expect(service.submit("demo", "s1", body, REQUEST, false)).rejects.toThrow(
        NotFoundException,
      )
      prisma.surveyResponse.create.mockRejectedValueOnce(new Error("db down"))
      await expect(service.submit("demo", "s1", body, REQUEST, false)).rejects.toThrow("db down")
    })

    it.each([
      [8, true, false],
      [9, true, true],
      [10, false, true],
    ])("with %s of 10 responses: accepted %s, ended %s", async (existing, accepted, ended) => {
      const { service, prisma } = build([definition({ maxResponses: 10 })])
      prisma.surveyResponse.count.mockResolvedValue(existing)

      expect(await service.submit("demo", "s1", body, REQUEST, false)).toEqual({ accepted })
      expect(prisma.surveyResponse.create).toHaveBeenCalledTimes(accepted ? 1 : 0)
      expect(prisma.survey.update).toHaveBeenCalledTimes(ended ? 1 : 0)
      if (ended) {
        expect(prisma.survey.update).toHaveBeenCalledWith({
          where: { id: "s1" },
          data: { status: "ENDED", updatedAt: NOW },
        })
      }
    })

    it("re-checks the status under the lock", async () => {
      const { service, prisma } = build([definition({ maxResponses: 10 })])
      prisma.$queryRaw.mockResolvedValue([{ status: "ENDED", max: 10 }])
      expect(await service.submit("demo", "s1", body, REQUEST, false)).toEqual({ accepted: false })
      expect(prisma.surveyResponse.create).not.toHaveBeenCalled()
    })
  })
})
