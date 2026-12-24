import { Transform } from "class-transformer"
import { IsIn, IsInt, IsOptional, IsString, Max, MaxLength, Min, MinLength } from "class-validator"

import { NormalizePlatform, PLATFORM_VALUES, type PlatformValue } from "../../common/platform"
import { MAX_SEARCH_LENGTH, NormalizeSearch } from "../../common/query-filters"
import { MAX_APP_VERSION_LENGTH } from "../../events/app-version"
import { SURVEY_STATUS_VALUES, type SurveyStatusValue } from "../survey-status"
import { MAX_INT } from "./create-survey.dto"

/** 查询串转数字，没传或空串保持 undefined。 */
function OptionalNumber() {
  return Transform(({ value }: { value: unknown }) =>
    value === undefined || value === null || value === "" ? undefined : Number(value),
  )
}

/** 调查列表的筛选与分页。 */
export class QuerySurveysDto {
  @IsOptional()
  @Transform(({ value }) => Number(value ?? 20))
  @IsInt()
  @Min(1)
  @Max(100)
  limit = 20

  @IsOptional()
  @Transform(({ value }) => Number(value ?? 0))
  @IsInt()
  @Min(0)
  @Max(MAX_INT)
  offset = 0

  @IsOptional()
  @IsIn(SURVEY_STATUS_VALUES)
  status?: SurveyStatusValue

  /** 关键字，匹配标题与 key。 */
  @IsOptional()
  @NormalizeSearch()
  @IsString()
  @MaxLength(MAX_SEARCH_LENGTH)
  search?: string
}

/** 结果统计与答卷明细共用的筛选，时间按提交时间。 */
export class SurveyResponseFilterDto {
  @IsOptional()
  @NormalizePlatform()
  @IsIn(PLATFORM_VALUES)
  platform?: PlatformValue

  @IsOptional()
  @IsString()
  @MinLength(1)
  @MaxLength(MAX_APP_VERSION_LENGTH)
  app_version?: string

  /** 国家码，大小写不敏感。 */
  @IsOptional()
  @Transform(({ value }: { value: unknown }) =>
    typeof value === "string" ? value.trim().toUpperCase() : value,
  )
  @IsString()
  @MinLength(1)
  @MaxLength(16)
  country_code?: string

  @IsOptional()
  @OptionalNumber()
  @IsInt()
  @Min(0)
  @Max(MAX_INT)
  start_time?: number

  @IsOptional()
  @OptionalNumber()
  @IsInt()
  @Min(0)
  @Max(MAX_INT)
  end_time?: number
}

export class QuerySurveyResponsesDto extends SurveyResponseFilterDto {
  @IsOptional()
  @Transform(({ value }) => Number(value ?? 20))
  @IsInt()
  @Min(1)
  @Max(100)
  limit = 20

  @IsOptional()
  @Transform(({ value }) => Number(value ?? 0))
  @IsInt()
  @Min(0)
  @Max(MAX_INT)
  offset = 0
}
