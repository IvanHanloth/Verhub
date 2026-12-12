import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from "@nestjs/common"
import { Prisma } from "@prisma/client"

import { PrismaService } from "../database/prisma.service"
import { ProjectResolverService } from "../database/project-resolver.service"
import { nowSeconds } from "../common/utils"
import { searchContains } from "../common/query-filters"
import { toHourBucket, type StatsRange } from "../stats/bucket-utils"
import type {
  CreateEventDefinitionDto,
  QueryEventDefinitionsDto,
  UpdateEventDefinitionDto,
} from "./dto/query-events.dto"
import { normalizeEventName } from "./event-name"

export type EventDefinitionItem = {
  event_definition_id: string
  project_key: string
  name: string
  display_name: string | null
  description: string | null
  archived: boolean
  first_seen_time: number
  last_seen_time: number
  /** 查询区间内的上报量，供选择器把常用事件排在前面。 */
  range_count: number
}

/**
 * 事件定义的读写。
 *
 * 定义通常由采集端自动发现（见 EventsIngestService.registerDefinitions），管理端
 * 只是补充显示名与描述、把停用的事件归档。create 是给白名单模式准备的：那时
 * 未登记的事件名会被拒收，需要先手工登记。删除只删定义本身，
 * 明细与汇总保留——否则一次误删就抹掉了历史数据，而且下一次上报又会把定义建回来。
 */
@Injectable()
export class EventsDefinitionsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly projectResolver: ProjectResolverService,
  ) {}

  async findAll(
    projectKey: string,
    query: QueryEventDefinitionsDto,
    range: StatsRange,
  ): Promise<{ total: number; data: EventDefinitionItem[] }> {
    const key = await this.projectResolver.resolveCanonicalKeyOrThrow(projectKey)

    const where: Prisma.EventDefinitionWhereInput = {
      projectKey: key,
      ...(query.include_archived ? {} : { archived: false }),
      ...(query.search
        ? {
            OR: [
              { name: searchContains(query.search) },
              { displayName: searchContains(query.search) },
              { description: searchContains(query.search) },
            ],
          }
        : {}),
    }

    const [total, rows] = await this.prisma.$transaction([
      this.prisma.eventDefinition.count({ where }),
      this.prisma.eventDefinition.findMany({
        where,
        take: query.limit,
        skip: query.offset,
        orderBy: { lastSeenAt: "desc" },
      }),
    ])

    const counts = await this.rangeCounts(
      key,
      range,
      rows.map((row) => row.name),
    )

    return {
      total,
      data: rows.map((row) => ({
        event_definition_id: row.id,
        project_key: key,
        name: row.name,
        display_name: row.displayName,
        description: row.description,
        archived: row.archived,
        first_seen_time: row.firstSeenAt,
        last_seen_time: row.lastSeenAt,
        range_count: counts.get(row.name) ?? 0,
      })),
    }
  }

  /** 手工登记一个事件名；已存在时报 409，不覆盖既有的显示名与描述。 */
  async create(projectKey: string, dto: CreateEventDefinitionDto): Promise<EventDefinitionItem> {
    const key = await this.projectResolver.resolveCanonicalKeyOrThrow(projectKey)
    const name = normalizeEventName(dto.name)
    if (!name) {
      throw new BadRequestException("name 不是合法的事件名")
    }

    try {
      const created = await this.prisma.eventDefinition.create({
        data: {
          projectKey: key,
          name,
          displayName: dto.display_name,
          description: dto.description,
        },
      })

      return {
        event_definition_id: created.id,
        project_key: created.projectKey,
        name: created.name,
        display_name: created.displayName,
        description: created.description,
        archived: created.archived,
        first_seen_time: created.firstSeenAt,
        last_seen_time: created.lastSeenAt,
        range_count: 0,
      }
    } catch (error: unknown) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
        throw new ConflictException("Event definition already exists")
      }
      throw error
    }
  }

  /** 定义必须属于路径里的项目：否则拿着别的项目的 ID 就能跨项目改动。 */
  async update(
    projectKey: string,
    definitionId: string,
    dto: UpdateEventDefinitionDto,
  ): Promise<EventDefinitionItem> {
    const key = await this.projectResolver.resolveCanonicalKeyOrThrow(projectKey)
    const existing = await this.prisma.eventDefinition.findUnique({ where: { id: definitionId } })
    if (!existing || existing.projectKey !== key) {
      throw new NotFoundException("Event definition not found")
    }

    const updated = await this.prisma.eventDefinition.update({
      where: { id: definitionId },
      data: {
        displayName: dto.display_name,
        description: dto.description,
        archived: dto.archived,
        updatedAt: nowSeconds(),
      },
    })

    return {
      event_definition_id: updated.id,
      project_key: updated.projectKey,
      name: updated.name,
      display_name: updated.displayName,
      description: updated.description,
      archived: updated.archived,
      first_seen_time: updated.firstSeenAt,
      last_seen_time: updated.lastSeenAt,
      range_count: 0,
    }
  }

  async remove(projectKey: string, definitionId: string): Promise<void> {
    const key = await this.projectResolver.resolveCanonicalKeyOrThrow(projectKey)
    const existing = await this.prisma.eventDefinition.findUnique({
      where: { id: definitionId },
      select: { id: true, projectKey: true },
    })
    if (!existing || existing.projectKey !== key) {
      throw new NotFoundException("Event definition not found")
    }
    await this.prisma.eventDefinition.delete({ where: { id: definitionId } })
  }

  /** 一次把当页所有事件的区间计数查出来，避免每行一次查询。 */
  private async rangeCounts(
    projectKey: string,
    range: StatsRange,
    names: string[],
  ): Promise<Map<string, number>> {
    if (!names.length) {
      return new Map()
    }

    const rows = await this.prisma.eventStat.groupBy({
      by: ["eventName"],
      _sum: { count: true },
      where: {
        projectKey,
        eventName: { in: names },
        hourBucket: { gte: toHourBucket(range.startTime), lte: range.endTime },
      },
    })

    return new Map(rows.map((row) => [row.eventName, row._sum.count ?? 0]))
  }
}
