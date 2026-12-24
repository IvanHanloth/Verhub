import * as React from "react"
import { act, render, renderHook, screen, waitFor, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { toast } from "sonner"
import { beforeEach, describe, expect, it, vi } from "vitest"

import { useSharedProjectSelection } from "@/hooks/use-shared-project-selection"
import { listEventDefinitions } from "@/lib/events-api"
import { listProjectLocales, listProjects } from "@/lib/projects-api"
import {
  createSurvey,
  deleteSurvey,
  duplicateSurvey,
  listSurveys,
  updateSurvey,
  type SurveyItem,
} from "@/lib/surveys-api"

import { buildSurvey } from "./survey-test-fixtures"
import { SurveysDashboard } from "./surveys-dashboard"

vi.mock("@/lib/projects-api", () => ({ listProjects: vi.fn(), listProjectLocales: vi.fn() }))
vi.mock("@/lib/events-api", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/events-api")>()),
  listEventDefinitions: vi.fn(),
}))
vi.mock("@/lib/surveys-api", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/surveys-api")>()),
  listSurveys: vi.fn(),
  createSurvey: vi.fn(),
  updateSurvey: vi.fn(),
  deleteSurvey: vi.fn(),
  duplicateSurvey: vi.fn(),
}))
vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }))

const mockedList = vi.mocked(listSurveys)
const mockedCreate = vi.mocked(createSurvey)
const mockedUpdate = vi.mocked(updateSurvey)

async function renderWith(...surveys: SurveyItem[]) {
  mockedList.mockResolvedValue({ total: surveys.length, data: surveys })
  render(<SurveysDashboard />)
  await waitFor(() => expect(mockedList).toHaveBeenCalled())
  if (surveys[0]) {
    await screen.findAllByText(surveys[0].title)
  }
  return userEvent.setup()
}

describe("SurveysDashboard", () => {
  beforeEach(() => {
    vi.resetAllMocks()
    window.localStorage.clear()
    window.localStorage.setItem("verhub-admin-token", "valid-token")
    vi.mocked(listProjects).mockResolvedValue({
      total: 1,
      data: [{ id: "p1", project_key: "demo", name: "Demo" }],
    } as never)
    vi.mocked(listProjectLocales).mockResolvedValue({
      data: [{ locale: "en-US", aliases: [], label: "English", created_at: 1 }],
    })
    vi.mocked(listEventDefinitions).mockResolvedValue({ total: 0, data: [] })
    vi.mocked(deleteSurvey).mockResolvedValue({ success: true })
    mockedCreate.mockResolvedValue(buildSurvey())
    mockedUpdate.mockResolvedValue(buildSurvey())
    vi.spyOn(window, "confirm").mockReturnValue(true)
  })

  it("新建时什么都不改也能直接创建草稿，定向默认折叠", async () => {
    const user = await renderWith()
    await user.click(screen.getByRole("button", { name: "新建调查" }))
    const dialog = await screen.findByRole("dialog")

    expect(within(dialog).getByRole("button", { name: "弹给谁" })).toHaveAttribute(
      "aria-expanded",
      "false",
    )
    expect(within(dialog).queryByLabelText(/抽样比例/)).not.toBeInTheDocument()

    await user.click(within(dialog).getByRole("button", { name: "创建草稿" }))

    await waitFor(() => expect(mockedCreate).toHaveBeenCalledTimes(1))
    expect(mockedCreate.mock.calls[0]?.[2]).toMatchObject({
      status: "draft",
      questions: [{ key: "q1", type: "rating" }],
      trigger: { type: "startup" },
    })
  })

  it("勾选立即发布后按 active 创建；单选题与译文一并提交", async () => {
    const user = await renderWith()
    await user.click(screen.getByRole("button", { name: "新建调查" }))
    const dialog = await screen.findByRole("dialog")

    await user.selectOptions(within(dialog).getByLabelText("题型"), "single_choice")
    await user.type(within(dialog).getByLabelText("选项 1 文字"), "搜索")
    await user.type(within(dialog).getByLabelText("选项 2 文字"), "朋友推荐")

    await user.click(await within(dialog).findByRole("tab", { name: "English（en-US）" }))
    await user.type(within(dialog).getByLabelText("译文标题"), "Survey")
    await user.type(within(dialog).getByLabelText("选项 2"), "Friends")

    await user.click(within(dialog).getByRole("checkbox", { name: "创建后立即发布" }))
    await user.click(within(dialog).getByRole("button", { name: "创建并发布" }))

    await waitFor(() => expect(mockedCreate).toHaveBeenCalled())
    expect(mockedCreate.mock.calls[0]?.[2]).toMatchObject({
      status: "active",
      questions: [
        {
          type: "single_choice",
          options: [
            { key: "o1", label: "搜索" },
            { key: "o2", label: "朋友推荐" },
          ],
        },
      ],
      translations: [
        {
          locale: "en-US",
          title: "Survey",
          description: null,
          questions: { q1: { options: { o2: "Friends" } } },
        },
      ],
    })
  })

  it("校验不通过时提示原因，不发请求", async () => {
    const user = await renderWith()
    await user.click(screen.getByRole("button", { name: "新建调查" }))
    const dialog = await screen.findByRole("dialog")

    await user.click(within(dialog).getByRole("button", { name: "事件发生时" }))
    await user.click(within(dialog).getByRole("button", { name: "创建草稿" }))

    expect(toast.error).toHaveBeenCalledWith("请填写触发事件名。")
    expect(mockedCreate).not.toHaveBeenCalled()
  })

  it("发布过的调查锁住题目结构，文字仍可改", async () => {
    const survey = buildSurvey({ status: "active", questions_locked: true, published_at: 1 })
    const user = await renderWith(survey)
    await user.click(screen.getByRole("button", { name: "编辑" }))
    const dialog = await screen.findByRole("dialog")

    expect(within(dialog).getByRole("button", { name: "添加题目" })).toBeDisabled()
    const choice = within(within(dialog).getByRole("group", { name: "第 2 题" }))
    for (const label of ["题型", /^题目 key/, /^最多可选/, "必答", "选项 1 key", /随机排列/]) {
      expect(choice.getByLabelText(label)).toBeDisabled()
    }
    for (const name of ["删除第 2 题", "上移第 2 题", "删除选项 1", "下移选项 1", "添加选项"]) {
      expect(choice.getByRole("button", { name })).toBeDisabled()
    }

    expect(choice.getByLabelText("选项 1 文字")).toBeEnabled()
    const title = choice.getByLabelText("题目")
    await user.clear(title)
    await user.type(title, "最常用的功能？")
    await user.click(within(dialog).getByRole("button", { name: "保存修改" }))

    await waitFor(() => expect(mockedUpdate).toHaveBeenCalled())
    const [, projectKey, id, input] = mockedUpdate.mock.calls[0]!
    expect([projectKey, id]).toEqual(["demo", "survey-1"])
    // 结构原样回传，只有题目文字变了
    expect(input.questions).toEqual([
      survey.questions[0],
      { ...survey.questions[1], title: "最常用的功能？" },
      survey.questions[2],
    ])
    expect(input).not.toHaveProperty("status")
  })

  it("锁定提示里的复制会打开新草稿，题目可以编辑", async () => {
    vi.mocked(duplicateSurvey).mockResolvedValue(
      buildSurvey({ id: "survey-2", key: "nps-copy", title: "副本" }),
    )
    const user = await renderWith(
      buildSurvey({ status: "ended", questions_locked: true, published_at: 1 }),
    )
    await user.click(screen.getByRole("button", { name: "编辑" }))
    await user.click(
      within(await screen.findByRole("dialog")).getByRole("button", { name: "复制成新调查" }),
    )

    expect(await screen.findByDisplayValue("nps-copy")).toBeInTheDocument()
    const dialog = screen.getByRole("dialog")
    expect(within(dialog).queryByRole("button", { name: "复制成新调查" })).not.toBeInTheDocument()
    expect(within(dialog).getAllByLabelText("题型")[0]).toBeEnabled()
  })

  it.each([
    ["draft", "发布", "active"],
    ["active", "暂停", "paused"],
    ["active", "结束", "ended"],
    ["paused", "恢复", "active"],
    ["ended", "重新开始", "active"],
  ] as const)("%s 状态点「%s」转为 %s", async (status, label, target) => {
    const user = await renderWith(buildSurvey({ status }))
    await user.click(screen.getByRole("button", { name: label }))

    await waitFor(() =>
      expect(mockedUpdate).toHaveBeenCalledWith("valid-token", "demo", "survey-1", {
        status: target,
      }),
    )
  })

  it("取消确认就不发布", async () => {
    vi.mocked(window.confirm).mockReturnValue(false)
    const user = await renderWith(buildSurvey())
    await user.click(screen.getByRole("button", { name: "发布" }))

    expect(window.confirm).toHaveBeenCalled()
    expect(mockedUpdate).not.toHaveBeenCalled()
  })

  it("写操作途中切换项目，不打开旧项目的副本，也不用旧列表覆盖", async () => {
    let finish: (survey: SurveyItem) => void = () => undefined
    vi.mocked(duplicateSurvey).mockReturnValue(
      new Promise((resolve) => {
        finish = resolve
      }),
    )
    vi.mocked(listProjects).mockResolvedValue({
      total: 2,
      data: [
        { id: "p1", project_key: "demo", name: "Demo" },
        { id: "p2", project_key: "other", name: "Other" },
      ],
    } as never)
    const user = await renderWith(buildSurvey())
    await user.click(screen.getByRole("button", { name: "复制" }))

    const selection = renderHook(() => useSharedProjectSelection())
    act(() => selection.result.current.setSelectedProjectKey("other"))
    await waitFor(() => expect(mockedList.mock.lastCall?.[1]).toBe("other"))
    const calls = mockedList.mock.calls.length

    await act(async () => finish(buildSurvey({ id: "survey-2", key: "nps-copy" })))
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument()
    expect(mockedList).toHaveBeenCalledTimes(calls)
  })

  it("末页最后一条不再符合筛选时翻回上一页", async () => {
    const user = await renderWith(buildSurvey())
    mockedList.mockImplementation(async (_token, _project, query) => ({
      total: 11,
      data: query?.offset ? [buildSurvey({ title: "末页" })] : [buildSurvey({ title: "首页" })],
    }))
    await user.selectOptions(screen.getByLabelText("状态"), "draft")
    await screen.findAllByText("首页")
    await user.click(screen.getByRole("button", { name: /下一页/ }))
    await screen.findAllByText("末页")

    mockedList.mockImplementation(async (_token, _project, query) => ({
      total: 10,
      data: query?.offset ? [] : [buildSurvey({ title: "首页" })],
    }))
    await user.click(screen.getByRole("button", { name: "发布" }))
    expect((await screen.findAllByText("首页")).length).toBeGreaterThan(0)
  })

  it("按状态筛选时带上参数", async () => {
    const user = await renderWith(buildSurvey())
    await user.selectOptions(screen.getByLabelText("状态"), "paused")

    await waitFor(() =>
      expect(mockedList).toHaveBeenLastCalledWith(
        "valid-token",
        "demo",
        { limit: 10, offset: 0, status: "paused", search: undefined },
        expect.any(AbortSignal),
      ),
    )
  })
})
