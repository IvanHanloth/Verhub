import { Type } from "class-transformer"
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsIn,
  IsInt,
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

import { QueryRequestStatsDto } from "../../stats/dto/query-request-stats.dto"
import { EventFilterDto, MAX_PROPERTY_KEY_LENGTH } from "../dto/event-filter.dto"
import { MAX_EVENT_NAME_LENGTH } from "../event-name"
import { MAX_APP_VERSION_LENGTH } from "../app-version"
import { MAX_FORMULA_LENGTH } from "./formula"
import { EVENT_MEASURES, isNumericMeasure, type EventMeasure } from "./measure"

/**
 * 指标 DSL：查询构建器产出的结构，也是看板卡片存下来的东西。
 *
 * 只存定义不存结果——结果随时间范围变化，缓存下来只会给出过期数字。
 *
 * 校验分两层：这里用 class-validator 挡住结构与取值范围，compile.ts 负责把
 * 属性条件编译成参数化 SQL，formula.ts 负责在不求助 eval 的前提下算公式。
 */

/** 别名取单个大写字母，公式里靠它引用；上限 6 个，够写任何看得懂的指标。 */
export const MAX_DSL_EVENTS = 6

export class DslEventDto {
  @IsString()
  @MinLength(1)
  @MaxLength(MAX_EVENT_NAME_LENGTH)
  name!: string

  @IsString()
  @Matches(/^[A-Z]$/, { message: "alias 必须是单个大写字母" })
  alias!: string

  @IsOptional()
  @IsIn(EVENT_MEASURES)
  measure: EventMeasure = "count"

  /** 数值聚合（sum / avg / p95 等）的对象，此时必填；其余度量忽略。 */
  @ValidateIf((event: DslEventDto) => isNumericMeasure(event.measure))
  @IsString({ message: "数值聚合必须提供 property" })
  @MinLength(1, { message: "数值聚合必须提供 property" })
  @MaxLength(MAX_PROPERTY_KEY_LENGTH)
  property?: string

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(10)
  @ValidateNested({ each: true })
  @Type(() => EventFilterDto)
  filters?: EventFilterDto[]
}

export const DSL_GROUP_KINDS = ["property", "platform", "region", "event", "app_version"] as const
export type DslGroupKind = (typeof DSL_GROUP_KINDS)[number]

export class DslGroupByDto {
  @IsIn(DSL_GROUP_KINDS)
  kind!: DslGroupKind

  /** kind = property 时必填，其余忽略。 */
  @IsOptional()
  @IsString()
  @MaxLength(MAX_PROPERTY_KEY_LENGTH)
  key?: string
}

export const DSL_QUERY_TYPES = ["timeseries", "breakdown", "value"] as const
export type DslQueryType = (typeof DSL_QUERY_TYPES)[number]

/**
 * 查询构建器只覆盖这三种类型。
 *
 * 漏斗 / 留存 / 路径各有自己的参数形状与专用端点，硬塞进同一个 DSL 会让每个
 * 字段都变成「只在某一种 type 下有意义」，前端也没法给出像样的表单。
 */
export class EventQueryDto extends QueryRequestStatsDto {
  @IsIn(DSL_QUERY_TYPES)
  type!: DslQueryType

  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(MAX_DSL_EVENTS)
  @ValidateNested({ each: true })
  @Type(() => DslEventDto)
  events!: DslEventDto[]

  /** 作用于全部事件的公共条件，与各事件自己的 filters 取交集。 */
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(10)
  @ValidateNested({ each: true })
  @Type(() => EventFilterDto)
  filters?: EventFilterDto[]

  /**
   * 跨事件运算，例如 "A / B * 100"。给了公式就只返回一条合成序列，
   * 各事件的原始序列不再单独返回——两者同时出现只会让图例难以解释。
   */
  @IsOptional()
  @IsString()
  @MaxLength(MAX_FORMULA_LENGTH)
  formula?: string

  /**
   * 分组维度。breakdown 必填；timeseries 给了就把第一个事件拆成多条序列，
   * 例如按 app_version 看各版本的走势。
   */
  @IsOptional()
  @ValidateNested()
  @Type(() => DslGroupByDto)
  group_by?: DslGroupByDto

  /** 只看某个应用版本上报的事件。 */
  @IsOptional()
  @IsString()
  @MinLength(1)
  @MaxLength(MAX_APP_VERSION_LENGTH)
  app_version?: string

  /**
   * 以这个属性里的日期（YYYY-MM-DD）为准，而不是上报时间；只支持按天。
   * 没有该属性的事件不计入，见 scope.ts。
   */
  @IsOptional()
  @IsString()
  @MinLength(1)
  @MaxLength(MAX_PROPERTY_KEY_LENGTH)
  date_property?: string

  @IsOptional()
  @IsIn(["hour", "day"])
  granularity: "hour" | "day" = "day"

  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(50)
  limit: number = 20
}
