import { BadRequestException } from "@nestjs/common"
import { Prisma, SurveyTrigger, type Survey } from "@prisma/client"

import { MAX_PROPERTY_KEY_LENGTH } from "../events/dto/event-filter.dto"
import { normalizeEventName } from "../events/event-name"
import {
  DEFAULT_EVENT_MAX_PROPERTY_VALUE_LENGTH,
  type EventPropertyValue,
} from "../events/event-properties"

/** 调查自身上报的事件：名称到后台显示名。 */
export const SURVEY_EVENTS = {
  survey_shown: "调查展示",
  survey_dismissed: "调查关闭",
  survey_submitted: "调查提交",
} as const

export const SURVEY_TRIGGER_VALUES = ["manual", "startup", "event"] as const
export type SurveyTriggerValue = (typeof SURVEY_TRIGGER_VALUES)[number]

export const MAX_TRIGGER_PROPERTIES = 5

export type SurveyTriggerInput = {
  type: SurveyTriggerValue
  event?: string | null
  count?: number | null
  properties?: Record<string, unknown> | null
  delay_seconds?: number | null
}

export type SurveyTriggerItem = {
  type: SurveyTriggerValue
  event: string | null
  count: number
  properties: Record<string, EventPropertyValue> | null
  delay_seconds: number
}

/**
 * 把提交的触发条件转成数据库字段。
 *
 * 与类型无关的字段归一成默认值：非 event 不留事件名、次数与属性，manual 不留延迟。
 */
export function toTriggerColumns(input: SurveyTriggerInput) {
  const isEvent = input.type === "event"
  const properties = isEvent ? readTriggerProperties(input.properties) : null
  return {
    trigger: input.type.toUpperCase() as SurveyTrigger,
    triggerEvent: isEvent ? readTriggerEvent(input.event) : null,
    triggerCount: isEvent ? (input.count ?? 1) : 1,
    triggerProperties: properties ?? Prisma.DbNull,
    delaySeconds: input.type === "manual" ? 0 : (input.delay_seconds ?? 0),
  }
}

/** 数据库字段转对外的触发条件。 */
export function toTriggerItem(
  survey: Pick<
    Survey,
    "trigger" | "triggerEvent" | "triggerCount" | "triggerProperties" | "delaySeconds"
  >,
): SurveyTriggerItem {
  return {
    type: survey.trigger.toLowerCase() as SurveyTriggerValue,
    event: survey.triggerEvent,
    count: survey.triggerCount,
    properties: survey.triggerProperties as SurveyTriggerItem["properties"],
    delay_seconds: survey.delaySeconds,
  }
}

function readTriggerEvent(raw: string | null | undefined): string {
  const name = normalizeEventName(raw)
  if (!name) {
    throw new BadRequestException("trigger.event 不是合法的事件名")
  }
  if (Object.hasOwn(SURVEY_EVENTS, name)) {
    throw new BadRequestException("trigger.event 不能使用调查自身上报的事件")
  }
  return name
}

function readTriggerProperties(
  raw: Record<string, unknown> | null | undefined,
): Record<string, EventPropertyValue> | null {
  const entries = Object.entries(raw ?? {})
  if (entries.length === 0) {
    return null
  }
  if (entries.length > MAX_TRIGGER_PROPERTIES) {
    throw new BadRequestException(`trigger.properties 最多 ${MAX_TRIGGER_PROPERTIES} 个条件`)
  }

  for (const [key, value] of entries) {
    if (!key || key.length > MAX_PROPERTY_KEY_LENGTH || key.includes("\0")) {
      throw new BadRequestException(
        `trigger.properties 的属性名长度须为 1 到 ${MAX_PROPERTY_KEY_LENGTH} 个字符`,
      )
    }
    const valid =
      typeof value === "boolean" ||
      (typeof value === "number" && Number.isFinite(value)) ||
      (typeof value === "string" &&
        value.length <= DEFAULT_EVENT_MAX_PROPERTY_VALUE_LENGTH &&
        !value.includes("\0"))
    if (!valid) {
      throw new BadRequestException(`trigger.properties.${key} 必须是文本、数字或布尔值`)
    }
  }

  return raw as Record<string, EventPropertyValue>
}
