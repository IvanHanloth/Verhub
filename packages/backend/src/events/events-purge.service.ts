import { BadRequestException, Injectable } from "@nestjs/common"
import { Platform, Prisma } from "@prisma/client"

import { PrismaService } from "../database/prisma.service"
import { ProjectResolverService } from "../database/project-resolver.service"
import { DAY_SECONDS, HOUR_SECONDS } from "../stats/bucket-utils"
import { UNKNOWN_REGION } from "../stats/request-stats.service"
import type { PurgeEventsDto } from "./dto/purge-events.dto"
import { normalizeEventName } from "./event-name"

export type PurgeResult = {
  dry_run: boolean
  /** 命中的明细条数。 */
  matched: number
  /** 命中的明细涉及多少个匿名标识。 */
  distinct_ids: number
  /** 实际删除的明细条数；预览时恒为 0。 */
  deleted: number
}

/** 单次事务的时限。清除是低频的管理操作，宁可等久一点也不要删到一半。 */
const PURGE_TIMEOUT_MS = 120_000

/** 回收日活行时每批的 (标识, 日) 对数。 */
const ACTIVE_USER_CHUNK = 1000

type DeletedGroup = {
  event_name: string
  hour: number
  platform: string
  region: string
  distinct_id: string
  count: bigint
}

/**
 * 按条件批量清除事件明细，并把派生数据对齐回去。
 *
 * 明细是权威数据，小时汇总与日活去重是它的派生物；只删明细的话，趋势图和留存
 * 里会留下一批已经没有来源的数字。但汇总不能从明细整段重算：汇总的保留期比明细
 * 长，重算会把明细已过期的时段清成零；而且汇总里的时区维度明细里没有存。所以
 * 这里做的是**按删掉的量扣减**，而不是重建。
 */
@Injectable()
export class EventsPurgeService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly projectResolver: ProjectResolverService,
  ) {}

  async purge(projectKey: string, dto: PurgeEventsDto): Promise<PurgeResult> {
    if (dto.start_time > dto.end_time) {
      throw new BadRequestException("start_time must not be greater than end_time")
    }

    const eventName = dto.event_name === undefined ? undefined : normalizeEventName(dto.event_name)
    if (eventName === null) {
      throw new BadRequestException("event_name 不是合法的事件名")
    }

    // 只给时间段就是「删掉这段时间的一切」，那不是清理垃圾而是清库，不走这个入口。
    if (!dto.distinct_ids?.length && !dto.ip_prefix && !eventName) {
      throw new BadRequestException("至少提供 distinct_ids、ip_prefix、event_name 之一")
    }

    const key = await this.projectResolver.resolveCanonicalKeyOrThrow(projectKey)
    const where = this.condition(key, dto, eventName)

    const [summary] = await this.prisma.$queryRaw<Array<{ matched: bigint; ids: bigint }>>`
      SELECT COUNT(*) AS matched, COUNT(DISTINCT "distinctId") AS ids
      FROM "EventRecord"
      WHERE ${where}
    `
    const matched = Number(summary?.matched ?? 0)
    const distinctIds = Number(summary?.ids ?? 0)

    if (dto.dry_run || matched === 0) {
      return { dry_run: dto.dry_run, matched, distinct_ids: distinctIds, deleted: 0 }
    }

    const deleted = await this.prisma.$transaction(
      async (tx) => {
        // 删除与取数放在同一条语句里：先查后删的话，两步之间新落库的行会被删掉
        // 却没有计入扣减。
        const groups = await tx.$queryRaw<DeletedGroup[]>`
          WITH removed AS (
            DELETE FROM "EventRecord"
            WHERE ${where}
            RETURNING "eventName", "occurredAt", "platform", "countryCode", "distinctId"
          )
          SELECT
            "eventName" AS event_name,
            (("occurredAt" / ${HOUR_SECONDS}) * ${HOUR_SECONDS})::int AS hour,
            COALESCE("platform"::text, ${Platform.OTHERS}) AS platform,
            COALESCE("countryCode", ${UNKNOWN_REGION}) AS region,
            "distinctId" AS distinct_id,
            COUNT(*) AS count
          FROM removed
          GROUP BY 1, 2, 3, 4, 5
        `

        await this.shrinkRollups(tx, key, groups)
        await this.releaseActiveUsers(tx, key, groups)

        return groups.reduce((sum, group) => sum + Number(group.count), 0)
      },
      { timeout: PURGE_TIMEOUT_MS },
    )

    return { dry_run: false, matched, distinct_ids: distinctIds, deleted }
  }

  /** 命中条件。所有取值都以参数进入，没有任何用户输入拼进 SQL 文本。 */
  private condition(
    projectKey: string,
    dto: PurgeEventsDto,
    eventName: string | undefined,
  ): Prisma.Sql {
    const parts: Prisma.Sql[] = [
      Prisma.sql`"projectKey" = ${projectKey}`,
      Prisma.sql`"receivedAt" >= ${dto.start_time}`,
      Prisma.sql`"receivedAt" <= ${dto.end_time}`,
    ]
    if (dto.distinct_ids?.length) {
      parts.push(Prisma.sql`"distinctId" = ANY(${dto.distinct_ids}::text[])`)
    }
    if (dto.ip_prefix) {
      // DTO 已把字符集收到地址字符，里面不会有 LIKE 的通配符。
      parts.push(Prisma.sql`"ip" LIKE ${`${dto.ip_prefix}%`}`)
    }
    if (eventName) {
      parts.push(Prisma.sql`"eventName" = ${eventName}`)
    }
    return Prisma.join(parts, " AND ")
  }

  /**
   * 从小时汇总里扣掉删去的量。
   *
   * 同一个 (事件, 小时, 平台, 地区) 在汇总里可能按时区拆成几行，而明细没存时区，
   * 分不清该扣哪一行——从计数最大的行扣起，各行不扣成负数。总量是准的，只有
   * 热力图的时区归属可能偏一点。
   */
  private async shrinkRollups(
    tx: Prisma.TransactionClient,
    projectKey: string,
    groups: DeletedGroup[],
  ): Promise<void> {
    const totals = new Map<string, { group: DeletedGroup; count: number }>()
    for (const group of groups) {
      const key = `${group.event_name}\n${group.hour}\n${group.platform}\n${group.region}`
      const existing = totals.get(key)
      if (existing) {
        existing.count += Number(group.count)
      } else {
        totals.set(key, { group, count: Number(group.count) })
      }
    }

    let minHour = Number.POSITIVE_INFINITY
    let maxHour = Number.NEGATIVE_INFINITY

    for (const { group, count } of totals.values()) {
      minHour = Math.min(minHour, group.hour)
      maxHour = Math.max(maxHour, group.hour)

      await tx.$executeRaw`
        WITH ranked AS (
          SELECT
            "id",
            COALESCE(
              SUM("count") OVER (
                ORDER BY "count" DESC, "id"
                ROWS BETWEEN UNBOUNDED PRECEDING AND 1 PRECEDING
              ),
              0
            ) AS before
          FROM "EventStat"
          WHERE "projectKey" = ${projectKey}
            AND "eventName" = ${group.event_name}
            AND "hourBucket" = ${group.hour}
            AND "platform" = ${group.platform}::"Platform"
            AND "region" = ${group.region}
        )
        UPDATE "EventStat" AS stat
        SET
          "count" = stat."count" - LEAST(stat."count", ${count} - ranked.before)::int,
          "updatedAt" = CAST(EXTRACT(EPOCH FROM now()) AS INTEGER)
        FROM ranked
        WHERE stat."id" = ranked."id"
          AND ranked.before < ${count}
      `
    }

    if (Number.isFinite(minHour)) {
      await tx.$executeRaw`
        DELETE FROM "EventStat"
        WHERE "projectKey" = ${projectKey}
          AND "hourBucket" >= ${minHour}
          AND "hourBucket" <= ${maxHour}
          AND "count" <= 0
      `
    }
  }

  /**
   * 回收日活去重行：某个标识在某一天的明细被删光了，那天就不该再算它活跃。
   * 当天还剩别的明细的保留。
   */
  private async releaseActiveUsers(
    tx: Prisma.TransactionClient,
    projectKey: string,
    groups: DeletedGroup[],
  ): Promise<void> {
    const pairs = new Map<string, { id: string; day: number }>()
    for (const group of groups) {
      const day = Math.floor(group.hour / DAY_SECONDS) * DAY_SECONDS
      pairs.set(`${group.distinct_id}\n${day}`, { id: group.distinct_id, day })
    }

    const all = [...pairs.values()]
    for (let offset = 0; offset < all.length; offset += ACTIVE_USER_CHUNK) {
      const chunk = all.slice(offset, offset + ACTIVE_USER_CHUNK)
      const ids = chunk.map((pair) => pair.id)
      const days = chunk.map((pair) => pair.day)

      await tx.$executeRaw`
        DELETE FROM "EventActiveUser" AS active
        USING unnest(${ids}::text[], ${days}::int[]) AS pair(id, day)
        WHERE active."projectKey" = ${projectKey}
          AND active."distinctId" = pair.id
          AND active."dayBucket" = pair.day
          AND NOT EXISTS (
            SELECT 1
            FROM "EventRecord" AS record
            WHERE record."projectKey" = ${projectKey}
              AND record."distinctId" = pair.id
              AND record."occurredAt" >= pair.day
              AND record."occurredAt" < pair.day + ${DAY_SECONDS}
          )
      `
    }
  }
}
