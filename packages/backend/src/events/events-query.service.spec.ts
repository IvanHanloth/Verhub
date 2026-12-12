import { BadRequestException } from "@nestjs/common"
import { Prisma } from "@prisma/client"

import { EventsQueryService } from "./events-query.service"
import { EventsStatsService } from "./events-stats.service"

const RANGE = { startTime: 1000, endTime: 2000 }

function buildQueryService() {
  const stats = {
    resolveProjectKey: jest.fn().mockResolvedValue("demo"),
    getBreakdown: jest.fn().mockResolvedValue({ total: 0, buckets: [] }),
    breakdownDetail: jest.fn().mockResolvedValue({ total: 0, buckets: [] }),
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
    expect(stats.breakdownDetail).toHaveBeenCalledWith("demo", RANGE, {
      eventName: "setting_changed",
      groupBy: { kind: "property", key: "value" },
      filters: [common, own],
      measure: "unique_users",
      limit: 20,
    })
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
      RANGE,
      expect.objectContaining({ measure: "unique_users", groupBy: { kind: "platform" } }),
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
      RANGE,
      expect.objectContaining({ eventName: undefined, filters: [common] }),
    )
  })

  it("rejects a property breakdown without a key", async () => {
    const { service } = buildQueryService()

    await expect(
      service.run("demo", RANGE, breakdown({ group_by: { kind: "property" } })),
    ).rejects.toBeInstanceOf(BadRequestException)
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

  const ROWS = [
    { value: "true", events: 6n, users: 2n },
    { value: "false", events: 3n, users: 3n },
    { value: null, events: 1n, users: 1n },
  ]
  // 有一个人同时落在 true 与 false 两个桶里，所以整体是 5 人而不是 6 人。
  const TOTALS = [{ events: 10n, users: 5n }]

  it("counts distinct users per bucket and reports the overall distinct total", async () => {
    const { service } = buildStatsService(ROWS, TOTALS)

    const result = await service.breakdownDetail("demo", RANGE, {
      eventName: "features",
      groupBy: { kind: "property", key: "freeze" },
      filters: undefined,
      measure: "unique_users",
      limit: 20,
    })

    expect(result.total).toBe(5)
    expect(result.buckets).toEqual([
      { key: "false", label: "false", count: 3 },
      { key: "true", label: "true", count: 2 },
      { key: "", label: "（未上报）", count: 1 },
    ])
  })

  it("orders by event count and divides per user when asked", async () => {
    const counted = await buildStatsService(ROWS, TOTALS).service.breakdownDetail("demo", RANGE, {
      eventName: "features",
      groupBy: { kind: "property", key: "freeze" },
      filters: undefined,
      measure: "count",
      limit: 2,
    })
    expect(counted.total).toBe(10)
    expect(counted.buckets.map((bucket) => [bucket.key, bucket.count])).toEqual([
      ["true", 6],
      ["false", 3],
    ])

    const perUser = await buildStatsService(ROWS, TOTALS).service.breakdownDetail("demo", RANGE, {
      eventName: "features",
      groupBy: { kind: "property", key: "freeze" },
      filters: undefined,
      measure: "count_per_user",
      limit: 20,
    })
    expect(perUser.total).toBe(2)
    expect(perUser.buckets[0]).toEqual({ key: "true", label: "true", count: 3 })
  })

  it("applies filters and the event name to both the grouped and the total query", async () => {
    const { prisma, service } = buildStatsService([], [{ events: 0n, users: 0n }])

    await service.breakdownDetail("demo", RANGE, {
      eventName: "setting_changed",
      groupBy: { kind: "property", key: "value" },
      filters: [{ property: "item", op: "eq", value: "mute" }],
      measure: "count",
      limit: 20,
    })

    expect(prisma.$queryRaw).toHaveBeenCalledTimes(2)
    for (const call of prisma.$queryRaw.mock.calls) {
      const sql = sqlOf(call)
      expect(sql.sql).toContain('"eventName" =')
      expect(sql.values).toEqual(expect.arrayContaining(["setting_changed", "item", "mute"]))
      // 属性名与比较值只以参数出现，不进 SQL 文本。
      expect(sql.sql).not.toContain("mute")
    }
    expect(sqlOf(prisma.$queryRaw.mock.calls[0]).values).toContain("value")
  })
})
