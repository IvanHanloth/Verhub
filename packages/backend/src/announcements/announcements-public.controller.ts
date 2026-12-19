import { Controller, Get, Param, Query } from "@nestjs/common"
import { PublicEndpoint } from "@prisma/client"

import { PublicCacheService } from "../database/public-cache.service"
import { TrackEndpoint } from "../stats/track-endpoint.decorator"

import { QueryAnnouncementsDto } from "./dto/query-announcements.dto"
import { AnnouncementsService } from "./announcements.service"

@Controller("public/:projectKey/announcements")
export class AnnouncementsPublicController {
  constructor(
    private readonly announcementsService: AnnouncementsService,
    private readonly cache: PublicCacheService,
  ) {}

  @Get()
  @TrackEndpoint(PublicEndpoint.ANNOUNCEMENT_LIST)
  async findAllByProjectKey(
    @Param("projectKey") projectKey: string,
    @Query() query: QueryAnnouncementsDto,
  ) {
    const load = () => this.announcementsService.findAllByProjectKey(projectKey, query)
    // 关键字组合无穷，缓存只会挤掉有用的条目。
    return query.search ? load() : this.cache.remember(["announcements", projectKey, query], load)
  }

  @Get("latest")
  @TrackEndpoint(PublicEndpoint.ANNOUNCEMENT_LATEST)
  async findLatestByProjectKey(
    @Param("projectKey") projectKey: string,
    @Query() query: QueryAnnouncementsDto,
  ) {
    const { platform, version, locale } = query
    return this.cache.remember(["announcement-latest", projectKey, platform, version, locale], () =>
      this.announcementsService.findLatestByProjectKey(projectKey, query),
    )
  }
}
