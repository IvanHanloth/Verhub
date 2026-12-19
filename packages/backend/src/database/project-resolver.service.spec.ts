import { ProjectResolverService } from "./project-resolver.service"

function build() {
  const prisma = {
    project: { findUnique: jest.fn().mockResolvedValue({ projectKey: "demo" }) },
    projectAlias: { findUnique: jest.fn().mockResolvedValue(null) },
  }
  return { prisma, resolver: new ProjectResolverService(prisma as never) }
}

describe("ProjectResolverService", () => {
  afterEach(() => jest.useRealTimers())

  it("serves repeated lookups from memory until the entry expires", async () => {
    jest.useFakeTimers()
    const { prisma, resolver } = build()

    await resolver.resolveCanonicalKey("demo")
    await expect(resolver.resolveCanonicalKey(" Demo ")).resolves.toBe("demo")
    expect(prisma.project.findUnique).toHaveBeenCalledTimes(1)

    jest.advanceTimersByTime(30_000)
    await resolver.resolveCanonicalKey("demo")
    expect(prisma.project.findUnique).toHaveBeenCalledTimes(2)
  })

  it("resolves an alias to the current key", async () => {
    const { prisma, resolver } = build()
    prisma.project.findUnique.mockResolvedValue(null)
    prisma.projectAlias.findUnique.mockResolvedValue({ projectKey: "renamed" })

    await expect(resolver.resolveCanonicalKeyOrThrow("demo")).resolves.toBe("renamed")
  })

  it("does not cache misses, so a new project is visible at once", async () => {
    const { prisma, resolver } = build()
    prisma.project.findUnique.mockResolvedValueOnce(null)

    await expect(resolver.resolveCanonicalKey("demo")).resolves.toBeNull()
    await expect(resolver.resolveCanonicalKey("demo")).resolves.toBe("demo")
  })

  it("queries again after invalidation", async () => {
    const { prisma, resolver } = build()
    await resolver.resolveCanonicalKey("demo")
    resolver.invalidate()
    await resolver.resolveCanonicalKey("demo")
    expect(prisma.project.findUnique).toHaveBeenCalledTimes(2)
  })

  it("does not cache a lookup that an invalidation overtook", async () => {
    const { prisma, resolver } = build()
    const pending = resolver.resolveCanonicalKey("demo")
    resolver.invalidate()
    await pending

    await resolver.resolveCanonicalKey("demo")
    expect(prisma.project.findUnique).toHaveBeenCalledTimes(2)
  })
})
