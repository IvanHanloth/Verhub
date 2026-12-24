import "reflect-metadata"
import { BadRequestException, ValidationPipe, type Type } from "@nestjs/common"

import { CreateSurveyDto } from "./create-survey.dto"
import { QueryPublicSurveysDto, SubmitSurveyResponseDto } from "./public-survey.dto"
import { QuerySurveyResponsesDto, QuerySurveysDto } from "./query-surveys.dto"
import { UpdateSurveyDto } from "./update-survey.dto"

/** 与 main.ts 相同的校验管道。 */
const pipe = new ValidationPipe({ whitelist: true, transform: true, forbidUnknownValues: false })

function parse<T>(metatype: Type<T>, value: unknown): Promise<T> {
  return pipe.transform(value, { type: "body", metatype })
}

const VALID = { key: "nps", title: "T", questions: [{ key: "q", type: "text", title: "Q" }] }

describe("CreateSurveyDto", () => {
  it("normalizes and passes free-form structures through intact", async () => {
    const questions = [{ key: "q", type: "text", title: "Q", unexpected: 1 }]
    const dto = await parse(CreateSurveyDto, {
      ...VALID,
      key: " NPS-2026 ",
      questions,
      platforms: ["Windows"],
      countries: [" cn "],
      trigger: { type: "event", event: "a", properties: { x: 1 } },
      translations: [{ locale: "en", questions: { q: { title: "Q" } } }],
    })

    expect(dto).toMatchObject({
      key: "nps-2026",
      questions,
      platforms: ["windows"],
      countries: ["CN"],
      trigger: { type: "event", event: "a", properties: { x: 1 } },
      translations: [{ locale: "en", questions: { q: { title: "Q" } } }],
    })
  })

  it("keeps trigger conditions named after Object.prototype members", async () => {
    const dto = await parse(CreateSurveyDto, {
      ...VALID,
      trigger: { type: "event", event: "a", properties: { toString: 1 } },
    })
    expect(Object.entries(dto.trigger!.properties!)).toEqual([["toString", 1]])
  })

  it.each([
    ["an invalid key", { key: "-x" }],
    ["a blank title", { title: " " }],
    ["missing questions", { questions: undefined }],
    ["an unknown status", { status: "archived" }],
    ["an unknown trigger type", { trigger: { type: "timer" } }],
    ["a trigger count of 0", { trigger: { type: "event", event: "a", count: 0 } }],
    ["a delay over ten minutes", { trigger: { type: "startup", delay_seconds: 601 } }],
    ["a three-letter country", { countries: ["CHN"] }],
    ["a sample share of 0", { sample_percent: 0 }],
    ["a response limit of 0", { max_responses: 0 }],
    ["a null platform list", { platforms: null }],
    ["an out-of-range time", { starts_at: 2 ** 31 }],
    ["an unparseable version", { min_comparable_version: "v1" }],
  ])("rejects %s", async (_name, patch) => {
    await expect(parse(CreateSurveyDto, { ...VALID, ...patch })).rejects.toThrow(
      BadRequestException,
    )
  })
})

describe("UpdateSurveyDto", () => {
  it("accepts any subset and null for clearable fields", async () => {
    await expect(parse(UpdateSurveyDto, {})).resolves.toBeInstanceOf(UpdateSurveyDto)
    await expect(
      parse(UpdateSurveyDto, {
        description: null,
        max_responses: null,
        starts_at: null,
        ends_at: null,
        min_comparable_version: null,
      }),
    ).resolves.toMatchObject({ description: null, max_responses: null })
  })

  it.each(["title", "key", "status", "questions", "trigger", "locales", "translations"])(
    "rejects null for %s",
    async (field) => {
      await expect(parse(UpdateSurveyDto, { [field]: null })).rejects.toThrow(BadRequestException)
    },
  )
})

describe("query DTOs", () => {
  it("applies paging defaults and converts numbers", async () => {
    await expect(parse(QuerySurveysDto, { search: " " })).resolves.toEqual(
      expect.objectContaining({ limit: 20, offset: 0, search: undefined }),
    )
    await expect(
      parse(QuerySurveyResponsesDto, { limit: "5", start_time: "10", platform: "IOS" }),
    ).resolves.toMatchObject({ limit: 5, offset: 0, start_time: 10, platform: "ios" })
  })

  it("requires a distinct_id on the public side", async () => {
    await expect(parse(QueryPublicSurveysDto, {})).rejects.toThrow(BadRequestException)
    await expect(parse(SubmitSurveyResponseDto, { distinct_id: "u", answers: [] })).rejects.toThrow(
      BadRequestException,
    )
    await expect(
      parse(SubmitSurveyResponseDto, { distinct_id: "u", answers: { q: ["a"] } }),
    ).resolves.toMatchObject({ answers: { q: ["a"] } })
    await expect(
      parse(SubmitSurveyResponseDto, { distinct_id: "u", answers: { q: "x".repeat(20_000) } }),
    ).rejects.toThrow(BadRequestException)
  })
})
