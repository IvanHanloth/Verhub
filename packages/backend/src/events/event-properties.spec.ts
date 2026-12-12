import { sanitizeEventProperties } from "./event-properties"

describe("sanitizeEventProperties", () => {
  it("keeps strings, finite numbers and booleans from the first level", () => {
    expect(
      sanitizeEventProperties({
        plan: "pro",
        seats: 3,
        trial: false,
        ratio: Number.NaN,
        nested: { path: "C:\\secret" },
        list: ["a"],
        absent: null,
      }),
    ).toEqual({ plan: "pro", seats: 3, trial: false })
  })

  it("truncates long strings and stops at the property cap", () => {
    const kept = sanitizeEventProperties({ a: "x".repeat(10), b: 1, c: 2, d: 3 }, 3, 4)

    expect(kept).toEqual({ a: "xxxx", b: 1, c: 2 })
  })

  it("does not let dropped entries use up the property cap", () => {
    expect(sanitizeEventProperties({ junk: {}, more: [], a: 1, b: 2 }, 2)).toEqual({ a: 1, b: 2 })
  })

  it("drops empty and oversized keys", () => {
    expect(sanitizeEventProperties({ "": 1, ["k".repeat(129)]: 2, ok: 3 })).toEqual({ ok: 3 })
  })

  it("returns undefined when nothing usable is left", () => {
    expect(sanitizeEventProperties(undefined)).toBeUndefined()
    expect(sanitizeEventProperties("title")).toBeUndefined()
    expect(sanitizeEventProperties([1, 2])).toBeUndefined()
    expect(sanitizeEventProperties({ nested: {} })).toBeUndefined()
  })
})
