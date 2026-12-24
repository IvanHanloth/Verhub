"use client"

import * as React from "react"

import { Button } from "@workspace/ui/components/button"

import { ClientOriginBadges } from "@/components/common/client-origin-badges"
import {
  DataTable,
  EmptyValue,
  TruncatedCell,
  createDataTableColumns,
} from "@/components/common/data-table"
import { usePagination } from "@/hooks/use-pagination"
import { getSessionToken } from "@/lib/auth-session"
import { getErrorMessage } from "@/lib/error-utils"
import { formatTimestamp } from "@/lib/format"
import {
  listSurveyResponses,
  type SurveyItem,
  type SurveyResponseItem,
  type SurveyResultFilters,
} from "@/lib/surveys-api"

import { formatAnswer } from "./survey-results-utils"

/**
 * 分页读取答卷。filters 须传稳定引用，变化时回到第一页；
 * reloadToken 变化时重新读取当前页。
 */
function useSurveyResponses({
  projectKey,
  surveyId,
  filters,
  pageSize,
  reloadToken,
}: {
  projectKey: string
  surveyId: string
  filters: SurveyResultFilters
  pageSize: number
  reloadToken: number
}) {
  const pagination = usePagination({ pageSize })
  const { offset, setTotal, resetOffset } = pagination
  const [rows, setRows] = React.useState<SurveyResponseItem[]>([])
  const [loading, setLoading] = React.useState(true)
  const [error, setError] = React.useState<string | null>(null)

  React.useEffect(() => {
    resetOffset()
  }, [filters, resetOffset])

  React.useEffect(() => {
    const controller = new AbortController()
    setLoading(true)
    setError(null)

    listSurveyResponses(
      getSessionToken().trim(),
      projectKey,
      surveyId,
      { ...filters, limit: pageSize, offset },
      controller.signal,
    )
      .then((response) => {
        if (controller.signal.aborted) return
        setRows(response.data)
        setTotal(response.total)
      })
      .catch((cause: unknown) => {
        if (controller.signal.aborted) return
        setError(getErrorMessage(cause, "答卷加载失败"))
        setRows([])
        setTotal(0)
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false)
      })

    return () => controller.abort()
  }, [projectKey, surveyId, filters, pageSize, offset, reloadToken, setTotal])

  return { rows, loading, error, pagination }
}

const TEXT_PAGE_SIZE = 20
const TABLE_PAGE_SIZE = 10

type ResponsesProps = {
  projectKey: string
  survey: SurveyItem
  /** 须传稳定引用。 */
  filters: SurveyResultFilters
  reloadToken: number
}

/** 一道文本题的回答列表。按答卷分页，这一页里没填的答卷不列出。 */
export function TextAnswers({
  projectKey,
  survey,
  filters,
  reloadToken,
  questionKey,
}: ResponsesProps & { questionKey: string }) {
  const { rows, loading, error, pagination } = useSurveyResponses({
    projectKey,
    surveyId: survey.id,
    filters,
    pageSize: TEXT_PAGE_SIZE,
    reloadToken,
  })

  const answers = rows.flatMap((row) => {
    const value = row.answers[questionKey]
    return typeof value === "string" && value ? [{ row, value }] : []
  })

  if (error) {
    return <p className="text-sm text-rose-600 dark:text-rose-300">{error}</p>
  }

  return (
    <div className="space-y-3" aria-busy={loading}>
      {answers.length > 0 ? (
        <ul
          aria-label="文本回答"
          className="divide-y divide-slate-900/8 text-sm dark:divide-white/8"
        >
          {answers.map(({ row, value }) => (
            <li key={row.id} className="space-y-1 py-2.5">
              <p className="break-words whitespace-pre-wrap">{value}</p>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {[formatTimestamp(row.created_at, "—"), row.app_version]
                  .filter(Boolean)
                  .join(" · ")}
              </p>
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-sm text-slate-500 dark:text-slate-400">
          {loading
            ? "加载中…"
            : pagination.total > 0
              ? "这一页的答卷都没有填写这一题。"
              : "还没有回答。"}
        </p>
      )}

      {pagination.totalPages > 1 ? (
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400">
          <span>
            第 {pagination.page} / {pagination.totalPages} 页，每页 {TEXT_PAGE_SIZE} 份答卷
          </span>
          <div className="flex gap-2">
            <Button
              type="button"
              size="sm"
              variant="outline"
              disabled={loading || !pagination.hasPrev}
              onClick={pagination.onPrev}
            >
              上一页
            </Button>
            <Button
              type="button"
              size="sm"
              variant="outline"
              disabled={loading || !pagination.hasNext}
              onClick={pagination.onNext}
            >
              下一页
            </Button>
          </div>
        </div>
      ) : null}
    </div>
  )
}

const column = createDataTableColumns<SurveyResponseItem>()

/** 答卷明细表，每道题一列。 */
export function SurveyResponsesTable({ projectKey, survey, filters, reloadToken }: ResponsesProps) {
  const { rows, loading, error, pagination } = useSurveyResponses({
    projectKey,
    surveyId: survey.id,
    filters,
    pageSize: TABLE_PAGE_SIZE,
    reloadToken,
  })

  const columns = React.useMemo(
    () => [
      column.display({
        id: "created_at",
        header: "提交时间",
        cell: ({ row }) => formatTimestamp(row.original.created_at, "—"),
        meta: { className: "whitespace-nowrap text-xs tabular-nums" },
      }),
      ...survey.questions.map((question) =>
        column.display({
          id: `answer:${question.key}`,
          header: () => (
            <span className="block max-w-48 truncate normal-case" title={question.title}>
              {question.title}
            </span>
          ),
          cell: ({ row }) => {
            const text = formatAnswer(question, row.original.answers[question.key])
            return text === null ? (
              <EmptyValue>未答</EmptyValue>
            ) : (
              <TruncatedCell title={text}>{text}</TruncatedCell>
            )
          },
          meta: { label: question.title },
        }),
      ),
      column.display({
        id: "origin",
        header: "来源",
        cell: ({ row }) => <ClientOriginBadges origin={row.original} />,
      }),
      column.display({
        id: "app_version",
        header: "应用版本",
        cell: ({ row }) => row.original.app_version ?? <EmptyValue />,
        meta: { className: "font-mono text-xs" },
      }),
      column.display({
        id: "locale",
        header: "语言",
        cell: ({ row }) => row.original.locale ?? <EmptyValue />,
        meta: { className: "text-xs", defaultHidden: true },
      }),
      column.display({
        id: "distinct_id",
        header: "匿名标识",
        cell: ({ row }) => (
          <TruncatedCell className="max-w-40" title={row.original.distinct_id}>
            {row.original.distinct_id}
          </TruncatedCell>
        ),
        meta: { className: "font-mono text-xs", defaultHidden: true },
      }),
    ],
    [survey.questions],
  )

  return (
    <DataTable
      columns={columns}
      rows={rows}
      getRowId={(item) => item.id}
      loading={loading}
      error={error}
      emptyMessage="当前筛选条件下还没有答卷。"
      detailTitle={(item) => `答卷 · ${formatTimestamp(item.created_at, "—")}`}
      pagination={pagination}
    />
  )
}
