"use client"

import * as React from "react"
import { ArrowLeft, Loader2, RefreshCw } from "lucide-react"

import { Button } from "@workspace/ui/components/button"

import { AdminCard } from "@/components/admin/admin-card"
import { AdminPageHeader } from "@/components/admin/admin-page-header"
import { formatNumber } from "@/components/analytics/chart-utils"
import { StatTile } from "@/components/analytics/stat-tile"
import { DataTableSelectFilter } from "@/components/common/data-table"
import { regionLabel } from "@/lib/analytics-api"
import { getSessionToken } from "@/lib/auth-session"
import { getErrorMessage } from "@/lib/error-utils"
import { platformLabel } from "@/lib/platform"
import { getSurveyResults, type SurveyItem, type SurveyResults } from "@/lib/surveys-api"

import { QuestionResultCard } from "./survey-question-result"
import { SurveyResponsesTable, TextAnswers } from "./survey-responses"
import {
  emptyResultFilters,
  responseRate,
  toResultFilters,
  type ResultFilterState,
} from "./survey-results-utils"

function FilterBar({
  filters,
  dimensions,
  onChange,
}: {
  filters: ResultFilterState
  dimensions: SurveyResults["dimensions"] | null
  onChange: (filters: ResultFilterState) => void
}) {
  function dateInput(key: "startDate" | "endDate", label: string) {
    return (
      <label className="inline-flex items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400">
        {label}
        <input
          type="date"
          value={filters[key]}
          onChange={(event) => onChange({ ...filters, [key]: event.target.value })}
          className="h-8 rounded-lg border border-slate-900/15 bg-white/70 px-2 text-sm dark:border-white/20 dark:bg-white/8"
        />
      </label>
    )
  }

  return (
    <div className="flex flex-wrap items-center gap-3">
      <DataTableSelectFilter
        label="平台"
        value={filters.platform}
        onChange={(platform) => onChange({ ...filters, platform })}
        options={(dimensions?.platforms ?? []).map((item) => ({
          value: item.value,
          label: `${platformLabel(item.value)}（${item.count}）`,
        }))}
      />
      <DataTableSelectFilter
        label="应用版本"
        value={filters.appVersion}
        onChange={(appVersion) => onChange({ ...filters, appVersion })}
        options={(dimensions?.app_versions ?? []).map((item) => ({
          value: item.value,
          label: `${item.value}（${item.count}）`,
        }))}
      />
      <DataTableSelectFilter
        label="国家 / 地区"
        value={filters.countryCode}
        onChange={(countryCode) => onChange({ ...filters, countryCode })}
        options={(dimensions?.countries ?? []).map((item) => ({
          value: item.value,
          label: `${item.label ?? regionLabel(item.value)}（${item.count}）`,
        }))}
      />
      {dateInput("startDate", "开始日期")}
      {dateInput("endDate", "结束日期")}
      <Button type="button" size="sm" variant="ghost" onClick={() => onChange(emptyResultFilters)}>
        清除筛选
      </Button>
    </div>
  )
}

/** 一份调查的结果页：回收概况、各题分布、文本回答与答卷明细。 */
export function SurveyResultsView({
  projectKey,
  survey,
  onBack,
}: {
  projectKey: string
  survey: SurveyItem
  onBack: () => void
}) {
  const [filterState, setFilterState] = React.useState(emptyResultFilters)
  const filters = React.useMemo(() => toResultFilters(filterState), [filterState])
  const [reloadToken, setReloadToken] = React.useState(0)
  const [results, setResults] = React.useState<SurveyResults | null>(null)
  const [loading, setLoading] = React.useState(true)
  const [error, setError] = React.useState<string | null>(null)

  React.useEffect(() => {
    const controller = new AbortController()
    setLoading(true)
    setError(null)

    getSurveyResults(getSessionToken().trim(), projectKey, survey.id, filters, controller.signal)
      .then((response) => {
        if (!controller.signal.aborted) setResults(response)
      })
      .catch((cause: unknown) => {
        if (!controller.signal.aborted) setError(getErrorMessage(cause, "结果加载失败"))
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false)
      })

    return () => controller.abort()
  }, [projectKey, survey.id, filters, reloadToken])

  const rate = results ? responseRate(results.total_responses, results.shown) : null
  const responsesProps = { projectKey, survey, filters, reloadToken }

  return (
    <section className="space-y-6">
      <AdminPageHeader
        title={survey.title}
        description={`调查结果 · ${survey.key}`}
        badge="Verhub Surveys"
        actions={
          <>
            <Button type="button" variant="outline" onClick={onBack}>
              <ArrowLeft className="size-4" />
              返回列表
            </Button>
            <Button
              type="button"
              variant="outline"
              disabled={loading}
              onClick={() => setReloadToken((token) => token + 1)}
            >
              {loading ? (
                <Loader2 className="size-4 animate-spin" />
              ) : (
                <RefreshCw className="size-4" />
              )}
              刷新
            </Button>
          </>
        }
      />

      <AdminCard as="section">
        <FilterBar
          filters={filterState}
          dimensions={results?.dimensions ?? null}
          onChange={setFilterState}
        />
      </AdminCard>

      {error ? (
        <AdminCard className="text-sm text-rose-500 dark:text-rose-300">{error}</AdminCard>
      ) : null}

      {results && !error ? (
        <div className="space-y-6" aria-busy={loading}>
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <StatTile label="展示" value={formatNumber(results.shown)} hint="看到调查的用户数" />
            <StatTile
              label="提交"
              value={formatNumber(results.total_responses)}
              hint="收到的答卷份数"
            />
            <StatTile
              label="关闭"
              value={formatNumber(results.dismissed)}
              hint="没作答就关掉的用户数"
            />
            <StatTile
              label="回收率"
              value={rate === null ? "—" : `${rate.toFixed(1)}%`}
              hint={
                rate === null && results.total_responses > 0
                  ? "展示记录不全，无法计算"
                  : "提交 ÷ 展示"
              }
            />
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            展示与关闭来自行为事件，超过项目设置的事件明细保留时长后会被清理；答卷不受影响。
          </p>

          <div className="grid items-start gap-4 xl:grid-cols-2">
            {results.questions.map((question, index) => (
              <QuestionResultCard key={question.key} result={question} index={index}>
                {question.type === "text" ? (
                  <TextAnswers {...responsesProps} questionKey={question.key} />
                ) : null}
              </QuestionResultCard>
            ))}
          </div>

          <AdminCard as="section" className="space-y-4">
            <h2 className="text-lg font-semibold">答卷明细</h2>
            <SurveyResponsesTable {...responsesProps} />
          </AdminCard>
        </div>
      ) : null}

      {!results && !error ? (
        <AdminCard className="p-10 text-center text-sm">正在加载…</AdminCard>
      ) : null}
    </section>
  )
}
