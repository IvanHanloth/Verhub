/**
 * 上报方的应用版本，「按版本对比」的数据来源。
 *
 * 显式的 `app_version` 优先；没给就从 User-Agent 里取。SDK 的默认 UA 形如
 * `verhub-sdk-rust/0.2.9 ZoneDeck/3.2.0`，接入方设过应用标识的话版本已经在里面了，
 * 不必升级 SDK 就有这一维。只认 SDK 自己的 UA：浏览器 UA 里的 `Mozilla/5.0` 之类
 * 不是应用版本，硬解析只会得到噪音。
 */

export const MAX_APP_VERSION_LENGTH = 64

/** 规则须与迁移 20261213120000_event_app_version 里的回填语句一致。 */
const APP_VERSION_IN_USER_AGENT =
  /^verhub-sdk-[a-z]+\/[^ ]+ +[^/]+\/v?([0-9A-Za-z][0-9A-Za-z.+_-]{0,63})( |$)/

export function resolveAppVersion(
  declared: string | undefined,
  userAgent: string | null,
): string | null {
  const explicit = declared?.trim().slice(0, MAX_APP_VERSION_LENGTH)
  if (explicit) {
    return explicit
  }
  return APP_VERSION_IN_USER_AGENT.exec(userAgent ?? "")?.[1] ?? null
}
