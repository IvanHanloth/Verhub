/** 版本下载链接与文件库之间的匹配、替换工具。 */

import type { Prisma } from "@prisma/client"

import { compactLink, type DownloadLink } from "../versions/download-link"
import { parseDownloadLinks } from "../versions/version-mapping"
import { DIST_PATH_PREFIX, encodeObjectKey } from "./file-naming"

const GITHUB_ASSET_PATTERN =
  /^https:\/\/github\.com\/[^/]+\/[^/]+\/releases\/download\/[^/]+\/[^/?#]+$/

/** 是否为 GitHub Release 附件下载地址（`https://github.com/{owner}/{repo}/releases/download/{tag}/{name}`）。 */
export function isGithubReleaseAsset(url: string): boolean {
  return GITHUB_ASSET_PATTERN.test(url.trim())
}

/** GitHub Release 附件地址中的文件名（已解码）。 */
export function githubAssetFilename(url: string): string {
  const last = url.trim().split("/").pop() ?? ""
  try {
    return decodeURIComponent(last)
  } catch {
    return last
  }
}

/** URL 的路径是否就是给定的直链路径（`/f/...`，已编码）。忽略协议与域名。 */
export function urlHasPath(url: string, encodedPath: string): boolean {
  try {
    return new URL(url, "http://placeholder.invalid").pathname === encodedPath
  } catch {
    return false
  }
}

/** 直链地址里的文件 id（`/f/{projectKey}/{fileId}/{filename}`）；不是直链时为 null。 */
export function distFileIdOf(url: string): string | null {
  try {
    const segments = new URL(url, "http://placeholder.invalid").pathname.split("/").filter(Boolean)
    return segments.length === 4 && segments[0] === DIST_PATH_PREFIX ? segments[2]! : null
  } catch {
    return null
  }
}

export type StoredFileIntegrity = {
  id: string
  objectKey: string
  sha256: string | null
  size: bigint | number
}

/**
 * 给指向文件库的链接补上文件库里记录的哈希与大小。
 *
 * 这部分校验信息由服务端自己掌握，不需要发布方填写。发布方填了、却和入库的
 * 文件对不上时返回 `conflict`（出问题的地址），由调用方决定怎么报错。
 */
export function applyStoredIntegrity(
  links: DownloadLink[],
  files: StoredFileIntegrity[],
): { links: DownloadLink[]; conflict: string | null } {
  const byId = new Map(files.map((file) => [file.id, file]))
  let conflict: string | null = null

  const next = links.map((link) => {
    const fileId = distFileIdOf(link.url)
    const file = fileId ? byId.get(fileId) : undefined
    if (!file?.sha256 || !urlHasPath(link.url, `/${encodeObjectKey(file.objectKey)}`)) {
      return link
    }
    if (link.sha256 && link.sha256 !== file.sha256) {
      conflict ??= link.url
      return link
    }
    return compactLink({ ...link, kind: "file", sha256: file.sha256, size: Number(file.size) })
  })

  return { links: next, conflict }
}

/**
 * 把版本的 downloadUrl 与 downloadLinks 中等于 `from` 的地址替换成 `to`。
 * 无变化时返回 null。
 */
export function replaceVersionUrl(
  version: { downloadUrl: string | null; downloadLinks: Prisma.JsonValue | null },
  from: string,
  to: string,
  stored?: { sha256: string | null; size: number },
): { downloadUrl: string | null; downloadLinks: DownloadLink[] } | null {
  let changed = false
  let conflict = false
  const links = parseDownloadLinks(version.downloadLinks).map((link) => {
    if (link.url.trim() !== from) {
      return link
    }
    // 发布方声明过哈希、而入库的文件对不上：这份副本不是发布方认可的那个文件，
    // 链接保持原样，不把地址换成它。
    if (stored?.sha256 && link.sha256 && link.sha256 !== stored.sha256) {
      conflict = true
      return link
    }
    changed = true
    return compactLink({
      ...link,
      url: to,
      kind: "file",
      sha256: link.sha256 ?? stored?.sha256 ?? undefined,
      size: link.size ?? (stored?.sha256 ? stored.size : undefined),
    })
  })

  let downloadUrl = version.downloadUrl
  if (!conflict && downloadUrl?.trim() === from) {
    downloadUrl = to
    changed = true
  }

  return changed ? { downloadUrl, downloadLinks: links } : null
}

/** 版本引用的全部下载地址（downloadUrl 与 downloadLinks 去重合并）。 */
export function versionUrls(version: {
  downloadUrl: string | null
  downloadLinks: Prisma.JsonValue | null
}): string[] {
  const urls = parseDownloadLinks(version.downloadLinks).map((link) => link.url.trim())
  if (version.downloadUrl?.trim()) {
    urls.push(version.downloadUrl.trim())
  }
  return Array.from(new Set(urls))
}
