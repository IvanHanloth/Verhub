import { HttpException, HttpStatus, Injectable } from "@nestjs/common"

import { sourceBucket } from "../events/event-source"

/** 单个来源在窗口内允许的登录失败次数，来自 `VERHUB_LOGIN_MAX_FAILURES`。 */
const DEFAULT_MAX_FAILURES = 10
/** 失败计数的窗口，也是达到上限后的锁定时长（秒），来自 `VERHUB_LOGIN_LOCK_SECONDS`。 */
const DEFAULT_LOCK_SECONDS = 900
/** 表里最多保留的来源数；超过后先清过期项，仍超则丢最旧的。 */
const MAX_TRACKED_SOURCES = 10_000

type Attempt = { failures: number; windowStart: number }

function positiveInt(raw: string | undefined, fallback: number): number {
  const parsed = Number(raw)
  return Number.isFinite(parsed) && parsed > 0 ? Math.trunc(parsed) : fallback
}

/**
 * 管理员登录的失败锁定。
 *
 * 按来源（IPv4 单地址 / IPv6 的 /64）计数而不是按用户名：按用户名锁定等于把
 * 「让管理员登不上」的开关交给任何知道用户名的人。计数放在内存里——单实例部署
 * 够用，重启清零只会让攻击者多得一个窗口的尝试次数。
 */
@Injectable()
export class LoginAttemptLimiter {
  private readonly attempts = new Map<string, Attempt>()

  /** 来源已被锁定时抛 429，并带上 Retry-After 语义的剩余秒数。 */
  assertAllowed(ip: string | null, now = Date.now()): void {
    const key = this.keyOf(ip)
    const entry = this.attempts.get(key)
    if (!entry) {
      return
    }

    const lockMs = this.lockSeconds() * 1000
    if (now - entry.windowStart >= lockMs) {
      this.attempts.delete(key)
      return
    }

    if (entry.failures >= this.maxFailures()) {
      const retryAfter = Math.ceil((entry.windowStart + lockMs - now) / 1000)
      throw new HttpException(
        {
          statusCode: HttpStatus.TOO_MANY_REQUESTS,
          message: "Too many failed login attempts, try again later",
          retry_after: retryAfter,
        },
        HttpStatus.TOO_MANY_REQUESTS,
      )
    }
  }

  recordFailure(ip: string | null, now = Date.now()): void {
    const key = this.keyOf(ip)
    const entry = this.attempts.get(key)
    if (!entry || now - entry.windowStart >= this.lockSeconds() * 1000) {
      this.evictIfFull(now)
      this.attempts.set(key, { failures: 1, windowStart: now })
      return
    }
    entry.failures += 1
  }

  recordSuccess(ip: string | null): void {
    this.attempts.delete(this.keyOf(ip))
  }

  private keyOf(ip: string | null): string {
    return ip ? sourceBucket(ip) : "unknown"
  }

  private maxFailures(): number {
    return positiveInt(process.env.VERHUB_LOGIN_MAX_FAILURES, DEFAULT_MAX_FAILURES)
  }

  private lockSeconds(): number {
    return positiveInt(process.env.VERHUB_LOGIN_LOCK_SECONDS, DEFAULT_LOCK_SECONDS)
  }

  private evictIfFull(now: number): void {
    if (this.attempts.size < MAX_TRACKED_SOURCES) {
      return
    }
    const lockMs = this.lockSeconds() * 1000
    for (const [key, entry] of this.attempts) {
      if (now - entry.windowStart >= lockMs) {
        this.attempts.delete(key)
      }
    }
    while (this.attempts.size >= MAX_TRACKED_SOURCES) {
      const oldest = this.attempts.keys().next().value
      if (oldest === undefined) {
        break
      }
      this.attempts.delete(oldest)
    }
  }
}
