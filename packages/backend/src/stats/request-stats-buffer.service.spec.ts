import { Platform } from "@prisma/client"

import { CounterBuffer } from "./counter-buffer"
import { RequestStatsBufferService } from "./request-stats-buffer.service"

const ROW = { projectKey: "verhub", version: "1.0.0", hourBucket: 0, platform: Platform.WEB }

function build() {
  const prisma = { $executeRaw: jest.fn().mockResolvedValue(1) }
  const service = new RequestStatsBufferService(prisma as never)
  jest.spyOn(service["logger"], "warn").mockImplementation(() => undefined)
  return { prisma, service }
}

/** 第 index 次写库时传入的 jsonb 参数。 */
function payload(prisma: ReturnType<typeof build>["prisma"], index = 0): unknown {
  return JSON.parse(prisma.$executeRaw.mock.calls[index]![1] as string)
}

describe("CounterBuffer", () => {
  it("merges identical rows and keeps different ones apart", () => {
    const buffer = new CounterBuffer<{ a: string; b: string }>()
    buffer.add({ a: "x", b: "y" })
    buffer.add({ a: "x", b: "y" })
    buffer.add({ a: "xy", b: "" })

    expect(buffer.drain()).toEqual([
      { row: { a: "x", b: "y" }, count: 2 },
      { row: { a: "xy", b: "" }, count: 1 },
    ])
    expect(buffer.drain()).toEqual([])
  })

  it("drops new combinations once full but keeps counting known ones", () => {
    const buffer = new CounterBuffer<{ a: string }>(1)
    buffer.add({ a: "x" })
    buffer.add({ a: "y" })
    buffer.add({ a: "x" })

    expect(buffer.takeDropped()).toBe(1)
    expect(buffer.takeDropped()).toBe(0)
    expect(buffer.drain()).toEqual([{ row: { a: "x" }, count: 2 }])
  })
})

describe("RequestStatsBufferService", () => {
  afterEach(() => jest.useRealTimers())

  it("writes many requests for one bucket as a single row", async () => {
    const { prisma, service } = build()
    for (let i = 0; i < 100; i += 1) {
      service.addClientVersion({ ...ROW })
    }

    await service.flush()

    expect(prisma.$executeRaw).toHaveBeenCalledTimes(1)
    expect(payload(prisma)).toEqual([{ ...ROW, count: 100 }])
  })

  it("does not touch the database when nothing was recorded", async () => {
    const { prisma, service } = build()
    await service.flush()
    expect(prisma.$executeRaw).not.toHaveBeenCalled()
  })

  it("keeps counts from a failed write and merges them with newer ones", async () => {
    const { prisma, service } = build()
    prisma.$executeRaw.mockRejectedValueOnce(new Error("db down"))
    service.addClientVersion({ ...ROW })
    await service.flush()

    service.addClientVersion({ ...ROW })
    await service.flush()

    expect(payload(prisma, 1)).toEqual([{ ...ROW, count: 2 }])
  })

  it("strips characters jsonb rejects so one bad version cannot block the batch", async () => {
    const { prisma, service } = build()
    service.addClientVersion({ ...ROW, version: "1\0.0\uD800-\u{1F600}" })
    await service.flush()
    expect(payload(prisma)).toEqual([{ ...ROW, version: "1.0-\u{1F600}", count: 1 }])
  })

  it("flushes on a timer", async () => {
    jest.useFakeTimers()
    const { prisma, service } = build()
    service.onModuleInit()
    service.addClientVersion({ ...ROW })

    await jest.advanceTimersByTimeAsync(1000)

    expect(prisma.$executeRaw).toHaveBeenCalledTimes(1)
    await service.onApplicationShutdown()
  })

  it("on shutdown waits for the running flush and then writes what arrived meanwhile", async () => {
    const { prisma, service } = build()
    let finish!: (value: number) => void
    prisma.$executeRaw.mockReturnValueOnce(new Promise((resolve) => (finish = resolve)))
    service.addClientVersion({ ...ROW })
    const running = service.flush()
    // 等第一轮取走缓冲、停在写库上，之后累加的才属于下一轮。
    await new Promise((resolve) => setImmediate(resolve))
    service.addClientVersion({ ...ROW, version: "2.0.0" })

    const shutdown = service.onApplicationShutdown()
    finish(1)
    await Promise.all([running, shutdown])

    expect(payload(prisma, 1)).toEqual([{ ...ROW, version: "2.0.0", count: 1 }])
  })
})
