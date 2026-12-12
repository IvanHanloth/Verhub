import { hashSource, sourceBucket } from "./event-source"

describe("sourceBucket", () => {
  it("counts an IPv4 address on its own", () => {
    expect(sourceBucket("203.0.113.7")).toBe("203.0.113.7")
    expect(sourceBucket("::ffff:203.0.113.7")).toBe("203.0.113.7")
  })

  it("folds every IPv6 address of one /64 into the same bucket", () => {
    const bucket = sourceBucket("2001:db8:1:2:aaaa:bbbb:cccc:dddd")

    expect(bucket).toBe("2001:db8:1:2::/64")
    expect(sourceBucket("2001:0db8:0001:0002::1")).toBe(bucket)
    expect(sourceBucket("2001:DB8:1:2:ffff::9")).toBe(bucket)
    expect(sourceBucket("2001:db8:1:3::1")).not.toBe(bucket)
  })

  it("expands a compressed address before taking the prefix", () => {
    expect(sourceBucket("2001:db8::1")).toBe("2001:db8:0:0::/64")
    expect(sourceBucket("fe80::1%eth0")).toBe("fe80:0:0:0::/64")
  })

  it("leaves an unparseable address as its own bucket", () => {
    expect(sourceBucket("not-an-address")).toBe("not-an-address")
    expect(sourceBucket("1:2:3")).toBe("1:2:3")
  })
})

describe("hashSource", () => {
  it("is stable within a project and day, and differs across either", () => {
    const today = hashSource("demo", 1_760_000_000, "203.0.113.7")

    expect(today).toBe(hashSource("demo", 1_760_000_000, "203.0.113.7"))
    expect(today).not.toBe(hashSource("demo", 1_760_086_400, "203.0.113.7"))
    expect(today).not.toBe(hashSource("other", 1_760_000_000, "203.0.113.7"))
    expect(today).not.toContain("203.0.113.7")
  })
})
