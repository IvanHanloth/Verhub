import { NotFoundException } from "@nestjs/common"
import { Platform } from "@prisma/client"

import { EventsIngestService } from "./events-ingest.service"
import type { ClientOrigin } from "../geo/client-origin.service"
import type { IngestEventsDto } from "./dto/ingest-events.dto"

const ORIGIN: ClientOrigin = {
  ip: "203.0.113.7",
  userAgent: "verhub-sdk-js/1.0.0",
  countryCode: "CN",
  countryName: "中国",
  regionName: "广东省",
  city: "深圳",
  platform: Platform.WINDOWS,
  platformVersion: "11",
}

function createPrismaMock() {
  return {
    project: {
      findUnique: jest.fn().mockResolvedValue({
        eventCollectionEnabled: true,
        eventAllowlistEnabled: false,
        eventNewIdsPerIpDaily: 50,
      }),
    },
    eventDefinition: { findMany: jest.fn().mockResolvedValue([]) },
    eventNewIdentity: {
      findFirst: jest.fn().mockResolvedValue(null),
      count: jest.fn().mockResolvedValue(0),
      createMany: jest.fn().mockResolvedValue({ count: 1 }),
    },
    eventRecord: {
      createMany: jest.fn().mockResolvedValue({ count: 0 }),
      findMany: jest.fn().mockResolvedValue([]),
      deleteMany: jest.fn().mockResolvedValue({ count: 0 }),
    },
    eventActiveUser: {
      deleteMany: jest.fn().mockResolvedValue({ count: 0 }),
      findFirst: jest.fn().mockResolvedValue(null),
    },
    surveyResponse: {
      findMany: jest.fn().mockResolvedValue([]),
      deleteMany: jest.fn().mockResolvedValue({ count: 0 }),
    },
    $executeRaw: jest.fn().mockResolvedValue(1),
    $transaction: jest.fn((operations: Promise<unknown>[]) => Promise.all(operations)),
  }
}

function createResolver() {
  return { resolveCanonicalKeyOrThrow: jest.fn().mockResolvedValue("demo") }
}

function build(prisma = createPrismaMock(), resolver = createResolver()) {
  return {
    prisma,
    resolver,
    service: new EventsIngestService(prisma as never, resolver as never),
  }
}

function dto(overrides: Partial<IngestEventsDto> = {}): IngestEventsDto {
  return {
    distinct_id: "user-1",
    session_id: "session-1",
    events: [
      { event_id: "e1", name: "checkout_clicked", occurred_at: 1_760_000_000 },
      { event_id: "e2", name: "checkout_clicked", occurred_at: 1_760_000_010 },
    ],
    ...overrides,
  } as IngestEventsDto
}

/** 从 $executeRaw 的调用里挑出打到某张表的那些。 */
function rawCallsFor(prisma: ReturnType<typeof createPrismaMock>, table: string) {
  return prisma.$executeRaw.mock.calls.filter((call) => {
    const strings = call[0] as { raw?: string[] } | string[] as string[]
    return (Array.isArray(strings) ? strings.join("") : String(strings)).includes(`"${table}"`)
  })
}

describe("EventsIngestService.ingest", () => {
  beforeEach(() => {
    jest.useFakeTimers().setSystemTime(1_760_000_100 * 1000)
  })

  afterEach(() => {
    jest.useRealTimers()
  })

  it("writes nothing at all when the client sent the opt-out signal", async () => {
    const { service, prisma } = build()

    const result = await service.ingest("demo", dto(), ORIGIN, true)

    expect(result).toEqual({ accepted: 0, skipped: 2, suppressed: true })
    expect(prisma.eventRecord.createMany).not.toHaveBeenCalled()
    expect(prisma.$executeRaw).not.toHaveBeenCalled()
  })

  it("writes nothing when the project switched event collection off", async () => {
    const prisma = createPrismaMock()
    prisma.project.findUnique.mockResolvedValue({ eventCollectionEnabled: false })
    const { service } = build(prisma)

    const result = await service.ingest("demo", dto(), ORIGIN, false)

    expect(result).toEqual({ accepted: 0, skipped: 2, suppressed: true })
    expect(prisma.eventRecord.createMany).not.toHaveBeenCalled()
  })

  it("rejects an unknown project", async () => {
    const prisma = createPrismaMock()
    prisma.project.findUnique.mockResolvedValue(null)
    const { service } = build(prisma)

    await expect(service.ingest("demo", dto(), ORIGIN, false)).rejects.toBeInstanceOf(
      NotFoundException,
    )
  })

  it("stores an anonymized IP while keeping the geo columns resolved from the full address", async () => {
    const prisma = createPrismaMock()
    prisma.eventRecord.createMany.mockResolvedValue({ count: 2 })
    const { service } = build(prisma)

    await service.ingest("demo", dto(), ORIGIN, false)

    const rows = prisma.eventRecord.createMany.mock.calls[0]![0].data as Array<
      Record<string, unknown>
    >
    expect(rows[0]!.ip).toBe("203.0.113.0")
    // 归属地在 ClientOriginService 里已用完整地址解析完，精度不受截断影响。
    expect(rows[0]!.city).toBe("深圳")
    expect(rows[0]!.countryCode).toBe("CN")
  })

  it("relies on the idempotency key rather than re-checking for duplicates", async () => {
    const prisma = createPrismaMock()
    prisma.eventRecord.createMany.mockResolvedValue({ count: 2 })
    const { service } = build(prisma)

    await service.ingest("demo", dto(), ORIGIN, false)

    expect(prisma.eventRecord.createMany).toHaveBeenCalledWith(
      expect.objectContaining({ skipDuplicates: true }),
    )
  })

  it("skips an event whose name is not usable without failing the rest of the batch", async () => {
    const prisma = createPrismaMock()
    prisma.eventRecord.createMany.mockResolvedValue({ count: 1 })
    const { service } = build(prisma)

    await service.ingest(
      "demo",
      dto({
        events: [
          { event_id: "e1", name: "checkout clicked" },
          { event_id: "e2", name: "checkout_clicked" },
        ],
      } as Partial<IngestEventsDto>),
      ORIGIN,
      false,
    )

    const rows = prisma.eventRecord.createMany.mock.calls[0]![0].data as Array<
      Record<string, unknown>
    >
    expect(rows).toHaveLength(1)
    expect(rows[0]!.eventName).toBe("checkout_clicked")
  })

  it("reports every event as skipped when none of the names survive normalization", async () => {
    const prisma = createPrismaMock()
    const { service } = build(prisma)

    const result = await service.ingest(
      "demo",
      dto({ events: [{ event_id: "e1", name: "结算" }] } as Partial<IngestEventsDto>),
      ORIGIN,
      false,
    )

    expect(result).toEqual({ accepted: 0, skipped: 1, suppressed: false })
    expect(prisma.eventRecord.createMany).not.toHaveBeenCalled()
  })

  it("does not touch the rollups when the whole batch was a duplicate replay", async () => {
    const prisma = createPrismaMock()
    prisma.eventRecord.createMany.mockResolvedValue({ count: 0 })
    const { service } = build(prisma)

    const result = await service.ingest("demo", dto(), ORIGIN, false)

    // 重试补发不能把计数翻倍。
    expect(result.accepted).toBe(0)
    expect(prisma.$executeRaw).not.toHaveBeenCalled()
  })

  it("folds the batch into one rollup upsert per (event, hour) instead of one per event", async () => {
    const prisma = createPrismaMock()
    prisma.eventRecord.createMany.mockResolvedValue({ count: 2 })
    const { service } = build(prisma)

    // 两条同名事件落在同一个小时桶里。
    await service.ingest("demo", dto(), ORIGIN, false)
    await Promise.resolve()
    await Promise.resolve()

    // 同一条语句里两行撞上同一个冲突目标会被 Postgres 拒绝，所以必须先在内存里聚合。
    expect(rawCallsFor(prisma, "EventStat")).toHaveLength(1)
  })

  it("clamps a client timestamp from a broken clock to the receive time", async () => {
    const prisma = createPrismaMock()
    prisma.eventRecord.createMany.mockResolvedValue({ count: 1 })
    const { service } = build(prisma)

    await service.ingest(
      "demo",
      dto({
        events: [{ event_id: "e1", name: "checkout_clicked", occurred_at: 4_000_000_000 }],
      } as Partial<IngestEventsDto>),
      ORIGIN,
      false,
    )

    const rows = prisma.eventRecord.createMany.mock.calls[0]![0].data as Array<
      Record<string, unknown>
    >
    expect(rows[0]!.occurredAt).toBe(1_760_000_100)
  })

  it("shifts client timestamps by the clock skew measured on the same request", async () => {
    const prisma = createPrismaMock()
    prisma.eventRecord.createMany.mockResolvedValue({ count: 1 })
    const { service } = build(prisma)

    // 设备时钟慢 2 小时：它记的发生时间与这次请求的客户端时间都早了 7200 秒
    await service.ingest(
      "demo",
      dto({
        events: [{ event_id: "e1", name: "checkout_clicked", occurred_at: 1_759_992_800 }],
      } as Partial<IngestEventsDto>),
      ORIGIN,
      false,
      { tzOffsetMinutes: 480, skewSeconds: 7200 },
    )

    const rows = prisma.eventRecord.createMany.mock.calls[0]![0].data as Array<
      Record<string, unknown>
    >
    expect(rows[0]!.occurredAt).toBe(1_760_000_000)
    await Promise.resolve()
    const [statCall] = rawCallsFor(prisma, "EventStat")
    expect(statCall).toContain(480)
  })

  it("ignores skew small enough to be network latency", async () => {
    const prisma = createPrismaMock()
    prisma.eventRecord.createMany.mockResolvedValue({ count: 1 })
    const { service } = build(prisma)

    await service.ingest(
      "demo",
      dto({
        events: [{ event_id: "e1", name: "checkout_clicked", occurred_at: 1_760_000_000 }],
      } as Partial<IngestEventsDto>),
      ORIGIN,
      false,
      { tzOffsetMinutes: 0, skewSeconds: 3 },
    )

    const rows = prisma.eventRecord.createMany.mock.calls[0]![0].data as Array<
      Record<string, unknown>
    >
    expect(rows[0]!.occurredAt).toBe(1_760_000_000)
  })
})

describe("EventsIngestService.deleteSubject", () => {
  it("deletes detail and daily-unique rows but leaves the hourly rollup alone", async () => {
    const prisma = createPrismaMock()
    prisma.eventRecord.deleteMany.mockResolvedValue({ count: 12 })
    prisma.surveyResponse.deleteMany.mockResolvedValue({ count: 2 })
    const { service } = build(prisma)

    const result = await service.deleteSubject("demo", "user-1")

    expect(result).toEqual({ deleted: 12, deleted_survey_responses: 2 })
    expect(prisma.eventRecord.deleteMany).toHaveBeenCalledWith({
      where: { projectKey: "demo", distinctId: "user-1" },
    })
    expect(prisma.eventActiveUser.deleteMany).toHaveBeenCalledWith({
      where: { projectKey: "demo", distinctId: "user-1" },
    })
    expect(prisma.surveyResponse.deleteMany).toHaveBeenCalledWith({
      where: { projectKey: "demo", distinctId: "user-1" },
    })
    // EventStat 是纯计数、不含标识符，按 GDPR Recital 26 属于匿名数据，不在删除范围内。
    expect(rawCallsFor(prisma, "EventStat")).toHaveLength(0)
  })
})

describe("EventsIngestService.exportSubject", () => {
  it("includes the survey responses left under the same identifier", async () => {
    const { service, prisma } = build()
    prisma.surveyResponse.findMany.mockResolvedValue([
      {
        surveyId: "s1",
        survey: { key: "nps" },
        answers: { score: 9 },
        locale: "zh-CN",
        appVersion: "1.2.0",
        platform: Platform.WINDOWS,
        platformVersion: "11",
        countryCode: "CN",
        countryName: "中国",
        regionName: "广东省",
        createdAt: 1_760_000_000,
      },
    ])

    const result = await service.exportSubject("demo", "user-1")

    expect(prisma.surveyResponse.findMany).toHaveBeenCalledWith(
      expect.objectContaining({ where: { projectKey: "demo", distinctId: "user-1" } }),
    )
    expect(result).toEqual({
      distinct_id: "user-1",
      total: 0,
      data: [],
      survey_responses: [
        {
          survey_id: "s1",
          survey_key: "nps",
          answers: { score: 9 },
          locale: "zh-CN",
          app_version: "1.2.0",
          platform: "windows",
          platform_version: "11",
          country_code: "CN",
          country_name: "中国",
          region_name: "广东省",
          created_at: 1_760_000_000,
        },
      ],
    })
  })
})

describe("EventsIngestService.ingest hardening", () => {
  beforeEach(() => {
    jest.useFakeTimers().setSystemTime(1_760_000_100 * 1000)
  })

  afterEach(() => {
    jest.useRealTimers()
  })

  function project(overrides: Record<string, unknown> = {}) {
    return {
      eventCollectionEnabled: true,
      eventAllowlistEnabled: false,
      eventNewIdsPerIpDaily: 50,
      ...overrides,
    }
  }

  it("keeps only registered event names when the allowlist is on", async () => {
    const { service, prisma } = build()
    prisma.project.findUnique.mockResolvedValue(project({ eventAllowlistEnabled: true }))
    prisma.eventDefinition.findMany.mockResolvedValue([{ name: "checkout_clicked" }])
    prisma.eventRecord.createMany.mockResolvedValue({ count: 1 })

    const result = await service.ingest(
      "demo",
      dto({
        events: [
          { event_id: "e1", name: "checkout_clicked" },
          { event_id: "e2", name: "made_up_by_someone" },
        ],
      }),
      ORIGIN,
      false,
    )

    expect(result).toEqual({ accepted: 1, skipped: 1, suppressed: false })
    const rows = prisma.eventRecord.createMany.mock.calls[0][0].data
    expect(rows.map((row: { eventName: string }) => row.eventName)).toEqual(["checkout_clicked"])
  })

  it("writes nothing and spends no quota when every name is unregistered", async () => {
    const { service, prisma } = build()
    prisma.project.findUnique.mockResolvedValue(project({ eventAllowlistEnabled: true }))

    const result = await service.ingest("demo", dto(), ORIGIN, false)

    expect(result).toEqual({ accepted: 0, skipped: 2, suppressed: false })
    expect(prisma.eventRecord.createMany).not.toHaveBeenCalled()
    expect(prisma.eventNewIdentity.createMany).not.toHaveBeenCalled()
  })

  it("drops the batch once a source has brought in its daily share of new identities", async () => {
    const { service, prisma } = build()
    prisma.project.findUnique.mockResolvedValue(project({ eventNewIdsPerIpDaily: 3 }))
    prisma.eventNewIdentity.count.mockResolvedValue(3)

    const result = await service.ingest("demo", dto(), ORIGIN, false)

    expect(result).toEqual({ accepted: 0, skipped: 2, suppressed: false })
    expect(prisma.eventRecord.createMany).not.toHaveBeenCalled()
  })

  it("records a new identity against the hashed source, never the raw address", async () => {
    const { service, prisma } = build()
    prisma.eventRecord.createMany.mockResolvedValue({ count: 2 })

    await service.ingest("demo", dto(), ORIGIN, false)

    const [row] = prisma.eventNewIdentity.createMany.mock.calls[0][0].data
    expect(row.distinctId).toBe("user-1")
    expect(row.ipHash).toMatch(/^[0-9a-f]{64}$/)
    expect(JSON.stringify(row)).not.toContain("203.0.113.7")
  })

  it("lets a known identity through even when the source is over quota", async () => {
    const { service, prisma } = build()
    prisma.project.findUnique.mockResolvedValue(project({ eventNewIdsPerIpDaily: 1 }))
    prisma.eventActiveUser.findFirst.mockResolvedValue({ id: "seen" })
    prisma.eventNewIdentity.count.mockResolvedValue(99)
    prisma.eventRecord.createMany.mockResolvedValue({ count: 2 })

    const result = await service.ingest("demo", dto(), ORIGIN, false)

    expect(result.accepted).toBe(2)
    expect(prisma.eventNewIdentity.createMany).not.toHaveBeenCalled()
  })

  it("does not charge the same new identity twice in one day", async () => {
    const { service, prisma } = build()
    prisma.project.findUnique.mockResolvedValue(project({ eventNewIdsPerIpDaily: 1 }))
    prisma.eventNewIdentity.findFirst.mockResolvedValue({ id: "today" })
    prisma.eventNewIdentity.count.mockResolvedValue(1)
    prisma.eventRecord.createMany.mockResolvedValue({ count: 2 })

    const result = await service.ingest("demo", dto(), ORIGIN, false)

    expect(result.accepted).toBe(2)
    expect(prisma.eventNewIdentity.createMany).not.toHaveBeenCalled()
  })

  it("skips the quota when it is disabled or the source address is unknown", async () => {
    const off = build()
    off.prisma.project.findUnique.mockResolvedValue(project({ eventNewIdsPerIpDaily: 0 }))
    off.prisma.eventRecord.createMany.mockResolvedValue({ count: 2 })
    await off.service.ingest("demo", dto(), ORIGIN, false)
    expect(off.prisma.eventActiveUser.findFirst).not.toHaveBeenCalled()

    const anonymous = build()
    anonymous.prisma.eventRecord.createMany.mockResolvedValue({ count: 2 })
    await anonymous.service.ingest("demo", dto(), { ...ORIGIN, ip: null }, false)
    expect(anonymous.prisma.eventActiveUser.findFirst).not.toHaveBeenCalled()
  })

  it("stores only first-level scalar properties", async () => {
    const { service, prisma } = build()
    prisma.eventRecord.createMany.mockResolvedValue({ count: 1 })

    await service.ingest(
      "demo",
      dto({
        events: [
          {
            event_id: "e1",
            name: "checkout_clicked",
            properties: { plan: "pro", seats: 3, nested: { a: 1 }, list: [1, 2], gone: null },
          },
        ],
      }),
      ORIGIN,
      false,
    )

    expect(prisma.eventRecord.createMany.mock.calls[0][0].data[0].properties).toEqual({
      plan: "pro",
      seats: 3,
    })
  })
})
