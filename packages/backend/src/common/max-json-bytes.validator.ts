import { registerDecorator, type ValidationOptions } from "class-validator"

/**
 * 限制一个 JSON 字段序列化后的字节数。
 *
 * 用在公开接口收下的自由结构字段上（设备信息、自定义数据）：`@IsObject()` 只管
 * 类型，不管大小，没有这道限制单个字段就能吃满整个请求体上限。
 */
export function MaxJsonBytes(maxBytes: number, options?: ValidationOptions) {
  return function (target: object, propertyName: string) {
    registerDecorator({
      name: "maxJsonBytes",
      target: target.constructor,
      propertyName,
      constraints: [maxBytes],
      options,
      validator: {
        validate(value: unknown): boolean {
          if (value === undefined || value === null) {
            return true
          }
          try {
            return Buffer.byteLength(JSON.stringify(value), "utf8") <= maxBytes
          } catch {
            return false
          }
        },
        defaultMessage(): string {
          return `${propertyName} must not exceed ${maxBytes} bytes when serialized`
        },
      },
    })
  }
}

/** 公开接口上自由结构字段的默认上限（16 KiB）。 */
export const PUBLIC_JSON_FIELD_MAX_BYTES = 16 * 1024
