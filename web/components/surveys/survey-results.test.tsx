import * as React from "react"
import { render, screen, waitFor, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { beforeEach, describe, expect, it, vi } from "vitest"

import { getSurveyResults, listSurveyResponses, type SurveyResponseItem } from "@/lib/surveys-api"

import { SurveyResultsView } from "./survey-results"
import { formatAnswer, responseRate, toResultFilters } from "./survey-results-utils"
import { buildResults, buildSurvey } from "./survey-test-fixtures"

vi.mock("@/lib/surveys-api", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/surveys-api")>()),
  getSurveyResults: vi.fn(),
  listSurveyResponses: vi.fn(),
}))

const mockedResults = vi.mocked(getSurveyResults)
const mockedResponses = vi.mocked(listSurveyResponses)

function buildResponse(overrides: Partial<SurveyResponseItem> = {}): SurveyResponseItem {
  return {
    id: "r1",
    distinct_id: "anon-1",
    answers: { score: 9, features: ["export", "sync"], comment: "希望支持离线" },
    locale: "zh-CN",
    app_version: "2.1.0",
    platform: "windows",
    platform_version: "11",
    country_code: "CN",
    country_name: "中国",
    region_name: null,
    created_at: 1774076400,
    ...overrides,
  }
}

function renderView() {
  return render(<SurveyResultsView projectKey="demo" survey={buildSurvey()} onBack={vi.fn()} />)
}

describe("SurveyResultsView", () => {
  beforeEach(() => {
    vi.resetAllMocks()
    window.localStorage.setItem("verhub-admin-token", "valid-token")
    mockedResults.mockResolvedValue(buildResults())
    mockedResponses.mockResolvedValue({ total: 1, data: [buildResponse()] })
  })

  it("显示回收率、平均分、NPS 与各档占比", async () => {
    renderView()

    expect(await screen.findByText("25.0%", { selector: "p" })).toBeInTheDocument()
    expect(screen.getByText("8.26")).toBeInTheDocument()
    expect(screen.getByText("45")).toBeInTheDocument()

    const bars = within(screen.getByRole("list", { name: "打几分？ 的分布" })).getAllByRole(
      "listitem",
    )
    expect(bars).toHaveLength(2)
    expect(bars[1]).toHaveTextContent("75.0%")
    expect(bars[1]).toHaveTextContent("15")
  })

  it("列出文本回答，并把选项 key 显示成文字", async () => {
    renderView()

    const answers = await screen.findByRole("list", { name: "文本回答" })
    expect(within(answers).getByText("希望支持离线")).toBeInTheDocument()
    expect(await screen.findByText("导出、同步")).toBeInTheDocument()
  })

  it("选了筛选后，统计与答卷都按它重新读取", async () => {
    const user = userEvent.setup()
    renderView()
    await screen.findByText("8.26")

    await user.selectOptions(screen.getByLabelText("平台"), "windows")

    await waitFor(() =>
      expect(mockedResults).toHaveBeenLastCalledWith(
        "valid-token",
        "demo",
        "survey-1",
        expect.objectContaining({ platform: "windows" }),
        expect.any(AbortSignal),
      ),
    )
    await waitFor(() =>
      expect(mockedResponses).toHaveBeenLastCalledWith(
        "valid-token",
        "demo",
        "survey-1",
        expect.objectContaining({ platform: "windows", offset: 0 }),
        expect.any(AbortSignal),
      ),
    )
  })

  it("展示记录少于提交数时不给出回收率", async () => {
    mockedResults.mockResolvedValue(buildResults({ shown: 3 }))
    renderView()

    expect(await screen.findByText("展示记录不全，无法计算")).toBeInTheDocument()
  })

  it("读取失败时显示原因", async () => {
    mockedResults.mockRejectedValue(new Error("服务不可用"))
    renderView()

    expect(await screen.findByText("服务不可用")).toBeInTheDocument()
  })
})

describe("结果换算", () => {
  it("回收率在没有展示或展示不全时为空", () => {
    expect(responseRate(0, 0)).toBeNull()
    expect(responseRate(5, 4)).toBeNull()
    expect(responseRate(1, 4)).toBe(25)
  })

  it("结束日期当天包含在内", () => {
    const { start_time, end_time } = toResultFilters({
      platform: "",
      appVersion: "",
      countryCode: "",
      startDate: "2026-12-19",
      endDate: "2026-12-19",
    })
    expect(start_time).toBe(new Date(2026, 11, 19).getTime() / 1000)
    expect(end_time).toBe(new Date(2026, 11, 20).getTime() / 1000 - 1)
  })

  it("答案转文字：未答为空，是否题用自定义文字", () => {
    const question = {
      key: "q",
      type: "boolean",
      title: "",
      description: null,
      required: true,
      true_label: "推荐",
      false_label: null,
    } as const
    expect(formatAnswer(question, undefined)).toBeNull()
    expect(formatAnswer(question, true)).toBe("推荐")
    expect(formatAnswer(question, false)).toBe("否")
  })
})
