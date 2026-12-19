import { Controller, Get, Param, Query } from "@nestjs/common"
import { PublicEndpoint } from "@prisma/client"

import { PublicCacheService } from "../database/public-cache.service"
import { TrackEndpoint } from "../stats/track-endpoint.decorator"

import { QueryPublicProjectDto } from "./dto/query-public-project.dto"
import { ProjectsService } from "./projects.service"

@Controller("public")
export class ProjectsPublicController {
  constructor(
    private readonly projectsService: ProjectsService,
    private readonly cache: PublicCacheService,
  ) {}

  @Get(":projectKey")
  @TrackEndpoint(PublicEndpoint.PROJECT_DETAIL)
  async findOneByProjectKey(
    @Param("projectKey") projectKey: string,
    @Query() query: QueryPublicProjectDto,
  ) {
    return this.cache.remember(["project", projectKey, query.locale], () =>
      this.projectsService.findOneByProjectKey(projectKey, query.locale),
    )
  }
}
