/**
 * 事件属性落库前的收紧。
 *
 * 上报端点是公开的，属性又是自由结构，不设上限的话一条事件就能带进来接近请求体
 * 上限的数据，撑大明细表和它的 GIN 索引。这里只做裁剪不做拒绝：一个属性不合规
 * 不该让整条事件丢掉，更不该让整批失败。
 *
 * 只留第一层的标量。嵌套结构本来就进不了任何分析——按属性筛选与分组都只看
 * 第一层（见 dto/event-filter.dto.ts）——留着只占空间。
 */

import { MAX_PROPERTY_KEY_LENGTH } from "./dto/event-filter.dto"

/** 单条事件的属性个数上限。 */
export const DEFAULT_EVENT_MAX_PROPERTIES = 64

/** 单个字符串属性值的长度上限（按 UTF-16 码元），超出截断。 */
export const DEFAULT_EVENT_MAX_PROPERTY_VALUE_LENGTH = 1024

export function resolveEventMaxProperties(): number {
  return positiveInt(process.env.VERHUB_EVENT_MAX_PROPERTIES, DEFAULT_EVENT_MAX_PROPERTIES)
}

export function resolveEventMaxPropertyValueLength(): number {
  return positiveInt(
    process.env.VERHUB_EVENT_MAX_PROPERTY_VALUE_LENGTH,
    DEFAULT_EVENT_MAX_PROPERTY_VALUE_LENGTH,
  )
}

function positiveInt(raw: string | undefined, fallback: number): number {
  const parsed = Number(raw)
  return Number.isFinite(parsed) && parsed > 0 ? Math.trunc(parsed) : fallback
}

export type EventPropertyValue = string | number | boolean

/**
 * 裁剪一条事件的属性；裁完一个不剩时返回 undefined，落库为 NULL。
 *
 * 丢掉的：对象、数组、null、非有限数字、空键名与超长键名。超出个数上限的按
 * 出现顺序截掉后面的。
 */
export function sanitizeEventProperties(
  raw: unknown,
  maxProperties = resolveEventMaxProperties(),
  maxValueLength = resolveEventMaxPropertyValueLength(),
): Record<string, EventPropertyValue> | undefined {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
    return undefined
  }

  const kept: Record<string, EventPropertyValue> = {}
  let count = 0

  for (const [key, value] of Object.entries(raw as Record<string, unknown>)) {
    if (count >= maxProperties) {
      break
    }
    if (!key || key.length > MAX_PROPERTY_KEY_LENGTH) {
      continue
    }

    if (typeof value === "string") {
      kept[key] = value.length > maxValueLength ? value.slice(0, maxValueLength) : value
    } else if (typeof value === "boolean") {
      kept[key] = value
    } else if (typeof value === "number" && Number.isFinite(value)) {
      kept[key] = value
    } else {
      continue
    }
    count += 1
  }

  return count > 0 ? kept : undefined
}
