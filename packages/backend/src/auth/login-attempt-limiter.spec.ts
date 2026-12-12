import { HttpException } from "@nestjs/common"

import { LoginAttemptLimiter } from "./login-attempt-limiter"

describe("LoginAttemptLimiter", () => {
  const original = { ...process.env }

  beforeEach(() => {
    process.env.VERHUB_LOGIN_MAX_FAILURES = "3"
    process.env.VERHUB_LOGIN_LOCK_SECONDS = "60"
  })

  afterEach(() => {
    process.env = { ...original }
  })

  it("locks a source after the configured number of failures", () => {
    const limiter = new LoginAttemptLimiter()
    for (let i = 0; i < 3; i += 1) {
      limiter.assertAllowed("203.0.113.9", 1_000)
      limiter.recordFailure("203.0.113.9", 1_000)
    }

    expect(() => limiter.assertAllowed("203.0.113.9", 2_000)).toThrow(HttpException)
    try {
      limiter.assertAllowed("203.0.113.9", 2_000)
    } catch (error) {
      expect((error as HttpException).getStatus()).toBe(429)
      expect((error as HttpException).getResponse()).toMatchObject({ retry_after: 59 })
    }
  })

  it("does not lock other sources", () => {
    const limiter = new LoginAttemptLimiter()
    for (let i = 0; i < 3; i += 1) {
      limiter.recordFailure("203.0.113.9", 1_000)
    }
    expect(() => limiter.assertAllowed("203.0.113.10", 2_000)).not.toThrow()
  })

  it("treats one IPv6 /64 as a single source", () => {
    const limiter = new LoginAttemptLimiter()
    limiter.recordFailure("2001:db8:1:2::1", 1_000)
    limiter.recordFailure("2001:db8:1:2::2", 1_000)
    limiter.recordFailure("2001:db8:1:2:ffff::3", 1_000)
    expect(() => limiter.assertAllowed("2001:db8:1:2::99", 2_000)).toThrow(HttpException)
  })

  it("unlocks once the window has passed", () => {
    const limiter = new LoginAttemptLimiter()
    for (let i = 0; i < 3; i += 1) {
      limiter.recordFailure("203.0.113.9", 1_000)
    }
    expect(() => limiter.assertAllowed("203.0.113.9", 61_001)).not.toThrow()
  })

  it("clears the count on a successful login", () => {
    const limiter = new LoginAttemptLimiter()
    limiter.recordFailure("203.0.113.9", 1_000)
    limiter.recordFailure("203.0.113.9", 1_000)
    limiter.recordSuccess("203.0.113.9")
    limiter.recordFailure("203.0.113.9", 1_000)
    expect(() => limiter.assertAllowed("203.0.113.9", 2_000)).not.toThrow()
  })
})
