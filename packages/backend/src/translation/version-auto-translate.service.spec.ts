import { VersionAutoTranslateService } from "./version-auto-translate.service"

const VERSION = {
  version: "1.4.0",
  title: "稳定版",
  content: "修了几个问题",
  translations: [] as Array<{ locale: string }>,
}

function createService(options?: {
  active?: boolean
  version?: Partial<typeof VERSION> | null
  locales?: string[]
}) {
  const prisma = {
    version: {
      findUnique: jest
        .fn()
        .mockResolvedValue(options?.version === null ? null : { ...VERSION, ...options?.version }),
    },
    projectLocale: {
      findMany: jest
        .fn()
        .mockResolvedValue((options?.locales ?? ["en", "fr"]).map((locale) => ({ locale }))),
    },
    versionTranslation: { createMany: jest.fn().mockResolvedValue({ count: 1 }) },
  }
  const config = {
    isVersionAutoTranslateActive: jest.fn().mockResolvedValue(options?.active ?? true),
  }
  const translation = {
    translate: jest.fn(async (_projectKey: string, dto: { target_locale: string }) => ({
      locale: dto.target_locale,
      provider: "openai",
      model: "m",
      fields: {
        title: `title-${dto.target_locale}`,
        content: `content-${dto.target_locale}`,
      } as Record<string, string>,
    })),
  }
  const service = new VersionAutoTranslateService(
    prisma as never,
    config as never,
    translation as never,
  )
  return { service, prisma, config, translation }
}

function savedLocales(prisma: ReturnType<typeof createService>["prisma"]): string[] {
  return prisma.versionTranslation.createMany.mock.calls
    .map(([args]) => args.data[0].locale as string)
    .sort()
}

describe("VersionAutoTranslateService", () => {
  it("translates into every registered locale without overwriting existing rows", async () => {
    const { service, prisma, translation } = createService()

    await service.run("verhub", "v1")

    expect(translation.translate).toHaveBeenCalledWith("verhub", {
      kind: "version",
      target_locale: "en",
      fields: { title: "稳定版", content: "修了几个问题" },
    })
    expect(savedLocales(prisma)).toEqual(["en", "fr"])
    expect(prisma.versionTranslation.createMany).toHaveBeenCalledWith({
      data: [{ versionId: "v1", locale: "en", title: "title-en", content: "content-en" }],
      skipDuplicates: true,
    })
  })

  it("does nothing while the switch is off", async () => {
    const { service, prisma, translation } = createService({ active: false })

    await service.run("verhub", "v1")

    expect(prisma.version.findUnique).not.toHaveBeenCalled()
    expect(translation.translate).not.toHaveBeenCalled()
  })

  it.each([
    { name: "the version is gone", version: null },
    { name: "there are no release notes", version: { content: "  " } },
  ])("makes no upstream call when $name", async ({ version }) => {
    const { service, translation } = createService({ version })

    await service.run("verhub", "v1")

    expect(translation.translate).not.toHaveBeenCalled()
  })

  it("skips locales that already have a translation", async () => {
    const { service, prisma } = createService({ version: { translations: [{ locale: "en" }] } })

    await service.run("verhub", "v1")

    expect(savedLocales(prisma)).toEqual(["fr"])
  })

  it("keeps going when one locale fails", async () => {
    const { service, prisma, translation } = createService({ locales: ["en", "fr", "es", "zh-TW"] })
    translation.translate.mockRejectedValueOnce(new Error("429"))

    await service.run("verhub", "v1")

    expect(savedLocales(prisma)).toEqual(["es", "fr", "zh-TW"])
  })

  it("runs at most three locales at a time", async () => {
    const { service, translation } = createService({ locales: ["a", "b", "c", "d", "e"] })
    let running = 0
    let peak = 0
    translation.translate.mockImplementation(async (_key, dto) => {
      running += 1
      peak = Math.max(peak, running)
      await new Promise((resolve) => setImmediate(resolve))
      running -= 1
      return {
        locale: dto.target_locale,
        provider: "openai",
        model: "m",
        fields: { content: "x" } as Record<string, string>,
      }
    })

    await service.run("verhub", "v1")

    expect(translation.translate).toHaveBeenCalledTimes(5)
    expect(peak).toBe(3)
  })

  it("refuses an empty translation", async () => {
    const { service, prisma, translation } = createService({ locales: ["en", "fr"] })
    const base = { provider: "openai", model: "m" }
    translation.translate
      .mockResolvedValueOnce({ ...base, locale: "en", fields: { title: "x" } })
      .mockResolvedValueOnce({ ...base, locale: "fr", fields: { title: " ", content: "" } })

    await service.run("verhub", "v1")

    expect(prisma.versionTranslation.createMany).toHaveBeenCalledTimes(1)
    const row = prisma.versionTranslation.createMany.mock.calls[0]?.[0].data[0]
    expect(row.title).toBe("x")
    expect(row.content).toBeNull()
  })

  it("enqueue never throws into the caller", async () => {
    const { service, config } = createService()
    config.isVersionAutoTranslateActive.mockRejectedValue(new Error("db down"))

    expect(() => service.enqueue("verhub", "v1")).not.toThrow()
    await new Promise((resolve) => setImmediate(resolve))
  })
})
