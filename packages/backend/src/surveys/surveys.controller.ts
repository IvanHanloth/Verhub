import { Body, Controller, Delete, Get, Param, Patch, Post, Query, UseGuards } from "@nestjs/common"

import { AdminOrApiKeyGuard } from "../auth/guards/admin-or-api-key.guard"
import { RequireApiScope } from "../auth/guards/api-scope.decorator"
import { CreateSurveyDto } from "./dto/create-survey.dto"
import {
  QuerySurveyResponsesDto,
  QuerySurveysDto,
  SurveyResponseFilterDto,
} from "./dto/query-surveys.dto"
import { UpdateSurveyDto } from "./dto/update-survey.dto"
import { SurveysResultsService } from "./surveys-results.service"
import { SurveysService } from "./surveys.service"

/** 快速调查的管理端接口。 */
@Controller("admin/projects/:projectKey/surveys")
@UseGuards(AdminOrApiKeyGuard)
export class SurveysController {
  constructor(
    private readonly surveysService: SurveysService,
    private readonly resultsService: SurveysResultsService,
  ) {}

  @Get()
  @RequireApiScope("surveys:read")
  async findAll(@Param("projectKey") projectKey: string, @Query() query: QuerySurveysDto) {
    return this.surveysService.findAll(projectKey, query)
  }

  @Get(":id")
  @RequireApiScope("surveys:read")
  async findOne(@Param("projectKey") projectKey: string, @Param("id") id: string) {
    return this.surveysService.findOne(projectKey, id)
  }

  @Post()
  @RequireApiScope("surveys:write")
  async create(@Param("projectKey") projectKey: string, @Body() dto: CreateSurveyDto) {
    return this.surveysService.create(projectKey, dto)
  }

  @Patch(":id")
  @RequireApiScope("surveys:write")
  async update(
    @Param("projectKey") projectKey: string,
    @Param("id") id: string,
    @Body() dto: UpdateSurveyDto,
  ) {
    return this.surveysService.update(projectKey, id, dto)
  }

  @Delete(":id")
  @RequireApiScope("surveys:write")
  async remove(@Param("projectKey") projectKey: string, @Param("id") id: string) {
    await this.surveysService.remove(projectKey, id)
    return { success: true }
  }

  /** 复制成新草稿，不含答卷。 */
  @Post(":id/duplicate")
  @RequireApiScope("surveys:write")
  async duplicate(@Param("projectKey") projectKey: string, @Param("id") id: string) {
    return this.surveysService.duplicate(projectKey, id)
  }

  @Get(":id/results")
  @RequireApiScope("surveys:read")
  async getResults(
    @Param("projectKey") projectKey: string,
    @Param("id") id: string,
    @Query() filter: SurveyResponseFilterDto,
  ) {
    return this.resultsService.getResults(projectKey, id, filter)
  }

  @Get(":id/responses")
  @RequireApiScope("surveys:read")
  async findResponses(
    @Param("projectKey") projectKey: string,
    @Param("id") id: string,
    @Query() query: QuerySurveyResponsesDto,
  ) {
    return this.resultsService.findResponses(projectKey, id, query)
  }
}
