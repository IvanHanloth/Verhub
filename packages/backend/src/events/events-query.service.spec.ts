import { BadRequestException } from "@nestjs/common"
import { Prisma } from "@prisma/client"
import { plainToInstance } from "class-transformer"
import { validateSync } from "class-validator"

import { EventQueryDto } from "./dsl/schema"
import { EventsQueryService } from "./events-query.service"
import { EventsStatsService } from "./events-stats.service"

const RANGE = { startTime: 1000, endTime: 2000 }
const SCOPE = { range: RANGE, tzShift: 0 }

function buildQueryService() {
  const stats = {
    resolveProjectKey: jest.fn().mockResolvedValue("demo"),
    getBreakdown: jest.fn().mockResolvedValue({ total: 0, buckets: [] }),
    breakdownDetail: jest.fn().mockResolvedValue({ total: 0, buckets: [] }),
    timeseriesDetail: jest.fn().mockResolvedValue([]),
    valueDetail: jest.fn().mockResolvedValue(0),
  }
  return { stats, service: new EventsQueryService(stats as never) }
}

function breakdown(overrides: Record<string, unknown> = {}) {
  return {
    type: "breakdown",
    events: [{ name: "setting_changed", alias: "A", measure: "count" }],
    group_by: { kind: "property", key: "value" },
    granularity: "day",
    limit: 20,
    tz_offset_minutes: 0,
    ...overrides,
  } as never
}

describe("EventsQueryService breakdown", () => {
  it("passes the event's measure and filters down to the detail query", async () => {
    const { stats, service } = buildQueryService()
    const common = { property: "group", op: "eq", value: "hide" }
    const own = { property: "item", op: "eq", value: "mute" }

    await service.run(
      "demo",
      RANGE,
      breakdown({
        events: [{ name: "setting_changed", alias: "A", measure: "unique_users", filters: [own] }],
        filters: [common],
      }),
    )

    expect(stats.getBreakdown).not.toHaveBeenCalled()
    expect(stats.breakdownDetail).toHaveBeenCalledWith(
      "demo",
      expect.objectContaining(SCOPE),
      expect.objectContaining({
        eventName: "setting_changed",
        filters: [common, own],
        measure: "unique_users",
      }),
      { kind: "property", key: "value" },
      20,
    )
  })

  it("answers an unfiltered count by platform from the hourly rollup", async () => {
    const { stats, service } = buildQueryService()

    await service.run("demo", RANGE, breakdown({ group_by: { kind: "platform" } }))

    expect(stats.breakdownDetail).not.toHaveBeenCalled()
    expect(stats.getBreakdown).toHaveBeenCalledWith(
      "demo",
      RANGE,
      expect.objectContaining({ dimension: "platform", event_name: "setting_changed" }),
    )
  })

  it("leaves the rollup as soon as a platform breakdown needs unique users", async () => {
    const { stats, service } = buildQueryService()

    await service.run(
      "demo",
      RANGE,
      breakdown({
        events: [{ name: "features", alias: "A", measure: "unique_users" }],
        group_by: { kind: "platform" },
      }),
    )

    expect(stats.getBreakdown).not.toHaveBeenCalled()
    expect(stats.breakdownDetail).toHaveBeenCalledWith(
      "demo",
      expect.objectContaining(SCOPE),
      expect.objectContaining({ measure: "unique_users" }),
      { kind: "platform" },
      20,
    )
  })

  it("groups by event name across all events, keeping only the shared filters", async () => {
    const { stats, service } = buildQueryService()
    const common = { property: "locale", op: "eq", value: "en" }

    await service.run(
      "demo",
      RANGE,
      breakdown({
        events: [
          {
            name: "features",
            alias: "A",
            measure: "count",
            filters: [{ property: "tray", op: "eq", value: true }],
          },
        ],
        filters: [common],
        group_by: { kind: "event" },
      }),
    )

    expect(stats.breakdownDetail).toHaveBeenCalledWith(
      "demo",
      expect.objectContaining(SCOPE),
      expect.objectContaining({ eventName: undefined, filters: [common] }),
      { kind: "event" },
      20,
    )
  })

  it("rejects a property breakdown without a key", async () => {
    const { service } = buildQueryService()

    await expect(
      service.run("demo", RANGE, breakdown({ group_by: { kind: "property" } })),
    ).rejects.toBeInstanceOf(BadRequestException)
  })
})

describe("EventsQueryService version, date and numeric queries", () => {
  it.each([
    ["grouping by version", { group_by: { kind: "app_version" } }],
    ["filtering by version", { group_by: { kind: "platform" }, app_version: "4.0.0" }],
    ["dating by a property", { group_by: { kind: "platform" }, date_property: "day" }],
  ])("never answers from the rollup when %s", async (_name, overrides) => {
    const { stats, service } = buildQueryService()
    await service.run("demo", RANGE, breakdown(overrides))
    expect(stats.getBreakdown).not.toHaveBeenCalled()
    expect(stats.breakdownDetail).toHaveBeenCalledTimes(1)
  })

  it("evaluates a formula inside every group, treating a missing event as zero", async () => {
    const { stats, service } = buildQueryService()
    stats.breakdownDetail
      .mockResolvedValueOnce({
        total: 30,
        buckets: [{ key: "4.0.0", label: "4.0.0", count: 30 }],
      })
      .mockResolvedValueOnce({
        total: 20,
        buckets: [
          { key: "3.2.0", label: "3.2.0", count: 10 },
          { key: "4.0.0", label: "4.0.0", count: 10 },
        ],
      })

    const result = await service.run(
      "demo",
      RANGE,
      breakdown({
        events: [
          { name: "usage", alias: "A", measure: "sum", property: "conflicts" },
          { name: "usage", alias: "B", measure: "sum", property: "starts" },
        ],
        group_by: { kind: "app_version" },
        formula: "A / B",
      }),
    )

    expect(result).toEqual({
      type: "breakdown",
      total: 1.5,
      buckets: [
        { key: "4.0.0", label: "4.0.0", count: 3 },
        { key: "3.2.0", label: "3.2.0", count: 0 },
      ],
    })
  })

  it("splits a trend by version, dividing per-user counts by each version's own users", async () => {
    const { stats, service } = buildQueryService()
    stats.timeseriesDetail.mockResolvedValue([
      { bucket: 0, key: "4.0.0", count: 6 },
      { bucket: 0, key: null, count: 4 },
    ])
    stats.breakdownDetail
      .mockResolvedValueOnce({
        total: 0,
        buckets: [
          { key: "", label: "（未上报）", count: 4 },
          { key: "4.0.0", label: "4.0.0", count: 3 },
        ],
      })
      .mockResolvedValueOnce({
        total: 0,
        buckets: [
          { key: "4.0.0", label: "4.0.0", count: 2 },
          { key: "", label: "（未上报）", count: 1 },
        ],
      })

    const result = await service.run(
      "demo",
      RANGE,
      breakdown({
        type: "timeseries",
        events: [{ name: "usage", alias: "A", measure: "count_per_user" }],
        group_by: { kind: "app_version" },
      }),
    )

    expect(result).toEqual({
      type: "timeseries",
      series: [
        { key: "（未上报）", data: [{ bucket: 0, count: 4 }] },
        { key: "4.0.0", data: [{ bucket: 0, count: 3 }] },
      ],
    })
  })

  it.each([
    ["a formula on a grouped trend", { group_by: { kind: "app_version" }, formula: "A" }],
    ["hourly buckets on a date property", { date_property: "day", granularity: "hour" }],
  ])("rejects %s", async (_name, overrides) => {
    const { service } = buildQueryService()
    await expect(
      service.run("demo", RANGE, breakdown({ type: "timeseries", ...overrides })),
    ).rejects.toBeInstanceOf(BadRequestException)
  })

  it("requires a property for numeric measures only", () => {
    const errors = (event: Record<string, unknown>) =>
      validateSync(
        plainToInstance(EventQueryDto, {
          type: "value",
          events: [{ name: "e", alias: "A", ...event }],
        }),
      )
    expect(errors({ measure: "count" })).toHaveLength(0)
    expect(errors({ measure: "p95", property: "ms" })).toHaveLength(0)
    expect(errors({ measure: "sum" })).toHaveLength(1)
    expect(errors({ measure: "sum", property: "" })).toHaveLength(1)
  })
})

describe("EventsStatsService.breakdownDetail", () => {
  function buildStatsService(rows: unknown[], totals: unknown[]) {
    const prisma = {
      $queryRaw: jest.fn().mockResolvedValueOnce(rows).mockResolvedValueOnce(totals),
    }
    const resolver = { resolveCanonicalKeyOrThrow: jest.fn().mockResolvedValue("demo") }
    return { prisma, service: new EventsStatsService(prisma as never, resolver as never) }
  }

  /** 把 tagged template 的调用还原成 Prisma.Sql，取出文本与参数。 */
  function sqlOf(call: unknown[]): Prisma.Sql {
    const [strings, ...values] = call as [TemplateStringsArray, ...unknown[]]
    return Prisma.sql(strings, ...values)
  }

  it("sorts buckets, labels the missing value and keeps the ungrouped total", async () => {
    // 有一个人同时落在 true 与 false 两个桶里，所以整体是 5 人而不是 6 人。
    const { service } = buildStatsService(
      [
        { value: "true", metric: 2 },
        { value: "false", metric: 3 },
        { value: null, metric: 1 },
      ],
      [{ metric: 5 }],
    )

    const result = await service.breakdownDetail(
      "demo",
      SCOPE,
      { eventName: "features", measure: "unique_users" },
      { kind: "property", key: "freeze" },
      3,
    )

    expect(result.total).toBe(5)
    expect(result.buckets).toEqual([
      { key: "false", label: "false", count: 3 },
      { key: "true", label: "true", count: 2 },
      { key: "", label: "（未上报）", count: 1 },
    ])
  })

  it("applies every condition to both queries and keeps user input out of the SQL text", async () => {
    const { prisma, service } = buildStatsService([], [{ metric: null }])

    const result = await service.breakdownDetail(
      "demo",
      { ...SCOPE, dateProperty: "evil_day", appVersion: "evil_version" },
      {
        eventName: "evil_event",
        filters: [{ property: "evil_item", op: "eq", value: "evil_mute" }],
        measure: "p95",
        property: "evil_ms",
      },
      { kind: "property", key: "evil_value" },
    )

    expect(result.total).toBe(0)
    expect(prisma.$queryRaw).toHaveBeenCalledTimes(2)
    for (const call of prisma.$queryRaw.mock.calls) {
      const sql = sqlOf(call)
      expect(sql.sql).toContain('"eventName" =')
      expect(sql.sql).not.toContain("evil")
      expect(sql.values).toEqual(
        expect.arrayContaining([
          "evil_event",
          "evil_item",
          "evil_mute",
          "evil_ms",
          "evil_day",
          "evil_version",
        ]),
      )
    }
    expect(sqlOf(prisma.$queryRaw.mock.calls[0]).values).toContain("evil_value")
  })
})
