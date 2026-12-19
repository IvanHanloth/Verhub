import { Platform, PublicEndpoint } from "@prisma/client"

import { UNKNOWN_TZ_OFFSET } from "../common/client-clock"
import { RequestStatsService, toHourBucket } from "./request-stats.service"

function createPrismaMock() {
  return {
    $executeRaw: jest.fn().mockResolvedValue(1),
    apiRequestStat: {
      aggregate: jest.fn(),
      groupBy: jest.fn(),
    },
    clientVersionStat: {
      groupBy: jest.fn(),
    },
    platformVersionStat: {
      groupBy: jest.fn(),
    },
  }
}

/**
 * Stubbed geo lookup. These cases are about bucketing and aggregation; the
 * provider chain and its caching have their own suite.
 */
function createGeoMock(
  countryCode = "UNKNOWN",
  codes: { regionCode?: string | null; cityCode?: string | null } = {},
) {
  return {
    resolve: jest.fn().mockResolvedValue({
      countryCode,
      countryName: null,
      regionName: null,
      city: null,
      regionCode: codes.regionCode ?? null,
      cityCode: codes.cityCode ?? null,
    }),
  }
}

describe("toHourBucket", () => {
  it("truncates to the start of the UTC hour", () => {
    // 2026-07-16T08:47:35Z -> 2026-07-16T08:00:00Z
    expect(toHourBucket(1784191655)).toBe(1784188800)
  })

  it("is idempotent for a timestamp already on an hour boundary", () => {
    expect(toHourBucket(1784188800)).toBe(1784188800)
  })
})

function createBufferMock() {
  return { addRequest: jest.fn(), addClientVersion: jest.fn(), addPlatformVersion: jest.fn() }
}

function createService(
  prisma: ReturnType<typeof createPrismaMock>,
  geo = createGeoMock(),
  buffer = createBufferMock(),
) {
  return new RequestStatsService(prisma as never, geo as never, buffer as never)
}

describe("RequestStatsService.recordRequest", () => {
  async function record(
    input: Partial<Parameters<RequestStatsService["recordRequest"]>[0]>,
    geo = createGeoMock(),
  ) {
    const prisma = createPrismaMock()
    const buffer = createBufferMock()
    await createService(prisma, geo, buffer).recordRequest({
      projectKey: "verhub",
      endpoint: PublicEndpoint.VERSION_LATEST,
      platform: Platform.IOS,
      ...input,
    })
    expect(buffer.addRequest).toHaveBeenCalledTimes(1)
    return buffer.addRequest.mock.calls[0]![0] as Record<string, unknown>
  }

  it("normalizes the project key and buckets the timestamp by hour", async () => {
    await expect(record({ projectKey: "  VerHub ", occurredAt: 1784191655 })).resolves.toEqual({
      projectKey: "verhub",
      endpoint: PublicEndpoint.VERSION_LATEST,
      hourBucket: 1784188800,
      platform: Platform.IOS,
      region: "UNKNOWN",
      // 空串而不是 NULL：唯一键视 NULL 互异，会让自增变成不断插新行。
      regionCode: "",
      cityCode: "",
      tzOffset: UNKNOWN_TZ_OFFSET,
    })
  })

  it("records the region resolved from the caller's address", async () => {
    const geo = createGeoMock("CN", { regionCode: "210000", cityCode: "210200" })

    const row = await record({ ip: "203.0.113.9", tzOffset: 480 }, geo)

    expect(geo.resolve).toHaveBeenCalledWith("203.0.113.9")
    expect(row).toMatchObject({
      region: "CN",
      regionCode: "210000",
      cityCode: "210200",
      tzOffset: 480,
    })
  })

  it("prefers an explicitly supplied region over a lookup", async () => {
    const geo = createGeoMock("JP")

    const row = await record({ ip: "203.0.113.9", region: "DE" }, geo)

    expect(geo.resolve).not.toHaveBeenCalled()
    expect(row).toMatchObject({ region: "DE", regionCode: "", cityCode: "" })
  })
})

describe("RequestStatsService.recordRequestSafely", () => {
  it("swallows errors so telemetry never fails the public request", async () => {
    const geo = createGeoMock()
    geo.resolve.mockRejectedValue(new Error("geo down"))
    const service = createService(createPrismaMock(), geo)

    expect(() =>
      service.recordRequestSafely({
        projectKey: "verhub",
        endpoint: PublicEndpoint.VERSION_LATEST,
        platform: Platform.WEB,
        ip: "203.0.113.9",
      }),
    ).not.toThrow()

    // Let the rejected promise settle so an unhandled rejection would surface.
    await new Promise((resolve) => setImmediate(resolve))
  })
})

describe("RequestStatsService.getTotal", () => {
  it("returns 0 when the project has no recorded requests", async () => {
    const prisma = createPrismaMock()
    prisma.apiRequestStat.aggregate.mockResolvedValue({ _sum: { count: null } })
    const service = createService(prisma)

    await expect(service.getTotal("verhub", { startTime: 0, endTime: 100 })).resolves.toBe(0)
  })
})

describe("RequestStatsService.getEndpointBreakdown", () => {
  it("sorts endpoints by count descending", async () => {
    const prisma = createPrismaMock()
    prisma.apiRequestStat.groupBy.mockResolvedValue([
      { endpoint: PublicEndpoint.VERSION_LATEST, _sum: { count: 5 } },
      { endpoint: PublicEndpoint.VERSION_CHECK_UPDATE, _sum: { count: 42 } },
    ])
    const service = createService(prisma)

    const result = await service.getEndpointBreakdown("verhub", { startTime: 0, endTime: 100 })

    expect(result).toEqual([
      { endpoint: PublicEndpoint.VERSION_CHECK_UPDATE, count: 42 },
      { endpoint: PublicEndpoint.VERSION_LATEST, count: 5 },
    ])
  })
})

describe("RequestStatsService.getProvinceBreakdown", () => {
  it("aggregates CN traffic by province code and attaches the Chinese name", async () => {
    const prisma = createPrismaMock()
    // 市级码归一到省级：210200（大连）与 210000（辽宁）合并到辽宁省。
    prisma.apiRequestStat.groupBy.mockResolvedValue([
      { regionCode: "210000", _sum: { count: 4 } },
      { regionCode: "210200", _sum: { count: 3 } },
      { regionCode: "440000", _sum: { count: 10 } },
    ])
    const service = createService(prisma)

    const result = await service.getProvinceBreakdown("verhub", { startTime: 0, endTime: 100 })

    expect(result).toEqual([
      { code: "440000", name: "广东省", count: 10 },
      { code: "210000", name: "辽宁省", count: 7 },
    ])
  })

  it("filters to CN with a non-empty region code", async () => {
    const prisma = createPrismaMock()
    prisma.apiRequestStat.groupBy.mockResolvedValue([])
    const service = createService(prisma)

    await service.getProvinceBreakdown("verhub", { startTime: 0, endTime: 100 })

    const call = prisma.apiRequestStat.groupBy.mock.calls[0]![0] as {
      where: { region?: string; regionCode?: unknown }
    }
    expect(call.where.region).toBe("CN")
    expect(call.where.regionCode).toEqual({ not: "" })
  })
})

describe("RequestStatsService.getTimeseries", () => {
  const HOUR = 3600
  const DAY = 86400

  it("materializes empty hours as zeros so the line chart has no gaps", async () => {
    const prisma = createPrismaMock()
    prisma.apiRequestStat.groupBy.mockResolvedValue([{ hourBucket: 0, _sum: { count: 3 } }])
    const service = createService(prisma)

    const result = await service.getTimeseries(
      "verhub",
      { startTime: 0, endTime: 2 * HOUR },
      "hour",
    )

    expect(result).toEqual([
      { bucket: 0, count: 3 },
      { bucket: HOUR, count: 0 },
      { bucket: 2 * HOUR, count: 0 },
    ])
  })

  it("rolls hourly rows up into day buckets", async () => {
    const prisma = createPrismaMock()
    prisma.apiRequestStat.groupBy.mockResolvedValue([
      { hourBucket: 0, _sum: { count: 2 } },
      { hourBucket: 5 * HOUR, _sum: { count: 4 } },
      { hourBucket: DAY, _sum: { count: 1 } },
    ])
    const service = createService(prisma)

    const result = await service.getTimeseries("verhub", { startTime: 0, endTime: DAY }, "day")

    expect(result).toEqual([
      { bucket: 0, count: 6 },
      { bucket: DAY, count: 1 },
    ])
  })

  it("filters by endpoint when one is requested", async () => {
    const prisma = createPrismaMock()
    prisma.apiRequestStat.groupBy.mockResolvedValue([])
    const service = createService(prisma)

    await service.getTimeseries(
      "verhub",
      { startTime: 0, endTime: HOUR },
      "hour",
      PublicEndpoint.LOG_UPLOAD,
    )

    const call = prisma.apiRequestStat.groupBy.mock.calls[0]![0] as { where: { endpoint?: string } }
    expect(call.where.endpoint).toBe(PublicEndpoint.LOG_UPLOAD)
  })
})

describe("RequestStatsService.recordClientVersion", () => {
  function record(version: string) {
    const buffer = createBufferMock()
    createService(createPrismaMock(), createGeoMock(), buffer).recordClientVersion({
      projectKey: "  VerHub ",
      version,
      platform: Platform.MACOS,
      occurredAt: 1784191655,
    })
    return buffer.addClientVersion
  }

  it("normalizes the project key and buckets the timestamp by hour", () => {
    expect(record(" 2.3.0 ")).toHaveBeenCalledWith({
      projectKey: "verhub",
      version: "2.3.0",
      hourBucket: 1784188800,
      platform: Platform.MACOS,
    })
  })

  it.each([
    ["blank", "   "],
    ["longer than the DTO allows", "9".repeat(65)],
  ])("skips a version that is %s", (_label, version) => {
    expect(record(version)).not.toHaveBeenCalled()
  })
})

describe("RequestStatsService.getTimeseriesByGroup", () => {
  it("pads every series to the same buckets and orders them by total", async () => {
    const prisma = createPrismaMock()
    // 只有第二个小时有 IOS 流量；补零后两条序列的下标才对得上同一批时间桶。
    prisma.apiRequestStat.groupBy.mockResolvedValue([
      { hourBucket: 3600, platform: Platform.WINDOWS, _sum: { count: 5 } },
      { hourBucket: 7200, platform: Platform.WINDOWS, _sum: { count: 7 } },
      { hourBucket: 7200, platform: Platform.IOS, _sum: { count: 2 } },
    ])
    const service = createService(prisma)

    const series = await service.getTimeseriesByGroup(
      "verhub",
      { startTime: 3600, endTime: 7200 },
      "hour",
      "platform",
    )

    expect(series).toEqual([
      {
        key: Platform.WINDOWS,
        data: [
          { bucket: 3600, count: 5 },
          { bucket: 7200, count: 7 },
        ],
      },
      {
        key: Platform.IOS,
        data: [
          { bucket: 3600, count: 0 },
          { bucket: 7200, count: 2 },
        ],
      },
    ])
  })
})

describe("RequestStatsService.getVersionAdoption", () => {
  it("keeps only the biggest versions and pads their buckets", async () => {
    const prisma = createPrismaMock()
    prisma.clientVersionStat.groupBy.mockResolvedValue([
      { hourBucket: 3600, version: "2.3.0", _sum: { count: 10 } },
      { hourBucket: 7200, version: "2.3.0", _sum: { count: 20 } },
      { hourBucket: 7200, version: "2.2.1", _sum: { count: 4 } },
      { hourBucket: 3600, version: "1.0.0", _sum: { count: 1 } },
    ])
    const service = createService(prisma)

    const series = await service.getVersionAdoption(
      "verhub",
      { startTime: 3600, endTime: 7200 },
      "hour",
      2,
    )

    // 截掉的尾巴不单独成序列：调用方用 client-versions 的 total 减出来即可。
    expect(series.map((item) => item.key)).toEqual(["2.3.0", "2.2.1"])
    expect(series[1]!.data).toEqual([
      { bucket: 3600, count: 0 },
      { bucket: 7200, count: 4 },
    ])
  })
})

describe("RequestStatsService.recordPlatformVersion", () => {
  // 空明细也要计数，否则「多少流量没报系统版本」无从回答，占比分母也会失真。
  it.each(["11", ""])("counts the reported OS version %p", (platformVersion) => {
    const buffer = createBufferMock()
    createService(createPrismaMock(), createGeoMock(), buffer).recordPlatformVersion({
      projectKey: "  VerHub ",
      platform: Platform.WINDOWS,
      platformVersion,
      occurredAt: 1784191655,
    })

    expect(buffer.addPlatformVersion).toHaveBeenCalledWith({
      projectKey: "verhub",
      hourBucket: 1784188800,
      platform: Platform.WINDOWS,
      platformVersion,
    })
  })
})

describe("RequestStatsService.getPlatformVersionBreakdown", () => {
  it("sorts by count and totals every bucket, not just the returned page", async () => {
    const prisma = createPrismaMock()
    prisma.platformVersionStat.groupBy.mockResolvedValue([
      { platform: Platform.WINDOWS, platformVersion: "10", _sum: { count: 30 } },
      { platform: Platform.WINDOWS, platformVersion: "11", _sum: { count: 50 } },
      { platform: Platform.LINUX, platformVersion: "ubuntu 24.04", _sum: { count: 20 } },
    ])
    const service = createService(prisma)

    const result = await service.getPlatformVersionBreakdown(
      "verhub",
      { startTime: 0, endTime: 100 },
      2,
    )

    expect(result.total).toBe(100)
    expect(result.buckets).toEqual([
      { platform: Platform.WINDOWS, platformVersion: "11", count: 50 },
      { platform: Platform.WINDOWS, platformVersion: "10", count: 30 },
    ])
  })
})

describe("RequestStatsService.getClientVersionBreakdown", () => {
  it("sorts by count and totals every version, not just the returned page", async () => {
    const prisma = createPrismaMock()
    prisma.clientVersionStat.groupBy.mockResolvedValue([
      { version: "2.2.1", _sum: { count: 30 } },
      { version: "2.3.0", _sum: { count: 50 } },
      { version: "2.1.0", _sum: { count: 20 } },
    ])
    const service = createService(prisma)

    const result = await service.getClientVersionBreakdown(
      "verhub",
      { startTime: 0, endTime: 100 },
      2,
    )

    expect(result.total).toBe(100)
    expect(result.buckets).toEqual([
      { version: "2.3.0", count: 50 },
      { version: "2.2.1", count: 30 },
    ])
  })

  it("returns an empty distribution when nothing has been reported", async () => {
    const prisma = createPrismaMock()
    prisma.clientVersionStat.groupBy.mockResolvedValue([])
    const service = createService(prisma)

    await expect(
      service.getClientVersionBreakdown("verhub", { startTime: 0, endTime: 100 }, 15),
    ).resolves.toEqual({ total: 0, buckets: [] })
  })
})

describe("RequestStatsService.getHeatmap", () => {
  const DAY = 86400

  it("folds hourly buckets onto a full 7x24 grid", async () => {
    const prisma = createPrismaMock()
    // 1784188800 = 2026-07-16T08:00:00Z, a Thursday (weekday 4). region 表外 -> 回退偏移。
    prisma.apiRequestStat.groupBy.mockResolvedValue([
      {
        hourBucket: 1784188800,
        region: "UNKNOWN",
        tzOffset: UNKNOWN_TZ_OFFSET,
        _sum: { count: 5 },
      },
      {
        hourBucket: 1784188800 + 7 * DAY,
        region: "UNKNOWN",
        tzOffset: UNKNOWN_TZ_OFFSET,
        _sum: { count: 3 },
      },
    ])
    const service = createService(prisma)

    const cells = await service.getHeatmap("verhub", {
      startTime: 0,
      endTime: 1784188800 + 7 * DAY,
    })

    expect(cells).toHaveLength(7 * 24)
    // Same weekday and hour one week apart collapse into one cell.
    expect(cells).toContainEqual({ weekday: 4, hour: 8, count: 8 })
    expect(cells).toContainEqual({ weekday: 0, hour: 0, count: 0 })
  })

  it("folds each source into its own local timezone, not the caller's", async () => {
    const prisma = createPrismaMock()
    // 同一 UTC 时刻 2026-07-16T20:00:00Z（周四）的两条流量：
    // CN(+8) -> 当地周五 04:00；US(-5) -> 当地周四 15:00。各落各的格子。
    const utcThu20 = 1784232000
    prisma.apiRequestStat.groupBy.mockResolvedValue([
      { hourBucket: utcThu20, region: "CN", tzOffset: UNKNOWN_TZ_OFFSET, _sum: { count: 6 } },
      { hourBucket: utcThu20, region: "US", tzOffset: UNKNOWN_TZ_OFFSET, _sum: { count: 2 } },
    ])
    const service = createService(prisma)

    // 传一个离谱的 fallback，证明命中表的来源不受查询者时区影响。
    const cells = await service.getHeatmap("verhub", { startTime: 0, endTime: utcThu20 }, -600)

    expect(cells).toContainEqual({ weekday: 5, hour: 4, count: 6 }) // CN
    expect(cells).toContainEqual({ weekday: 4, hour: 15, count: 2 }) // US
  })

  it("uses the caller's offset only for sources it cannot place", async () => {
    const prisma = createPrismaMock()
    const utcThu20 = 1784232000 // 2026-07-16T20:00:00Z 周四
    prisma.apiRequestStat.groupBy.mockResolvedValue([
      { hourBucket: utcThu20, region: "UNKNOWN", tzOffset: UNKNOWN_TZ_OFFSET, _sum: { count: 4 } },
    ])
    const service = createService(prisma)

    // fallback +8h -> 当地周五 04:00。
    const cells = await service.getHeatmap("verhub", { startTime: 0, endTime: utcThu20 }, 480)

    expect(cells).toContainEqual({ weekday: 5, hour: 4, count: 4 })
  })

  it("prefers the client-reported offset over the country approximation", async () => {
    const prisma = createPrismaMock()
    const utcThu20 = 1784232000 // 2026-07-16T20:00:00Z 周四
    prisma.apiRequestStat.groupBy.mockResolvedValue([
      // 美国西海岸（夏令时 -7）：按国家表会被当成东部 -5 落到 15:00
      { hourBucket: utcThu20, region: "US", tzOffset: -420, _sum: { count: 3 } },
      // 没法定位来源国家，但客户端报了时区
      { hourBucket: utcThu20, region: "UNKNOWN", tzOffset: 540, _sum: { count: 1 } },
    ])
    const service = createService(prisma)

    const cells = await service.getHeatmap("verhub", { startTime: 0, endTime: utcThu20 }, 0)

    expect(cells).toContainEqual({ weekday: 4, hour: 13, count: 3 })
    expect(cells).toContainEqual({ weekday: 5, hour: 5, count: 1 })
  })
})
