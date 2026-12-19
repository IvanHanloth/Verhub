import { Body, Controller, Get, Param, Post, Query, UseGuards } from "@nestjs/common"
import { PublicEndpoint } from "@prisma/client"

import { ClientIpThrottlerGuard } from "../common/client-ip-throttler.guard"
import { PublicCacheService } from "../database/public-cache.service"
import { TrackEndpoint } from "../stats/track-endpoint.decorator"
import { CheckVersionUpdateDto } from "./dto/check-version-update.dto"
import { QueryVersionLocaleDto, QueryVersionsDto } from "./dto/query-versions.dto"
import { VersionUpdateCheckService } from "./version-update-check.service"
import { VersionsService } from "./versions.service"

@Controller("public/:projectKey/versions")
export class VersionsPublicController {
  constructor(
    private readonly versionsService: VersionsService,
    private readonly versionUpdateCheckService: VersionUpdateCheckService,
    private readonly cache: PublicCacheService,
  ) {}

  @Get()
  @TrackEndpoint(PublicEndpoint.VERSION_LIST)
  async findAllByProjectKey(
    @Param("projectKey") projectKey: string,
    @Query() query: QueryVersionsDto,
  ) {
    const load = () => this.versionsService.findAllByProjectKey(projectKey, query)
    // 关键字组合无穷，缓存只会挤掉有用的条目。
    return query.search ? load() : this.cache.remember(["versions", projectKey, query], load)
  }

  @Get("latest")
  @TrackEndpoint(PublicEndpoint.VERSION_LATEST)
  async findLatestByProjectKey(
    @Param("projectKey") projectKey: string,
    @Query() query: QueryVersionLocaleDto,
  ) {
    return this.cache.remember(["version-latest", projectKey, query.locale], () =>
      this.versionsService.findLatestByProjectKey(projectKey, query.locale),
    )
  }

  @Get("latest-preview")
  @TrackEndpoint(PublicEndpoint.VERSION_LATEST_PREVIEW)
  async findLatestPreviewByProjectKey(
    @Param("projectKey") projectKey: string,
    @Query() query: QueryVersionLocaleDto,
  ) {
    return this.cache.remember(["version-latest-preview", projectKey, query.locale], () =>
      this.versionsService.findLatestPreviewByProjectKey(projectKey, query.locale),
    )
  }

  @Get("by-version/:version")
  @TrackEndpoint(PublicEndpoint.VERSION_BY_VERSION)
  async findOneByVersion(
    @Param("projectKey") projectKey: string,
    @Param("version") version: string,
    @Query() query: QueryVersionLocaleDto,
  ) {
    const decoded = decodeURIComponent(version)
    return this.cache.remember(["version", projectKey, decoded, query.locale], () =>
      this.versionsService.findByVersionNumber(projectKey, decoded, query.locale),
    )
  }

  @Post("check-update")
  @UseGuards(ClientIpThrottlerGuard)
  @TrackEndpoint(PublicEndpoint.VERSION_CHECK_UPDATE)
  async checkUpdate(@Param("projectKey") projectKey: string, @Body() dto: CheckVersionUpdateDto) {
    return this.cache.remember(
      [
        "check-update",
        projectKey,
        dto.current_version,
        dto.current_comparable_version,
        dto.include_preview,
        dto.locale,
      ],
      () => this.versionUpdateCheckService.checkUpdateByProjectKey(projectKey, dto),
    )
  }
}
