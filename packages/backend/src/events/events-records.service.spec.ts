import { BadRequestException } from "@nestjs/common"

import { QueryEventRecordsDto } from "./dto/query-event-records.dto"
import { EventsRecordsService } from "./events-records.service"

const RANGE = { startTime: 1000, endTime: 2000 }

function build(rows: unknown[] = []) {
  const prisma = { eventRecord: { findMany: jest.fn().mockResolvedValue(rows) } }
  const resolver = { resolveCanonicalKeyOrThrow: jest.fn().mockResolvedValue("demo") }
  return { prisma, service: new EventsRecordsService(prisma as never, resolver as never) }
}

function query(overrides: Partial<QueryEventRecordsDto> = {}): QueryEventRecordsDto {
  return Object.assign(new QueryEventRecordsDto(), overrides)
}

describe("EventsRecordsService.findPage", () => {
  it("returns a cursor for the last row of the page only when more rows exist", async () => {
    const rows = [
      { id: "a", occurredAt: 1100, properties: { plan: "pro" } },
      { id: "b", occurredAt: 1200 },
      { id: "c", occurredAt: 1300 },
    ]

    const first = await build(rows).service.findPage("demo", RANGE, query({ limit: 2 }))
    expect(first.data).toHaveLength(2)
    expect(first.data[0]).toMatchObject({ occurred_at: 1100, properties: { plan: "pro" } })
    expect(first.next_cursor).toBe("1200_b")

    const last = await build(rows).service.findPage("demo", RANGE, query({ limit: 3 }))
    expect(last.next_cursor).toBeNull()
  })

  it("resumes after the cursor, including rows sharing its timestamp", async () => {
    const { prisma, service } = build()
    await service.findPage("demo", RANGE, query({ cursor: "1200_b", event_name: " Open " }))

    const { where } = prisma.eventRecord.findMany.mock.calls[0]![0] as { where: unknown }
    expect(where).toMatchObject({
      projectKey: "demo",
      eventName: "open",
      occurredAt: { gte: 1200, lte: 2000 },
      OR: [{ occurredAt: { gt: 1200 } }, { occurredAt: 1200, id: { gt: "b" } }],
    })
  })

  it("rejects a malformed cursor or event name instead of ignoring it", async () => {
    const { service } = build()
    for (const bad of [{ cursor: "junk" }, { cursor: "9999999999_a" }, { event_name: "  " }]) {
      await expect(service.findPage("demo", RANGE, query(bad))).rejects.toThrow(BadRequestException)
    }
  })
})
