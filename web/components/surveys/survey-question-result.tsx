"use client"

import * as React from "react"

import { AdminCard } from "@/components/admin/admin-card"
import { formatNumber, percent } from "@/components/analytics/chart-utils"
import { SURVEY_QUESTION_TYPE_LABELS, type SurveyQuestionResult } from "@/lib/surveys-api"

import { distributionLabel } from "./survey-results-utils"

/** 单题结果：标题、平均分 / NPS 与各档分布条。children 用来放文本题的回答列表。 */
export function QuestionResultCard({
  result,
  index,
  children,
}: {
  result: SurveyQuestionResult
  index: number
  children?: React.ReactNode
}) {
  return (
    <AdminCard as="section" className="space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0 space-y-1">
          <h3 className="text-base font-semibold break-words">
            {index + 1}. {result.title}
          </h3>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            {SURVEY_QUESTION_TYPE_LABELS[result.type]} · {formatNumber(result.answered)} 人回答
            {result.type === "multiple_choice" ? " · 可多选，占比之和可能超过 100%" : ""}
          </p>
        </div>
        <dl className="flex gap-5 text-right">
          {result.average !== null ? (
            <div>
              <dt className="text-xs text-slate-500 dark:text-slate-400">平均分</dt>
              <dd className="font-mono text-xl font-semibold tabular-nums">
                {result.average.toFixed(2)}
              </dd>
            </div>
          ) : null}
          {result.nps !== null ? (
            <div>
              <dt className="text-xs text-slate-500 dark:text-slate-400">NPS</dt>
              <dd className="font-mono text-xl font-semibold tabular-nums">
                {Math.round(result.nps)}
              </dd>
            </div>
          ) : null}
        </dl>
      </div>

      {result.distribution.length > 0 ? (
        <ul className="space-y-2.5" aria-label={`${result.title} 的分布`}>
          {result.distribution.map((item) => {
            const label = distributionLabel(item)
            const share = percent(item.count, result.answered)
            return (
              <li key={String(item.value)} className="space-y-1 text-sm">
                <div className="flex items-baseline justify-between gap-3">
                  <span className="min-w-0 break-words">{label}</span>
                  <span className="shrink-0 tabular-nums">
                    {share}
                    <span className="ml-2 text-xs text-slate-500 dark:text-slate-400">
                      {formatNumber(item.count)}
                    </span>
                  </span>
                </div>
                <div
                  className="h-2 overflow-hidden rounded-full bg-slate-900/8 dark:bg-white/10"
                  aria-hidden
                >
                  <div
                    className="h-full rounded-full"
                    style={{ width: share, background: "var(--series-1)" }}
                  />
                </div>
              </li>
            )
          })}
        </ul>
      ) : null}

      {children}
    </AdminCard>
  )
}
