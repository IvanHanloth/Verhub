import {
  Injectable,
  Logger,
  type OnApplicationShutdown,
  type OnModuleDestroy,
  type OnModuleInit,
} from "@nestjs/common"
import { Prisma, type Platform, type PublicEndpoint } from "@prisma/client"

import { PrismaService } from "../database/prisma.service"
import { CounterBuffer, type CounterEntry } from "./counter-buffer"

export type RequestCounter = {
  projectKey: string
  endpoint: PublicEndpoint
  hourBucket: number
  platform: Platform
  region: string
  regionCode: string
  cityCode: string
  tzOffset: number
}

export type ClientVersionCounter = {
  projectKey: string
  version: string
  hourBucket: number
  platform: Platform
}

export type PlatformVersionCounter = {
  projectKey: string
  hourBucket: number
  platform: Platform
  platformVersion: string
}

export const DEFAULT_STATS_FLUSH_INTERVAL_MS = 1000

/** 单条语句写入的行数上限。 */
const FLUSH_CHUNK_SIZE = 1000

export function resolveStatsFlushIntervalMs(): number {
  const parsed = Number(process.env.VERHUB_STATS_FLUSH_INTERVAL_MS)
  return Number.isFinite(parsed) && parsed > 0
    ? Math.trunc(parsed)
    : DEFAULT_STATS_FLUSH_INTERVAL_MS
}

/**
 * 公开请求统计的写缓冲：请求只在内存里累加，由定时器批量落库。
 *
 * 逐请求自增会让所有请求在同几行上排队等行锁与提交，占满连接池并拖慢读请求。
 * 代价是进程被强杀时丢失最多一个刷写周期的计数；正常停机会先刷完。
 */
@Injectable()
export class RequestStatsBufferService
  implements OnModuleInit, OnModuleDestroy, OnApplicationShutdown
{
  private readonly logger = new Logger(RequestStatsBufferService.name)
  private readonly requests = new CounterBuffer<RequestCounter>()
  private readonly clientVersions = new CounterBuffer<ClientVersionCounter>()
  private readonly platformVersions = new CounterBuffer<PlatformVersionCounter>()

  private timer: NodeJS.Timeout | undefined
  private running: Promise<void> | undefined

  constructor(private readonly prisma: PrismaService) {}

  onModuleInit(): void {
    this.timer = setInterval(() => {
      if (!this.running) {
        void this.flush()
      }
    }, resolveStatsFlushIntervalMs())
    this.timer.unref()
  }

  /** 停机一开始就先刷一次：长连接拖住 HTTP 关闭时，进程可能等不到下面那次就被强杀。 */
  async onModuleDestroy(): Promise<void> {
    await this.flush()
  }

  /** HTTP 已关闭，收掉停机期间处理完的请求。 */
  async onApplicationShutdown(): Promise<void> {
    clearInterval(this.timer)
    await this.flush()
  }

  addRequest(row: RequestCounter): void {
    this.requests.add(row)
  }

  addClientVersion(row: ClientVersionCounter): void {
    this.clientVersions.add(row)
  }

  addPlatformVersion(row: PlatformVersionCounter): void {
    this.platformVersions.add(row)
  }

  /** 把缓冲写入数据库，从不抛错。已有刷写在进行时，等它结束后再刷一轮。 */
  async flush(): Promise<void> {
    while (this.running) {
      await this.running
    }
    this.running = this.flushAll().finally(() => {
      this.running = undefined
    })
    await this.running
  }

  private async flushAll(): Promise<void> {
    await this.flushBuffer("request", this.requests, (payload) => this.writeRequests(payload))
    await this.flushBuffer("client version", this.clientVersions, (payload) =>
      this.writeClientVersions(payload),
    )
    await this.flushBuffer("platform version", this.platformVersions, (payload) =>
      this.writePlatformVersions(payload),
    )
  }

  private async flushBuffer<T extends object>(
    label: string,
    buffer: CounterBuffer<T>,
    write: (payload: string) => Promise<unknown>,
  ): Promise<void> {
    const dropped = buffer.takeDropped()
    if (dropped > 0) {
      this.logger.warn(`Dropped ${dropped} ${label} counts: too many distinct buckets`)
    }

    const entries = buffer.drain()
    for (let offset = 0; offset < entries.length; offset += FLUSH_CHUNK_SIZE) {
      try {
        await write(toPayload(entries.slice(offset, offset + FLUSH_CHUNK_SIZE)))
      } catch (error: unknown) {
        buffer.restore(entries.slice(offset))
        this.logger.warn(
          `Failed to flush ${label} stats, will retry: ${
            error instanceof Error ? error.message : String(error)
          }`,
        )
        return
      }
    }
  }

  // 以下三条语句的共同约定：
  // - 项目可能在累加与落库之间被删除或改名，先经 "Project" / "ProjectAlias" 换成当前
  //   key；已删除的直接略过，否则外键会让整批失败。
  // - 换 key 后两行可能落到同一个冲突目标，必须先 GROUP BY 合并，ON CONFLICT 不允许
  //   同一条语句两次更新同一行。
  // - 按唯一键排序写入，多个实例同时刷写时加锁顺序一致，不会死锁。

  private writeRequests(payload: string): Promise<number> {
    return this.prisma.$executeRaw`
      INSERT INTO "ApiRequestStat" ("id", "projectKey", "endpoint", "hourBucket", "platform", "region", "regionCode", "cityCode", "tzOffset", "count")
      SELECT gen_random_uuid()::text, k.key, r."endpoint"::"PublicEndpoint", r."hourBucket", r."platform"::"Platform", r."region", r."regionCode", r."cityCode", r."tzOffset", SUM(r."count")::int
      FROM jsonb_to_recordset(${payload}::jsonb) AS r("projectKey" text, "endpoint" text, "hourBucket" int, "platform" text, "region" text, "regionCode" text, "cityCode" text, "tzOffset" int, "count" int)
      ${CURRENT_PROJECT_KEY}
      GROUP BY 2, 3, 4, 5, 6, 7, 8, 9
      ORDER BY 2, 3, 4, 5, 6, 7, 8, 9
      ON CONFLICT ("projectKey", "endpoint", "hourBucket", "platform", "region", "regionCode", "cityCode", "tzOffset")
      DO UPDATE SET
        "count" = "ApiRequestStat"."count" + EXCLUDED."count",
        "updatedAt" = CAST(EXTRACT(EPOCH FROM now()) AS INTEGER)
    `
  }

  private writeClientVersions(payload: string): Promise<number> {
    return this.prisma.$executeRaw`
      INSERT INTO "ClientVersionStat" ("id", "projectKey", "version", "hourBucket", "platform", "count")
      SELECT gen_random_uuid()::text, k.key, r."version", r."hourBucket", r."platform"::"Platform", SUM(r."count")::int
      FROM jsonb_to_recordset(${payload}::jsonb) AS r("projectKey" text, "version" text, "hourBucket" int, "platform" text, "count" int)
      ${CURRENT_PROJECT_KEY}
      GROUP BY 2, 3, 4, 5
      ORDER BY 2, 3, 4, 5
      ON CONFLICT ("projectKey", "version", "hourBucket", "platform")
      DO UPDATE SET
        "count" = "ClientVersionStat"."count" + EXCLUDED."count",
        "updatedAt" = CAST(EXTRACT(EPOCH FROM now()) AS INTEGER)
    `
  }

  private writePlatformVersions(payload: string): Promise<number> {
    return this.prisma.$executeRaw`
      INSERT INTO "PlatformVersionStat" ("id", "projectKey", "hourBucket", "platform", "platformVersion", "count")
      SELECT gen_random_uuid()::text, k.key, r."hourBucket", r."platform"::"Platform", r."platformVersion", SUM(r."count")::int
      FROM jsonb_to_recordset(${payload}::jsonb) AS r("projectKey" text, "hourBucket" int, "platform" text, "platformVersion" text, "count" int)
      ${CURRENT_PROJECT_KEY}
      GROUP BY 2, 3, 4, 5
      ORDER BY 2, 3, 4, 5
      ON CONFLICT ("projectKey", "hourBucket", "platform", "platformVersion")
      DO UPDATE SET
        "count" = "PlatformVersionStat"."count" + EXCLUDED."count",
        "updatedAt" = CAST(EXTRACT(EPOCH FROM now()) AS INTEGER)
    `
  }
}

const CURRENT_PROJECT_KEY = Prisma.sql`
      LEFT JOIN "Project" p ON p."projectKey" = r."projectKey"
      LEFT JOIN "ProjectAlias" a ON a."alias" = r."projectKey"
      JOIN LATERAL (SELECT COALESCE(p."projectKey", a."projectKey") AS key) k ON k.key IS NOT NULL`

/**
 * 序列化成 jsonb 参数。NUL 与孤立代理项是合法的 JS 字符串，jsonb 却不接受；版本号由
 * 客户端填写，不去掉的话一行坏数据会让整批反复写入失败。
 */
function toPayload<T extends object>(entries: CounterEntry<T>[]): string {
  return JSON.stringify(
    entries.map(({ row, count }) => ({ ...row, count })),
    (_key, value: unknown) =>
      typeof value === "string" ? value.replace(/\0|\p{Surrogate}/gu, "") : value,
  )
}
