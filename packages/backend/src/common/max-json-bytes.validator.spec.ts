import { validateSync } from "class-validator"

import { MaxJsonBytes } from "./max-json-bytes.validator"

class Sample {
  @MaxJsonBytes(32)
  data?: Record<string, unknown>
}

function check(data: Record<string, unknown> | undefined): number {
  const sample = new Sample()
  sample.data = data
  return validateSync(sample).length
}

describe("MaxJsonBytes", () => {
  it("accepts a missing value and a small object", () => {
    expect(check(undefined)).toBe(0)
    expect(check({ a: 1 })).toBe(0)
  })

  it("rejects an object whose serialized form is too large", () => {
    expect(check({ a: "x".repeat(64) })).toBe(1)
  })

  it("counts bytes rather than characters", () => {
    // 10 个汉字是 30 字节，加上键与引号后超过 32。
    expect(check({ a: "汉".repeat(10) })).toBe(1)
  })
})
