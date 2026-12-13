import { Prisma } from "@prisma/client"

import { DAY_SECONDS, floorTo, type StatsRange } from "../../stats/bucket-utils"

/** 明细查询的取数范围：哪段时间、以什么为准、只看哪个应用版本。 */
export type DetailScope = {
  range: StatsRange
  /** 查看者时区相对 UTC 的秒数。 */
  tzShift: number
  /**
   * 以哪个属性里的日期（`YYYY-MM-DD`）为准，而不是上报时间。
   *
   * 补发的日汇总到得晚，occurredAt 又只在可信窗口内采信，按它分桶会把一周的
   * 用量堆在恢复联网的那天。没有该属性或写法不对的事件一律不计入——回退到
   * 上报时间会把两种口径混在同一张图里。
   */
  dateProperty?: string
  appVersion?: string
}

/**
 * 日期写法。年份收在 1000–2999、月份收在 01–12，make_date 才不会报错；
 * 日收在 01–31，再按「当月 1 号加天数」算，2 月 31 日这种值顺延而不是让整个查询失败。
 */
const DATE_PATTERN = "^[12][0-9]{3}-(0[1-9]|1[0-2])-(0[1-9]|[12][0-9]|3[01])$"

/** 明细表的列引用。alias 只来自本模块调用方的字面量，这里校验以防万一。 */
export function column(name: string, alias?: string): Prisma.Sql {
  if (alias && !/^[a-z][a-z0-9_]{0,15}$/i.test(alias)) {
    throw new Error(`Invalid SQL alias: ${alias}`)
  }
  return Prisma.raw(alias ? `${alias}."${name}"` : `"${name}"`)
}

/**
 * 事件时间（Unix 秒）。按属性日期时取查看者当地那天的零点：属性里是不带时区的
 * 日历日期，「12 月 11 日」在谁的图上都该落在 12 月 11 日那一格。
 */
export function timeExpression(scope: DetailScope, alias?: string): Prisma.Sql {
  if (!scope.dateProperty) {
    return column("occurredAt", alias)
  }
  const text = Prisma.sql`(${column("properties", alias)} ->> ${scope.dateProperty})`
  return Prisma.sql`(CASE WHEN ${text} ~ ${DATE_PATTERN} THEN
    ((make_date(substr(${text}, 1, 4)::int, substr(${text}, 6, 2)::int, 1) - DATE '1970-01-01')
      + substr(${text}, 9, 2)::int - 1) * ${DAY_SECONDS}::int - ${scope.tzShift}::int
  END)`
}

/** 时间区间条件。按属性日期时区间起点对齐到当天零点，否则第一天会整天落在区间外。 */
export function rangeCondition(scope: DetailScope, alias?: string): Prisma.Sql {
  const time = timeExpression(scope, alias)
  const start = scope.dateProperty
    ? floorTo(scope.range.startTime, DAY_SECONDS, scope.tzShift)
    : scope.range.startTime
  return Prisma.sql`${time} >= ${start} AND ${time} <= ${scope.range.endTime}`
}

export function versionCondition(scope: DetailScope, alias?: string): Prisma.Sql {
  return scope.appVersion
    ? Prisma.sql`${column("appVersion", alias)} = ${scope.appVersion}`
    : Prisma.sql`TRUE`
}
