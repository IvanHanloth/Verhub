import { Prisma } from "@prisma/client"

import { numericValue } from "./compile"

/** 单个事件的度量方式。前三个数事件与人，其余对某个数值属性做聚合。 */
export const COUNT_MEASURES = ["count", "unique_users", "count_per_user"] as const
export const NUMERIC_MEASURES = ["sum", "avg", "min", "max", "median", "p90", "p95"] as const
export const EVENT_MEASURES = [...COUNT_MEASURES, ...NUMERIC_MEASURES] as const

export type NumericMeasure = (typeof NUMERIC_MEASURES)[number]
export type EventMeasure = (typeof EVENT_MEASURES)[number]

/** 算什么：度量方式，数值聚合还要说明对哪个属性。 */
export type MeasureSpec = { measure: EventMeasure; property?: string }

export function isNumericMeasure(measure: unknown): measure is NumericMeasure {
  return (NUMERIC_MEASURES as readonly unknown[]).includes(measure)
}

/**
 * 度量对应的聚合表达式，一律转成 double precision 好让驱动给出 number。
 *
 * 数值聚合跳过缺失与非数字的取值，而不是当成 0——没报时长的事件不该拉低平均时长。
 * 一个可用取值都没有时结果为 NULL，由调用方按 0 处理。
 */
export function measureExpression({ measure, property }: MeasureSpec): Prisma.Sql {
  const users = Prisma.sql`COUNT(DISTINCT "distinctId")`
  if (measure === "count") {
    return Prisma.sql`COUNT(*)::double precision`
  }
  if (measure === "unique_users") {
    return Prisma.sql`${users}::double precision`
  }
  if (measure === "count_per_user") {
    return Prisma.sql`(COUNT(*)::double precision / NULLIF(${users}, 0))`
  }

  const value = numericValue(Prisma.sql`("properties" ->> ${property ?? ""})`)
  switch (measure) {
    case "sum":
      return Prisma.sql`SUM(${value})::double precision`
    case "avg":
      return Prisma.sql`AVG(${value})::double precision`
    case "min":
      return Prisma.sql`MIN(${value})::double precision`
    case "max":
      return Prisma.sql`MAX(${value})::double precision`
    case "median":
      return percentile(value, "0.5")
    case "p90":
      return percentile(value, "0.9")
    case "p95":
      return percentile(value, "0.95")
  }
}

function percentile(value: Prisma.Sql, fraction: "0.5" | "0.9" | "0.95"): Prisma.Sql {
  return Prisma.sql`percentile_cont(${Prisma.raw(fraction)}) WITHIN GROUP (ORDER BY (${value})::double precision)`
}
