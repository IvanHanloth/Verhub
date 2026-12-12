/**
 * 版本的下载链接，以及随链接下发的可选校验信息。
 *
 * 校验信息全部可选，因为链接不一定指向一个文件：
 *
 * - `kind: "file"`：地址就是安装包本身，客户端可以直接下载；
 * - `kind: "page"`：地址是下载页或第三方分发渠道（应用商店、网盘、官网下载页），
 *   客户端只能交给浏览器打开，不存在可校验的字节，也不允许带校验信息；
 * - 不写 `kind`：发布方没有声明，客户端应按「不确定是不是文件」处理。
 *
 * `sha256` / `size` 用来发现传输损坏与存储、CDN 被替换；`signature` 是发布方用
 * 离线私钥对文件做的签名，由客户端内置的公钥校验——服务端只存储和转发，
 * 不持有私钥，所以即使服务端被攻破也伪造不出一个能通过校验的更新。
 */
export type DownloadLinkKind = "file" | "page"

export type DownloadLink = {
  url: string
  name?: string
  platform?: string
  kind?: DownloadLinkKind
  /** 文件的 SHA-256，小写十六进制。 */
  sha256?: string
  /** 文件字节数。 */
  size?: number
  /** 发布方对文件的签名，原样转发（例如 Tauri updater 的 `.sig` 文件内容）。 */
  signature?: string
}

export const SHA256_PATTERN = /^[0-9a-f]{64}$/
export const MAX_SIGNATURE_LENGTH = 4096

function isKind(value: unknown): value is DownloadLinkKind {
  return value === "file" || value === "page"
}

/** 从任意来源（请求体、JSON 列）取出一条链接里合法的校验字段，其余丢弃。 */
export function pickIntegrity(source: {
  kind?: unknown
  sha256?: unknown
  size?: unknown
  signature?: unknown
}): Pick<DownloadLink, "kind" | "sha256" | "size" | "signature"> {
  const sha256 = typeof source.sha256 === "string" ? source.sha256.trim().toLowerCase() : ""
  const signature = typeof source.signature === "string" ? source.signature.trim() : ""
  const size = source.size

  return {
    kind: isKind(source.kind) ? source.kind : undefined,
    sha256: SHA256_PATTERN.test(sha256) ? sha256 : undefined,
    size: typeof size === "number" && Number.isSafeInteger(size) && size >= 0 ? size : undefined,
    signature: signature && signature.length <= MAX_SIGNATURE_LENGTH ? signature : undefined,
  }
}

/** 去掉值为 undefined 的键，免得写进 JSON 列时留下一堆空字段。 */
export function compactLink(link: DownloadLink): DownloadLink {
  return Object.fromEntries(
    Object.entries(link).filter(([, value]) => value !== undefined),
  ) as DownloadLink
}

/** 下载页不是文件，带校验信息就是自相矛盾。返回出问题的链接地址，没有则为 null。 */
export function findPageLinkWithIntegrity(links: DownloadLink[]): string | null {
  const bad = links.find(
    (link) =>
      link.kind === "page" &&
      (link.sha256 !== undefined || link.size !== undefined || link.signature !== undefined),
  )
  return bad?.url ?? null
}

/** GitHub Release 附件的 `digest` 字段（`sha256:<hex>`）里的哈希。 */
export function sha256FromGithubDigest(digest: unknown): string | undefined {
  if (typeof digest !== "string") {
    return undefined
  }
  const match = /^sha256:([0-9a-fA-F]{64})$/.exec(digest.trim())
  return match ? match[1]!.toLowerCase() : undefined
}
