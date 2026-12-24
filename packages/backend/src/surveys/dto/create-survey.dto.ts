import { Transform, Type } from "class-transformer"
import {
  ArrayMaxSize,
  IsArray,
  IsIn,
  IsInt,
  IsObject,
  IsOptional,
  IsString,
  Matches,
  Max,
  MaxLength,
  Min,
  MinLength,
  ValidateIf,
  ValidateNested,
} from "class-validator"

import { LOCALE_PATTERN, MAX_LOCALE_LENGTH, NormalizeLocale } from "../../common/locale"
import { NormalizePlatform, PLATFORM_VALUES, type PlatformValue } from "../../common/platform"
import { MAX_EVENT_NAME_LENGTH } from "../../events/event-name"
import { COMPARABLE_VERSION_PATTERN } from "../../versions/version-comparator"
import { SURVEY_STATUS_VALUES, type SurveyStatusValue } from "../survey-status"
import { SURVEY_TRIGGER_VALUES, type SurveyTriggerValue } from "../survey-trigger"

export const MAX_SURVEY_KEY_LENGTH = 64
export const MAX_SURVEY_TITLE_LENGTH = 128
export const MAX_SURVEY_DESCRIPTION_LENGTH = 1000
export const MAX_SURVEY_TRIGGER_COUNT = 100
export const MAX_SURVEY_DELAY_SECONDS = 600
/** int4 列的上限，时间与数量字段共用。 */
export const MAX_INT = 2_147_483_647

/** 可以不传、但传 null 会被拒绝的字段。 */
function OptionalNotNull() {
  return ValidateIf((_object, value) => value !== undefined)
}

/** 去首尾空白，非字符串原样交给校验器报错。 */
function Trim() {
  return Transform(({ value }: { value: unknown }) =>
    typeof value === "string" ? value.trim() : value,
  )
}

/** 取转换前的原始对象，保留名为 toString 这类会被转换丢弃的键。 */
function RawObject() {
  return Transform(({ obj, key }: { obj: Record<string, unknown>; key: string }) => obj[key])
}

/** 触发条件。与所选类型无关的字段会归一成默认值，见 toTriggerColumns。 */
export class SurveyTriggerDto {
  @IsIn(SURVEY_TRIGGER_VALUES)
  type!: SurveyTriggerValue

  /** 事件名，type=event 时必填。 */
  @IsOptional()
  @IsString()
  @MaxLength(MAX_EVENT_NAME_LENGTH)
  event?: string | null

  /** 第几次命中起弹出，默认 1。 */
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(MAX_SURVEY_TRIGGER_COUNT)
  count?: number | null

  /** 事件属性的等值条件，全部满足才算命中。 */
  @IsOptional()
  @IsObject()
  @RawObject()
  properties?: Record<string, unknown> | null

  /** 命中后等待多少秒再弹出，默认 0。 */
  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(MAX_SURVEY_DELAY_SECONDS)
  delay_seconds?: number | null
}

/** 某个语言下的覆盖文案，留空即沿用默认；至少要有一项文案。 */
export class SurveyTranslationDto {
  /** 必须是该项目已注册的语言（同义标签同样算命中）。 */
  @NormalizeLocale()
  @IsString()
  @MaxLength(MAX_LOCALE_LENGTH)
  @Matches(LOCALE_PATTERN, { message: "locale format is invalid" })
  locale!: string

  @IsOptional()
  @IsString()
  @MaxLength(MAX_SURVEY_TITLE_LENGTH)
  title?: string | null

  @IsOptional()
  @IsString()
  @MaxLength(MAX_SURVEY_DESCRIPTION_LENGTH)
  description?: string | null

  /** 以题目 key 为键的文案，逐项校验见 normalizeQuestionTranslations。 */
  @IsOptional()
  @IsObject()
  questions?: Record<string, unknown> | null
}

export class CreateSurveyDto {
  /** 供客户端主动取用的标识，项目内唯一，入库前转小写。 */
  @Transform(({ value }: { value: unknown }) =>
    typeof value === "string" ? value.trim().toLowerCase() : value,
  )
  @IsString()
  @Matches(/^[a-z0-9][a-z0-9_-]{0,63}$/, { message: "key format is invalid" })
  key!: string

  @Trim()
  @IsString()
  @MinLength(1)
  @MaxLength(MAX_SURVEY_TITLE_LENGTH)
  title!: string

  @IsOptional()
  @Trim()
  @IsString()
  @MaxLength(MAX_SURVEY_DESCRIPTION_LENGTH)
  description?: string | null

  /** 创建时只接受 draft 与 active，默认 draft。 */
  @OptionalNotNull()
  @IsIn(SURVEY_STATUS_VALUES)
  status?: SurveyStatusValue

  /** 1 到 3 道题，结构校验见 normalizeQuestions。 */
  @IsArray()
  questions!: unknown[]

  @OptionalNotNull()
  @IsObject()
  @ValidateNested()
  @Type(() => SurveyTriggerDto)
  trigger?: SurveyTriggerDto

  @OptionalNotNull()
  @IsArray()
  @ArrayMaxSize(8)
  @NormalizePlatform()
  @IsIn(PLATFORM_VALUES, { each: true })
  platforms?: PlatformValue[]

  /** 版本范围，闭区间，两端各自可空。 */
  @IsOptional()
  @IsString()
  @MaxLength(64)
  @Matches(COMPARABLE_VERSION_PATTERN, { message: "min_comparable_version format is invalid" })
  min_comparable_version?: string | null

  @IsOptional()
  @IsString()
  @MaxLength(64)
  @Matches(COMPARABLE_VERSION_PATTERN, { message: "max_comparable_version format is invalid" })
  max_comparable_version?: string | null

  /** 项目已注册的语言，空数组即不限。 */
  @OptionalNotNull()
  @IsArray()
  @ArrayMaxSize(32)
  @IsString({ each: true })
  @MaxLength(MAX_LOCALE_LENGTH, { each: true })
  locales?: string[]

  /** ISO 3166-1 alpha-2 国家码，大小写不敏感，空数组即不限。 */
  @OptionalNotNull()
  @Transform(({ value }: { value: unknown }) =>
    Array.isArray(value)
      ? value.map((item) => (typeof item === "string" ? item.trim().toUpperCase() : item))
      : value,
  )
  @IsArray()
  @ArrayMaxSize(250)
  @Matches(/^[A-Z]{2}$/, { each: true, message: "countries must be ISO 3166-1 alpha-2 codes" })
  countries?: string[]

  @OptionalNotNull()
  @IsInt()
  @Min(1)
  @Max(100)
  sample_percent?: number

  /** 收满后自动结束，null 即不限。 */
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(MAX_INT)
  max_responses?: number | null

  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(MAX_INT)
  starts_at?: number | null

  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(MAX_INT)
  ends_at?: number | null

  /** 传了就整体替换全部译文，空数组即清空；不传则不动。 */
  @OptionalNotNull()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => SurveyTranslationDto)
  @ArrayMaxSize(32)
  translations?: SurveyTranslationDto[]
}
