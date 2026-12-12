import { SetMetadata } from "@nestjs/common"

export const API_SCOPE_KEY = "api_scope"

export function RequireApiScope(scope: string) {
  return SetMetadata(API_SCOPE_KEY, scope)
}

export const API_KEY_PROJECT_KEY = "api_key_project"

/** 能按 ID 反查所属项目的记录类型。 */
export type ApiKeyProjectRecord = "version" | "announcement" | "feedback"

/**
 * 路径里没有项目的接口，告诉守卫这次请求操作的是哪个项目：
 *
 * - `{ body }`：项目键在请求体的这个字段里，且处理函数用的也是它；
 * - `{ record, param }`：路径参数是某条记录的 ID，项目由记录本身决定。
 */
export type ApiKeyProjectSource = { body: string } | { record: ApiKeyProjectRecord; param: string }

/**
 * 声明限定项目的 API Key 该按哪个项目校验。
 *
 * 守卫默认只认路径参数里的项目。不声明又没有路径参数的接口，对限定项目的 Key
 * 一律拒绝——项目绝不能取自调用方可以随手附加、而处理函数并不使用的查询串。
 */
export function ApiKeyProject(source: ApiKeyProjectSource) {
  return SetMetadata(API_KEY_PROJECT_KEY, source)
}
