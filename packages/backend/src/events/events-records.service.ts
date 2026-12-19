import { BadRequestException, Injectable } from "@nestjs/common"
import { Prisma } from "@prisma/client"

import { PrismaService } from "../database/prisma.service"
import { ProjectResolverService } from "../database/project-resolver.service"
import type { StatsRange } from "../stats/bucket-utils"
import type { QueryEventRecordsDto } from "./dto/query-event-records.dto"
import { normalizeEventName } from "./event-name"

export type EventRecordItem = {
  event_name: string
  event_id: string
  distinct_id: string
  session_id: string | null
  occurred_at: number
  received_at: number
  properties: Prisma.JsonValue | null
  ip: string | null
  user_agent: string | null
  country_code: string | null
  country_name: string | null
  region_name: string | null
  city: string | null
  platform: string | null
  platform_version: string | null
  app_version: string | null
}

type Cursor = { occurredAt: number; id: string }

/**
 * 事件明细的逐条读取，供导出到外部工具做自定义分析。
 *
 * 用游标而不是 offset：导出要翻完整个区间，offset 越往后越慢，而且翻页期间有新事件
 * 插入时会重复或漏行。
 */
@Injectable()
export class EventsRecordsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly projectResolver: ProjectResolverService,
  ) {}

  async findPage(
    projectKey: string,
    range: StatsRange,
    query: QueryEventRecordsDto,
  ): Promise<{ data: EventRecordItem[]; next_cursor: string | null }> {
    const cursor = query.cursor === undefined ? null : parseCursor(query.cursor)
    const eventName = query.event_name === undefined ? undefined : toEventName(query.event_name)
    const key = await this.projectResolver.resolveCanonicalKeyOrThrow(projectKey)

    const rows = await this.prisma.eventRecord.findMany({
      where: {
        projectKey: key,
        eventName,
        distinctId: query.distinct_id,
        sessionId: query.session_id,
        appVersion: query.app_version,
        occurredAt: {
          gte: Math.max(range.startTime, cursor?.occurredAt ?? range.startTime),
          lte: range.endTime,
        },
        ...(cursor && {
          OR: [
            { occurredAt: { gt: cursor.occurredAt } },
            { occurredAt: cursor.occurredAt, id: { gt: cursor.id } },
          ],
        }),
      },
      orderBy: [{ occurredAt: "asc" }, { id: "asc" }],
      // 多取一条判断后面还有没有，省掉一次 count。
      take: query.limit + 1,
    })

    const page = rows.slice(0, query.limit)
    const last = page.at(-1)

    return {
      data: page.map((row) => ({
        event_name: row.eventName,
        event_id: row.eventId,
        distinct_id: row.distinctId,
        session_id: row.sessionId,
        occurred_at: row.occurredAt,
        received_at: row.receivedAt,
        properties: row.properties,
        ip: row.ip,
        user_agent: row.userAgent,
        country_code: row.countryCode,
        country_name: row.countryName,
        region_name: row.regionName,
        city: row.city,
        platform: row.platform,
        platform_version: row.platformVersion,
        app_version: row.appVersion,
      })),
      next_cursor: rows.length > query.limit && last ? `${last.occurredAt}_${last.id}` : null,
    }
  }
}

function parseCursor(raw: string): Cursor {
  const match = /^(\d{1,10})_([0-9A-Za-z-]+)$/.exec(raw)
  const occurredAt = Number(match?.[1])
  // 上限是 occurredAt 列的 int4 范围，超出会在查询时报错。
  if (!match || occurredAt > 2_147_483_647) {
    throw new BadRequestException("cursor 无效，请使用上一页返回的 next_cursor")
  }
  return { occurredAt, id: match[2]! }
}

function toEventName(raw: string): string {
  const name = normalizeEventName(raw)
  if (!name) {
    throw new BadRequestException("event_name 不是合法的事件名")
  }
  return name
}
