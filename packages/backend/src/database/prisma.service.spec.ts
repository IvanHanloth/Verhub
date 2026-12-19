import { withPoolSize } from "./prisma.service"

describe("withPoolSize", () => {
  const original = process.env.VERHUB_DB_POOL_SIZE

  beforeEach(() => delete process.env.VERHUB_DB_POOL_SIZE)
  afterAll(() => {
    if (original === undefined) {
      delete process.env.VERHUB_DB_POOL_SIZE
    } else {
      process.env.VERHUB_DB_POOL_SIZE = original
    }
  })

  it("appends the default without disturbing existing parameters", () => {
    expect(withPoolSize("postgresql://db/verhub")).toBe(
      "postgresql://db/verhub?connection_limit=20",
    )
    expect(withPoolSize("postgresql://db/verhub?schema=public")).toBe(
      "postgresql://db/verhub?schema=public&connection_limit=20",
    )
  })

  it("honours the environment variable and falls back on junk", () => {
    process.env.VERHUB_DB_POOL_SIZE = "8"
    expect(withPoolSize("postgresql://db/v")).toContain("connection_limit=8")
    process.env.VERHUB_DB_POOL_SIZE = "abc"
    expect(withPoolSize("postgresql://db/v")).toContain("connection_limit=20")
  })

  it("leaves an explicit limit and a missing url alone", () => {
    expect(withPoolSize("postgresql://db/v?connection_limit=3")).toBe(
      "postgresql://db/v?connection_limit=3",
    )
    expect(withPoolSize(undefined)).toBeUndefined()
  })
})
