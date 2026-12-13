import { resolveAppVersion } from "./app-version"

describe("resolveAppVersion", () => {
  it("prefers the declared version", () => {
    expect(resolveAppVersion(" 4.0.0 ", "verhub-sdk-rust/0.2.9 ZoneDeck/3.2.0")).toBe("4.0.0")
  })

  it.each([
    ["verhub-sdk-rust/0.2.9 ZoneDeck/3.2.0", "3.2.0"],
    ["verhub-sdk-js/0.2.9 My App/v1.2.3-rc.1 extra", "1.2.3-rc.1"],
    ["verhub-sdk-python/0.2.9", null],
    ["verhub-sdk-python/0.2.9 NoVersion", null],
    ["Mozilla/5.0 (Windows NT 10.0) Chrome/130.0.0.0", null],
    [null, null],
  ])("reads the app version out of %s", (userAgent, expected) => {
    expect(resolveAppVersion(undefined, userAgent)).toBe(expected)
    expect(resolveAppVersion("  ", userAgent)).toBe(expected)
  })
})
