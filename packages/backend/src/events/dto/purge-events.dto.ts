import {
  ArrayMaxSize,
  IsArray,
  IsBoolean,
  IsInt,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
  Min,
  MinLength,
} from "class-validator"

import { MAX_EVENT_NAME_LENGTH } from "../event-name"
import { MAX_IDENTIFIER_LENGTH } from "./ingest-events.dto"

/** 一次清除能点名的标识个数上限。更多的应该用时间段加来源地址来圈。 */
export const MAX_PURGE_DISTINCT_IDS = 500

/**
 * 按条件批量清除事件明细。
 *
 * 用途是收拾被刷进来的垃圾数据：上报端点是公开的，限额只能压低量级，挡不住
 * 的那部分要有办法事后圈出来删掉。
 */
export class PurgeEventsDto {
  /**
   * 时间段，按**服务端接收时间**而不是事件声明的发生时间：伪造的上报可以把
   * occurred_at 往前写七天，接收时间才是它真正到达的时刻。两端都必填，不给
   * 「从古至今」这种默认值。
   */
  @IsInt()
  @Min(0)
  start_time!: number

  @IsInt()
  @Min(0)
  end_time!: number

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(MAX_PURGE_DISTINCT_IDS)
  @IsString({ each: true })
  @MinLength(1, { each: true })
  @MaxLength(MAX_IDENTIFIER_LENGTH, { each: true })
  distinct_ids?: string[]

  /**
   * 来源地址前缀，与落库的地址做前缀匹配。明细里的地址默认是截断过的
   * （IPv4 末段清零），所以通常给到网段，例如 "203.0.113."。
   */
  @IsOptional()
  @IsString()
  @MinLength(1)
  @MaxLength(64)
  @Matches(/^[0-9a-fA-F:.]+$/, { message: "ip_prefix 只能包含地址字符" })
  ip_prefix?: string

  @IsOptional()
  @IsString()
  @MinLength(1)
  @MaxLength(MAX_EVENT_NAME_LENGTH)
  event_name?: string

  /** 默认只预览命中的数量，不删。真正执行要显式传 false。 */
  @IsOptional()
  @IsBoolean()
  dry_run: boolean = true
}
