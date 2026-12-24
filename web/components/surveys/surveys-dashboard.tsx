"use client"

import * as React from "react"
import { BarChart3, Copy, Pause, PencilLine, Play, Plus, Square, Trash2 } from "lucide-react"
import { toast } from "sonner"

import { Button } from "@workspace/ui/components/button"

import { AdminCard } from "@/components/admin/admin-card"
import { AdminPageHeader } from "@/components/admin/admin-page-header"
import { useConfirm } from "@/components/common/confirm-dialog"
import {
  DataTable,
  DataTableSelectFilter,
  EmptyValue,
  TruncatedCell,
  createDataTableColumns,
} from "@/components/common/data-table"
import { ApiReferenceDrawer } from "@/components/docs/api-reference-drawer"
import { useAdminProjects } from "@/hooks/use-admin-projects"
import { usePagination } from "@/hooks/use-pagination"
import { isAuthError } from "@/lib/api-client"
import { getSessionToken } from "@/lib/auth-session"
import { getErrorMessage } from "@/lib/error-utils"
import { formatTimestamp } from "@/lib/format"
import { listProjectLocales, type ProjectLocaleItem } from "@/lib/projects-api"
import {
  SURVEY_STATUSES,
  SURVEY_STATUS_LABELS,
  SURVEY_TRIGGER_LABELS,
  createSurvey,
  deleteSurvey,
  duplicateSurvey,
  listSurveys,
  updateSurvey,
  type SurveyItem,
  type SurveyMutationInput,
  type SurveyStatus,
} from "@/lib/surveys-api"

import { SurveyEditorDialog } from "./survey-editor-dialog"
import { SurveyResultsView } from "./survey-results"

const PAGE_SIZE = 10

const statusOptions = SURVEY_STATUSES.map((value) => ({
  value,
  label: SURVEY_STATUS_LABELS[value],
}))

const STATUS_TONES: Record<SurveyStatus, string> = {
  draft: "border-slate-500/40 bg-slate-500/10 text-slate-600 dark:text-slate-300",
  active: "border-emerald-500/40 bg-emerald-500/10 text-emerald-600 dark:text-emerald-300",
  paused: "border-amber-500/40 bg-amber-500/10 text-amber-600 dark:text-amber-300",
  ended: "border-slate-500/40 text-slate-500 dark:text-slate-400",
}

type FilterState = { search: string; status: "" | SurveyStatus }

const emptyFilters: FilterState = { search: "", status: "" }

/** 当前打开的编辑弹窗。session 每次打开都变，用作弹窗的 key。 */
type EditorState = { session: number; survey: SurveyItem | null }

/** 进行中但不在起止时间内的调查，给出实际情况。 */
function scheduleHint(survey: SurveyItem): string | null {
  if (survey.status !== "active") {
    return null
  }
  const now = Date.now() / 1000
  if (survey.starts_at !== null && survey.starts_at > now) {
    return "未到开始时间"
  }
  return survey.ends_at !== null && survey.ends_at <= now ? "已过结束时间" : null
}

function StatusCell({ survey }: { survey: SurveyItem }) {
  const hint = scheduleHint(survey)
  return (
    <span className="inline-flex items-center gap-1.5 text-xs whitespace-nowrap">
      <span className={`rounded-md border px-2 py-0.5 font-medium ${STATUS_TONES[survey.status]}`}>
        {SURVEY_STATUS_LABELS[survey.status]}
      </span>
      {hint ? <span className="text-amber-600 dark:text-amber-300">{hint}</span> : null}
    </span>
  )
}

/** 各状态下可执行的流转。 */
function statusActions(status: SurveyStatus) {
  const end = { target: "ended", label: "结束", icon: Square } as const
  switch (status) {
    case "draft":
      return [{ target: "active", label: "发布", icon: Play } as const]
    case "active":
      return [{ target: "paused", label: "暂停", icon: Pause } as const, end]
    case "paused":
      return [{ target: "active", label: "恢复", icon: Play } as const, end]
    case "ended":
      return [{ target: "active", label: "重新开始", icon: Play } as const]
  }
}

const column = createDataTableColumns<SurveyItem>()

export function SurveysDashboard() {
  const confirm = useConfirm()
  const [token, setToken] = React.useState(() => getSessionToken().trim())
  const [authError, setAuthError] = React.useState<string | null>(null)
  const { selectedProject, selectedProjectKey, error: projectsError } = useAdminProjects()

  const [surveys, setSurveys] = React.useState<SurveyItem[]>([])
  const {
    offset,
    total,
    setTotal,
    page,
    totalPages,
    hasPrev,
    hasNext,
    onPrev,
    onNext,
    resetOffset,
  } = usePagination({ pageSize: PAGE_SIZE })
  const [loading, setLoading] = React.useState(false)
  const [error, setError] = React.useState<string | null>(null)
  const [filters, setFilters] = React.useState<FilterState>(emptyFilters)

  const [editor, setEditor] = React.useState<EditorState | null>(null)
  const [results, setResults] = React.useState<SurveyItem | null>(null)
  /** 有写操作在途，期间禁用全部写按钮。 */
  const [busy, setBusy] = React.useState(false)
  const [locales, setLocales] = React.useState<ProjectLocaleItem[] | null>(null)

  /** 自增即重新读取当前页。 */
  const [reloadToken, setReloadToken] = React.useState(0)
  /** 当前选中的项目，供写操作结束时判断期间有没有切换过。 */
  const currentProjectRef = React.useRef(selectedProjectKey)

  const hasToken = token.length > 0

  const handleAuthError = React.useCallback((cause: unknown) => {
    if (isAuthError(cause)) {
      setToken("")
      setAuthError("登录状态已过期，请重新登录。")
    }
  }, [])

  const loadSurveys = React.useCallback(
    async (nextOffset: number, signal?: AbortSignal) => {
      if (!token || !selectedProjectKey) {
        setSurveys([])
        setTotal(0)
        return
      }

      setLoading(true)
      setError(null)
      try {
        const response = await listSurveys(
          token,
          selectedProjectKey,
          {
            limit: PAGE_SIZE,
            offset: nextOffset,
            status: filters.status || undefined,
            search: filters.search.trim() || undefined,
          },
          signal,
        )
        if (signal?.aborted) {
          return
        }
        setSurveys(response.data)
        setTotal(response.total)
        // 末页的最后一条被删掉或不再符合筛选时翻回上一页。
        if (response.data.length === 0 && response.total > 0 && nextOffset > 0) {
          onPrev()
        }
      } catch (loadError) {
        if (signal?.aborted) {
          return
        }
        handleAuthError(loadError)
        setError(getErrorMessage(loadError))
        setSurveys([])
        setTotal(0)
      } finally {
        if (!signal?.aborted) {
          setLoading(false)
        }
      }
    },
    [token, selectedProjectKey, filters, setTotal, onPrev, handleAuthError],
  )

  React.useEffect(() => {
    const controller = new AbortController()
    void loadSurveys(offset, controller.signal)
    return () => controller.abort()
  }, [loadSurveys, offset, reloadToken])

  React.useEffect(() => {
    setLocales(null)
    if (!token || !selectedProjectKey) {
      return
    }
    const controller = new AbortController()
    listProjectLocales(token, selectedProjectKey, controller.signal)
      .then((result) => {
        if (!controller.signal.aborted) setLocales(result.data)
      })
      // 语言拉不到只是没有译文页签可编辑，不拦住整个页面。
      .catch(() => undefined)
    return () => controller.abort()
  }, [token, selectedProjectKey])

  React.useEffect(() => {
    currentProjectRef.current = selectedProjectKey
    resetOffset()
    setEditor(null)
    setResults(null)
  }, [selectedProjectKey, resetOffset])

  function updateFilters(next: FilterState) {
    setFilters(next)
    resetOffset()
  }

  function openEditor(survey: SurveyItem | null) {
    setEditor((current) => ({ session: (current?.session ?? 0) + 1, survey }))
  }

  /** 执行一次写操作：失败弹提示，期间锁住按钮。成功且没有切换过项目时返回 true。 */
  async function run(action: () => Promise<void>): Promise<boolean> {
    if (!token || !selectedProjectKey) {
      toast.error("请先登录并选择项目。")
      return false
    }
    setBusy(true)
    try {
      await action()
      return currentProjectRef.current === selectedProjectKey
    } catch (cause) {
      handleAuthError(cause)
      toast.error(getErrorMessage(cause))
      return false
    } finally {
      setBusy(false)
    }
  }

  function reload() {
    setReloadToken((value) => value + 1)
  }

  /** 回到第一页并重新读取。 */
  function reloadFromStart() {
    resetOffset()
    reload()
  }

  async function handleCreate(input: SurveyMutationInput) {
    const ok = await run(async () => {
      await createSurvey(token, selectedProjectKey, input)
    })
    if (ok) {
      toast.success(input.status === "active" ? "调查已发布。" : "草稿已创建，发布后才会弹出。")
      setEditor(null)
      reloadFromStart()
    }
  }

  async function handleUpdate(survey: SurveyItem, input: Partial<SurveyMutationInput>) {
    const ok = await run(async () => {
      await updateSurvey(token, selectedProjectKey, survey.id, input)
    })
    if (ok) {
      toast.success("调查已更新。")
      setEditor(null)
      reload()
    }
  }

  async function handleDuplicate(survey: SurveyItem) {
    let copy: SurveyItem | null = null
    const ok = await run(async () => {
      copy = await duplicateSurvey(token, selectedProjectKey, survey.id)
    })
    if (ok) {
      openEditor(copy)
      toast.success("已复制成新草稿。")
      reloadFromStart()
    }
  }

  async function handleStatus(survey: SurveyItem, target: SurveyStatus, label: string) {
    const firstPublish = survey.status === "draft"
    if (firstPublish || target === "ended") {
      const confirmed = await confirm({
        title: `${label}调查`,
        description: firstPublish
          ? `确认发布「${survey.title}」吗？发布后题目只能改文字，不能再增删或换题型。`
          : `确认结束「${survey.title}」吗？结束后不再弹出，也不再接收答卷，已收到的答卷保留。`,
        confirmLabel: label,
      })
      if (!confirmed) {
        return
      }
    }

    const ok = await run(async () => {
      await updateSurvey(token, selectedProjectKey, survey.id, { status: target })
    })
    if (ok) {
      toast.success(`调查已${label}。`)
      reload()
    }
  }

  async function handleDelete(survey: SurveyItem) {
    const confirmed = await confirm({
      title: "删除调查",
      description: `确认删除「${survey.title}」吗？已收到的 ${survey.response_count} 份答卷会一起删除，不可撤销。`,
      confirmLabel: "删除",
      destructive: true,
    })
    if (!confirmed) {
      return
    }

    const ok = await run(async () => {
      await deleteSurvey(token, selectedProjectKey, survey.id)
    })
    if (ok) {
      toast.success("调查已删除。")
      reload()
    }
  }

  // 不做 memo：操作按钮闭包了当前页数据与写操作状态。
  const columns = [
    column.display({
      id: "title",
      header: "标题",
      enableHiding: false,
      cell: ({ row }) => (
        <TruncatedCell className="max-w-[20rem]" title={row.original.title}>
          {row.original.title}
        </TruncatedCell>
      ),
      meta: { className: "font-medium" },
    }),
    column.display({
      id: "status",
      header: "状态",
      cell: ({ row }) => <StatusCell survey={row.original} />,
    }),
    column.display({
      id: "key",
      header: "key",
      cell: ({ row }) => (
        <TruncatedCell className="max-w-48" title={row.original.key}>
          {row.original.key}
        </TruncatedCell>
      ),
      meta: { className: "font-mono text-xs" },
    }),
    column.display({
      id: "trigger",
      header: "触发",
      cell: ({ row }) => {
        const { type, event } = row.original.trigger
        const text = type === "event" ? `事件 ${event}` : SURVEY_TRIGGER_LABELS[type]
        return (
          <TruncatedCell className="max-w-48" title={text}>
            {text}
          </TruncatedCell>
        )
      },
      meta: { className: "text-xs" },
    }),
    column.display({
      id: "response_count",
      header: "答卷",
      cell: ({ row }) =>
        row.original.max_responses === null
          ? row.original.response_count
          : `${row.original.response_count} / ${row.original.max_responses}`,
      meta: { className: "tabular-nums" },
    }),
    column.display({
      id: "created_at",
      header: "创建时间",
      cell: ({ row }) => formatTimestamp(row.original.created_at, "—"),
      meta: { className: "whitespace-nowrap text-xs tabular-nums" },
    }),
    column.display({
      id: "published_at",
      header: "首次发布",
      cell: ({ row }) =>
        row.original.published_at ? (
          formatTimestamp(row.original.published_at)
        ) : (
          <EmptyValue>未发布</EmptyValue>
        ),
      meta: { defaultHidden: true, className: "whitespace-nowrap text-xs tabular-nums" },
    }),
    column.display({
      id: "actions",
      header: "操作",
      enableHiding: false,
      cell: ({ row }) => {
        const survey = row.original
        return (
          <div className="flex justify-end gap-1.5">
            {statusActions(survey.status).map(({ target, label, icon: Icon }) => (
              <Button
                key={target}
                type="button"
                size="icon-sm"
                variant="outline"
                title={label}
                aria-label={label}
                disabled={busy}
                onClick={() => void handleStatus(survey, target, label)}
              >
                <Icon className="size-4" />
              </Button>
            ))}
            <Button
              type="button"
              size="icon-sm"
              variant="outline"
              title="结果"
              aria-label="结果"
              onClick={() => setResults(survey)}
            >
              <BarChart3 className="size-4" />
            </Button>
            <Button
              type="button"
              size="icon-sm"
              variant="outline"
              title="编辑"
              aria-label="编辑"
              onClick={() => openEditor(survey)}
            >
              <PencilLine className="size-4" />
            </Button>
            <Button
              type="button"
              size="icon-sm"
              variant="outline"
              title="复制"
              aria-label="复制"
              disabled={busy}
              onClick={() => void handleDuplicate(survey)}
            >
              <Copy className="size-4" />
            </Button>
            <Button
              type="button"
              size="icon-sm"
              variant="destructive"
              title="删除"
              aria-label="删除"
              disabled={busy}
              onClick={() => void handleDelete(survey)}
            >
              <Trash2 className="size-4" />
            </Button>
          </div>
        )
      },
      meta: {
        hideInDetail: true,
        pin: "end",
        headerClassName: "text-right",
        className: "text-right",
      },
    }),
  ]

  if (results) {
    return (
      <SurveyResultsView
        key={results.id}
        projectKey={selectedProjectKey}
        survey={results}
        onBack={() => {
          setResults(null)
          reload()
        }}
      />
    )
  }

  return (
    <section className="space-y-6">
      <AdminPageHeader
        title="快速调查"
        description="在应用里弹出 1 到 3 道小题，收集用户的评分与意见。"
        badge="Verhub Surveys"
        actions={
          <>
            <ApiReferenceDrawer
              tag="Surveys"
              title="调查接口文档"
              projectKey={selectedProject?.project_key}
            />
            <Button type="button" disabled={!selectedProjectKey} onClick={() => openEditor(null)}>
              <Plus className="size-4" />
              新建调查
            </Button>
          </>
        }
      />

      {authError || projectsError ? (
        <AdminCard className="text-sm text-rose-500 dark:text-rose-300">
          {authError ?? projectsError}
        </AdminCard>
      ) : null}

      <AdminCard as="section" className="space-y-4">
        <h2 className="text-lg font-semibold">调查列表</h2>
        <DataTable
          storageKey="surveys"
          columns={columns}
          rows={surveys}
          getRowId={(item) => item.id}
          loading={hasToken && Boolean(selectedProjectKey) && loading}
          error={error}
          emptyMessage={
            !hasToken
              ? "请先在登录页完成登录后查看调查。"
              : !selectedProjectKey
                ? "暂无项目，请先去项目管理页创建项目。"
                : filters.search || filters.status
                  ? "当前筛选条件下暂无调查。"
                  : "还没有调查，点右上角「新建调查」创建第一份。"
          }
          search={{
            value: filters.search,
            onChange: (search) => updateFilters({ ...filters, search }),
            placeholder: "搜索标题 / key",
          }}
          filters={
            <DataTableSelectFilter
              label="状态"
              value={filters.status}
              onChange={(status) =>
                updateFilters({ ...filters, status: status as FilterState["status"] })
              }
              options={statusOptions}
            />
          }
          onResetFilters={() => updateFilters(emptyFilters)}
          detailTitle={(item) => item.title}
          pagination={{ total, page, totalPages, hasPrev, hasNext, onPrev, onNext }}
        />
      </AdminCard>

      {editor ? (
        <SurveyEditorDialog
          key={editor.session}
          survey={editor.survey}
          projectKey={selectedProjectKey}
          locales={locales}
          submitting={busy}
          onCreate={(input) => void handleCreate(input)}
          onUpdate={(survey, input) => void handleUpdate(survey, input)}
          onDuplicate={(survey) => void handleDuplicate(survey)}
          onClose={() => setEditor(null)}
          onInvalid={(message) => toast.error(message)}
        />
      ) : null}
    </section>
  )
}
