import { IsObject, IsOptional, IsString, MaxLength } from "class-validator"

import { NormalizeLocale } from "../../common/locale"
import { MaxJsonBytes, PUBLIC_JSON_FIELD_MAX_BYTES } from "../../common/max-json-bytes.validator"
import { MAX_APP_VERSION_LENGTH } from "../../events/app-version"
import { EventSubjectDto } from "../../events/dto/ingest-events.dto"

/** 客户端拉取可用调查的入参。某项没报时，对该项有定向要求的调查不会返回。 */
export class QueryPublicSurveysDto extends EventSubjectDto {
  /** 客户端当前版本号，解析方式同公告的 version。 */
  @IsOptional()
  @IsString()
  @MaxLength(64)
  version?: string

  @IsOptional()
  @NormalizeLocale()
  @IsString()
  locale?: string

  /** 平台也可以走请求头，优先级见 ClientOriginService。 */
  @IsOptional()
  @IsString()
  platform?: string
}

/** 一份答卷。 */
export class SubmitSurveyResponseDto extends EventSubjectDto {
  /** 以题目 key 为键的答案，逐题校验见 normalizeAnswers。 */
  @IsObject()
  @MaxJsonBytes(PUBLIC_JSON_FIELD_MAX_BYTES)
  answers!: Record<string, unknown>

  @IsOptional()
  @NormalizeLocale()
  @IsString()
  locale?: string

  /** 省略时从 SDK 的 User-Agent 里取，见 events/app-version.ts。 */
  @IsOptional()
  @IsString()
  @MaxLength(MAX_APP_VERSION_LENGTH)
  app_version?: string

  /** 平台与系统版本也可以走请求头，优先级见 ClientOriginService。 */
  @IsOptional()
  @IsString()
  platform?: string

  @IsOptional()
  @IsString()
  platform_version?: string
}
