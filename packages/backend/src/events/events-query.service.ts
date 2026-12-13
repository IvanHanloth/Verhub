import { BadRequestException, Injectable } from "@nestjs/common"

import { bucketBoundaries, bucketShift, bucketStep, type StatsRange } from "../stats/bucket-utils"
import { EventsStatsService } from "./events-stats.service"
import { FormulaError, evaluateFormula } from "./dsl/formula"
import type { EventMeasure } from "./dsl/measure"
import type { DslEventDto, DslGroupByDto, EventQueryDto } from "./dsl/schema"
import type { DetailScope } from "./dsl/scope"

export type DslSeries = { key: string; data: Array<{ bucket: number; count: number }> }

export type DslResult =
  | { type: "timeseries"; series: DslSeries[] }
  | {
      type: "breakdown"
      total: number
      buckets: Array<{ key: string; label: string; count: number }>
    }
  | { type: "value"; values: Record<string, number>; result: number }

/**
 * 指标 DSL 的求值。
 *
 * 每个事件独立算出自己的序列/标量，再由公式在**内存里**合成。公式不下推到 SQL：
 * 那会让「哪些文本进得了查询」这个问题重新变得难以论证，而合成的数据量只有
 * 序列长度那么大，在内存里算的代价可以忽略。
 */
@Injectable()
export class EventsQueryService {
  constructor(private readonly statsService: EventsStatsService) {}

  async run(projectKey: string, range: StatsRange, query: EventQueryDto): Promise<DslResult> {
    if (query.date_property && query.type === "timeseries" && query.granularity === "hour") {
      throw new BadRequestException("按属性日期统计时只支持按天，日期里没有钟点")
    }

    const key = await this.statsService.resolveProjectKey(projectKey)
    const scope: DetailScope = {
      range,
      tzShift: query.tz_offset_minutes * 60,
      dateProperty: query.date_property,
      appVersion: query.app_version,
    }

    switch (query.type) {
      case "timeseries":
        return this.runTimeseries(key, scope, query)
      case "breakdown":
        return this.runBreakdown(key, scope, query)
      case "value":
        return this.runValue(key, scope, query)
    }
  }

  private async runTimeseries(
    projectKey: string,
    scope: DetailScope,
    query: EventQueryDto,
  ): Promise<DslResult> {
    const step = bucketStep(query.granularity)
    const shift = bucketShift(query.granularity, query.tz_offset_minutes)
    const boundaries = bucketBoundaries(scope.range, step, shift)

    if (query.group_by) {
      return this.runGroupedTimeseries(projectKey, scope, query, query.group_by, {
        step,
        shift,
        boundaries,
      })
    }

    const perAlias = new Map<string, Map<number, number>>()
    for (const event of query.events) {
      const target = this.target(query, event)
      const rows = await this.statsService.timeseriesDetail(
        projectKey,
        scope,
        { ...target, measure: bucketMeasure(event.measure) },
        { step, shift },
      )

      const buckets = new Map(rows.map((row) => [row.bucket, row.count]))

      // count_per_user 的分母是整个区间的独立标识数而不是每桶的——按桶取分母会让
      // 「人均次数」在冷清的时段被放大成失真的尖峰。
      if (event.measure === "count_per_user") {
        const users = await this.statsService.valueDetail(projectKey, scope, {
          ...target,
          measure: "unique_users",
        })
        for (const [bucket, count] of buckets) {
          buckets.set(bucket, users === 0 ? 0 : count / users)
        }
      }

      perAlias.set(event.alias, buckets)
    }

    if (!query.formula) {
      return {
        type: "timeseries",
        series: query.events.map((event) => ({
          key: event.alias,
          data: boundaries.map((bucket) => ({
            bucket,
            count: perAlias.get(event.alias)?.get(bucket) ?? 0,
          })),
        })),
      }
    }

    const composed = boundaries.map((bucket) => {
      const values: Record<string, number> = {}
      for (const [alias, buckets] of perAlias) {
        values[alias] = buckets.get(bucket) ?? 0
      }
      return { bucket, count: this.evaluate(query.formula as string, values) }
    })

    return { type: "timeseries", series: [{ key: "formula", data: composed }] }
  }

  /**
   * 第一个事件按维度拆成多条序列，例如各应用版本的走势。
   *
   * 留哪几条按整段区间的度量值排，而不是把各桶相加：平均值与独立用户数不可加。
   * 不支持公式：「维度 × 事件 × 时间」三层叠在一张折线图上没人读得懂，按维度
   * 比较比率用 breakdown。
   */
  private async runGroupedTimeseries(
    projectKey: string,
    scope: DetailScope,
    query: EventQueryDto,
    groupBy: DslGroupByDto,
    axis: { step: number; shift: number; boundaries: number[] },
  ): Promise<DslResult> {
    this.assertGroupKey(groupBy)
    const event = query.events[0]
    if (!event) {
      throw new BadRequestException("timeseries 需要至少一个事件")
    }
    if (query.formula) {
      throw new BadRequestException("分组的趋势不支持公式，按维度比较比率请用 breakdown")
    }

    const target = this.target(query, event, groupBy)
    const [rows, ranking, users] = await Promise.all([
      this.statsService.timeseriesDetail(
        projectKey,
        scope,
        { ...target, measure: bucketMeasure(event.measure) },
        { step: axis.step, shift: axis.shift, groupBy },
      ),
      this.statsService.breakdownDetail(projectKey, scope, target, groupBy, query.limit),
      event.measure === "count_per_user"
        ? this.statsService.breakdownDetail(
            projectKey,
            scope,
            { ...target, measure: "unique_users" },
            groupBy,
          )
        : null,
    ])

    const perKey = new Map<string, Map<number, number>>()
    for (const row of rows) {
      const key = row.key ?? ""
      const buckets = perKey.get(key) ?? new Map<number, number>()
      buckets.set(row.bucket, row.count)
      perKey.set(key, buckets)
    }
    const usersPerKey = users && new Map(users.buckets.map((bucket) => [bucket.key, bucket.count]))

    return {
      type: "timeseries",
      series: ranking.buckets.map(({ key, label }) => {
        const divisor = usersPerKey ? usersPerKey.get(key) || 1 : 1
        return {
          key: label,
          data: axis.boundaries.map((bucket) => ({
            bucket,
            count: (perKey.get(key)?.get(bucket) ?? 0) / divisor,
          })),
        }
      }),
    }
  }

  /**
   * 分布。没有公式时只对第一个事件生效。
   *
   * 多个事件各自按同一个维度分组再合并，得到的桶含义不明（同一个 plan 取值在两
   * 个事件下的计数不该相加），与其给一个说不清的数字不如只算第一个。给了公式
   * 含义就明确了：每个桶内各事件分别求值再代入，例如各版本的「冲突数 / 启动数」。
   */
  private async runBreakdown(
    projectKey: string,
    scope: DetailScope,
    query: EventQueryDto,
  ): Promise<DslResult> {
    const event = query.events[0]
    const groupBy = query.group_by

    if (!event) {
      throw new BadRequestException("breakdown 需要至少一个事件")
    }
    if (!groupBy) {
      throw new BadRequestException("breakdown 需要 group_by")
    }
    this.assertGroupKey(groupBy)

    // 按事件名分组时「同一桶里的多个事件」不存在，公式无从代入。
    if (query.formula && groupBy.kind !== "event") {
      return this.runFormulaBreakdown(projectKey, scope, query, groupBy, query.formula)
    }

    const target = this.target(query, event, groupBy)

    // 纯计数、无条件、汇总表里有的维度可以直接从小时汇总回答：更快，而且汇总的
    // 保留期比明细长，能看到明细已经清掉的时段。其余情况必须走明细。
    if (
      event.measure === "count" &&
      !target.filters.length &&
      !scope.dateProperty &&
      !scope.appVersion &&
      groupBy.kind !== "property" &&
      groupBy.kind !== "app_version"
    ) {
      const result = await this.statsService.getBreakdown(projectKey, scope.range, {
        dimension: groupBy.kind,
        event_name: target.eventName,
        limit: query.limit,
        start_time: scope.range.startTime,
        end_time: scope.range.endTime,
        tz_offset_minutes: query.tz_offset_minutes,
      })
      return { type: "breakdown", total: result.total, buckets: result.buckets }
    }

    const result = await this.statsService.breakdownDetail(
      projectKey,
      scope,
      target,
      groupBy,
      query.limit,
    )
    return { type: "breakdown", total: result.total, buckets: result.buckets }
  }

  private async runFormulaBreakdown(
    projectKey: string,
    scope: DetailScope,
    query: EventQueryDto,
    groupBy: DslGroupByDto,
    formula: string,
  ): Promise<DslResult> {
    const labels = new Map<string, string>()
    const perKey = new Map<string, Record<string, number>>()
    const totals: Record<string, number> = {}

    for (const event of query.events) {
      // 不截断：某个桶在这个事件里排不上号，在公式里仍可能排第一。
      const result = await this.statsService.breakdownDetail(
        projectKey,
        scope,
        this.target(query, event),
        groupBy,
      )
      totals[event.alias] = result.total
      for (const bucket of result.buckets) {
        labels.set(bucket.key, bucket.label)
        perKey.set(bucket.key, { ...perKey.get(bucket.key), [event.alias]: bucket.count })
      }
    }

    // 某个桶里没有某个事件就是 0，不能让公式因为少一个别名而报错。
    const zeros = Object.fromEntries(query.events.map((event) => [event.alias, 0]))
    const buckets = [...perKey.entries()]
      .map(([key, values]) => ({
        key,
        label: labels.get(key) ?? key,
        count: this.evaluate(formula, { ...zeros, ...values }),
      }))
      .sort((a, b) => b.count - a.count || a.key.localeCompare(b.key))

    return {
      type: "breakdown",
      total: this.evaluate(formula, totals),
      buckets: buckets.slice(0, query.limit),
    }
  }

  private async runValue(
    projectKey: string,
    scope: DetailScope,
    query: EventQueryDto,
  ): Promise<DslResult> {
    const values: Record<string, number> = {}

    for (const event of query.events) {
      values[event.alias] = await this.statsService.valueDetail(
        projectKey,
        scope,
        this.target(query, event),
      )
    }

    const firstAlias = query.events[0]?.alias
    const result = query.formula
      ? this.evaluate(query.formula, values)
      : firstAlias
        ? (values[firstAlias] ?? 0)
        : 0

    return { type: "value", values, result }
  }

  /** 公共条件与事件自己的条件取交集；按事件名分组时后者无处安放，只认公共条件。 */
  private target(query: EventQueryDto, event: DslEventDto, groupBy?: DslGroupByDto) {
    const common = query.filters ?? []
    const byEvent = groupBy?.kind === "event"
    return {
      eventName: byEvent ? undefined : event.name,
      filters: byEvent ? [...common] : [...common, ...(event.filters ?? [])],
      measure: event.measure,
      property: event.property,
    }
  }

  private assertGroupKey(groupBy: DslGroupByDto): void {
    if (groupBy.kind === "property" && !groupBy.key) {
      throw new BadRequestException("group_by.kind 为 property 时必须提供 key")
    }
  }

  /** 公式语法错误是用户输入问题，转成 400 而不是 500。 */
  private evaluate(formula: string, values: Record<string, number>): number {
    try {
      return evaluateFormula(formula, values)
    } catch (error: unknown) {
      if (error instanceof FormulaError) {
        throw new BadRequestException(error.message)
      }
      throw error
    }
  }
}

/** 人均次数先按桶取次数，分母另算，见 runTimeseries。 */
function bucketMeasure(measure: EventMeasure): EventMeasure {
  return measure === "count_per_user" ? "count" : measure
}
