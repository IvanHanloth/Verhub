import { Transform } from "class-transformer"
import { IsInt, IsOptional, IsString, Max, MaxLength, Min, MinLength } from "class-validator"

import { QueryRequestStatsDto } from "../../stats/dto/query-request-stats.dto"
import { MAX_APP_VERSION_LENGTH } from "../app-version"
import { MAX_EVENT_NAME_LENGTH } from "../event-name"
import { MAX_IDENTIFIER_LENGTH } from "./ingest-events.dto"

export const DEFAULT_EVENT_RECORDS_LIMIT = 100
export const MAX_EVENT_RECORDS_LIMIT = 1000

/** 事件明细的筛选与游标分页。区间按事件发生时间，参数复用自 QueryRequestStatsDto。 */
export class QueryEventRecordsDto extends QueryRequestStatsDto {
  @IsOptional()
  @Transform(({ value }: { value: unknown }) =>
    value === undefined || value === null || value === "" ? undefined : Number(value),
  )
  @IsInt()
  @Min(1)
  @Max(MAX_EVENT_RECORDS_LIMIT)
  limit: number = DEFAULT_EVENT_RECORDS_LIMIT

  /** 上一页返回的 next_cursor，原样带回。 */
  @IsOptional()
  @IsString()
  @MaxLength(64)
  cursor?: string

  @IsOptional()
  @IsString()
  @MinLength(1)
  @MaxLength(MAX_EVENT_NAME_LENGTH)
  event_name?: string

  @IsOptional()
  @IsString()
  @MinLength(1)
  @MaxLength(MAX_IDENTIFIER_LENGTH)
  distinct_id?: string

  @IsOptional()
  @IsString()
  @MinLength(1)
  @MaxLength(MAX_IDENTIFIER_LENGTH)
  session_id?: string

  @IsOptional()
  @IsString()
  @MinLength(1)
  @MaxLength(MAX_APP_VERSION_LENGTH)
  app_version?: string
}
