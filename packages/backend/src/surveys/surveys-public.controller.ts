import {
  Body,
  Controller,
  Get,
  Header,
  HttpCode,
  HttpStatus,
  Param,
  Post,
  Query,
  Req,
  UseGuards,
} from "@nestjs/common"
import { PublicEndpoint } from "@prisma/client"

import { ClientIpThrottlerGuard } from "../common/client-ip-throttler.guard"
import { hasDoNotTrackHeader } from "../events/event-config"
import type { SubmissionRequest } from "../geo/client-origin.service"
import { TrackEndpoint } from "../stats/track-endpoint.decorator"
import { QueryPublicSurveysDto, SubmitSurveyResponseDto } from "./dto/public-survey.dto"
import { SurveysPublicService } from "./surveys-public.service"

/** 客户端拉取调查与提交答卷。 */
@Controller("public/:projectKey/surveys")
@UseGuards(ClientIpThrottlerGuard)
export class SurveysPublicController {
  constructor(private readonly surveysService: SurveysPublicService) {}

  /** 该使用者可以看到的调查。结果因人而异，禁止中间层缓存。 */
  @Get()
  @Header("Cache-Control", "no-store")
  @TrackEndpoint(PublicEndpoint.SURVEY_LIST)
  async list(
    @Param("projectKey") projectKey: string,
    @Query() query: QueryPublicSurveysDto,
    @Req() request: SubmissionRequest,
  ) {
    return this.surveysService.list(
      projectKey,
      query,
      request,
      hasDoNotTrackHeader(request.headers),
    )
  }

  /** 提交答卷；没有收下时 accepted 为 false，客户端不必重试。 */
  @Post(":surveyId/responses")
  @HttpCode(HttpStatus.OK)
  @TrackEndpoint(PublicEndpoint.SURVEY_SUBMIT)
  async submit(
    @Param("projectKey") projectKey: string,
    @Param("surveyId") surveyId: string,
    @Body() dto: SubmitSurveyResponseDto,
    @Req() request: SubmissionRequest,
  ) {
    return this.surveysService.submit(
      projectKey,
      surveyId,
      dto,
      request,
      hasDoNotTrackHeader(request.headers),
    )
  }
}
