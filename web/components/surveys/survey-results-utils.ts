import type {
  SurveyAnswerValue,
  SurveyDistributionItem,
  SurveyQuestion,
  SurveyResultFilters,
} from "@/lib/surveys-api"

/** 结果页的筛选控件状态，空串表示不限，日期为 YYYY-MM-DD。 */
export type ResultFilterState = {
  platform: string
  appVersion: string
  countryCode: string
  startDate: string
  endDate: string
}

export const emptyResultFilters: ResultFilterState = {
  platform: "",
  appVersion: "",
  countryCode: "",
  startDate: "",
  endDate: "",
}

/** 某天在浏览器时区里的零点，Unix 秒；dayOffset 按日历天平移。 */
function localMidnight(value: string, dayOffset = 0): number | undefined {
  const [year, month, day] = value.split("-").map(Number)
  if (!year || !month || !day) {
    return undefined
  }
  return Math.floor(new Date(year, month - 1, day + dayOffset).getTime() / 1000)
}

/** 筛选控件转接口参数。日期按浏览器时区取整天，结束日期当天包含在内。 */
export function toResultFilters(state: ResultFilterState): SurveyResultFilters {
  const nextDay = localMidnight(state.endDate, 1)
  return {
    platform: state.platform || undefined,
    app_version: state.appVersion || undefined,
    country_code: state.countryCode || undefined,
    start_time: localMidnight(state.startDate),
    end_time: nextDay === undefined ? undefined : nextDay - 1,
  }
}

/** 分布里一档的显示名。 */
export function distributionLabel(item: SurveyDistributionItem): string {
  if (item.label) {
    return item.label
  }
  if (typeof item.value === "boolean") {
    return item.value ? "是" : "否"
  }
  return String(item.value)
}

/** 把一题的答案转成可读文字；没答返回 null，认不出的选项 key 原样显示。 */
export function formatAnswer(
  question: SurveyQuestion,
  value: SurveyAnswerValue | null | undefined,
): string | null {
  if (value === null || value === undefined) {
    return null
  }
  if (question.type === "boolean") {
    return value ? (question.true_label ?? "是") : (question.false_label ?? "否")
  }
  if (question.type === "single_choice" || question.type === "multiple_choice") {
    const keys = Array.isArray(value) ? value : [String(value)]
    return keys
      .map((key) => question.options.find((option) => option.key === key)?.label ?? key)
      .join("、")
  }
  return String(value)
}

/**
 * 回收率：提交数占展示数的百分比。
 *
 * 展示数来自事件明细，超过保留期会被清理；提交数大于展示数时算不出可信的比例，返回 null。
 */
export function responseRate(responses: number, shown: number): number | null {
  return shown > 0 && responses <= shown ? (responses / shown) * 100 : null
}
