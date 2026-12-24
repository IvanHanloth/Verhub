import { BadRequestException, NotFoundException } from "@nestjs/common"
import type { Prisma } from "@prisma/client"

import { normalizeQuestions } from "./survey-questions"
import { SurveysResultsService } from "./surveys-results.service"

const options = [
  { key: "a", label: "甲" },
  { key: "b", label: "乙" },
]

/** 拼出标签模板调用的 SQL 文本与全部参数，含嵌套的 Prisma.sql 片段。 */
function render(call: unknown[]): { text: string; values: unknown[] } {
  const [strings, ...parts] = call as [string[], ...unknown[]]
  const values: unknown[] = []
  let text = strings[0] ?? ""
  parts.forEach((part, index) => {
    const nested = part as Prisma.Sql
    if (nested && typeof nested === "object" && "strings" in nested) {
      text += nested.sql
      values.push(...nested.values)
    } else {
      text += "?"
      values.push(part)
    }
    text += strings[index + 1] ?? ""
  })
  return { text, values }
}

function build(questions: object[], answer: (text: string) => unknown[] = () => []) {
  const prisma = {
    survey: {
      findFirst: jest
        .fn()
        .mockResolvedValue({ projectKey: "demo", questions: normalizeQuestions(questions) }),
    },
    surveyResponse: {
      count: jest.fn().mockResolvedValue(10),
      findMany: jest.fn().mockResolvedValue([]),
      groupBy: jest.fn().mockResolvedValue([]),
    },
    $queryRaw: jest.fn((...call: unknown[]) => Promise.resolve(answer(render(call).text))),
    $transaction: jest.fn((operations: Promise<unknown>[]) => Promise.all(operations)),
  }
  const resolver = { resolveCanonicalKeyOrThrow: jest.fn().mockResolvedValue("demo") }
  return { prisma, service: new SurveysResultsService(prisma as never, resolver as never) }
}

describe("SurveysResultsService", () => {
  it("fills the distribution with zeros in definition order", async () => {
    const { service } = build(
      [
        { key: "ok", type: "boolean", title: "B", true_label: "好" },
        { key: "one", type: "single_choice", title: "S", options },
        { key: "note", type: "text", title: "T" },
      ],
      (text) =>
        text.includes("GROUP BY 1")
          ? [
              { value: "false", count: 2n },
              { value: "b", count: 3n },
            ]
          : text.includes("COUNT(*)")
            ? [{ count: 4n }]
            : [],
    )

    const { questions } = await service.getResults("demo", "s1", {})
    expect(questions).toEqual([
      {
        key: "ok",
        type: "boolean",
        title: "B",
        answered: 2,
        average: null,
        nps: null,
        distribution: [
          { value: true, label: "好", count: 0 },
          { value: false, label: "否", count: 2 },
        ],
      },
      {
        key: "one",
        type: "single_choice",
        title: "S",
        answered: 3,
        average: null,
        nps: null,
        distribution: [
          { value: "a", label: "甲", count: 0 },
          { value: "b", label: "乙", count: 3 },
        ],
      },
      {
        key: "note",
        type: "text",
        title: "T",
        answered: 4,
        average: null,
        nps: null,
        distribution: [],
      },
    ])
  })

  it("computes the average and, on a 0-10 scale only, the NPS", async () => {
    const counts = () => [
      { value: "3", count: 1n },
      { value: "8", count: 1n },
      { value: "9", count: 1n },
      { value: "10", count: 3n },
    ]
    const rating = (min: number) => [{ key: "r", type: "rating", title: "R", min, max: 10 }]
    const run = async (min: number, rows = counts()) => {
      const { service } = build(rating(min), (text) => (text.includes("GROUP BY 1") ? rows : []))
      return (await service.getResults("demo", "s1", {})).questions[0]!
    }

    expect(await run(0)).toMatchObject({ answered: 6, average: 8.33, nps: 50 })
    expect((await run(0)).distribution).toHaveLength(11)
    expect(await run(1)).toMatchObject({ average: 8.33, nps: null })
    expect(await run(0, [])).toMatchObject({ answered: 0, average: null, nps: null })
  })

  it("counts multiple choice answers apart from selections", async () => {
    const { service } = build(
      [{ key: "many", type: "multiple_choice", title: "M", options }],
      (text) =>
        text.includes("jsonb_array_elements_text")
          ? [
              { value: "a", count: 5n },
              { value: "b", count: 4n },
            ]
          : text.includes("SurveyResponse")
            ? [{ count: 6n }]
            : [],
    )
    expect((await service.getResults("demo", "s1", {})).questions[0]).toMatchObject({
      answered: 6,
      distribution: [{ count: 5 }, { count: 4 }],
    })
  })

  it("applies the same filters to responses and events, always as parameters", async () => {
    const { service, prisma } = build([{ key: "ok", type: "boolean", title: "B" }], (text) =>
      text.includes("EventRecord")
        ? [
            { name: "survey_shown", people: 30n },
            { name: "survey_dismissed", people: 8n },
          ]
        : [],
    )
    const filter = {
      platform: "ios" as const,
      app_version: "1.0'; --",
      country_code: "CN",
      start_time: 10,
      end_time: 20,
    }

    const result = await service.getResults("demo", "s1", filter)

    expect(result).toMatchObject({ total_responses: 10, shown: 30, dismissed: 8 })
    expect(prisma.surveyResponse.count).toHaveBeenCalledWith({
      where: {
        surveyId: "s1",
        platform: "IOS",
        appVersion: "1.0'; --",
        countryCode: "CN",
        createdAt: { gte: 10, lte: 20 },
      },
    })
    const queries = prisma.$queryRaw.mock.calls.map(render)
    expect(queries).toHaveLength(2)
    for (const { text, values } of queries) {
      expect(text).not.toContain("--")
      expect(values).toEqual(expect.arrayContaining(["IOS", "1.0'; --", "CN", 10, 20]))
    }
    const events = queries.find(({ text }) => text.includes("EventRecord"))!
    expect(events.text).toContain(`"properties" @>`)
    expect(events.text).toContain(`"occurredAt" >=`)
    expect(events.values).toContain('{"survey_id":"s1"}')
  })

  it("builds the filter options from all responses, most frequent first", async () => {
    const { service, prisma } = build([{ key: "ok", type: "boolean", title: "B" }])
    prisma.surveyResponse.groupBy.mockImplementation(({ by }: { by: string[] }) =>
      Promise.resolve(
        by[0] === "platform"
          ? [
              { platform: "IOS", _count: { _all: 1 } },
              { platform: "WEB", _count: { _all: 4 } },
            ]
          : by[0] === "appVersion"
            ? [{ appVersion: "1.0", _count: { _all: 2 } }]
            : [
                { countryCode: "CN", _count: { _all: 3 }, _max: { countryName: "中国" } },
                { countryCode: "US", _count: { _all: 3 }, _max: { countryName: null } },
              ],
      ),
    )

    const { dimensions } = await service.getResults("demo", "s1", { platform: "web" })

    expect(dimensions).toEqual({
      platforms: [
        { value: "web", count: 4 },
        { value: "ios", count: 1 },
      ],
      app_versions: [{ value: "1.0", count: 2 }],
      countries: [
        { value: "CN", label: "中国", count: 3 },
        { value: "US", label: "US", count: 3 },
      ],
    })
    for (const [args] of prisma.surveyResponse.groupBy.mock.calls as unknown as Array<
      [{ where: object }]
    >) {
      expect(args.where).not.toHaveProperty("platform", "WEB")
      expect(args.where).not.toHaveProperty("createdAt")
    }
  })

  it("lists responses newest first", async () => {
    const { service, prisma } = build([{ key: "ok", type: "boolean", title: "B" }])
    prisma.surveyResponse.findMany.mockResolvedValue([
      {
        id: "r1",
        distinctId: "u1",
        answers: { ok: true },
        locale: null,
        appVersion: "1.0",
        platform: "MACOS",
        platformVersion: "26",
        countryCode: "CN",
        countryName: "中国",
        regionName: null,
        createdAt: 9,
      },
    ])

    expect(await service.findResponses("demo", "s1", { limit: 20, offset: 40 })).toEqual({
      total: 10,
      data: [
        {
          id: "r1",
          distinct_id: "u1",
          answers: { ok: true },
          locale: null,
          app_version: "1.0",
          platform: "macos",
          platform_version: "26",
          country_code: "CN",
          country_name: "中国",
          region_name: null,
          created_at: 9,
        },
      ],
    })
    expect(prisma.surveyResponse.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        skip: 40,
        take: 20,
        orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      }),
    )
  })

  it("rejects an inverted range and a survey of another project", async () => {
    const { service, prisma } = build([{ key: "ok", type: "boolean", title: "B" }])
    await expect(service.getResults("demo", "s1", { start_time: 2, end_time: 1 })).rejects.toThrow(
      BadRequestException,
    )
    prisma.survey.findFirst.mockResolvedValue(null)
    await expect(service.findResponses("demo", "s1", { limit: 1, offset: 0 })).rejects.toThrow(
      NotFoundException,
    )
  })
})
