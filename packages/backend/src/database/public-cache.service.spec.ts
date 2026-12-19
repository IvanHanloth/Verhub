import { MAX_CACHE_CHARS, PUBLIC_CACHE_TTL_MS, PublicCacheService } from "./public-cache.service"

function createCache() {
  const prisma = { contentRevision: { findUnique: jest.fn().mockResolvedValue({ txid: 1n }) } }
  const resolver = { invalidate: jest.fn() }
  return { cache: new PublicCacheService(prisma as never, resolver as never), prisma, resolver }
}

/** 可由测试控制完成时机的查询。 */
function deferred<T>() {
  let resolve!: (value: T) => void
  const promise = new Promise<T>((done) => {
    resolve = done
  })
  return { promise, resolve }
}

describe("PublicCacheService", () => {
  afterEach(() => jest.useRealTimers())

  it("loads once per key and caches null results", async () => {
    const { cache } = createCache()
    const load = jest.fn().mockResolvedValue(null)

    expect(await cache.remember(["a", "p", undefined], load)).toBeNull()
    expect(await cache.remember(["a", "p", undefined], load)).toBeNull()
    await cache.remember(["a", "p", "en"], load)

    expect(load).toHaveBeenCalledTimes(2)
  })

  it("shares one query between concurrent requests", async () => {
    const { cache } = createCache()
    const query = deferred<string>()
    const load = jest.fn(() => query.promise)

    const both = Promise.all([cache.remember(["a"], load), cache.remember(["a"], load)])
    query.resolve("x")

    expect(await both).toEqual(["x", "x"])
    expect(load).toHaveBeenCalledTimes(1)
  })

  it("does not cache failures", async () => {
    const { cache } = createCache()
    const load = jest.fn().mockRejectedValueOnce(new Error("404")).mockResolvedValue("ok")

    await expect(cache.remember(["a"], load)).rejects.toThrow("404")
    expect(await cache.remember(["a"], load)).toBe("ok")
  })

  it("expires entries after the TTL", async () => {
    jest.useFakeTimers()
    const { cache } = createCache()
    const load = jest.fn().mockResolvedValue("x")

    await cache.remember(["a"], load)
    jest.advanceTimersByTime(PUBLIC_CACHE_TTL_MS + 1)
    await cache.remember(["a"], load)

    expect(load).toHaveBeenCalledTimes(2)
  })

  it("neither stores nor shares a query that was in flight during invalidation", async () => {
    const { cache, resolver } = createCache()
    const old = deferred<string>()
    const first = cache.remember(["a"], () => old.promise)

    cache.invalidate()
    const load = jest.fn().mockResolvedValue("new")
    expect(await cache.remember(["a"], load)).toBe("new")
    old.resolve("old")
    expect(await first).toBe("old")

    expect(await cache.remember(["a"], load)).toBe("new")
    expect(load).toHaveBeenCalledTimes(1)
    expect(resolver.invalidate).toHaveBeenCalledTimes(1)
  })

  it("clears only when the polled revision changes", async () => {
    const { cache, prisma } = createCache()
    const load = jest.fn().mockResolvedValue("x")
    await cache.poll()
    await cache.remember(["a"], load)

    await cache.poll()
    await cache.remember(["a"], load)
    expect(load).toHaveBeenCalledTimes(1)

    prisma.contentRevision.findUnique.mockResolvedValue({ txid: 2n })
    await cache.poll()
    await cache.remember(["a"], load)
    expect(load).toHaveBeenCalledTimes(2)
  })

  it("survives a failing poll", async () => {
    const { cache, prisma } = createCache()
    prisma.contentRevision.findUnique.mockRejectedValue(new Error("db down"))

    await expect(cache.poll()).resolves.toBeUndefined()
  })

  it("evicts the least recently used entries once over the size limit", async () => {
    const { cache } = createCache()
    const big = "x".repeat(MAX_CACHE_CHARS / 8 - 100)
    const loads = Array.from({ length: 9 }, () => jest.fn().mockResolvedValue(big))

    for (let i = 0; i < 8; i += 1) {
      await cache.remember([i], loads[i]!)
    }
    await cache.remember([0], loads[0]!)
    await cache.remember([8], loads[8]!)

    await cache.remember([0], loads[0]!)
    expect(loads[0]).toHaveBeenCalledTimes(1)
    await cache.remember([1], loads[1]!)
    expect(loads[1]).toHaveBeenCalledTimes(2)
  })

  it("bypasses the cache for oversized keys and values", async () => {
    const { cache } = createCache()
    const small = jest.fn().mockResolvedValue("x")
    const huge = jest.fn().mockResolvedValue("x".repeat(MAX_CACHE_CHARS / 8 + 1))

    for (let i = 0; i < 2; i += 1) {
      await cache.remember(["k".repeat(600)], small)
      await cache.remember(["huge"], huge)
    }

    expect(small).toHaveBeenCalledTimes(2)
    expect(huge).toHaveBeenCalledTimes(2)
  })
})
