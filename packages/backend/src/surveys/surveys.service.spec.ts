import { BadRequestException, ConflictException, NotFoundException } from "@nestjs/common"
import { Prisma, SurveyStatus } from "@prisma/client"

import { toComparableVersionSortKey } from "../versions/version-comparator"
import type { CreateSurveyDto } from "./dto/create-survey.dto"
import type { SurveyStatusValue } from "./survey-status"
import { normalizeQuestions } from "./survey-questions"
import { SurveysService } from "./surveys.service"

const NOW = 1_800_000_000
const QUESTIONS = normalizeQuestions([
  { key: "score", type: "rating", title: "打分" },
  {
    key: "pick",
    type: "single_choice",
    title: "选择",
    options: [
      { key: "a", label: "甲" },
      { key: "b", label: "乙" },
    ],
  },
])

function row(overrides: Record<string, unknown> = {}) {
  return {
    id: "s1",
    projectKey: "demo",
    key: "nps",
    title: "标题",
    description: null,
    status: SurveyStatus.DRAFT,
    questions: QUESTIONS,
    trigger: "MANUAL",
    triggerEvent: null,
    triggerCount: 1,
    triggerProperties: null,
    delaySeconds: 0,
    platforms: [],
    minComparableVersion: null,
    maxComparableVersion: null,
    minComparableVersionSort: null,
    maxComparableVersionSort: null,
    locales: [],
    countries: [],
    samplePercent: 100,
    maxResponses: null,
    startsAt: null,
    endsAt: null,
    publishedAt: null,
    createdAt: 1,
    updatedAt: 1,
    translations: [] as Array<Record<string, unknown>>,
    _count: { responses: 0 },
    ...overrides,
  }
}

function build(existing: ReturnType<typeof row> | null = row()) {
  const prisma = {
    survey: {
      count: jest.fn().mockResolvedValue(1),
      findMany: jest.fn().mockResolvedValue([]),
      findFirst: jest.fn().mockResolvedValue(existing),
      create: jest.fn().mockResolvedValue(row()),
      update: jest.fn().mockResolvedValue(row()),
      deleteMany: jest.fn().mockResolvedValue({ count: 1 }),
    },
    eventDefinition: { createMany: jest.fn().mockResolvedValue({ count: 3 }) },
    projectLocale: {
      findMany: jest.fn().mockResolvedValue([
        { locale: "en", aliases: ["en-US"] },
        { locale: "zh-CN", aliases: [] },
      ]),
    },
    $transaction: jest.fn((operations: Promise<unknown>[]) => Promise.all(operations)),
  }
  const resolver = { resolveCanonicalKeyOrThrow: jest.fn().mockResolvedValue("demo") }
  return { prisma, service: new SurveysService(prisma as never, resolver as never) }
}

const createDto = (overrides: Partial<CreateSurveyDto> = {}): CreateSurveyDto => ({
  key: "nps",
  title: "标题",
  questions: [{ key: "score", type: "rating", title: "打分" }],
  ...overrides,
})

const uniqueViolation = () =>
  new Prisma.PrismaClientKnownRequestError("dup", { code: "P2002", clientVersion: "test" })

describe("SurveysService", () => {
  beforeEach(() => jest.useFakeTimers().setSystemTime(NOW * 1000))
  afterEach(() => jest.useRealTimers())

  describe("create", () => {
    it("creates a draft with defaults and no event definitions", async () => {
      const { service, prisma } = build()
      await service.create("demo", createDto())

      expect(prisma.survey.create.mock.calls[0]![0].data).toMatchObject({
        projectKey: "demo",
        status: "DRAFT",
        publishedAt: null,
        trigger: "MANUAL",
        triggerProperties: Prisma.DbNull,
        platforms: [],
        locales: [],
        questions: [QUESTIONS[0]],
      })
      expect(prisma.eventDefinition.createMany).not.toHaveBeenCalled()
    })

    it("publishes straight away and registers the survey events", async () => {
      const { service, prisma } = build()
      await service.create("demo", createDto({ status: "active" }))

      expect(prisma.survey.create.mock.calls[0]![0].data).toMatchObject({
        status: "ACTIVE",
        publishedAt: NOW,
      })
      expect(prisma.eventDefinition.createMany).toHaveBeenCalledWith({
        data: [
          { projectKey: "demo", name: "survey_shown", displayName: "调查展示" },
          { projectKey: "demo", name: "survey_dismissed", displayName: "调查关闭" },
          { projectKey: "demo", name: "survey_submitted", displayName: "调查提交" },
        ],
        skipDuplicates: true,
      })
    })

    it("stores canonical targeting values", async () => {
      const { service, prisma } = build()
      await service.create(
        "demo",
        createDto({
          platforms: ["ios", "ios"],
          locales: ["EN_us", "en"],
          countries: ["CN", "CN"],
          min_comparable_version: "1.2.0",
        }),
      )

      expect(prisma.survey.create.mock.calls[0]![0].data).toMatchObject({
        platforms: ["IOS"],
        locales: ["en"],
        countries: ["CN"],
        minComparableVersionSort: toComparableVersionSortKey("1.2.0"),
        maxComparableVersionSort: null,
      })
    })

    it.each<[string, Partial<CreateSurveyDto>]>([
      ["a paused start", { status: "paused" }],
      ["an inverted window", { starts_at: 10, ends_at: 10 }],
      [
        "an inverted version range",
        { min_comparable_version: "1.10.0", max_comparable_version: "1.9.0" },
      ],
      ["an unregistered target locale", { locales: ["fr"] }],
      ["an unregistered translation", { translations: [{ locale: "fr", title: "x" }] }],
      [
        "a duplicated translation",
        {
          translations: [
            { locale: "en", title: "x" },
            { locale: "en-US", title: "y" },
          ],
        },
      ],
      [
        "an empty translation",
        { translations: [{ locale: "en", title: " ", questions: { score: { title: "" } } }] },
      ],
    ])("rejects %s", async (_name, overrides) => {
      const { service, prisma } = build()
      await expect(service.create("demo", createDto(overrides))).rejects.toThrow(
        BadRequestException,
      )
      expect(prisma.survey.create).not.toHaveBeenCalled()
    })

    it("turns a taken key into a conflict", async () => {
      const { service, prisma } = build()
      prisma.survey.create.mockRejectedValue(uniqueViolation())
      await expect(service.create("demo", createDto())).rejects.toThrow(ConflictException)
    })
  })

  describe("status", () => {
    const allowed: Array<[SurveyStatusValue, SurveyStatusValue]> = [
      ["draft", "active"],
      ["active", "paused"],
      ["active", "ended"],
      ["paused", "active"],
      ["paused", "ended"],
      ["ended", "active"],
      ["draft", "draft"],
      ["ended", "ended"],
    ]
    const all: SurveyStatusValue[] = ["draft", "active", "paused", "ended"]
    const cases = all.flatMap((from) =>
      all.map((to) => [from, to, allowed.some(([a, b]) => a === from && b === to)] as const),
    )

    it.each(cases.filter(([from, to]) => from !== to || from === "draft" || from === "ended"))(
      "%s -> %s allowed: %s",
      async (from, to, ok) => {
        const { service } = build(
          row({ status: from.toUpperCase(), publishedAt: from === "draft" ? null : 5 }),
        )
        const result = service.update("demo", "s1", { status: to })
        await (ok
          ? expect(result).resolves.toBeDefined()
          : expect(result).rejects.toThrow(ConflictException))
      },
    )

    it("sets published_at once and never moves it", async () => {
      const first = build()
      await first.service.update("demo", "s1", { status: "active" })
      expect(first.prisma.survey.update.mock.calls[0]![0].data.publishedAt).toBe(NOW)
      expect(first.prisma.eventDefinition.createMany).toHaveBeenCalledTimes(1)

      const again = build(row({ status: "PAUSED", publishedAt: 5 }))
      await again.service.update("demo", "s1", { status: "active" })
      expect(again.prisma.survey.update.mock.calls[0]![0].data.publishedAt).toBeUndefined()
      expect(again.prisma.eventDefinition.createMany).not.toHaveBeenCalled()
    })

    it("refuses to reopen a full survey unless the limit is raised in the same request", async () => {
      const full = row({
        status: "ENDED",
        publishedAt: 5,
        maxResponses: 10,
        _count: { responses: 10 },
      })
      await expect(build(full).service.update("demo", "s1", { status: "active" })).rejects.toThrow(
        ConflictException,
      )
      await expect(
        build(full).service.update("demo", "s1", { status: "active", max_responses: 11 }),
      ).resolves.toBeDefined()
      await expect(
        build(full).service.update("demo", "s1", { status: "active", max_responses: null }),
      ).resolves.toBeDefined()
    })
  })

  describe("question locking", () => {
    const published = () => row({ status: "PAUSED", publishedAt: 5 })

    it("allows rewording after publication", async () => {
      const { service, prisma } = build(published())
      const questions = QUESTIONS.map((question) => ({ ...question, title: "新文案" }))
      await service.update("demo", "s1", { questions })
      expect(prisma.survey.update.mock.calls[0]![0].data.questions).toEqual(questions)
    })

    it("refuses structural changes after publication, whatever the current status", async () => {
      const { service, prisma } = build(published())
      await expect(
        service.update("demo", "s1", { questions: QUESTIONS.slice(0, 1) }),
      ).rejects.toThrow(ConflictException)
      expect(prisma.survey.update).not.toHaveBeenCalled()
    })

    it("keeps translations editable after publication", async () => {
      const { service, prisma } = build(published())
      await service.update("demo", "s1", {
        translations: [{ locale: "en", questions: { pick: { options: { a: "A" } } } }],
      })
      expect(prisma.survey.update.mock.calls[0]![0].data.translations).toEqual({
        deleteMany: {},
        create: [
          {
            locale: "en",
            title: null,
            description: null,
            questions: { pick: { options: { a: "A" } } },
          },
        ],
      })
    })

    it("restructures a draft freely and prunes stale translations", async () => {
      const { service, prisma } = build(
        row({
          translations: [
            {
              locale: "en",
              title: "T",
              description: null,
              questions: { score: { title: "Score" }, pick: { title: "Pick" } },
            },
            {
              locale: "zh-CN",
              title: null,
              description: null,
              questions: { pick: { title: "挑" } },
            },
          ],
        }),
      )
      await service.update("demo", "s1", { questions: QUESTIONS.slice(0, 1) })

      expect(prisma.survey.update.mock.calls[0]![0].data.translations).toEqual({
        deleteMany: {},
        create: [
          {
            locale: "en",
            title: "T",
            description: null,
            questions: { score: { title: "Score" } },
          },
        ],
      })
    })
  })

  describe("update", () => {
    it("validates ranges against the merged values", async () => {
      const existing = row({ startsAt: 100, minComparableVersion: "2.0.0" })
      await expect(build(existing).service.update("demo", "s1", { ends_at: 100 })).rejects.toThrow(
        BadRequestException,
      )
      await expect(
        build(existing).service.update("demo", "s1", { max_comparable_version: "1.0.0" }),
      ).rejects.toThrow(BadRequestException)
      await expect(
        build(existing).service.update("demo", "s1", { ends_at: 100, starts_at: null }),
      ).resolves.toBeDefined()
    })

    it("clears with null and leaves absent fields alone", async () => {
      const { service, prisma } = build()
      await service.update("demo", "s1", { description: null, min_comparable_version: null })

      const { data } = prisma.survey.update.mock.calls[0]![0]
      expect(data).toMatchObject({
        description: null,
        minComparableVersion: null,
        minComparableVersionSort: null,
        updatedAt: NOW,
      })
      for (const field of [
        "title",
        "questions",
        "locales",
        "countries",
        "status",
        "maxResponses",
      ]) {
        expect(data[field]).toBeUndefined()
      }
      expect(data).not.toHaveProperty("trigger")
      expect(data).not.toHaveProperty("translations")
    })

    it("ends an active survey whose new limit is already reached", async () => {
      const active = row({ status: "ACTIVE", publishedAt: 1, _count: { responses: 42 } })
      const lowered = build(active)
      await lowered.service.update("demo", "s1", { max_responses: 42 })
      expect(lowered.prisma.survey.update.mock.calls[0]![0].data.status).toBe("ENDED")

      const roomy = build(active)
      await roomy.service.update("demo", "s1", { max_responses: 43 })
      expect(roomy.prisma.survey.update.mock.calls[0]![0].data.status).toBeUndefined()
    })

    it("rejects an unknown survey", async () => {
      const { service, prisma } = build(null)
      await expect(service.update("demo", "nope", {})).rejects.toThrow(NotFoundException)
      expect(prisma.survey.findFirst).toHaveBeenCalledWith(
        expect.objectContaining({ where: { id: "nope", projectKey: "demo" } }),
      )
    })
  })

  describe("duplicate", () => {
    it("takes the first free key and resets the lifecycle", async () => {
      const { service, prisma } = build(
        row({
          status: "ACTIVE",
          publishedAt: 5,
          startsAt: 1,
          endsAt: 2,
          samplePercent: 40,
          triggerProperties: { plan: "pro" },
          translations: [{ locale: "en", title: "T", description: null, questions: null }],
        }),
      )
      prisma.survey.findMany.mockResolvedValue([{ key: "nps-copy" }, { key: "nps-copy-2" }])

      await service.duplicate("demo", "s1")

      const { data } = prisma.survey.create.mock.calls[0]![0]
      expect(data).toMatchObject({
        key: "nps-copy-3",
        samplePercent: 40,
        triggerProperties: { plan: "pro" },
        translations: {
          create: [{ locale: "en", title: "T", description: null, questions: Prisma.DbNull }],
        },
      })
      for (const field of ["status", "publishedAt", "startsAt", "endsAt"]) {
        expect(data).not.toHaveProperty(field)
      }
    })

    it("keeps the key within the limit", async () => {
      const { service, prisma } = build(row({ key: "k".repeat(64) }))
      await service.duplicate("demo", "s1")
      const { key } = prisma.survey.create.mock.calls[0]![0].data
      expect(key).toMatch(/^k+-copy$/)
      expect(key.length).toBeLessThanOrEqual(64)
    })

    it("retries when another copy takes the key first", async () => {
      const { service, prisma } = build()
      prisma.survey.create.mockRejectedValueOnce(uniqueViolation())
      await expect(service.duplicate("demo", "s1")).resolves.toBeDefined()
      expect(prisma.survey.create).toHaveBeenCalledTimes(2)
    })
  })

  it("lists with status and keyword filters", async () => {
    const { service, prisma } = build()
    prisma.survey.findMany.mockResolvedValue([
      row({ status: "ACTIVE", publishedAt: 7, platforms: ["IOS"], _count: { responses: 4 } }),
    ])

    const result = await service.findAll("demo", {
      limit: 20,
      offset: 0,
      status: "active",
      search: "nps",
    })

    expect(prisma.survey.findMany.mock.calls[0]![0].where).toMatchObject({
      projectKey: "demo",
      status: "ACTIVE",
      OR: [{ title: { contains: "nps" } }, { key: { contains: "nps" } }],
    })
    expect(result).toMatchObject({
      total: 1,
      data: [
        {
          status: "active",
          platforms: ["ios"],
          response_count: 4,
          questions_locked: true,
          trigger: { type: "manual", event: null, count: 1, properties: null, delay_seconds: 0 },
        },
      ],
    })
  })

  it("deletes only within the project", async () => {
    const { service, prisma } = build()
    await service.remove("demo", "s1")
    expect(prisma.survey.deleteMany).toHaveBeenCalledWith({
      where: { id: "s1", projectKey: "demo" },
    })
    prisma.survey.deleteMany.mockResolvedValue({ count: 0 })
    await expect(service.remove("demo", "s1")).rejects.toThrow(NotFoundException)
  })
})
