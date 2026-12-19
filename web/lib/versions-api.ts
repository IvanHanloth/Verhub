import { buildListQuery, requestJson } from "@/lib/api-client"
import type { Platform } from "@/lib/platform"

export type VersionDownloadLink = {
  url: string
  name?: string
  platform?: string
  /** file：地址就是安装包；page：下载页或第三方分发渠道，不带校验信息。 */
  kind?: "file" | "page"
  /** 文件的 SHA-256；指向文件库的链接由服务端自动填写。 */
  sha256?: string
  size?: number
  /** 发布方对文件的签名，原样下发给客户端校验。 */
  signature?: string
}

/** 一份版本译文，留空的字段回落版本自身的值。没有 is_hidden：版本是分发对象。 */
export type VersionTranslation = {
  locale: string
  title: string | null
  content: string | null
}

export type VersionItem = {
  id: string
  version: string
  comparable_version?: string
  title: string | null
  content: string | null
  /** 本次返回的 title / content 来自哪个语言；null 即版本自身的默认内容。 */
  locale?: string | null
  /** 该版本的全部译文，只有管理接口返回。 */
  translations?: VersionTranslation[]
  download_url: string | null
  download_links: VersionDownloadLink[]
  forced: boolean
  is_latest: boolean
  is_preview: boolean
  is_milestone?: boolean
  is_deprecated?: boolean
  platforms?: Platform[]
  platform: Platform | null
  custom_data: Record<string, unknown> | null
  published_at: number
  created_at: number
}

export type ListVersionsResponse = {
  total: number
  data: VersionItem[]
}

export type CreateVersionInput = {
  version: string
  comparable_version: string
  title?: string
  content?: string
  /** 传了即整体替换全部译文，空数组即清空；不传则不动。 */
  translations?: VersionTranslation[]
  download_url?: string
  download_links?: VersionDownloadLink[]
  is_latest?: boolean
  is_preview?: boolean
  is_milestone?: boolean
  is_deprecated?: boolean
  platforms?: Platform[]
  platform?: Platform
  custom_data?: Record<string, unknown>
  published_at?: number
}

export type GithubReleaseVersionPreview = {
  version: string
  comparable_version?: string
  title?: string
  content?: string
  download_url?: string
  download_links: VersionDownloadLink[]
  forced: boolean
  is_latest: boolean
  is_preview: boolean
  is_milestone?: boolean
  is_deprecated?: boolean
  platforms?: Platform[]
  custom_data: Record<string, unknown>
  published_at: number
  platform?: Platform
}

export type CheckVersionUpdateInput = {
  current_version?: string
  current_comparable_version?: string
  include_preview?: boolean
}

export type CheckVersionUpdateResponse = {
  should_update: boolean
  required: boolean
  reason_codes: string[]
  current_version: string | null
  current_comparable_version: string
  latest_version: VersionItem
  latest_preview_version: VersionItem | null
  target_version: VersionItem | null
  milestone: {
    current: boolean
    latest: boolean
    target_is_milestone: boolean
  }
}

export type ListVersionsParams = {
  limit: number
  offset: number
  search?: string
  platform?: Platform
  is_preview?: boolean
  is_deprecated?: boolean
  is_milestone?: boolean
  forced?: boolean
}

export async function listVersions(
  token: string,
  projectKey: string,
  params: ListVersionsParams,
  signal?: AbortSignal,
): Promise<ListVersionsResponse> {
  const query = buildListQuery({
    limit: params.limit,
    offset: params.offset,
    search: params.search,
    platform: params.platform,
    is_preview: params.is_preview,
    is_deprecated: params.is_deprecated,
    is_milestone: params.is_milestone,
    forced: params.forced,
  })

  return requestJson<ListVersionsResponse>(`/admin/projects/${projectKey}/versions?${query}`, {
    token,
    signal,
  })
}

export async function getVersion(
  token: string,
  projectKey: string,
  versionId: string,
): Promise<VersionItem> {
  return requestJson<VersionItem>(`/admin/projects/${projectKey}/versions/${versionId}`, { token })
}

export async function createVersion(
  token: string,
  projectKey: string,
  input: CreateVersionInput,
): Promise<VersionItem> {
  return requestJson<VersionItem>(`/admin/projects/${projectKey}/versions`, {
    method: "POST",
    token,
    body: input,
  })
}

/** 按版本号写入：已存在则更新，不存在则新建。同步单个 Release 走这条，避免重复。 */
export async function upsertVersionByVersion(
  token: string,
  projectKey: string,
  version: string,
  input: Partial<CreateVersionInput>,
): Promise<VersionItem> {
  return requestJson<VersionItem>(
    `/admin/projects/${projectKey}/versions/by-version/${encodeURIComponent(version)}`,
    {
      method: "PUT",
      token,
      body: input,
    },
  )
}

export async function updateVersion(
  token: string,
  projectKey: string,
  versionId: string,
  input: Partial<CreateVersionInput>,
): Promise<VersionItem> {
  return requestJson<VersionItem>(`/admin/projects/${projectKey}/versions/${versionId}`, {
    method: "PATCH",
    token,
    body: input,
  })
}

export async function deleteVersion(
  token: string,
  projectKey: string,
  versionId: string,
): Promise<{ success: true }> {
  return requestJson<{ success: true }>(`/admin/projects/${projectKey}/versions/${versionId}`, {
    method: "DELETE",
    token,
  })
}

export async function previewVersionFromGithubRelease(
  token: string,
  projectKey: string,
  params?: { tag?: string },
): Promise<GithubReleaseVersionPreview> {
  const query = new URLSearchParams()
  if (params?.tag) {
    query.set("tag", params.tag)
  }

  const path = query.toString()
    ? `/admin/projects/${projectKey}/versions/github-release-preview?${query.toString()}`
    : `/admin/projects/${projectKey}/versions/github-release-preview`

  return requestJson<GithubReleaseVersionPreview>(path, {
    token,
  })
}

export async function importVersionsFromGithubReleases(
  token: string,
  projectKey: string,
): Promise<{ imported: number; skipped: number; scanned: number }> {
  return requestJson<{ imported: number; skipped: number; scanned: number }>(
    `/admin/projects/${projectKey}/versions/github-release-import`,
    {
      method: "POST",
      token,
    },
  )
}

export async function checkVersionUpdate(
  projectKey: string,
  input: CheckVersionUpdateInput,
  signal?: AbortSignal,
): Promise<CheckVersionUpdateResponse> {
  return requestJson<CheckVersionUpdateResponse>(`/public/${projectKey}/versions/check-update`, {
    method: "POST",
    body: input,
    signal,
  })
}
