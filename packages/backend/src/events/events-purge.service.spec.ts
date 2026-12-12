import { BadRequestException } from "@nestjs/common"
import { Prisma } from "@prisma/client"

import { EventsPurgeService } from "./events-purge.service"

function build(summary = { matched: 4n, ids: 3n }) {
  const tx = {
    $queryRaw: jest.fn().mockResolvedValue([]),
    $executeRaw: jest.fn().mockResolvedValue(0),
  }
  const prisma = {
    $queryRaw: jest.fn().mockResolvedValue([summary]),
    $transaction: jest.fn((run: (client: typeof tx) => Promise<number>) => run(tx)),
  }
  const resolver = { resolveCanonicalKeyOrThrow: jest.fn().mockResolvedValue("demo") }
  return { prisma, tx, service: new EventsPurgeService(prisma as never, resolver as never) }
}

function sqlOf(call: unknown[]): Prisma.Sql {
  const [strings, ...values] = call as [TemplateStringsArray, ...unknown[]]
  return Prisma.sql(strings, ...values)
}

const RANGE = { start_time: 1000, end_time: 2000 }

describe("EventsPurgeService.purge", () => {
  it("refuses a purge scoped by nothing but time", async () => {
    const { service, prisma } = build()

    await expect(service.purge("demo", { ...RANGE, dry_run: false })).rejects.toBeInstanceOf(
      BadRequestException,
    )
    expect(prisma.$queryRaw).not.toHaveBeenCalled()
  })

  it("rejects an inverted range and an invalid event name", async () => {
    const { service } = build()

    await expect(
      service.purge("demo", { start_time: 2, end_time: 1, ip_prefix: "203.", dry_run: true }),
    ).rejects.toBeInstanceOf(BadRequestException)
    await expect(
      service.purge("demo", { ...RANGE, event_name: "has space", dry_run: true }),
    ).rejects.toBeInstanceOf(BadRequestException)
  })

  it("only counts on a dry run", async () => {
    const { service, prisma } = build()

    const result = await service.purge("demo", { ...RANGE, ip_prefix: "203.0.113.", dry_run: true })

    expect(result).toEqual({ dry_run: true, matched: 4, distinct_ids: 3, deleted: 0 })
    expect(prisma.$transaction).not.toHaveBeenCalled()
  })

  it("passes every criterion as a parameter and matches on received time", async () => {
    const { service, prisma } = build()

    await service.purge("demo", {
      ...RANGE,
      distinct_ids: ["bot-1", "bot-2"],
      ip_prefix: "203.0.113.",
      event_name: "Features",
      dry_run: true,
    })

    const sql = sqlOf(prisma.$queryRaw.mock.calls[0])
    expect(sql.sql).toContain('"receivedAt" >=')
    expect(sql.sql).not.toContain("bot-1")
    expect(sql.sql).not.toContain("203.0.113")
    expect(sql.values).toEqual(["demo", 1000, 2000, ["bot-1", "bot-2"], "203.0.113.%", "features"])
  })

  it("skips the transaction when nothing matches", async () => {
    const { service, prisma } = build({ matched: 0n, ids: 0n })

    const result = await service.purge("demo", { ...RANGE, ip_prefix: "203.", dry_run: false })

    expect(result).toEqual({ dry_run: false, matched: 0, distinct_ids: 0, deleted: 0 })
    expect(prisma.$transaction).not.toHaveBeenCalled()
  })

  it("shrinks one rollup per (event, hour, platform, region) and frees active days", async () => {
    const { service, tx } = build()
    const hour = 1_759_968_000
    tx.$queryRaw.mockResolvedValue([
      {
        event_name: "features",
        hour,
        platform: "WINDOWS",
        region: "CN",
        distinct_id: "a",
        count: 2n,
      },
      {
        event_name: "features",
        hour,
        platform: "WINDOWS",
        region: "CN",
        distinct_id: "b",
        count: 1n,
      },
      {
        event_name: "features",
        hour: hour + 3600,
        platform: "WINDOWS",
        region: "CN",
        distinct_id: "a",
        count: 1n,
      },
    ])

    const result = await service.purge("demo", { ...RANGE, ip_prefix: "203.", dry_run: false })

    expect(result.deleted).toBe(4)
    const statements = tx.$executeRaw.mock.calls.map((call) => sqlOf(call))
    const updates = statements.filter((sql) => sql.sql.includes('UPDATE "EventStat"'))
    expect(updates).toHaveLength(2)
    expect(updates[0]?.values).toContain(3)
    expect(statements.filter((sql) => sql.sql.includes('DELETE FROM "EventStat"'))).toHaveLength(1)

    const release = statements.find((sql) => sql.sql.includes('DELETE FROM "EventActiveUser"'))
    // 同一个标识同一天只回收一次，哪怕它跨了两个小时桶。
    expect(release?.values[0]).toEqual(["a", "b"])
  })
})
