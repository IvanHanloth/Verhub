import { beforeEach, describe, expect, it, vi } from "vitest"

import { ENDPOINT_LABELS } from "./analytics-api"
import { ApiError } from "./api-client"
import { countryOptions } from "./countries"
import {
  createSurvey,
  deleteSurvey,
  duplicateSurvey,
  getSurveyResults,
  listSurveyResponses,
  listSurveys,
  updateSurvey,
} from "./surveys-api"

const fetchMock = vi.fn()

function respond(body: unknown, status = 200) {
  fetchMock.mockImplementation(async () =>
    Response.json(body, { status, headers: { "content-type": "application/json" } }),
  )
}

function lastCall() {
  const [url, init] = fetchMock.mock.calls.at(-1) as [string, RequestInit]
  return {
    url,
    method: init.method,
    body: init.body === undefined ? undefined : JSON.parse(String(init.body)),
    authorization: (init.headers as Record<string, string>).Authorization,
  }
}

describe("surveys-api", () => {
  beforeEach(() => {
    fetchMock.mockReset()
    vi.stubGlobal("fetch", fetchMock)
    respond({})
  })

  it("列表只带有值的查询参数", async () => {
    await listSurveys("t", "demo", { limit: 10, offset: 0, status: "active", search: undefined })

    expect(lastCall()).toMatchObject({
      url: "/api/v1/admin/projects/demo/surveys?limit=10&offset=0&status=active",
      method: "GET",
      authorization: "Bearer t",
    })
  })

  it("增删改与复制走对应的方法和路径", async () => {
    await createSurvey("t", "demo", { key: "a" } as never)
    expect(lastCall()).toMatchObject({
      url: "/api/v1/admin/projects/demo/surveys",
      method: "POST",
      body: { key: "a" },
    })

    await updateSurvey("t", "demo", "s1", { status: "paused" })
    expect(lastCall()).toMatchObject({
      url: "/api/v1/admin/projects/demo/surveys/s1",
      method: "PATCH",
      body: { status: "paused" },
    })

    await duplicateSurvey("t", "demo", "s1")
    expect(lastCall()).toMatchObject({
      url: "/api/v1/admin/projects/demo/surveys/s1/duplicate",
      method: "POST",
    })

    await deleteSurvey("t", "demo", "s1")
    expect(lastCall()).toMatchObject({
      url: "/api/v1/admin/projects/demo/surveys/s1",
      method: "DELETE",
    })
  })

  it("结果没有筛选时不带问号，答卷列表带筛选与分页", async () => {
    await getSurveyResults("t", "demo", "s1")
    expect(lastCall().url).toBe("/api/v1/admin/projects/demo/surveys/s1/results")

    await listSurveyResponses("t", "demo", "s1", {
      limit: 20,
      offset: 20,
      platform: "ios",
      country_code: undefined,
      start_time: 100,
    })
    expect(lastCall().url).toBe(
      "/api/v1/admin/projects/demo/surveys/s1/responses?limit=20&offset=20&platform=ios&start_time=100",
    )
  })

  it("服务端拒绝时抛出带状态码的错误", async () => {
    respond({ message: "Survey key already exists" }, 409)

    const error = await createSurvey("t", "demo", {} as never).catch((cause: unknown) => cause)

    expect(error).toBeInstanceOf(ApiError)
    expect(error).toMatchObject({ status: 409, message: "Survey key already exists" })
  })

  it("请求统计认得调查的两个公开端点", () => {
    expect(ENDPOINT_LABELS.SURVEY_LIST).toBe("调查清单")
    expect(ENDPOINT_LABELS.SURVEY_SUBMIT).toBe("调查提交")
  })

  it("国家选项是不重复的两位大写码", () => {
    const codes = countryOptions().map((item) => item.value)
    expect(new Set(codes).size).toBe(249)
    expect(codes).toHaveLength(249)
    expect(codes.every((code) => /^[A-Z]{2}$/.test(code))).toBe(true)
  })
})
