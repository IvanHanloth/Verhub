import * as React from "react"
import { render, screen, waitFor, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { beforeEach, describe, expect, it, vi } from "vitest"
import { toast } from "sonner"

import { listProjects, listProjectLocales } from "@/lib/projects-api"
import { getTranslationConfig, translateContent } from "@/lib/translation-api"
import {
  checkVersionUpdate,
  listVersions,
  createVersion,
  deleteVersion,
  getVersion,
  updateVersion,
  importVersionsFromGithubReleases,
  previewVersionFromGithubRelease,
  upsertVersionByVersion,
} from "@/lib/versions-api"

import { VersionsDashboard } from "./versions-dashboard"

vi.mock("@/lib/projects-api", () => ({
  listProjects: vi.fn(),
  listProjectLocales: vi.fn(),
}))

vi.mock("@/lib/translation-api", () => ({
  getTranslationConfig: vi.fn(),
  translateContent: vi.fn(),
}))

vi.mock("@/lib/versions-api", () => ({
  checkVersionUpdate: vi.fn(),
  listVersions: vi.fn(),
  createVersion: vi.fn(),
  deleteVersion: vi.fn(),
  getVersion: vi.fn(),
  updateVersion: vi.fn(),
  importVersionsFromGithubReleases: vi.fn(),
  previewVersionFromGithubRelease: vi.fn(),
  upsertVersionByVersion: vi.fn(),
}))

vi.mock("sonner", () => ({
  toast: {
    success: vi.fn(),
    error: vi.fn(),
  },
}))

const mockedListProjects = vi.mocked(listProjects)
const mockedListProjectLocales = vi.mocked(listProjectLocales)
const mockedGetTranslationConfig = vi.mocked(getTranslationConfig)
const mockedTranslateContent = vi.mocked(translateContent)

/** 只有翻译按钮读这份配置，其余字段用不到。 */
function translationConfig(enabled: boolean) {
  return { enabled, configured: enabled } as never
}
const mockedCheckVersionUpdate = vi.mocked(checkVersionUpdate)
const mockedListVersions = vi.mocked(listVersions)
const mockedCreateVersion = vi.mocked(createVersion)
const mockedDeleteVersion = vi.mocked(deleteVersion)
const mockedGetVersion = vi.mocked(getVersion)
const mockedUpdateVersion = vi.mocked(updateVersion)
const mockedImportVersionsFromGithubReleases = vi.mocked(importVersionsFromGithubReleases)
const mockedPreviewVersionFromGithubRelease = vi.mocked(previewVersionFromGithubRelease)
const mockedUpsertVersionByVersion = vi.mocked(upsertVersionByVersion)
const mockedToastSuccess = vi.mocked(toast.success)
const mockedToastError = vi.mocked(toast.error)

describe("VersionsDashboard", () => {
  beforeEach(() => {
    window.localStorage.clear()
    window.localStorage.setItem("verhub-admin-token", "valid-token")

    mockedListProjects.mockReset()
    mockedListVersions.mockReset()
    mockedCheckVersionUpdate.mockReset()
    mockedCreateVersion.mockReset()
    mockedDeleteVersion.mockReset()
    mockedGetVersion.mockReset()
    mockedUpdateVersion.mockReset()
    mockedImportVersionsFromGithubReleases.mockReset()
    mockedPreviewVersionFromGithubRelease.mockReset()
    mockedUpsertVersionByVersion.mockReset()
    mockedToastSuccess.mockReset()
    mockedToastError.mockReset()
    mockedListProjectLocales.mockReset()
    mockedGetTranslationConfig.mockReset()
    mockedTranslateContent.mockReset()

    mockedListProjectLocales.mockResolvedValue({ data: [] })
    mockedGetTranslationConfig.mockResolvedValue(translationConfig(false))

    mockedListProjects.mockResolvedValue({
      total: 1,
      data: [
        {
          id: "project-1",
          project_key: "verhub",
          name: "Verhub",
          repo_url: null,
          description: null,
          author: null,
          author_homepage_url: null,
          icon_url: null,
          website_url: null,
          docs_url: null,
          published_at: null,
          created_at: Math.floor(Date.parse("2026-01-01T00:00:00.000Z") / 1000),
          updated_at: Math.floor(Date.parse("2026-01-01T00:00:00.000Z") / 1000),
        },
      ],
    })

    mockedListVersions.mockResolvedValue({
      total: 1,
      data: [
        {
          id: "version-1",
          version: "1.0.0",
          comparable_version: "1.0.0",
          title: "稳定版",
          content: "old content",
          download_url: "https://example.com/1.0.0",
          download_links: [{ url: "https://example.com/1.0.0", name: "Web 包", platform: "web" }],
          forced: false,
          is_latest: true,
          is_preview: false,
          platform: "web",
          custom_data: null,
          published_at: Math.floor(Date.parse("2026-01-01T00:00:00.000Z") / 1000),
          created_at: Math.floor(Date.parse("2026-01-01T00:00:00.000Z") / 1000),
        },
      ],
    })

    mockedUpdateVersion.mockResolvedValue({
      id: "version-1",
      version: "1.0.0",
      comparable_version: "1.0.0",
      title: "稳定版-更新",
      content: "new content",
      download_url: "https://example.com/1.0.0",
      download_links: [{ url: "https://example.com/1.0.0", name: "Web 包", platform: "web" }],
      forced: false,
      is_latest: true,
      is_preview: false,
      platform: "web",
      custom_data: null,
      published_at: Math.floor(Date.parse("2026-01-01T00:00:00.000Z") / 1000),
      created_at: Math.floor(Date.parse("2026-01-01T00:00:00.000Z") / 1000),
    })

    mockedDeleteVersion.mockResolvedValue({ success: true })
    mockedCheckVersionUpdate.mockResolvedValue({
      should_update: true,
      required: false,
      reason_codes: ["newer_version_available"],
      current_version: "1.0.0",
      current_comparable_version: "1.0.0",
      latest_version: {
        id: "version-latest",
        version: "1.1.0",
        comparable_version: "1.1.0",
        title: "latest",
        content: null,
        download_url: null,
        download_links: [],
        forced: false,
        is_latest: true,
        is_preview: false,
        platform: null,
        custom_data: null,
        published_at: 1774087200,
        created_at: 1774087200,
      },
      latest_preview_version: null,
      target_version: {
        id: "version-latest",
        version: "1.1.0",
        comparable_version: "1.1.0",
        title: "latest",
        content: null,
        download_url: null,
        download_links: [],
        forced: false,
        is_latest: true,
        is_preview: false,
        platform: null,
        custom_data: null,
        published_at: 1774087200,
        created_at: 1774087200,
      },
      milestone: {
        current: false,
        latest: false,
        target_is_milestone: false,
      },
    })
    mockedImportVersionsFromGithubReleases.mockResolvedValue({
      imported: 2,
      skipped: 1,
      scanned: 3,
    })

    mockedPreviewVersionFromGithubRelease.mockResolvedValue({
      version: "1.2.3",
      comparable_version: "1.2.3",
      title: "Verhub v1.2.3",
      content: "release note",
      download_url: "https://downloads.example.com/verhub-1.2.3.zip",
      download_links: [
        { url: "https://downloads.example.com/verhub-1.2.3.zip", name: "verhub-1.2.3.zip" },
      ],
      forced: false,
      platform: "web",
      is_latest: false,
      is_preview: true,
      published_at: 1774087200,
      custom_data: { source: "github-release" },
    })
  })

  it("imports version history from github and shows summary", async () => {
    const user = userEvent.setup()

    mockedListProjects.mockResolvedValue({
      total: 1,
      data: [
        {
          id: "project-1",
          project_key: "verhub",
          name: "Verhub",
          repo_url: "https://github.com/octocat/Hello-World",
          description: null,
          author: null,
          author_homepage_url: null,
          icon_url: null,
          website_url: null,
          docs_url: null,
          published_at: null,
          created_at: Math.floor(Date.parse("2026-01-01T00:00:00.000Z") / 1000),
          updated_at: Math.floor(Date.parse("2026-01-01T00:00:00.000Z") / 1000),
        },
      ],
    })

    render(React.createElement(VersionsDashboard))

    await screen.findAllByText("1.0.0")
    await user.click(screen.getByRole("button", { name: "同步历史版本" }))

    await waitFor(() => {
      expect(mockedImportVersionsFromGithubReleases).toHaveBeenCalledWith("valid-token", "verhub")
    })
    expect(mockedToastSuccess).toHaveBeenCalledWith(
      "历史版本导入完成：新增 2 条，跳过 1 条，共扫描 3 条。",
    )
  })

  it("edits existing version and submits update", async () => {
    const user = userEvent.setup()
    const scrollSpy = vi.spyOn(window, "scrollTo").mockImplementation(() => undefined)
    render(React.createElement(VersionsDashboard))

    await screen.findAllByText("1.0.0")
    await user.click(screen.getByRole("button", { name: "编辑版本" }))
    expect(scrollSpy).not.toHaveBeenCalled()

    const dialog = screen.getByRole("dialog")
    // 窄屏铺满整屏，sm 起才回到限高的居中卡片。
    expect(dialog.className).toContain("h-dvh")
    expect(dialog.className).toContain("sm:max-h-[calc(100dvh-2rem)]")

    const dialogBody = dialog.querySelector('[data-slot="dialog-body"]')
    expect(dialogBody).not.toBeNull()
    expect(dialogBody?.className).toContain("overflow-y-auto")

    const titleInput = screen.getByLabelText("版本标题")
    await user.clear(titleInput)
    await user.type(titleInput, "稳定版-更新")

    await user.click(screen.getByRole("button", { name: "保存版本" }))

    await waitFor(() => {
      expect(mockedUpdateVersion).toHaveBeenCalledWith(
        "valid-token",
        "verhub",
        "version-1",
        expect.objectContaining({
          version: "1.0.0",
          title: "稳定版-更新",
          download_url: "https://example.com/1.0.0",
        }),
      )
    })
    expect(mockedToastSuccess).toHaveBeenCalledWith(
      "版本已更新。之前的 latest 版本标记已自动重置。",
    )
    scrollSpy.mockRestore()
  })

  it("keeps previously selected project from shared storage", async () => {
    window.localStorage.setItem("verhub.admin.selectedProjectKey", "client")

    mockedListProjects.mockResolvedValueOnce({
      total: 2,
      data: [
        {
          id: "project-1",
          project_key: "verhub",
          name: "Verhub",
          repo_url: null,
          description: null,
          author: null,
          author_homepage_url: null,
          icon_url: null,
          website_url: null,
          docs_url: null,
          published_at: null,
          created_at: Math.floor(Date.parse("2026-01-01T00:00:00.000Z") / 1000),
          updated_at: Math.floor(Date.parse("2026-01-01T00:00:00.000Z") / 1000),
        },
        {
          id: "project-2",
          project_key: "client",
          name: "Client",
          repo_url: null,
          description: null,
          author: null,
          author_homepage_url: null,
          icon_url: null,
          website_url: null,
          docs_url: null,
          published_at: null,
          created_at: Math.floor(Date.parse("2026-01-01T00:00:00.000Z") / 1000),
          updated_at: Math.floor(Date.parse("2026-01-01T00:00:00.000Z") / 1000),
        },
      ],
    })

    // 项目选择器已移到侧边栏，这里验证共享选中值仍然决定加载哪个项目的版本。
    render(React.createElement(VersionsDashboard))

    await waitFor(() => {
      expect(mockedListVersions).toHaveBeenCalledWith(
        "valid-token",
        "client",
        expect.anything(),
        expect.anything(),
      )
    })
    expect(window.localStorage.getItem("verhub.admin.selectedProjectKey")).toBe("client")
  })

  it("copies version config into form for creating a new record", async () => {
    const user = userEvent.setup()
    const scrollSpy = vi.spyOn(window, "scrollTo").mockImplementation(() => undefined)
    render(React.createElement(VersionsDashboard))

    await screen.findAllByText("1.0.0")
    await user.click(screen.getByRole("button", { name: "复制配置" }))
    expect(scrollSpy).not.toHaveBeenCalled()

    // 复制配置直接把新建弹窗顶出来，省掉“复制完还要自己去点新增”的一步。
    const dialog = await screen.findByRole("dialog")
    expect(within(dialog).getByPlaceholderText("例如：2.3.0")).toHaveValue("1.0.0")
    expect(within(dialog).getByDisplayValue("稳定版")).toBeInTheDocument()
    expect(within(dialog).getByRole("button", { name: "发布版本" })).toBeInTheDocument()
    scrollSpy.mockRestore()
  })

  it("强制 / 里程碑 / 废弃三列渲染成勾与叉", async () => {
    mockedListVersions.mockResolvedValue({
      total: 1,
      data: [
        {
          id: "version-flags",
          version: "1.0.0",
          comparable_version: "1.0.0",
          title: "稳定版",
          content: null,
          download_url: null,
          download_links: [],
          forced: true,
          is_latest: false,
          is_preview: false,
          is_milestone: false,
          is_deprecated: true,
          platform: "web",
          custom_data: null,
          published_at: 1774087200,
          created_at: 1774087200,
        },
      ],
    })

    render(React.createElement(VersionsDashboard))

    // 强制与废弃为是（两个勾），里程碑为否（一个叉）。
    await waitFor(() => {
      expect(screen.getAllByLabelText("是")).toHaveLength(2)
    })
    expect(screen.getAllByLabelText("否")).toHaveLength(1)
  })

  it("deletes version from list", async () => {
    const user = userEvent.setup()
    vi.spyOn(window, "confirm").mockReturnValue(true)

    render(React.createElement(VersionsDashboard))

    await screen.findAllByText("1.0.0")
    await user.click(screen.getByRole("button", { name: "删除版本" }))

    await waitFor(() => {
      expect(mockedDeleteVersion).toHaveBeenCalledWith("valid-token", "verhub", "version-1")
    })
  })

  it("prefills form from github release preview", async () => {
    const user = userEvent.setup()

    mockedListProjects.mockResolvedValue({
      total: 1,
      data: [
        {
          id: "project-1",
          project_key: "verhub",
          name: "Verhub",
          repo_url: "https://github.com/octocat/Hello-World",
          description: null,
          author: null,
          author_homepage_url: null,
          icon_url: null,
          website_url: null,
          docs_url: null,
          published_at: null,
          created_at: Math.floor(Date.parse("2026-01-01T00:00:00.000Z") / 1000),
          updated_at: Math.floor(Date.parse("2026-01-01T00:00:00.000Z") / 1000),
        },
      ],
    })

    render(React.createElement(VersionsDashboard))

    await screen.findAllByText("1.0.0")
    await user.click(screen.getByRole("button", { name: "新增版本" }))
    const dialog = await screen.findByRole("dialog")
    await user.click(within(dialog).getByRole("button", { name: "按版本号获取 Release 信息" }))

    await waitFor(() => {
      expect(mockedPreviewVersionFromGithubRelease).toHaveBeenCalledWith("valid-token", "verhub", {
        tag: undefined,
      })
    })

    expect(within(dialog).getByPlaceholderText("例如：2.3.0")).toHaveValue("1.2.3")
    expect(within(dialog).getByPlaceholderText("例如：2.3.0-rc.1")).toHaveValue("1.2.3")
    expect(within(dialog).getByDisplayValue("Verhub v1.2.3")).toBeInTheDocument()
    expect(within(dialog).getByLabelText("预发布版本")).toBeChecked()
  })

  it("syncs the latest github release into the version list", async () => {
    const user = userEvent.setup()

    mockedListProjects.mockResolvedValue({
      total: 1,
      data: [
        {
          id: "project-1",
          project_key: "verhub",
          name: "Verhub",
          repo_url: "https://github.com/octocat/Hello-World",
          description: null,
          author: null,
          author_homepage_url: null,
          icon_url: null,
          website_url: null,
          docs_url: null,
          published_at: null,
          created_at: Math.floor(Date.parse("2026-01-01T00:00:00.000Z") / 1000),
          updated_at: Math.floor(Date.parse("2026-01-01T00:00:00.000Z") / 1000),
        },
      ],
    })

    render(React.createElement(VersionsDashboard))

    await screen.findAllByText("1.0.0")
    await user.click(screen.getByRole("button", { name: "同步最新 Release" }))

    // 走 upsert：同一个 Release 反复同步不应该撞版本号唯一约束。
    await waitFor(() => {
      expect(mockedUpsertVersionByVersion).toHaveBeenCalledWith(
        "valid-token",
        "verhub",
        "1.2.3",
        expect.objectContaining({ version: "1.2.3", title: "Verhub v1.2.3" }),
      )
    })
    expect(mockedToastSuccess).toHaveBeenCalledWith("已同步最新 Release 1.2.3。")
  })

  it("requests specified release tag when version input is provided", async () => {
    const user = userEvent.setup()

    mockedListProjects.mockResolvedValue({
      total: 1,
      data: [
        {
          id: "project-1",
          project_key: "verhub",
          name: "Verhub",
          repo_url: "https://github.com/octocat/Hello-World",
          description: null,
          author: null,
          author_homepage_url: null,
          icon_url: null,
          website_url: null,
          docs_url: null,
          published_at: null,
          created_at: Math.floor(Date.parse("2026-01-01T00:00:00.000Z") / 1000),
          updated_at: Math.floor(Date.parse("2026-01-01T00:00:00.000Z") / 1000),
        },
      ],
    })

    render(React.createElement(VersionsDashboard))

    await screen.findAllByText("1.0.0")
    await user.click(screen.getByRole("button", { name: "新增版本" }))
    const dialog = await screen.findByRole("dialog")
    const versionInput = within(dialog).getByPlaceholderText("例如：2.3.0")
    await user.clear(versionInput)
    await user.type(versionInput, "v2.0.0-beta.1")
    await user.click(within(dialog).getByRole("button", { name: "按版本号获取 Release 信息" }))

    await waitFor(() => {
      expect(mockedPreviewVersionFromGithubRelease).toHaveBeenCalledWith("valid-token", "verhub", {
        tag: "v2.0.0-beta.1",
      })
    })
  })

  it("shows explicit toast when github release fetch fails", async () => {
    const user = userEvent.setup()

    mockedListProjects.mockResolvedValue({
      total: 1,
      data: [
        {
          id: "project-1",
          project_key: "verhub",
          name: "Verhub",
          repo_url: "https://github.com/octocat/Hello-World",
          description: null,
          author: null,
          author_homepage_url: null,
          icon_url: null,
          website_url: null,
          docs_url: null,
          published_at: null,
          created_at: Math.floor(Date.parse("2026-01-01T00:00:00.000Z") / 1000),
          updated_at: Math.floor(Date.parse("2026-01-01T00:00:00.000Z") / 1000),
        },
      ],
    })
    mockedPreviewVersionFromGithubRelease.mockRejectedValue(new Error("HTTP 404"))

    render(React.createElement(VersionsDashboard))

    await screen.findAllByText("1.0.0")
    await user.click(screen.getByRole("button", { name: "新增版本" }))
    const dialog = await screen.findByRole("dialog")
    await user.click(within(dialog).getByRole("button", { name: "按版本号获取 Release 信息" }))

    await waitFor(() => {
      expect(mockedToastError).toHaveBeenCalledWith("GitHub Release 获取失败：HTTP 404")
    })
  })
  it("项目没注册语言时不显示语言页签", async () => {
    const user = userEvent.setup()
    render(React.createElement(VersionsDashboard))

    await screen.findAllByText("1.0.0")
    await user.click(screen.getByRole("button", { name: "新增版本" }))

    const dialog = await screen.findByRole("dialog")
    expect(within(dialog).queryByRole("tab", { name: "默认内容" })).not.toBeInTheDocument()
    expect(within(dialog).getByLabelText("版本标题")).toBeInTheDocument()
  })

  it("注册了语言时按语言列出页签，并把译文一并提交", async () => {
    mockedListProjectLocales.mockResolvedValue({
      data: [{ locale: "en-US", aliases: [], label: "English", created_at: 1 }],
    })
    mockedCreateVersion.mockResolvedValue({} as never)

    const user = userEvent.setup()
    render(React.createElement(VersionsDashboard))

    await screen.findAllByText("1.0.0")
    await user.click(screen.getByRole("button", { name: "新增版本" }))

    const dialog = await screen.findByRole("dialog")
    await user.type(within(dialog).getByLabelText("版本号"), "3.0.0")
    await user.type(within(dialog).getByLabelText(/可比较版本号/), "3.0.0")
    await user.type(within(dialog).getByLabelText("版本标题"), "稳定版")

    await user.click(within(dialog).getByRole("tab", { name: "English（en-US）" }))
    await user.type(within(dialog).getByLabelText("译文标题"), "Stable release")

    await user.click(within(dialog).getByRole("button", { name: "发布版本" }))

    await waitFor(() => {
      expect(mockedCreateVersion).toHaveBeenCalled()
    })
    const payload = mockedCreateVersion.mock.calls[0]?.[2] as Record<string, unknown>
    expect(payload.translations).toEqual([
      { locale: "en-US", title: "Stable release", content: null },
    ])
  })

  it("译文两项都空的语言不提交", async () => {
    mockedListProjectLocales.mockResolvedValue({
      data: [{ locale: "en-US", aliases: [], label: "English", created_at: 1 }],
    })
    mockedCreateVersion.mockResolvedValue({} as never)

    const user = userEvent.setup()
    render(React.createElement(VersionsDashboard))

    await screen.findAllByText("1.0.0")
    await user.click(screen.getByRole("button", { name: "新增版本" }))

    const dialog = await screen.findByRole("dialog")
    await user.type(within(dialog).getByLabelText("版本号"), "3.0.0")
    await user.type(within(dialog).getByLabelText(/可比较版本号/), "3.0.0")
    // 切到语言页看一眼但什么都没填
    await user.click(within(dialog).getByRole("tab", { name: "English（en-US）" }))
    await user.click(within(dialog).getByRole("tab", { name: "默认内容" }))
    await user.click(within(dialog).getByRole("button", { name: "发布版本" }))

    await waitFor(() => {
      expect(mockedCreateVersion).toHaveBeenCalled()
    })
    expect(
      (mockedCreateVersion.mock.calls[0]?.[2] as Record<string, unknown>).translations,
    ).toEqual([])
  })

  it("编辑时没动译文就不提交译文，避免覆盖后台刚生成的", async () => {
    const user = userEvent.setup()
    render(React.createElement(VersionsDashboard))
    await screen.findAllByText("1.0.0")
    await user.click(screen.getByRole("button", { name: "编辑版本" }))
    await user.click(screen.getByRole("button", { name: "保存版本" }))

    await waitFor(() => expect(mockedUpdateVersion).toHaveBeenCalled())
    expect(mockedUpdateVersion.mock.calls[0]![3]).not.toHaveProperty("translations")
    expect(mockedGetVersion).not.toHaveBeenCalled()
  })

  it("改了一个语言时，保留打开弹窗后新增的其他语言", async () => {
    mockedListProjectLocales.mockResolvedValue({
      data: ["en", "fr"].map((locale) => ({ locale, aliases: [], label: null, created_at: 1 })),
    })
    const auto = { locale: "fr", title: "Stable FR", content: "auto" }
    mockedGetVersion.mockResolvedValue({
      translations: [{ locale: "en", title: "auto en", content: "auto" }, auto],
    } as never)

    const user = userEvent.setup()
    render(React.createElement(VersionsDashboard))
    await screen.findAllByText("1.0.0")
    await user.click(screen.getByRole("button", { name: "编辑版本" }))
    const dialog = await screen.findByRole("dialog")
    await user.click(within(dialog).getByRole("tab", { name: "en" }))
    await user.type(within(dialog).getByLabelText("译文标题"), "Mine")
    await user.click(within(dialog).getByRole("button", { name: "保存版本" }))

    await waitFor(() => expect(mockedUpdateVersion).toHaveBeenCalled())
    expect(mockedUpdateVersion.mock.calls[0]![3].translations).toEqual([
      auto,
      { locale: "en", title: "Mine", content: null },
    ])
  })

  it("AI 翻译把默认内容译进当前语言的草稿，不直接保存", async () => {
    mockedListProjectLocales.mockResolvedValue({
      data: [{ locale: "en-US", aliases: [], label: "English", created_at: 1 }],
    })
    mockedGetTranslationConfig.mockResolvedValue(translationConfig(true))
    mockedTranslateContent.mockResolvedValue({
      locale: "en-US",
      provider: "openai",
      model: "gpt-4o-mini",
      fields: { title: "Stable release", content: "Bug fixes" },
    })

    const user = userEvent.setup()
    render(React.createElement(VersionsDashboard))

    await screen.findAllByText("1.0.0")
    await user.click(screen.getByRole("button", { name: "新增版本" }))

    const dialog = await screen.findByRole("dialog")
    await user.type(within(dialog).getByLabelText("版本标题"), "稳定版")
    await user.type(within(dialog).getByLabelText("更新内容"), "修了几个问题")
    await user.click(within(dialog).getByRole("tab", { name: "English（en-US）" }))
    await user.click(await within(dialog).findByRole("button", { name: /AI 翻译/ }))

    await waitFor(() => {
      expect(within(dialog).getByLabelText("译文标题")).toHaveValue("Stable release")
    })
    expect(within(dialog).getByLabelText("译文更新内容")).toHaveValue("Bug fixes")

    expect(mockedTranslateContent).toHaveBeenCalledWith(
      "valid-token",
      "verhub",
      {
        kind: "version",
        target_locale: "en-US",
        fields: { title: "稳定版", content: "修了几个问题" },
      },
      expect.any(AbortSignal),
    )
    expect(mockedCreateVersion).not.toHaveBeenCalled()
  })

  /** 打开新增弹窗并填好默认内容；各语言的翻译由测试逐个放行。 */
  async function openCreateWithPendingTranslations() {
    mockedListProjectLocales.mockResolvedValue({
      data: ["en", "fr"].map((locale) => ({ locale, aliases: [], label: null, created_at: 1 })),
    })
    mockedGetTranslationConfig.mockResolvedValue(translationConfig(true))
    const settle: Record<string, { ok: () => void; fail: () => void }> = {}
    mockedTranslateContent.mockImplementation(
      (_token, _key, input) =>
        new Promise((resolve, reject) => {
          const locale = input.target_locale
          settle[locale] = {
            ok: () =>
              resolve({
                locale,
                provider: "openai",
                model: "m",
                fields: { title: `title-${locale}`, content: `content-${locale}` },
              }),
            fail: () => reject(new Error("429")),
          }
        }),
    )

    const user = userEvent.setup()
    render(React.createElement(VersionsDashboard))
    await screen.findAllByText("1.0.0")
    await user.click(screen.getByRole("button", { name: "新增版本" }))
    const dialog = await screen.findByRole("dialog")
    await user.type(within(dialog).getByLabelText("版本标题"), "稳定版")
    return { user, dialog, settle }
  }

  it("一个语言翻译中时可以继续翻译另一个，译文各归各的页签", async () => {
    const { user, dialog, settle } = await openCreateWithPendingTranslations()

    await user.click(within(dialog).getByRole("tab", { name: "en" }))
    await user.click(await within(dialog).findByRole("button", { name: "AI 翻译" }))
    expect(within(dialog).getByRole("button", { name: "翻译中..." })).toBeDisabled()

    await user.click(within(dialog).getByRole("tab", { name: "fr" }))
    await user.click(within(dialog).getByRole("button", { name: "AI 翻译" }))
    expect(mockedTranslateContent).toHaveBeenCalledTimes(2)
    expect(within(dialog).getByRole("button", { name: "发布版本" })).toBeDisabled()

    // 停在 fr 页时 en 先返回，不能写进 fr
    settle.en!.ok()
    await waitFor(() => expect(mockedToastSuccess).toHaveBeenCalledTimes(1))
    expect(within(dialog).getByLabelText("译文标题")).toHaveValue("")

    settle.fr!.ok()
    await waitFor(() => {
      expect(within(dialog).getByLabelText("译文标题")).toHaveValue("title-fr")
    })
    await user.click(within(dialog).getByRole("tab", { name: "en" }))
    expect(within(dialog).getByLabelText("译文标题")).toHaveValue("title-en")
    expect(within(dialog).getByRole("button", { name: "发布版本" })).toBeEnabled()
  })

  it("翻译全部语言同时发起，单个失败不影响其他语言", async () => {
    const { user, dialog, settle } = await openCreateWithPendingTranslations()

    await user.click(await within(dialog).findByRole("button", { name: "翻译全部语言" }))
    expect(mockedTranslateContent).toHaveBeenCalledTimes(2)

    settle.en!.fail()
    settle.fr!.ok()
    await waitFor(() => {
      expect(mockedToastError).toHaveBeenCalledWith(expect.stringContaining("en 翻译失败"))
    })

    await user.click(within(dialog).getByRole("tab", { name: "fr" }))
    expect(within(dialog).getByLabelText("译文标题")).toHaveValue("title-fr")

    // 再点一次只补失败的那个，已有内容的不动
    await user.click(within(dialog).getByRole("button", { name: "翻译全部语言" }))
    expect(mockedTranslateContent).toHaveBeenCalledTimes(3)
    expect(mockedTranslateContent.mock.calls[2]![2].target_locale).toBe("en")
  })

  it("关闭弹窗后才返回的译文不会写进下一次打开的表单", async () => {
    const { user, dialog, settle } = await openCreateWithPendingTranslations()

    await user.clear(within(dialog).getByLabelText("版本标题"))
    await user.type(within(dialog).getByLabelText("更新内容"), "x")
    await user.click(await within(dialog).findByRole("button", { name: "翻译全部语言" }))
    await user.clear(within(dialog).getByLabelText("更新内容"))
    await user.click(within(dialog).getByRole("button", { name: "取消" }))
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument())

    await user.click(screen.getByRole("button", { name: "新增版本" }))
    const reopened = await screen.findByRole("dialog")
    settle.en!.ok()
    await user.click(within(reopened).getByRole("tab", { name: "en" }))
    expect(within(reopened).getByLabelText("译文标题")).toHaveValue("")
    expect(within(reopened).getByRole("button", { name: "发布版本" })).toBeEnabled()
  })
})
