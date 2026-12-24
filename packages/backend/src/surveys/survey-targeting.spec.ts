import { Platform } from "@prisma/client"

import { toComparableVersionSortKey } from "../versions/version-comparator"
import { normalizeQuestions } from "./survey-questions"
import {
  isSampled,
  isWithinWindow,
  matchesCountry,
  matchesLocale,
  matchesPlatform,
  matchesVersion,
  toPublicQuestions,
} from "./survey-targeting"

const sortKey = (version: string) => toComparableVersionSortKey(version)

describe("targeting", () => {
  it("includes the start of the window and excludes its end", () => {
    expect(isWithinWindow({ startsAt: 10, endsAt: 20 }, 10)).toBe(true)
    expect(isWithinWindow({ startsAt: 10, endsAt: 20 }, 9)).toBe(false)
    expect(isWithinWindow({ startsAt: 10, endsAt: 20 }, 20)).toBe(false)
    expect(isWithinWindow({ startsAt: null, endsAt: null }, 0)).toBe(true)
  })

  it("lets an untargeted survey through even when nothing is known", () => {
    const open = { minComparableVersionSort: null, maxComparableVersionSort: null }
    expect(matchesPlatform({ platforms: [] }, null)).toBe(true)
    expect(matchesVersion(open, null)).toBe(true)
    expect(matchesLocale({ locales: [] }, null)).toBe(true)
    expect(matchesCountry({ countries: [] }, null)).toBe(true)
  })

  it("withholds a targeted survey when the client's value is unknown or different", () => {
    expect(matchesPlatform({ platforms: [Platform.IOS] }, null)).toBe(false)
    expect(matchesPlatform({ platforms: [Platform.IOS] }, Platform.WEB)).toBe(false)
    expect(matchesPlatform({ platforms: [Platform.IOS] }, Platform.IOS)).toBe(true)
    expect(matchesLocale({ locales: ["en"] }, null)).toBe(false)
    expect(matchesLocale({ locales: ["en"] }, "en")).toBe(true)
    expect(matchesCountry({ countries: ["CN"] }, null)).toBe(false)
    expect(matchesCountry({ countries: ["CN"] }, "CN")).toBe(true)
  })

  it("compares versions semantically with both ends included", () => {
    const range = {
      minComparableVersionSort: sortKey("1.9.0"),
      maxComparableVersionSort: sortKey("1.10.0"),
    }
    expect(matchesVersion(range, sortKey("1.9.0"))).toBe(true)
    expect(matchesVersion(range, sortKey("1.10.0"))).toBe(true)
    expect(matchesVersion(range, sortKey("1.10.1"))).toBe(false)
    expect(matchesVersion(range, sortKey("1.8.9"))).toBe(false)
    expect(matchesVersion(range, null)).toBe(false)
    expect(matchesVersion({ ...range, maxComparableVersionSort: null }, sortKey("9.0"))).toBe(true)
  })
})

describe("isSampled", () => {
  const ids = Array.from({ length: 2000 }, (_unused, index) => `user-${index}`)

  it("is stable and close to the requested share", () => {
    const first = ids.filter((id) => isSampled("s1", id, 30))
    expect(ids.filter((id) => isSampled("s1", id, 30))).toEqual(first)
    expect(first.length / ids.length).toBeGreaterThan(0.25)
    expect(first.length / ids.length).toBeLessThan(0.35)
  })

  it("only ever adds people when the share grows", () => {
    const small = ids.filter((id) => isSampled("s1", id, 10))
    expect(small.every((id) => isSampled("s1", id, 50))).toBe(true)
    expect(ids.every((id) => isSampled("s1", id, 100))).toBe(true)
  })

  it("draws independently per survey", () => {
    const pick = (survey: string) => ids.filter((id) => isSampled(survey, id, 50))
    expect(pick("s1")).not.toEqual(pick("s2"))
  })
})

describe("toPublicQuestions", () => {
  const options = ["a", "b", "c", "d", "e"].map((key) => ({ key, label: key }))
  const question = (shuffle: boolean) =>
    normalizeQuestions([
      { key: "q", type: "single_choice", title: "Q", options, shuffle },
      { key: "t", type: "text", title: "T" },
    ])
  const order = (shuffle: boolean, distinctId: string) => {
    const [first] = toPublicQuestions(question(shuffle), "s1", distinctId)
    return (first as unknown as { options: typeof options }).options.map((option) => option.key)
  }

  it("keeps the defined order and hides the shuffle flag", () => {
    const [first, second] = toPublicQuestions(question(false), "s1", "u1")
    expect(first).not.toHaveProperty("shuffle")
    expect(first).toMatchObject({ key: "q", options })
    expect(second).toEqual(question(false)[1])
  })

  it("shuffles the same way for one person and differently across people", () => {
    expect(order(true, "u1")).toEqual(order(true, "u1"))
    expect([...order(true, "u1")].sort()).toEqual(options.map((option) => option.key))
    const orders = new Set(
      Array.from({ length: 20 }, (_unused, index) => order(true, `u${index}`).join("")),
    )
    expect(orders.size).toBeGreaterThan(5)
  })

  it("does not mutate the shared definition", () => {
    const shared = question(true)
    const before = structuredClone(shared)
    toPublicQuestions(shared, "s1", "u1")
    expect(shared).toEqual(before)
  })
})
