// 本文件由 sdk/vanilla-js/build.mjs 从 verhub-sdk.js 生成，请勿手改。
;(function (root, factory) {
  factory(root)
})(typeof globalThis !== "undefined" ? globalThis : this, function (root) {
/**
 * Verhub 纯 JS SDK（ES module）。
 *
 * 接口面与 Python / TypeScript / Rust 版一一对应。零依赖、零构建，直接 import
 * 或用 <script> 引 verhub-sdk.global.js。契约以仓库根目录的
 * verhub.openapi.yaml 为准。
 *
 * 本文件是 verhub-sdk.global.js 的生成源，`node build.mjs` 会把文件末尾那条
 * export 语句换成全局赋值，因此整份文件里只允许出现那一处 export。
 */

const VERHUB_SDK_VERSION = "0.2.13"

/** 客户端平台声明头。仅用于服务端请求统计，不影响接口返回内容。 */
const PLATFORM_HEADER = "x-verhub-platform"

/** 客户端系统版本明细头，如 `11` / `ubuntu 24.04`；超过 32 字符会被服务端丢弃。 */
const PLATFORM_VERSION_HEADER = "x-verhub-platform-version"

/** 客户端本地时间头；服务端从偏移取时区，从时刻算设备时钟偏差。 */
const CLIENT_TIME_HEADER = "x-verhub-client-time"

/** 系统版本明细的长度上限，与服务端一致。 */
const MAX_PLATFORM_VERSION_LENGTH = 32

/**
 * 把系统版本明细规整成能进 HTTP 头的形式。
 *
 * 非可打印 ASCII 一律替换成空格，折叠连续空白，按 MAX_PLATFORM_VERSION_LENGTH
 * 截断。四个语言的 SDK 规则相同。
 *
 * @param {string} value 原始声明
 * @returns {string} 清洗后的值；空串表示无从得知
 */
function sanitizePlatformVersion(value) {
  return String(value || "")
    .replace(/[^\x21-\x7e]/g, " ")
    .trim()
    .replace(/\s+/g, " ")
    .slice(0, MAX_PLATFORM_VERSION_LENGTH)
    .trimEnd()
}

/**
 * sanitizePlatformVersion 的 null 版：洗完是空串则返回 null。
 *
 * @param {string | null | undefined} value 原始声明
 * @returns {string | null}
 */
function headerSafe(value) {
  return value ? sanitizePlatformVersion(value) || null : null
}

/**
 * 把时刻格式化成带显式偏移的本地时间，如 `2026-09-24T10:00:00.123+08:00`。
 *
 * 偏移恒为 `±HH:MM`（UTC 也写 `+00:00`），四个语言的 SDK 输出形状相同。只用
 * Date 本身而不依赖 Intl，部分精简运行时没有完整的时区数据。
 *
 * @param {Date} [date] 要格式化的时刻，默认当前时刻
 * @returns {string | null} 格式化结果；无法得出合规值时为 null
 */
function formatClientTime(date = new Date()) {
  try {
    // getTimezoneOffset 是「UTC 减本地」，符号与 ISO 偏移相反。
    const offset = -date.getTimezoneOffset()
    const year = date.getFullYear()
    // 历史日期可能得到秒级的地方平时偏移，写不成 ±HH:MM 又不失真，干脆不报。
    if (!Number.isInteger(offset) || !Number.isInteger(year) || year < 0 || year > 9999) {
      return null
    }
    const pad = (value, width = 2) => String(value).padStart(width, "0")
    const abs = Math.abs(offset)
    return (
      `${pad(year, 4)}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}` +
      `T${pad(date.getHours())}:${pad(date.getMinutes())}:${pad(date.getSeconds())}` +
      `.${pad(date.getMilliseconds(), 3)}` +
      `${offset < 0 ? "-" : "+"}${pad(Math.floor(abs / 60))}:${pad(abs % 60)}`
    )
  } catch {
    return null
  }
}

/** 默认重试次数。 */
const DEFAULT_RETRIES = 3

/** 会触发重试的服务端状态码。 */
const RETRY_STATUS = new Set([502, 503, 504])

/** 会自动重试的幂等方法；其余方法一律不重试。 */
const IDEMPOTENT_METHODS = new Set(["GET", "HEAD"])

/** 所有 SDK 异常的基类，可用于一次性捕获。 */
class VerhubError extends Error {
  /**
   * @param {string} message 错误信息
   */
  constructor(message) {
    super(message)
    this.name = "VerhubError"
  }
}

/**
 * 调用需要凭据的接口时未设置 token，请求未发出。
 *
 * 不继承 VerhubApiError，`instanceof VerhubApiError` 不会命中本类。
 */
class VerhubAuthError extends VerhubError {
  /**
   * @param {string} message 错误信息
   */
  constructor(message) {
    super(message)
    this.name = "VerhubAuthError"
  }
}

/** 服务端返回了非 2xx 响应。 */
class VerhubApiError extends VerhubError {
  /**
   * @param {string} message 错误信息，优先取响应体的 message 字段
   * @param {number} status HTTP 状态码
   * @param {unknown} body 已解析的响应体
   */
  constructor(message, status, body = null) {
    super(message)
    this.name = "VerhubApiError"
    this.status = status
    this.body = body
  }
}

/** 请求没能到达服务端（超时、DNS、连接被拒等）。 */
class VerhubConnectionError extends VerhubError {
  /**
   * @param {string} message 错误信息
   * @param {unknown} cause 底层异常
   */
  constructor(message, cause) {
    super(message)
    this.name = "VerhubConnectionError"
    this.cause = cause
  }
}

/** 宿主系统名 → 契约平台值。表里没有的一律 others。 */
const OS_TO_PLATFORM = {
  win32: "windows",
  windows: "windows",
  darwin: "macos",
  linux: "linux",
  android: "android",
}

/** Windows NT 内核号 → 市场版本号。10.0 不在表内，另按构建号区分。 */
const WINDOWS_NT_TO_MARKET = { 6.1: "7", 6.2: "8", 6.3: "8.1" }

/** Darwin 内核大版本 → macOS 市场版本号。 */
const DARWIN_TO_MACOS = {
  25: "26",
  24: "15",
  23: "14",
  22: "13",
  21: "12",
  20: "11",
  19: "10.15",
  18: "10.14",
  17: "10.13",
  16: "10.12",
}

/**
 * 运行在服务端 JS 运行时（Node / Bun / Deno）时返回宿主系统名。
 *
 * @returns {string | undefined} 浏览器里为 undefined
 */
function hostOsName() {
  const proc = globalThis.process
  if (proc && proc.versions && proc.versions.node && proc.platform) {
    return proc.platform
  }

  return globalThis.Deno && globalThis.Deno.build ? globalThis.Deno.build.os : undefined
}

/**
 * 同步取 Node 内建模块。
 *
 * @param {string} name 模块名
 * @returns {any} 浏览器里取不到，返回 undefined
 */
function loadNodeBuiltin(name) {
  const proc = globalThis.process
  try {
    if (proc && typeof proc.getBuiltinModule === "function") {
      return proc.getBuiltinModule(name)
    }
  } catch {
    /* 取不到就当没有 */
  }
  try {
    if (typeof globalThis.require === "function") {
      return globalThis.require(name)
    }
  } catch {
    /* 同上 */
  }
  return undefined
}

/**
 * 探测当前运行平台，用于填充 PLATFORM_HEADER。
 *
 * 浏览器与 Worker 记作 web，识别不出的宿主系统记作 others。
 *
 * @returns {string}
 */
function detectPlatform() {
  const os = hostOsName()
  if (os === undefined) {
    return typeof navigator === "undefined" ? "others" : "web"
  }

  return OS_TO_PLATFORM[os] || "others"
}

/** 读 /etc/os-release，拼成 `发行版 版本号`（如 ubuntu 24.04）。 */
function linuxDistroVersion() {
  const fs = loadNodeBuiltin("node:fs")
  if (!fs || typeof fs.readFileSync !== "function") {
    return ""
  }
  try {
    const text = String(fs.readFileSync("/etc/os-release", "utf8"))
    const unquote = (value) => (value || "").trim().replace(/^["']|["']$/g, "")
    const id = unquote((/^ID=(.*)$/m.exec(text) || [])[1]).toLowerCase()
    const version = unquote((/^VERSION_ID=(.*)$/m.exec(text) || [])[1])
    return sanitizePlatformVersion(`${id} ${version}`)
  } catch {
    return ""
  }
}

/**
 * 探测系统版本明细，用于填充 PLATFORM_VERSION_HEADER。
 *
 * Windows 与 macOS 给市场版本号（11 / 15 / 10.15），Linux 给 `发行版 版本号`。
 * 浏览器与取不到系统信息时返回空串。
 *
 * @returns {string}
 */
function detectPlatformVersion() {
  const os = hostOsName()
  if (os === undefined) {
    return ""
  }

  const nodeOs = loadNodeBuiltin("node:os")
  if (!nodeOs || typeof nodeOs.release !== "function") {
    return ""
  }

  try {
    const release = String(nodeOs.release() || "")
    if (os === "win32" || os === "windows") {
      const win10 = /^10\.0\.(\d+)/.exec(release)
      if (win10) {
        return Number(win10[1]) >= 22000 ? "11" : "10"
      }
      const nt = (/^(\d+\.\d+)/.exec(release) || [])[1]
      return (nt && WINDOWS_NT_TO_MARKET[nt]) || ""
    }
    if (os === "darwin") {
      const major = (/^(\d+)/.exec(release) || [])[1]
      return (major && DARWIN_TO_MACOS[major]) || ""
    }
    if (os === "linux" || os === "android") {
      return linuxDistroVersion()
    }
  } catch {
    /* 探测失败时不声明版本 */
  }

  return ""
}

/**
 * 丢掉值为 undefined 的字段，保留显式的 null。
 *
 * @param {Record<string, unknown>} input 原始字段表
 * @returns {Record<string, unknown>}
 */
function compact(input) {
  const out = {}
  for (const [key, value] of Object.entries(input)) {
    if (value !== undefined) {
      out[key] = value
    }
  }
  return out
}

/**
 * 去掉首尾空白与末尾斜杠；不含 /api/v 时 console.warn 一次，不抛错。
 *
 * @param {string} baseUrl 原始根地址
 * @returns {string} 规范化后的根地址
 */
function normalizeBaseUrl(baseUrl) {
  const normalized = String(baseUrl || "")
    .trim()
    .replace(/\/+$/, "")
  if (!normalized.includes("/api/v")) {
    console.warn(
      `verhub: baseUrl 通常应以 /api/v1 结尾，当前为 "${normalized}"；若非有意为之，请求可能全部 404`,
    )
  }
  return normalized
}

/**
 * 从应用标识（`MyApp/1.2`）里取版本，随事件上报供「按版本对比」；没带版本返回 null。
 *
 * 四个语言的 SDK 与服务端（packages/backend/src/events/app-version.ts）同一条规则。
 *
 * @param {string} appIdentifier 应用标识
 * @returns {string | null}
 */
function appVersionOf(appIdentifier) {
  const match = /^[^/]+\/v?([0-9A-Za-z][0-9A-Za-z.+_-]{0,63})( |$)/.exec(appIdentifier)
  return match ? match[1] : null
}

/** 底层 HTTP 客户端，两个命名空间共用一份连接、凭据与来源声明。 */
class HttpClient {
  /**
   * @param {{
   *   baseUrl: string,
   *   projectKey?: string,
   *   token?: string,
   *   platform?: string | null,
   *   platformVersion?: string | null,
   *   sendClientTime?: boolean,
   *   timeoutMs?: number,
   *   retries?: number,
   *   fetch?: typeof fetch,
   *   headers?: Record<string, string>,
   *   appIdentifier?: string,
   *   logger?: (event: {method: string, url: string, status?: number, attempt: number}) => void,
   * }} options 客户端配置。sendClientTime 默认 true，即每个请求带上
   *   x-verhub-client-time（设备本地时间与 UTC 偏移），供服务端按用户当地时间
   *   统计、校正设备时钟偏差；传 false 则不发。appIdentifier 形如 `MyApp/1.2`，
   *   版本部分随事件上报，供后台「按版本对比」，浏览器里同样有效。
   */
  constructor(options) {
    this.baseUrl = normalizeBaseUrl(options.baseUrl)
    this.sendClientTime = options.sendClientTime !== false
    this.projectKey = options.projectKey
    this.token = options.token || ""
    this.timeoutMs = options.timeoutMs === undefined ? 15000 : options.timeoutMs
    this.retries = options.retries === undefined ? DEFAULT_RETRIES : options.retries
    this.extraHeaders = options.headers || {}
    this.logger = options.logger

    const appId = options.appIdentifier ? String(options.appIdentifier).trim() : ""
    this.userAgent = hostOsName()
      ? `verhub-sdk-js/${VERHUB_SDK_VERSION}${appId ? ` ${appId}` : ""}`
      : null
    this.appVersion = appVersionOf(appId)

    this.platform = headerSafe(options.platform === undefined ? detectPlatform() : options.platform)

    if (options.platformVersion === undefined) {
      this.platformVersion = this.platform ? headerSafe(detectPlatformVersion()) : null
    } else {
      this.platformVersion = headerSafe(options.platformVersion)
    }

    const fetcher = options.fetch || globalThis.fetch
    if (typeof fetcher !== "function") {
      throw new TypeError("当前环境没有全局 fetch，请通过 options.fetch 传入实现")
    }
    // 部分实现要求 fetch 以全局对象为 this。
    this.fetcher = fetcher.bind(globalThis)
  }

  /**
   * @param {string} token 管理员 JWT 或 API Key
   */
  setToken(token) {
    this.token = token
  }

  /** 清除当前凭据，之后调用 admin 接口会抛 VerhubAuthError。 */
  clearToken() {
    this.token = ""
  }

  /**
   * @param {string} projectKey 新的绑定项目标识
   */
  setProjectKey(projectKey) {
    const changed = projectKey !== this.projectKey
    this.projectKey = projectKey
    if (changed && this.projectKeyListener) {
      this.projectKeyListener()
    }
  }

  /**
   * 登记换绑项目后的回调，后登记的覆盖先登记的。
   *
   * @param {() => void} listener 绑定的项目真正变化后调用
   */
  onProjectKeyChange(listener) {
    this.projectKeyListener = listener
  }

  /**
   * @param {string | null} platform 平台声明；传 null 则不再声明平台
   */
  setPlatform(platform) {
    this.platform = headerSafe(platform)
  }

  /**
   * @param {string | null} platformVersion 系统版本明细；传 null 则不再声明
   */
  setPlatformVersion(platformVersion) {
    this.platformVersion = headerSafe(platformVersion)
  }

  /**
   * @returns {string} 绑定的项目标识
   * @throws {VerhubError} 未绑定 projectKey
   */
  requireProjectKey() {
    if (!this.projectKey) {
      throw new VerhubError("未设置 projectKey：请在创建客户端时传入，或调用 setProjectKey()")
    }
    return this.projectKey
  }

  /**
   * 拼出可直接交给 navigator.sendBeacon 的请求地址。
   *
   * @param {string} pathTemplate 形如 `/public/{projectKey}/events` 的路径模板
   * @param {Record<string, string>} [pathParams] 路径参数
   * @returns {string}
   */
  resolveUrl(pathTemplate, pathParams) {
    return `${this.baseUrl}${this.resolvePath(pathTemplate, pathParams)}`
  }

  /**
   * @param {string} method HTTP 方法
   * @param {string} pathTemplate 形如 `/public/{projectKey}` 的路径模板
   * @param {{pathParams?: Record<string, string>, query?: Record<string, unknown>, body?: unknown, auth?: boolean}} [options] 请求参数
   * @returns {Promise<unknown>}
   */
  async request(method, pathTemplate, options = {}) {
    const url = this.buildUrl(this.resolvePath(pathTemplate, options.pathParams), options.query)

    const headers = Object.assign(
      { Accept: "application/json" },
      // 浏览器会丢弃脚本设置的 User-Agent，只在服务端运行时带上。
      this.userAgent ? { "User-Agent": this.userAgent } : {},
      this.extraHeaders,
    )

    if (this.platform) {
      headers[PLATFORM_HEADER] = this.platform
    }
    if (this.platformVersion) {
      headers[PLATFORM_VERSION_HEADER] = this.platformVersion
    }

    if (options.auth) {
      if (!this.token) {
        throw new VerhubAuthError("缺少凭据：请先设置 token")
      }
      headers.Authorization = `Bearer ${this.token}`
    }

    let body
    if (options.body !== undefined) {
      headers["Content-Type"] = "application/json"
      body = JSON.stringify(options.body)
    }

    const canRetry = IDEMPOTENT_METHODS.has(method) && this.retries > 0
    const maxAttempts = canRetry ? this.retries + 1 : 1

    for (let attempt = 1; attempt <= maxAttempts; attempt += 1) {
      if (this.logger) {
        this.logger({ method, url, attempt })
      }

      // 每次尝试现取：服务端拿它与收到请求的时刻比，重试前的等待不能算进去。
      const clientTime = this.sendClientTime ? formatClientTime() : null
      const attemptHeaders = clientTime
        ? Object.assign({}, headers, { [CLIENT_TIME_HEADER]: clientTime })
        : headers

      let response
      try {
        response = await this.fetchOnce(method, url, attemptHeaders, body)
      } catch (cause) {
        if (canRetry && attempt < maxAttempts) {
          await this.backoff(attempt)
          continue
        }
        throw cause
      }

      if (this.logger) {
        this.logger({ method, url, status: response.status, attempt })
      }

      if (RETRY_STATUS.has(response.status) && canRetry && attempt < maxAttempts) {
        await this.backoff(attempt)
        continue
      }

      const raw = await response.text()
      const payload = this.parseJson(raw)
      if (!response.ok) {
        const message = this.errorMessage(payload) || `请求失败，HTTP ${response.status}`
        throw new VerhubApiError(message, response.status, payload)
      }
      return payload
    }

    // 循环必然 return 或 throw，这行只为兜底。
    throw new VerhubConnectionError(`请求 ${method} ${url} 失败：重试耗尽`, undefined)
  }

  /**
   * 发一次请求，带独立的超时控制；失败按连接错误抛出。
   *
   * @param {string} method HTTP 方法
   * @param {string} url 完整 URL
   * @param {Record<string, string>} headers 请求头
   * @param {string | undefined} body 请求体
   * @returns {Promise<Response>}
   */
  async fetchOnce(method, url, headers, body) {
    const controller = this.timeoutMs > 0 ? new AbortController() : undefined
    const timer = controller ? setTimeout(() => controller.abort(), this.timeoutMs) : undefined

    try {
      return await this.fetcher(url, {
        method,
        headers,
        body,
        signal: controller ? controller.signal : undefined,
      })
    } catch (cause) {
      const reason =
        controller && controller.signal.aborted ? `超时（${this.timeoutMs}ms）` : String(cause)
      throw new VerhubConnectionError(`请求 ${method} ${url} 失败：${reason}`, cause)
    } finally {
      if (timer !== undefined) {
        clearTimeout(timer)
      }
    }
  }

  /**
   * 指数退避：第 n 次重试前等 300 * 2^(n-1) 毫秒。
   *
   * @param {number} attempt 当前尝试次数
   * @returns {Promise<void>}
   */
  backoff(attempt) {
    const ms = 300 * 2 ** (attempt - 1)
    return new Promise((resolve) => setTimeout(resolve, ms))
  }

  /**
   * @param {string} template 路径模板
   * @param {Record<string, string>} [params] 路径参数
   * @returns {string}
   */
  resolvePath(template, params) {
    return template.replace(/\{([^}]+)\}/g, (_match, key) => {
      const value = params ? params[key] : undefined
      if (value === undefined || value === "") {
        throw new TypeError(`缺少路径参数：${key}`)
      }
      return encodeURIComponent(value)
    })
  }

  /**
   * @param {string} path 已填充的路径
   * @param {Record<string, unknown>} [query] 查询参数，值为 null / undefined 的项会被丢弃
   * @returns {string}
   */
  buildUrl(path, query) {
    if (!query) {
      return `${this.baseUrl}${path}`
    }

    const params = new URLSearchParams()
    for (const [key, value] of Object.entries(query)) {
      if (value === undefined || value === null) {
        continue
      }
      params.set(key, String(value))
    }

    const queryString = params.toString()
    return queryString ? `${this.baseUrl}${path}?${queryString}` : `${this.baseUrl}${path}`
  }

  /**
   * @param {string} raw 原始响应文本
   * @returns {unknown} 解析结果；不是 JSON 时原样返回文本
   */
  parseJson(raw) {
    if (!raw) {
      return {}
    }

    try {
      return JSON.parse(raw)
    } catch {
      return raw
    }
  }

  /**
   * @param {unknown} body 已解析的响应体；NestJS 校验失败时 message 是字符串数组
   * @returns {string | null}
   */
  errorMessage(body) {
    if (!body || typeof body !== "object") {
      return null
    }

    if (typeof body.message === "string") {
      return body.message
    }
    if (Array.isArray(body.message) && body.message.length > 0) {
      return body.message.map(String).join("; ")
    }

    return null
  }
}

/* ---- 事件采集 ---- */

/**
 * 事件采集的本地状态：匿名标识、退出标记与待发送队列。
 *
 * 事件采集与快速调查都经由这里在设备上写入数据，SDK 的其余部分不写；改动这里要同步更新
 * 《SDK 合规性文档》。
 */

const DEFAULT_FLUSH_INTERVAL_MS = 5000
const DEFAULT_BATCH_SIZE = 20
const DEFAULT_MAX_QUEUE_SIZE = 500
const DEFAULT_SESSION_TIMEOUT_MS = 30 * 60 * 1000

/** 服务端单批上限，与 VERHUB_EVENT_BATCH_MAX 的默认值一致。 */
const SERVER_BATCH_MAX = 50

/** 重试退避的上限。 */
const MAX_BACKOFF_MS = 60000

/**
 * 取 baseUrl 的 origin（协议 + 主机 + 端口），路径一律忽略。
 *
 * 主机名与协议转小写，剥掉 userinfo，http 的 80 与 https 的 443 会被省略。
 * 不含 `://` 的输入原样转小写返回。四个语言的 SDK 规则相同。
 *
 * @param {string} baseUrl 已规范化（去首尾空白、去末尾斜杠）的根地址
 * @returns {string}
 */
function originOf(baseUrl) {
  const trimmed = baseUrl.trim()
  const schemeEnd = trimmed.indexOf("://")
  if (schemeEnd < 0) {
    return trimmed.toLowerCase()
  }

  const scheme = trimmed.slice(0, schemeEnd).toLowerCase()
  const rest = trimmed.slice(schemeEnd + 3)
  const slash = rest.indexOf("/")
  let authority = (slash < 0 ? rest : rest.slice(0, slash)).toLowerCase()

  const at = authority.lastIndexOf("@")
  if (at >= 0) {
    authority = authority.slice(at + 1)
  }

  // IPv6 的冒号在方括号里，端口只可能在 `]` 之后。
  const hostEnd = authority.lastIndexOf("]")
  const colon = authority.indexOf(":", hostEnd < 0 ? 0 : hostEnd)
  if (colon >= 0) {
    const port = authority.slice(colon + 1)
    if ((scheme === "http" && port === "80") || (scheme === "https" && port === "443")) {
      authority = authority.slice(0, colon)
    }
  }

  return `${scheme}://${authority}`
}

/**
 * FNV-1a 32 位，按 UTF-8 字节计算，输出 8 位小写 hex。
 *
 * 四个语言的 SDK 对同一输入给出同一结果。
 *
 * @param {string} input 输入串
 * @returns {string}
 */
function fnv1a32Hex(input) {
  const bytes = new TextEncoder().encode(input)
  let hash = 0x811c9dc5
  for (let i = 0; i < bytes.length; i += 1) {
    hash ^= bytes[i]
    // 乘 16777619，用移位避免 32 位溢出后的精度丢失。
    hash = (hash + ((hash << 1) + (hash << 4) + (hash << 7) + (hash << 8) + (hash << 24))) >>> 0
  }
  return hash.toString(16).padStart(8, "0")
}

/**
 * 本地状态的命名空间：`<origin 哈希>-<小写 projectKey>`。
 *
 * projectKey 去首尾空白后转小写；为空或只有空白时用 default。
 * 四个语言的 SDK 对同一组入参给出同一结果。
 *
 * @param {string} baseUrl 规范化后的根地址
 * @param {string} [projectKey] 绑定的项目标识
 * @returns {string}
 */
function analyticsNamespace(baseUrl, projectKey) {
  const key =
    String(projectKey ?? "default")
      .trim()
      .toLowerCase() || "default"
  return `${fnv1a32Hex(originOf(baseUrl))}-${key}`
}

/** 进程内存储，persistence: "session" 用，也是拿不到 localStorage 时的回退。 */
function memoryStorage() {
  const map = new Map()
  return {
    read: (key) => (map.has(key) ? map.get(key) : null),
    write: (key, value) => {
      map.set(key, value)
    },
    remove: (key) => {
      map.delete(key)
    },
  }
}

/** 什么都不存的实现，persistence: "none" 用。 */
function nullStorage() {
  return { read: () => null, write: () => {}, remove: () => {} }
}

/** 浏览器里用 localStorage；不可用或写不进去时退回内存。 */
function defaultStorage() {
  const ls = typeof localStorage === "undefined" ? null : localStorage
  if (!ls) {
    return memoryStorage()
  }
  return {
    read: (key) => {
      try {
        return ls.getItem(key)
      } catch {
        return null
      }
    },
    write: (key, value) => {
      try {
        ls.setItem(key, value)
      } catch {
        /* 写不进去就不持久化 */
      }
    },
    remove: (key) => {
      try {
        ls.removeItem(key)
      } catch {
        /* 同上 */
      }
    },
  }
}

/** 随机 UUIDv4。不读取任何设备特征。 */
function randomId() {
  const cryptoObj = typeof crypto === "undefined" ? null : crypto
  if (cryptoObj && typeof cryptoObj.randomUUID === "function") {
    return cryptoObj.randomUUID()
  }
  if (cryptoObj && typeof cryptoObj.getRandomValues === "function") {
    const bytes = cryptoObj.getRandomValues(new Uint8Array(16))
    bytes[6] = (bytes[6] & 0x0f) | 0x40
    bytes[8] = (bytes[8] & 0x3f) | 0x80
    const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("")
    return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`
  }
  return `${Date.now().toString(16)}-${Math.random().toString(16).slice(2, 14)}`
}

/**
 * 浏览器的退出信号：GPC 或 DNT 打开时为 true。非浏览器环境恒为 false。
 *
 * @returns {boolean}
 */
function detectDoNotTrack() {
  if (typeof navigator === "undefined") {
    return false
  }
  return navigator.globalPrivacyControl === true || navigator.doNotTrack === "1"
}

/**
 * 用于比较的项目标识，与服务端一样忽略首尾空白与大小写；为空时为 undefined。
 *
 * @param {string | undefined} projectKey 项目标识
 * @returns {string | undefined}
 */
function comparableKey(projectKey) {
  return (projectKey && projectKey.trim().toLowerCase()) || undefined
}

/**
 * 事件队列：攒批入队，满一批或到间隔时发送，失败按指数退避重试。
 *
 * 每条事件带 event_id 幂等键，重发不会在服务端产生重复。事件只发往入队时绑定的
 * 项目；当前绑定的是别的项目时留在队列里。
 */
class EventQueue {
  /**
   * @param {string} namespace 本地状态的命名空间，由 analyticsNamespace() 算出
   * @param {(payload: object, projectKey?: string) => Promise<unknown>} send 实际发送函数，
   *   `projectKey` 是这批事件要发往的项目
   * @param {object} [options] 采集配置
   * @param {((payload: object, projectKey?: string) => boolean) | null} [beacon] 页面卸载时的兜底发送函数
   * @param {() => string | undefined} [projectKey] 取当前绑定的项目
   */
  constructor(namespace, send, options = {}, beacon = null, projectKey = () => undefined) {
    const persistence = options.persistence || "device"
    const resolved = options.namespace || namespace
    this.options = {
      enabled: options.enabled !== false,
      requireConsent: options.requireConsent === true,
      persistence,
      respectDoNotTrack: options.respectDoNotTrack !== false,
      flushIntervalMs: options.flushIntervalMs ?? DEFAULT_FLUSH_INTERVAL_MS,
      batchSize: Math.min(options.batchSize ?? DEFAULT_BATCH_SIZE, SERVER_BATCH_MAX),
      maxQueueSize: options.maxQueueSize ?? DEFAULT_MAX_QUEUE_SIZE,
      sessionTimeoutMs: options.sessionTimeoutMs ?? DEFAULT_SESSION_TIMEOUT_MS,
      storage:
        options.storage ||
        (persistence === "device"
          ? defaultStorage()
          : persistence === "session"
            ? memoryStorage()
            : nullStorage()),
    }
    /** 本地状态的命名空间。调用方据此判断绑定项目变化后要不要换队列。 */
    this.namespace = resolved
    this.keyPrefix = `verhub.analytics.${resolved}.`
    this.send = send
    this.beacon = beacon
    this.projectKey = projectKey
    /** 命名空间由调用方显式指定，可能由多个项目共用。 */
    this.shared = Boolean(options.namespace)
    this.unloadHooked = false

    /** 待发事件。`project_key` 是入队时绑定的项目，只用来判断归属，不随事件上报。 */
    this.queue = []
    this.distinctId = null
    this.sessionId = null
    this.lastEventAt = 0
    this.timer = null
    this.flushing = false
    this.failures = 0
    this.consented = !this.options.requireConsent

    this.optedOut = this.options.storage.read(`${this.keyPrefix}opt_out`) === "1"

    if (this.active()) {
      this.restoreQueue()
      this.hookUnload()
    }
  }

  /**
   * 挂上 visibilitychange 与 pagehide 监听，页面进入隐藏或卸载时用 beacon 把
   * 队列送出去。两者都触发时由服务端的幂等键去重。
   */
  hookUnload() {
    if (this.unloadHooked || !this.beacon || typeof document === "undefined") {
      return
    }
    document.addEventListener("visibilitychange", () => {
      if (document.visibilityState !== "visible") {
        this.flushBeacon()
      }
    })
    // pagehide 在 window 上派发，挂到 document 上收不到。
    if (typeof globalThis.addEventListener === "function") {
      globalThis.addEventListener("pagehide", () => this.flushBeacon())
    }
    this.unloadHooked = true
  }

  /**
   * 用 sendBeacon 把当前项目的事件同步送出去，仅浏览器可用。
   *
   * 按 batchSize 分批；浏览器拒收时剩余事件留在队列里，等下次打开页面补发。
   */
  flushBeacon() {
    if (!this.beacon || !this.active()) {
      return
    }
    for (let batch = this.nextBatch(); batch; batch = this.nextBatch()) {
      if (!this.beacon(batch.payload, batch.projectKey)) {
        break
      }
      this.remove(batch.events)
    }
  }

  /** 可以发往当前项目的事件。没有归属的事件可以发往任意项目。 */
  sendable() {
    const current = comparableKey(this.projectKey())
    return this.queue.filter((event) => !event.project_key || event.project_key === current)
  }

  /** 取下一批要发的事件，没有则为 null。 */
  nextBatch() {
    const events = this.sendable().slice(0, this.options.batchSize)
    if (events.length === 0) {
      return null
    }
    const payload = {
      distinct_id: this.identity(),
      events: events.map((stored) => {
        const event = Object.assign({}, stored)
        delete event.project_key
        return event
      }),
    }
    if (this.sessionId) {
      payload.session_id = this.sessionId
    }
    return { events, payload, projectKey: this.projectKey() }
  }

  /** 从队列里摘掉已送达的事件。 */
  remove(sent) {
    this.queue = this.queue.filter((event) => !sent.includes(event))
    this.persistQueue()
  }

  /**
   * 换绑到别的项目后又换绑回来：requireConsent 模式需重新同意，并重读本地状态，
   * 其他标签页或进程可能改过。
   */
  resume() {
    this.consented = !this.options.requireConsent
    if (!this.optedOut && this.options.storage.read(`${this.keyPrefix}opt_out`) === "1") {
      this.optedOut = true
      this.queue = []
      this.distinctId = null
      this.sessionId = null
    }
    if (!this.optedOut && this.options.persistence === "device") {
      this.distinctId = null
      this.restoreQueue()
    }
  }

  /** 当前是否会采集。为 false 时不生成标识、不落盘、不发请求。 */
  active() {
    if (!this.options.enabled || this.optedOut || !this.consented) {
      return false
    }
    return !(this.options.respectDoNotTrack && detectDoNotTrack())
  }

  /** @returns {boolean} 当前是否处于退出状态 */
  hasOptedOut() {
    return this.optedOut
  }

  /** 停止采集、丢弃待发队列、删除本地匿名标识与调查记录，并把退出标记写入本地。 */
  optOut() {
    this.optedOut = true
    this.consented = !this.options.requireConsent
    this.queue = []
    this.distinctId = null
    this.sessionId = null
    this.cancelTimer()
    this.options.storage.remove(`${this.keyPrefix}distinct_id`)
    this.options.storage.remove(`${this.keyPrefix}queue`)
    this.options.storage.remove(`${this.keyPrefix}survey_cache`)
    this.options.storage.remove(`${this.keyPrefix}survey_state`)
    this.options.storage.remove(`${this.keyPrefix}survey_outbox`)
    this.options.storage.write(`${this.keyPrefix}opt_out`, "1")
  }

  /** 撤销退出，并生成一个新的匿名标识。 */
  optIn() {
    this.optedOut = false
    this.options.storage.remove(`${this.keyPrefix}opt_out`)
    this.resetIdentity()
    this.hookUnload()
  }

  /**
   * requireConsent 模式下开闸。在此之前不会有任何字节写入设备。
   * 上次同意后没发完的事件此时读回队列。
   */
  grantConsent() {
    this.consented = true
    this.hookUnload()
    if (!this.optedOut) {
      this.restoreQueue()
    }
    this.scheduleFlush()
  }

  /** 撤回同意，等价于 optOut() 并回到未同意状态。 */
  revokeConsent() {
    this.optOut()
    this.consented = false
  }

  /** 换一个新的匿名标识，切断与既往事件序列的关联。 */
  resetIdentity() {
    this.distinctId = null
    this.sessionId = null
    this.options.storage.remove(`${this.keyPrefix}distinct_id`)
    this.options.storage.remove(`${this.keyPrefix}survey_cache`)
    this.options.storage.remove(`${this.keyPrefix}survey_outbox`)
  }

  /**
   * 该标识就是本机标识时，删除本地的待发答卷。不会生成标识。
   *
   * @param {string} distinctId 已在服务端删除数据的标识
   * @returns {boolean} 是否为本机标识
   */
  clearSurveyOutbox(distinctId) {
    const { storage } = this.options
    if ((this.distinctId ?? storage.read(`${this.keyPrefix}distinct_id`)) !== distinctId) {
      return false
    }
    storage.remove(`${this.keyPrefix}survey_outbox`)
    return true
  }

  /**
   * 快速调查用的本地存储，键会自动加上命名空间前缀。
   * persistence 不是 "device" 时每次返回一份新的内存存储。
   */
  surveyStorage() {
    const { persistence, storage } = this.options
    if (persistence !== "device") {
      return memoryStorage()
    }
    return {
      read: (key) => storage.read(`${this.keyPrefix}${key}`),
      write: (key, value) => storage.write(`${this.keyPrefix}${key}`, value),
      remove: (key) => storage.remove(`${this.keyPrefix}${key}`),
    }
  }

  /** 当前的匿名标识；未采集状态下返回 null，且不会顺带生成一个。 */
  currentDistinctId() {
    return this.active() ? this.identity() : null
  }

  /**
   * 入队一条事件，立即返回，不发起网络请求。
   *
   * 攒够 batchSize 条立即发送，否则排一个 flushIntervalMs 后的定时发送。
   *
   * @param {string} name 事件名
   * @param {object} [properties] 自定义属性
   */
  track(name, properties) {
    if (!this.active()) {
      return
    }

    const event = {
      event_id: randomId(),
      name,
      occurred_at: Math.floor(Date.now() / 1000),
    }
    if (properties) {
      event.properties = properties
    }
    const projectKey = comparableKey(this.projectKey())
    if (projectKey) {
      event.project_key = projectKey
    }
    this.queue.push(event)

    if (this.queue.length > this.options.maxQueueSize) {
      this.queue.splice(0, this.queue.length - this.options.maxQueueSize)
    }

    this.touchSession()
    this.persistQueue()

    if (this.sendable().length >= this.options.batchSize) {
      void this.flush()
    } else {
      this.scheduleFlush()
    }
  }

  /**
   * 立即发送队列里属于当前项目的所有事件。
   *
   * 失败的那一批留在队列里，按指数退避重排；已在发送中时直接返回。
   */
  async flush() {
    if (this.flushing || !this.active()) {
      return
    }

    this.cancelTimer()
    this.flushing = true

    try {
      // 等待发送期间可能换绑项目或退出采集，每一批都重新判断。
      for (;;) {
        const batch = this.active() ? this.nextBatch() : null
        if (!batch) {
          return
        }
        try {
          await this.send(batch.payload, batch.projectKey)
        } catch {
          this.failures += 1
          this.scheduleFlush(this.backoffMs())
          return
        }

        this.failures = 0
        this.remove(batch.events)
      }
    } finally {
      this.flushing = false
    }
  }

  /** 匿名标识。persistence 为 "none" 时每次返回一个不落盘的临时标识。 */
  identity() {
    if (this.distinctId) {
      return this.distinctId
    }

    const stored = this.options.storage.read(`${this.keyPrefix}distinct_id`)
    if (stored) {
      this.distinctId = stored
      return stored
    }

    const created = randomId()
    this.distinctId = created
    this.options.storage.write(`${this.keyPrefix}distinct_id`, created)
    return created
  }

  /** 空闲超过 sessionTimeoutMs 就换一个会话号。会话号从不落盘。 */
  touchSession() {
    const now = Date.now()
    if (!this.sessionId || now - this.lastEventAt > this.options.sessionTimeoutMs) {
      this.sessionId = randomId()
    }
    this.lastEventAt = now
  }

  /**
   * 排一次定时发送；已有定时器或没有可发的事件时不排。
   *
   * @param {number} [delayMs] 延迟毫秒数，省略则用 flushIntervalMs
   */
  scheduleFlush(delayMs) {
    if (this.timer || !this.active() || this.sendable().length === 0) {
      return
    }
    this.timer = setTimeout(
      () => {
        this.timer = null
        void this.flush()
      },
      delayMs === undefined ? this.options.flushIntervalMs : delayMs,
    )
    // Node 下这个定时器不应吊住进程退出。
    if (this.timer && typeof this.timer.unref === "function") {
      this.timer.unref()
    }
  }

  /** 取消待触发的定时发送。 */
  cancelTimer() {
    if (this.timer) {
      clearTimeout(this.timer)
      this.timer = null
    }
  }

  /** 指数退避，封顶 MAX_BACKOFF_MS。 */
  backoffMs() {
    return Math.min(this.options.flushIntervalMs * 2 ** (this.failures - 1), MAX_BACKOFF_MS)
  }

  /** 把当前队列写入本地，persistence 非 "device" 时是空操作。 */
  persistQueue() {
    if (this.options.persistence !== "device") {
      return
    }
    try {
      this.options.storage.write(`${this.keyPrefix}queue`, JSON.stringify(this.queue))
    } catch {
      /* 存不下不影响本次发送 */
    }
  }

  /** 把本地保存的待发事件并入队列，并排一次发送。 */
  restoreQueue() {
    if (this.options.persistence !== "device") {
      return
    }
    const raw = this.options.storage.read(`${this.keyPrefix}queue`)
    if (!raw) {
      return
    }
    try {
      const parsed = JSON.parse(raw)
      if (!Array.isArray(parsed)) {
        return
      }
      const stored = parsed.filter((event) => typeof event === "object" && event !== null)
      // 默认命名空间只属于一个项目，旧版 SDK 留下的事件没有标记，在这里补上。
      const owner = this.shared ? undefined : comparableKey(this.projectKey())
      for (const event of stored) {
        if (owner && !event.project_key) {
          event.project_key = owner
        }
      }
      // 同一条事件保留内存里的对象：发送中的批次按对象摘除。
      const known = new Map(this.queue.map((event) => [event.event_id, event]))
      const merged = stored.map((event) => known.get(event.event_id) ?? event)
      const rest = this.queue.filter((event) => !merged.includes(event))
      this.queue = [...merged, ...rest].slice(-this.options.maxQueueSize)
      this.scheduleFlush()
    } catch {
      this.options.storage.remove(`${this.keyPrefix}queue`)
    }
  }
}

/* ---- 快速调查 ---- */

const SURVEY_CACHE_KEY = "survey_cache"
const SURVEY_STATE_KEY = "survey_state"
const SURVEY_OUTBOX_KEY = "survey_outbox"

const DEFAULT_TTL_SECONDS = 3600
const MIN_TTL_SECONDS = 60
const MAX_TTL_SECONDS = 86_400

/** 拉取失败后多久内不再请求（秒）。 */
const RETRY_AFTER_SECONDS = 60

const OUTBOX_LIMIT = 20
const HISTORY_LIMIT = 200

/** 当前 Unix 秒。 */
function nowSeconds() {
  return Math.floor(Date.now() / 1000)
}

/** 解析 JSON，为空或不合法时返回 null。 */
function parseJson(raw) {
  if (!raw) {
    return null
  }
  try {
    return JSON.parse(raw)
  } catch {
    return null
  }
}

/** 是否为普通对象。 */
function isRecord(value) {
  return typeof value === "object" && value !== null && !Array.isArray(value)
}

/** 取数组里的字符串项，不是数组时为空。 */
function stringList(value) {
  return Array.isArray(value) ? value.filter((item) => typeof item === "string") : []
}

/** 在末尾追加一个不重复的 id，超出上限丢最旧的。 */
function remember(list, id) {
  return list.includes(id) ? list : [...list, id].slice(-HISTORY_LIMIT)
}

/** 剔除缺少必要字段的清单项。 */
function readDefinitions(value) {
  return (Array.isArray(value) ? value : []).filter(
    (item) =>
      isRecord(item) &&
      typeof item.id === "string" &&
      typeof item.key === "string" &&
      isRecord(item.trigger) &&
      Array.isArray(item.questions),
  )
}

/** 失败是否值得稍后重发：没到服务端、408、429 与 5xx。 */
function isRetryable(error) {
  return (
    !(error instanceof VerhubApiError) ||
    error.status === 408 ||
    error.status === 429 ||
    error.status >= 500
  )
}

/** 属性条件是否全部满足：同类型且相等，缺少的键不满足。 */
function matchesProperties(conditions, properties) {
  return Object.entries(conditions ?? {}).every(
    ([key, expected]) =>
      Object.prototype.hasOwnProperty.call(properties, key) && properties[key] === expected,
  )
}

/**
 * 给存储加一层内存兜底：写不进去或抛错时，本进程内仍能读到最新值。
 *
 * @param {{read: Function, write: Function, remove: Function}} storage 实际的存储
 */
function withFallback(storage) {
  const overlay = new Map()
  const readSafe = (key) => {
    try {
      return storage.read(key)
    } catch {
      return null
    }
  }
  const apply = (key, value, action) => {
    try {
      action()
    } catch {
      /* 由下面的回读判断是否写入 */
    }
    if (readSafe(key) === value) {
      overlay.delete(key)
    } else {
      overlay.set(key, value)
    }
  }
  return {
    read: (key) => (overlay.has(key) ? (overlay.get(key) ?? null) : readSafe(key)),
    write: (key, value) => apply(key, value, () => storage.write(key, value)),
    remove: (key) => apply(key, null, () => storage.remove(key)),
  }
}

/**
 * 快速调查：拉取清单、匹配触发条件、决定何时展示，并负责提交与补发。
 *
 * 一个实例对应一个项目；换绑项目时 dispose() 后重建。
 */
class SurveyManager {
  /**
   * @param {HttpClient} http 底层 HTTP 客户端
   * @param {EventQueue} queue 事件队列，提供匿名标识、采集状态与本地存储
   * @param {string | undefined} projectKey 绑定的项目标识；未绑定时不发任何请求
   * @param {{handler: Function | null, options: object, startedProjects: Set<string>}} registration 接入方登记的回调与选项
   */
  constructor(http, queue, projectKey, registration) {
    this.http = http
    this.queue = queue
    this.projectKey = projectKey
    this.registration = registration
    this.storage = withFallback(queue.surveyStorage())
    this.cache = null
    this.inflight = null
    this.failure = null
    this.waiting = null
    this.draining = null
    /** 大于 0 时不补发。 */
    this.paused = 0
    this.submitted = new Set()
    this.submitting = new Map()
    /** 提交途中收到的关闭，提交被拒时再记录。 */
    this.closing = new Set()
    /** 每次退出采集加一，退出前发生的事件不再参与匹配。 */
    this.generation = 0
    this.disposed = false
  }

  /** 是否仍对应给定的队列与项目。 */
  boundTo(queue, projectKey) {
    return this.queue === queue && this.projectKey === projectKey
  }

  /** 停用本实例：取消等待中的展示，之后不再匹配与拉取。已交出去的调查仍可提交。 */
  dispose() {
    this.disposed = true
    this.cancelWaiting()
  }

  /** 补发待发答卷、拉取清单并匹配启动触发；未登记回调或采集未激活时是空操作。 */
  async start() {
    if (!this.registration.handler || !this.active()) {
      return
    }
    void this.drain()

    await this.list()
  }

  /** 用就绪的清单匹配启动触发；没登记回调或该项目已匹配过时是空操作。 */
  matchStartup(list) {
    const { handler, startedProjects } = this.registration
    if (!handler || !this.active() || !this.projectKey || startedProjects.has(this.projectKey)) {
      return
    }
    startedProjects.add(this.projectKey)
    this.offer(
      list.data.filter((survey) => survey.trigger.type === "startup"),
      list.cooldown_seconds,
    )
  }

  /**
   * 用一次事件匹配调查，立即返回。清单还在加载时会等加载完再匹配。
   *
   * @param {string} name 事件名，比较前去首尾空白并转小写
   * @param {object} [properties] 事件属性
   */
  onEvent(name, properties) {
    if (!this.registration.handler || !this.active()) {
      return
    }
    void this.matchEvent(name.trim().toLowerCase(), { ...properties })
  }

  /**
   * @param {string} key 调查标识，比较前去首尾空白并转小写
   * @returns {Promise<object | null>} 可以展示的调查；没有资格、已提交、已关闭或取不到清单时为 null
   */
  async get(key) {
    const wanted = key.trim().toLowerCase()
    const survey = (await this.list())?.data.find((item) => item.key === wanted)
    if (!survey || !this.active() || this.readState().closed.includes(survey.id)) {
      return null
    }
    return this.present(survey)
  }

  /** 取消等待中的延迟展示。 */
  cancelWaiting() {
    if (this.waiting) {
      clearTimeout(this.waiting)
      this.waiting = null
    }
  }

  /** 退出采集或撤回同意：删除调查的全部本地状态。 */
  wipe() {
    this.generation += 1
    this.cancelWaiting()
    this.submitted.clear()
    this.resetIdentity()
    this.storage.remove(SURVEY_STATE_KEY)
  }

  /** 匿名标识已更换：丢弃清单与待发答卷，保留展示记录。 */
  resetIdentity() {
    this.cache = null
    this.storage.remove(SURVEY_CACHE_KEY)
    this.storage.remove(SURVEY_OUTBOX_KEY)
  }

  /** 丢弃待发答卷。 */
  clearOutbox() {
    this.storage.remove(SURVEY_OUTBOX_KEY)
  }

  /** 补发待发答卷。遇到暂时性失败即停，其余失败的答卷直接丢弃。 */
  drain() {
    if (!this.draining) {
      this.draining = this.sendOutbox().finally(() => {
        this.draining = null
      })
    }
    return this.draining
  }

  /**
   * 执行 `request`，期间不补发答卷；开始前等正在发送的那一份结束。
   *
   * @template T
   * @param {() => Promise<T>} request 要执行的请求
   * @returns {Promise<T>}
   */
  async withoutResend(request) {
    this.paused += 1
    try {
      if (this.draining) {
        await this.draining
      }
      return await request()
    } finally {
      this.paused -= 1
    }
  }

  /** 从最旧的一份开始逐份补发。 */
  async sendOutbox() {
    while (this.active() && this.paused === 0) {
      const entry = this.readOutbox()[0]
      if (!entry) {
        return
      }
      try {
        await this.post(entry)
      } catch (error) {
        if (isRetryable(error)) {
          return
        }
      }
      this.writeOutbox(
        this.readOutbox().filter(
          (item) =>
            item.survey_id !== entry.survey_id || item.body.distinct_id !== entry.body.distinct_id,
        ),
      )
    }
  }

  /** 当前是否可以拉取与展示。 */
  active() {
    return !this.disposed && Boolean(this.projectKey) && this.queue.active()
  }

  /** 拼出拉取清单用的上下文。 */
  context(distinctId) {
    const version = this.registration.options.version || this.http.appVersion || undefined
    const locale = this.registration.options.locale
    const platform = this.http.platform || undefined
    return {
      distinctId,
      version,
      locale,
      platform,
      id: JSON.stringify([this.projectKey, distinctId, version, locale, platform]),
    }
  }

  /** 取当前可用的清单，就绪时顺带匹配启动触发；取不到时为 null。 */
  async list() {
    const list = await this.loadList()
    if (list) {
      this.matchStartup(list)
    }
    return list
  }

  /**
   * 取当前可用的清单，缓存缺失、过期或上下文变化时才请求，并发共用同一个请求。
   *
   * @returns 清单；采集未激活，或拉取失败又没有旧缓存时为 null
   */
  async loadList() {
    for (;;) {
      const distinctId = this.active() ? this.queue.currentDistinctId() : null
      if (!distinctId) {
        return null
      }
      const context = this.context(distinctId)
      const cache = this.readCache(context.id)
      const now = nowSeconds()
      if (cache && now < cache.expires_at && cache.expires_at - now <= MAX_TTL_SECONDS) {
        return cache
      }
      if (
        this.failure?.context === context.id &&
        Math.abs(now - this.failure.at) < RETRY_AFTER_SECONDS
      ) {
        return cache
      }
      if (this.inflight?.context !== context.id) {
        this.inflight = { context: context.id, promise: this.fetchList(context) }
      }
      await this.inflight.promise
    }
  }

  /** 拉一次清单并写入缓存；失败只做记录，不抛错。 */
  async fetchList(context) {
    try {
      const response = await this.http.request("GET", "/public/{projectKey}/surveys", {
        pathParams: { projectKey: this.projectKey ?? "" },
        query: {
          distinct_id: context.distinctId,
          version: context.version,
          locale: context.locale,
          platform: context.platform,
        },
      })
      if (!isRecord(response) || !Array.isArray(response.data)) {
        throw new VerhubError("调查清单的响应格式不正确")
      }
      this.failure = null
      // 途中退出采集、换了标识或换绑项目的结果不再有效。
      if (!this.active() || this.currentContextId() !== context.id) {
        return
      }
      const ttl =
        typeof response.ttl_seconds === "number" ? response.ttl_seconds : DEFAULT_TTL_SECONDS
      this.cache = {
        context: context.id,
        expires_at:
          nowSeconds() + Math.floor(Math.min(Math.max(ttl, MIN_TTL_SECONDS), MAX_TTL_SECONDS)),
        cooldown_seconds: Number(response.cooldown_seconds) || 0,
        data: readDefinitions(response.data),
      }
      this.storage.write(SURVEY_CACHE_KEY, JSON.stringify(this.cache))
      this.pruneCounts(this.cache.data)
      void this.drain()
    } catch {
      this.failure = { context: context.id, at: nowSeconds() }
    } finally {
      if (this.inflight?.context === context.id) {
        this.inflight = null
      }
    }
  }

  /** 当前上下文的比较键；采集未激活时为 null。 */
  currentContextId() {
    const distinctId = this.queue.currentDistinctId()
    return distinctId ? this.context(distinctId).id : null
  }

  /** 等清单就绪后累计命中次数，达到次数的交给展示判定。 */
  async matchEvent(name, properties) {
    const generation = this.generation
    const list = await this.list()
    if (!list || !this.registration.handler || generation !== this.generation) {
      return
    }

    const state = this.readState()
    const matched = list.data.filter(
      ({ id, trigger }) =>
        !state.shown.includes(id) &&
        !state.closed.includes(id) &&
        trigger.type === "event" &&
        trigger.event === name &&
        matchesProperties(trigger.properties, properties),
    )
    if (matched.length === 0) {
      return
    }

    for (const survey of matched) {
      state.counts[survey.id] = (state.counts[survey.id] ?? 0) + 1
    }
    this.writeState(state)

    this.offer(
      matched.filter((survey) => (state.counts[survey.id] ?? 0) >= (survey.trigger.count ?? 1)),
      list.cooldown_seconds,
    )
  }

  /** 从同时命中的调查里取第一条可展示的，按其延迟展示。 */
  offer(candidates, cooldownSeconds) {
    if (this.waiting || !this.active()) {
      return
    }
    const state = this.readState()
    const survey = candidates.find((item) => this.canShow(item, state, cooldownSeconds))
    if (!survey) {
      return
    }

    const delaySeconds = survey.trigger.delay_seconds ?? 0
    if (delaySeconds <= 0) {
      this.show(survey, cooldownSeconds)
      return
    }
    this.waiting = setTimeout(() => {
      this.waiting = null
      this.show(survey, cooldownSeconds)
    }, delaySeconds * 1000)
    // Node 下等待展示不应吊住进程退出。
    if (this.waiting && typeof this.waiting.unref === "function") {
      this.waiting.unref()
    }
  }

  /** 是否满足自动展示的全部条件：没展示过、没关闭过、不在冷却中。 */
  canShow(survey, state, cooldownSeconds) {
    if (!this.registration.handler || !this.active()) {
      return false
    }
    if (state.shown.includes(survey.id) || state.closed.includes(survey.id)) {
      return false
    }
    const elapsed = state.last_shown_at === null ? -1 : nowSeconds() - state.last_shown_at
    return elapsed < 0 || elapsed >= cooldownSeconds
  }

  /** 重新读取本地状态再判定一次，通过则记录展示并调用回调。 */
  show(survey, cooldownSeconds) {
    const state = this.readState()
    const { handler } = this.registration
    if (!handler || !this.canShow(survey, state, cooldownSeconds)) {
      return
    }
    state.shown = remember(state.shown, survey.id)
    state.last_shown_at = nowSeconds()
    this.writeState(state)
    this.report("survey_shown", survey)

    const onError = (error) => {
      console.error("verhub: onSurvey 回调抛错", error)
    }
    try {
      Promise.resolve(handler(this.present(survey))).catch(onError)
    } catch (error) {
      onError(error)
    }
  }

  /** 包装成交给接入方的调查对象，方法可以脱离对象单独调用。 */
  present(survey) {
    const { id, key, title, questions } = survey
    const context = { ...this.registration.options }
    return {
      id,
      key,
      title,
      description: survey.description ?? null,
      locale: survey.locale ?? null,
      questions,
      submit: (answers) => this.submit(survey, answers, context),
      dismiss: () => this.dismiss(survey),
    }
  }

  /** 提交答案，进行中的重复提交共用同一个结果。 */
  submit(survey, answers, context) {
    const pending = this.submitting.get(survey.id)
    if (pending) {
      return pending
    }
    const promise = this.sendAnswers(survey, answers, context).finally(() => {
      this.submitting.delete(survey.id)
      // 提交成功时已记为关闭，这里只对被拒的提交生效。
      if (this.closing.delete(survey.id)) {
        this.dismiss(survey)
      }
    })
    this.submitting.set(survey.id, promise)
    return promise
  }

  /** 发送答案；暂时性失败转为待发，答案不合法时抛错。 */
  async sendAnswers(survey, answers, context) {
    const distinctId = this.queue.currentDistinctId()
    if (!distinctId || !this.projectKey || this.submitted.has(survey.id)) {
      return
    }
    const entry = {
      project_key: this.projectKey,
      survey_id: survey.id,
      // 固定成当下的内容，之后改动 answers 不影响补发。
      body: JSON.parse(
        JSON.stringify(
          compact({
            distinct_id: distinctId,
            answers,
            locale: context.locale,
            app_version: this.http.appVersion || context.version,
          }),
        ),
      ),
    }
    this.reportShownOnce(survey)

    try {
      await this.post(entry)
    } catch (error) {
      if (isRetryable(error)) {
        // 途中退出或换了标识时不再留存答卷。
        if (this.queue.currentDistinctId() === distinctId) {
          this.writeOutbox([...this.readOutbox(), entry])
        }
      } else if (error.status !== 404) {
        throw error
      }
    }

    if (this.queue.active()) {
      this.submitted.add(survey.id)
      this.close(survey)
      this.report("survey_submitted", survey)
    }
  }

  /** 记录关闭。 */
  dismiss(survey) {
    if (this.submitting.has(survey.id)) {
      this.closing.add(survey.id)
      return
    }
    if (!this.queue.active() || this.readState().closed.includes(survey.id)) {
      return
    }
    this.reportShownOnce(survey)
    this.close(survey)
    this.report("survey_dismissed", survey)
  }

  /** 发送一份答卷；成功状态但响应体没有 accepted 时按暂时性失败抛错。 */
  async post(entry) {
    const response = await this.http.request(
      "POST",
      "/public/{projectKey}/surveys/{surveyId}/responses",
      {
        pathParams: { projectKey: entry.project_key, surveyId: entry.survey_id },
        body: entry.body,
      },
    )
    if (!isRecord(response) || typeof response.accepted !== "boolean") {
      throw new VerhubError("答卷提交的响应格式不正确")
    }
  }

  /** 把调查记为已提交或已关闭。 */
  close(survey) {
    const state = this.readState()
    state.closed = remember(state.closed, survey.id)
    this.writeState(state)
  }

  /** 还没报过展示的调查补报一次。 */
  reportShownOnce(survey) {
    const state = this.readState()
    if (state.shown.includes(survey.id)) {
      return
    }
    state.shown = remember(state.shown, survey.id)
    this.writeState(state)
    this.report("survey_shown", survey)
  }

  /** 上报一条调查事件；已换绑项目时不报，队列里的事件会发往新项目。 */
  report(name, survey) {
    if (!this.disposed) {
      this.queue.track(name, { survey_id: survey.id, survey_key: survey.key })
    }
  }

  /** 读取上下文相符的缓存，可能已过期；没有则为 null。 */
  readCache(context) {
    if (this.cache?.context === context && nowSeconds() < this.cache.expires_at) {
      return this.cache
    }
    const stored = parseJson(this.storage.read(SURVEY_CACHE_KEY))
    if (
      isRecord(stored) &&
      stored.context === context &&
      typeof stored.expires_at === "number" &&
      typeof stored.cooldown_seconds === "number"
    ) {
      this.cache = {
        context,
        expires_at: stored.expires_at,
        cooldown_seconds: stored.cooldown_seconds,
        data: readDefinitions(stored.data),
      }
    }
    return this.cache?.context === context ? this.cache : null
  }

  /** 读取展示记录，内容不合法的部分按空处理。 */
  readState() {
    const stored = parseJson(this.storage.read(SURVEY_STATE_KEY))
    const raw = isRecord(stored) ? stored : {}
    const counts = isRecord(raw.counts) ? Object.entries(raw.counts) : []
    return {
      shown: stringList(raw.shown),
      closed: stringList(raw.closed),
      counts: Object.fromEntries(counts.filter((item) => typeof item[1] === "number")),
      last_shown_at: typeof raw.last_shown_at === "number" ? raw.last_shown_at : null,
    }
  }

  /** 写入展示记录。 */
  writeState(state) {
    this.storage.write(SURVEY_STATE_KEY, JSON.stringify(state))
  }

  /** 清掉清单里已不存在的调查的计数。 */
  pruneCounts(surveys) {
    const state = this.readState()
    const stale = Object.keys(state.counts).filter((id) => !surveys.some((item) => item.id === id))
    if (stale.length === 0) {
      return
    }
    for (const id of stale) {
      delete state.counts[id]
    }
    this.writeState(state)
  }

  /** 读取待发答卷，按存入顺序。 */
  readOutbox() {
    const stored = parseJson(this.storage.read(SURVEY_OUTBOX_KEY))
    return (Array.isArray(stored) ? stored : []).filter(
      (item) =>
        isRecord(item) &&
        typeof item.project_key === "string" &&
        typeof item.survey_id === "string" &&
        isRecord(item.body),
    )
  }

  /** 写入待发答卷，超出上限丢最旧的。 */
  writeOutbox(entries) {
    if (entries.length === 0) {
      this.storage.remove(SURVEY_OUTBOX_KEY)
    } else {
      this.storage.write(SURVEY_OUTBOX_KEY, JSON.stringify(entries.slice(-OUTBOX_LIMIT)))
    }
  }
}

/**
 * 公开接口，不需要凭据。
 *
 * 项目作用域的方法用客户端绑定的 projectKey，不再逐次收项目参数。
 */
class PublicApi {
  /**
   * @param {HttpClient} http 底层 HTTP 客户端
   * @param {object} [analytics] 事件采集配置；省略则用默认值（设备级持久化 + 本地队列）
   */
  constructor(http, analytics = {}) {
    this.http = http
    this.analyticsOptions = analytics
    this.queue = null
    /** 用过的全部队列，按命名空间索引。 */
    this.queues = new Map()
    /** 首次使用调查时才建立。 */
    this.surveys = null
    this.surveyRegistration = { handler: null, options: {}, startedProjects: new Set() }
    http.onProjectKeyChange(() => {
      if (this.queue) {
        this.events().scheduleFlush()
      }
      if (this.surveys) {
        void this.surveyManager().start()
      }
    })
  }

  /**
   * @param {{locale?: string}} [options] 语言偏好。命中项目注册的语言且该语言译文填了
   *   对应字段时，`name` / `description` 返回译文，返回体的 `locale` 标出实际语言；
   *   否则回落项目自身的值。提交的语言没命中注册语言时，返回体另带 `locale_message` 提示。
   */
  getProject(options = {}) {
    return this.http.request("GET", "/public/{projectKey}", {
      pathParams: { projectKey: this.http.requireProjectKey() },
      query: { locale: options.locale },
    })
  }

  /**
   * @param {{limit?: number, offset?: number, locale?: string}} [options] 分页参数与语言偏好。
   *   `locale` 命中项目注册的语言且该版本有译文时，`title` / `content` 返回译文，
   *   返回项的 `locale` 标出实际语言；否则回落版本自身的内容（`locale` 为 null）。
   *   提交的语言没命中注册语言时，返回项另带 `locale_message` 提示。
   */
  listVersions(options = {}) {
    return this.http.request("GET", "/public/{projectKey}/versions", {
      pathParams: { projectKey: this.http.requireProjectKey() },
      query: { limit: options.limit, offset: options.offset, locale: options.locale },
    })
  }

  /**
   * @param {{locale?: string}} [options] 语言偏好，语义同 `listVersions`
   * @returns 最新正式版本
   */
  getLatestVersion(options = {}) {
    return this.http.request("GET", "/public/{projectKey}/versions/latest", {
      pathParams: { projectKey: this.http.requireProjectKey() },
      query: { locale: options.locale },
    })
  }

  /**
   * @param {{locale?: string}} [options] 语言偏好，语义同 `listVersions`
   * @returns 最新 preview 版本；没有则为 null
   */
  getLatestPreviewVersion(options = {}) {
    return this.http.request("GET", "/public/{projectKey}/versions/latest-preview", {
      pathParams: { projectKey: this.http.requireProjectKey() },
      query: { locale: options.locale },
    })
  }

  /**
   * @param {string} version 版本号，如 `1.2.0`
   * @param {{locale?: string}} [options] 语言偏好，语义同 `listVersions`
   */
  getVersion(version, options = {}) {
    return this.http.request("GET", "/public/{projectKey}/versions/by-version/{version}", {
      pathParams: { projectKey: this.http.requireProjectKey(), version },
      query: { locale: options.locale },
    })
  }

  /**
   * 提交当前版本并检查更新。
   *
   * current_version 与 current_comparable_version 至少提供一个。只给
   * current_version 时服务端按版本号查库取其登记的可比较版本号，该版本未登记
   * 会返回 400；两者都给时以 current_comparable_version 为准。
   *
   * @param {{current_version?: string, current_comparable_version?: string, include_preview?: boolean, locale?: string}} options 当前版本与比较选项。
   *   `locale` 命中项目注册的语言时，响应里 latest_version / latest_preview_version /
   *   target_version 三个版本对象的 title 与 content 都返回对应译文。
   */
  checkUpdate(options) {
    return this.http.request("POST", "/public/{projectKey}/versions/check-update", {
      pathParams: { projectKey: this.http.requireProjectKey() },
      body: compact(Object.assign({}, options)),
    })
  }

  /**
   * @param {{limit?: number, offset?: number, platform?: string, version?: string, locale?: string}} [options]
   *   分页、平台、客户端版本号与语言偏好。
   *   `version` 不传时，所有设了可见版本范围的公告都不会返回；
   *   `locale` 未注册或该公告无译文时回落到默认内容（返回项的 `locale` 为 null），
   *   未注册时返回项另带 `locale_message` 提示。
   */
  listAnnouncements(options = {}) {
    return this.http.request("GET", "/public/{projectKey}/announcements", {
      pathParams: { projectKey: this.http.requireProjectKey() },
      query: {
        limit: options.limit,
        offset: options.offset,
        platform: options.platform,
        version: options.version,
        locale: options.locale,
      },
    })
  }

  /**
   * @param {{platform?: string, version?: string, locale?: string}} [options] 平台、客户端版本号与语言偏好
   */
  getLatestAnnouncement(options = {}) {
    return this.http.request("GET", "/public/{projectKey}/announcements/latest", {
      pathParams: { projectKey: this.http.requireProjectKey() },
      query: {
        platform: options.platform,
        version: options.version,
        locale: options.locale,
      },
    })
  }

  /**
   * 取反馈提交选项，据此决定要不要显示「转发到 GitHub Issue」的勾选框。
   *
   * @returns 本项目是否开放转发，以及转发时联系方式是否必填
   */
  getFeedbackOptions() {
    return this.http.request("GET", "/public/{projectKey}/feedbacks/options", {
      pathParams: { projectKey: this.http.requireProjectKey() },
    })
  }

  /**
   * 提交用户反馈。
   *
   * forward_to_github 为 true 时联系方式必填，本地即拒绝；项目未开放转发时服务端
   * 返回 400，Issue 建失败时整条反馈不会被记录（503）。
   *
   * @param {{content: string, user_id?: string, rating?: number, contact?: string, forward_to_github?: boolean, is_hidden?: boolean, platform?: string, platform_version?: string, custom_data?: object}} input 反馈字段
   * @throws {VerhubError} 选了转发却没填 contact
   */
  createFeedback(input) {
    if (input.forward_to_github === true && !String(input.contact ?? "").trim()) {
      throw new VerhubError("转发到 GitHub Issue 需要联系方式：请先填写 contact")
    }
    return this.http.request("POST", "/public/{projectKey}/feedbacks", {
      pathParams: { projectKey: this.http.requireProjectKey() },
      body: compact(Object.assign({}, input)),
    })
  }

  /**
   * @param {{level: number, content: string, device_info?: object, custom_data?: object}} input 日志字段
   */
  uploadLog(input) {
    return this.http.request("POST", "/public/{projectKey}/logs", {
      pathParams: { projectKey: this.http.requireProjectKey() },
      body: compact(Object.assign({}, input)),
    })
  }

  // ---- 条款文档 ----

  /**
   * 列出全部条款文档的标题与最后更新时间，不含正文。
   *
   * 不作用于绑定项目，条款是实例级的。
   */
  listTerms() {
    return this.http.request("GET", "/public/terms")
  }

  /**
   * 取条款文档正文（Markdown）。实例未自定义时返回内置正文。
   *
   * @param {"privacy-policy" | "sdk-compliance"} slug 文档标识
   */
  getTerms(slug) {
    return this.http.request("GET", "/public/terms/{slug}", { pathParams: { slug } })
  }

  // ---- 事件采集 ----

  /**
   * 记录一次用户行为，入队即返回，不发起网络请求。
   *
   * 事件名无需预先登记，服务端第一次收到就自动建立定义。建议用小写下划线形式
   * （`checkout_clicked`）；服务端归一化为小写，只接受字母、数字、下划线、点、
   * 连字符与冒号。
   *
   * 队列满 batchSize 条或每 flushIntervalMs 毫秒发送一次；发送失败按指数退避
   * 重试，每条事件带幂等键。未同意、已退出、命中 GPC/DNT 或采集被关闭时本调用
   * 是空操作。
   *
   * @param {string} name 事件名
   * @param {object} [properties] 自定义属性，按属性统计只看第一层
   */
  track(name, properties) {
    this.events().track(name, properties)
    this.surveys?.onEvent(name, properties)
  }

  /** 立即发送队列里的所有事件与待补发的调查答卷。页面卸载前调用可以避免丢掉最后一批。 */
  async flush() {
    await Promise.all([this.events().flush(), this.surveys?.drain()])
  }

  /** 停止采集、丢弃待发队列、删除本地匿名标识与调查记录，并把退出标记写入本地。 */
  optOut() {
    this.events().optOut()
    this.surveys?.wipe()
  }

  /** 撤销退出，并生成一个新的匿名标识。 */
  optIn() {
    this.events().optIn()
    this.surveys?.resetIdentity()
    void this.surveys?.start()
  }

  /** @returns {boolean} 当前是否处于退出状态 */
  hasOptedOut() {
    return this.events().hasOptedOut()
  }

  /**
   * requireConsent 模式下开闸。在此之前 SDK 不采集、不写盘，含匿名标识的生成。
   */
  grantConsent() {
    this.events().grantConsent()
    void this.surveys?.start()
  }

  /** 撤回同意，等价于 optOut() 并回到未同意状态。 */
  revokeConsent() {
    this.events().revokeConsent()
    this.surveys?.wipe()
  }

  /** 换一个新的匿名标识，切断与既往事件序列的关联。保持采集开启。 */
  resetIdentity() {
    this.events().resetIdentity()
    this.surveys?.resetIdentity()
  }

  /** 当前的匿名标识；未采集状态下为 null。 */
  get distinctId() {
    return this.events().currentDistinctId()
  }

  // ---- 快速调查 ----

  /**
   * 登记调查的展示回调。满足后台设定的触发条件时，SDK 把调查交给回调，由你显示出来。
   *
   * 登记一次即可，再次调用会替换之前的回调。每条调查对每个使用者最多自动展示一次。
   * 采集未激活（未同意、已退出等）时不会触发，激活后自动开始。
   *
   * 调查对象含 id、key、title、description、locale、questions，以及两个方法：
   * submit(answers) 提交答案（答案不合法时抛 status 为 400 的 VerhubApiError，403 等其他
   * 不可重试的 4xx 同样抛出；断网时自动稍后补发）；dismiss() 表示使用者关掉了调查，关掉之后
   * 仍可 submit()。
   *
   * @param {((survey: object) => void | Promise<void>) | null} handler 展示调查的回调；传 null 取消登记
   * @param {{locale?: string, version?: string}} [options]
   *   语言与应用版本（默认取 appIdentifier 里的版本），省略的项沿用上一次给的值
   */
  onSurvey(handler, options = {}) {
    this.surveyRegistration.handler = handler
    this.mergeSurveyOptions(options)
    if (handler) {
      void this.surveyManager().start()
    } else {
      this.surveys?.cancelWaiting()
    }
  }

  /**
   * 主动取一条调查，适合放在「参与调查」按钮后面。不受自动展示的间隔与次数限制。
   *
   * 不会因网络问题抛错。
   *
   * @param {string} key 后台填写的调查标识
   * @param {{locale?: string, version?: string}} [options] 语言与应用版本，省略的项沿用上一次给的值
   * @returns {Promise<object | null>} 调查对象，形状同 onSurvey；已提交、已关闭、不符合投放条件或暂时取不到时为 null
   */
  getSurvey(key, options = {}) {
    this.mergeSurveyOptions(options)
    return this.surveyManager().get(key)
  }

  /**
   * 导出本机匿名标识下的全部事件明细与调查答卷（GDPR Art.15 / Art.20）。
   *
   * @param {string} [distinctId] 省略则用当前标识
   */
  exportMyData(distinctId) {
    return this.http.request("GET", "/public/{projectKey}/events/me", {
      pathParams: { projectKey: this.http.requireProjectKey() },
      query: { distinct_id: this.requireDistinctId(distinctId) },
    })
  }

  /**
   * 删除本机匿名标识下的全部事件明细与调查答卷（GDPR Art.17）。小时汇总不在删除范围内。
   * 删的是本机标识时，成功后一并丢弃本地还没交上去的答卷。
   *
   * @param {string} [distinctId] 省略则用当前标识
   */
  deleteMyData(distinctId) {
    const projectKey = this.http.requireProjectKey()
    const id = this.requireDistinctId(distinctId)
    const queue = this.events()
    const surveys = this.surveys
    const request = async () => {
      const result = await this.http.request("DELETE", "/public/{projectKey}/events/me", {
        pathParams: { projectKey },
        query: { distinct_id: id },
      })
      if (queue.clearSurveyOutbox(id)) {
        surveys?.clearOutbox()
      }
      return result
    }
    return surveys ? surveys.withoutResend(request) : request()
  }

  /**
   * 直接发一批事件，绕过本地队列。常规入口是 track()。
   *
   * @param {{distinct_id: string, session_id?: string, app_version?: string, events: Array<object>}} payload
   *   单批上限 50；app_version 省略时取 appIdentifier 里的版本
   */
  ingestEvents(payload) {
    return this.postEvents(payload, this.http.requireProjectKey())
  }

  /**
   * @param {object} payload 一批事件
   * @param {string} projectKey 发往的项目
   */
  postEvents(payload, projectKey) {
    return this.http.request("POST", "/public/{projectKey}/events", {
      pathParams: { projectKey },
      body: compact(
        Object.assign({}, payload, {
          app_version: payload.app_version || this.http.appVersion || undefined,
        }),
      ),
    })
  }

  /** 合并调查选项，省略的项保持原值。 */
  mergeSurveyOptions(options) {
    const { locale, version } = options
    Object.assign(this.surveyRegistration.options, compact({ locale, version }))
  }

  /** 取当前项目的调查管理器；项目或本地状态的命名空间变化时重建，回调与选项保留。 */
  surveyManager() {
    const queue = this.events()
    const projectKey = this.http.projectKey
    if (!this.surveys?.boundTo(queue, projectKey)) {
      this.surveys?.dispose()
      this.surveys = new SurveyManager(this.http, queue, projectKey, this.surveyRegistration)
    }
    return this.surveys
  }

  /**
   * 当前项目的事件队列，首次访问时才建，每个命名空间一个。
   *
   * 换绑后旧项目的事件留在原处，绑定回去时补发。
   */
  events() {
    const namespace =
      (this.analyticsOptions && this.analyticsOptions.namespace) ||
      analyticsNamespace(this.http.baseUrl, this.http.projectKey)

    if (this.queue && this.queue.namespace === namespace) {
      return this.queue
    }
    const known = this.queues.get(namespace)
    if (known) {
      known.resume()
    }
    this.queue =
      known ||
      new EventQueue(
        namespace,
        (payload, projectKey) =>
          this.postEvents(payload, projectKey || this.http.requireProjectKey()),
        this.analyticsOptions,
        (payload, projectKey) => this.beaconEvents(payload, projectKey),
        () => this.http.projectKey,
      )
    this.queues.set(namespace, this.queue)
    return this.queue
  }

  /**
   * 页面卸载时用 navigator.sendBeacon 把队列送出去，非浏览器环境返回 false。
   *
   * beacon 设不了请求头，平台与系统版本改走请求体。
   *
   * @param {object} payload 一批事件
   * @param {string} [projectKey] 发往的项目
   * @returns {boolean} 浏览器是否接下了这次投递
   */
  beaconEvents(payload, projectKey) {
    if (typeof navigator === "undefined" || typeof navigator.sendBeacon !== "function") {
      return false
    }
    if (!projectKey) {
      return false
    }

    const body = compact(
      Object.assign({}, payload, {
        platform: this.http.platform || undefined,
        platform_version: this.http.platformVersion || undefined,
        app_version: this.http.appVersion || undefined,
      }),
    )

    try {
      const url = this.http.resolveUrl("/public/{projectKey}/events", { projectKey })
      const blob = new Blob([JSON.stringify(body)], { type: "application/json" })
      return navigator.sendBeacon(url, blob)
    } catch {
      return false
    }
  }

  /**
   * @param {string} [explicit] 显式指定的匿名标识
   * @returns {string}
   * @throws {VerhubError} 没有可用的匿名标识
   */
  requireDistinctId(explicit) {
    const id = explicit || this.events().currentDistinctId()
    if (!id) {
      throw new VerhubError("没有可用的匿名标识：事件采集未启用或已退出。可显式传入 distinctId。")
    }
    return id
  }
}

/**
 * 管理接口，全部需要凭据。
 *
 * 凭据可以是 `POST /auth/login` 拿到的管理员 JWT，也可以是后台签发的长期
 * API Key（vh_ 前缀）。网页里只用 public 命名空间，不要把管理凭据打进浏览器产物。
 *
 * 项目作用域的方法用客户端绑定的 projectKey，不再逐次收项目参数。
 */
class AdminApi {
  /**
   * @param {HttpClient} http 底层 HTTP 客户端
   */
  constructor(http) {
    this.http = http
  }

  // ---- 项目 ----

  /**
   * @param {{limit?: number, offset?: number}} [options] 分页参数
   */
  listProjects(options = {}) {
    return this.http.request("GET", "/admin/projects", {
      query: { limit: options.limit, offset: options.offset },
      auth: true,
    })
  }

  /**
   * 创建项目。input.project_key 是新项目标识，省略则用客户端绑定的那个。
   *
   * @param {object} input 项目字段
   */
  createProject(input) {
    return this.http.request("POST", "/admin/projects", {
      body: compact(
        Object.assign({}, input, {
          project_key: input.project_key || this.http.requireProjectKey(),
        }),
      ),
      auth: true,
    })
  }

  /**
   * @returns 绑定项目的详情
   */
  getProject() {
    return this.http.request("GET", "/admin/projects/{projectKey}", {
      pathParams: { projectKey: this.http.requireProjectKey() },
      auth: true,
    })
  }

  /**
   * 更新绑定的项目。提交 project_key 会改键；改键后旧 key 会自动登记为别名并继续
   * 指向本项目（旧 key 仍可访问），但客户端应 setProjectKey 切到新 key。
   *
   * @param {object} input 要改的字段
   */
  updateProject(input) {
    return this.http.request("PATCH", "/admin/projects/{projectKey}", {
      pathParams: { projectKey: this.http.requireProjectKey() },
      body: compact(Object.assign({}, input)),
      auth: true,
    })
  }

  /**
   * @returns 删除结果
   */
  deleteProject() {
    return this.http.request("DELETE", "/admin/projects/{projectKey}", {
      pathParams: { projectKey: this.http.requireProjectKey() },
      auth: true,
    })
  }

  /** 列出绑定项目的别名（改名保留的旧 Project Key）。 */
  listProjectAliases() {
    return this.http.request("GET", "/admin/projects/{projectKey}/aliases", {
      pathParams: { projectKey: this.http.requireProjectKey() },
      auth: true,
    })
  }

  /**
   * 删除一个别名。删除后旧 key 不再指向本项目，此后以它访问会 404。
   *
   * @param {string} alias 要删除的别名（旧 Project Key）
   */
  deleteProjectAlias(alias) {
    return this.http.request("DELETE", "/admin/projects/{projectKey}/aliases/{alias}", {
      pathParams: { projectKey: this.http.requireProjectKey(), alias },
      auth: true,
    })
  }

  /**
   * 列出绑定项目注册的语言。只有注册过的语言能存公告译文，也只有它们的偏好
   * 会被公开接口认账——公开端收到未注册的语言偏好时返回公告的默认内容。
   */
  listProjectLocales() {
    return this.http.request("GET", "/admin/projects/{projectKey}/locales", {
      pathParams: { projectKey: this.http.requireProjectKey() },
      auth: true,
    })
  }

  /**
   * 注册一个语言。已注册（大小写不敏感）时只更新展示名，不会新建第二行。
   *
   * @param {{locale: string, aliases?: string[], label?: string}} input
   *   语言标签、同义标签与展示名。同义标签让多个写法指向同一份译文
   *   （主标签 en 列出 en-US、en-GB）；与本项目其它语言相撞会 400。
   */
  createProjectLocale(input) {
    return this.http.request("POST", "/admin/projects/{projectKey}/locales", {
      pathParams: { projectKey: this.http.requireProjectKey() },
      body: compact(Object.assign({}, input)),
      auth: true,
    })
  }

  /**
   * 修改已注册的语言，缺省字段保持原值。改主标签时本项目下该语言的译文随之迁移，
   * 客户端若仍会提交旧标签，把它放进 aliases。
   *
   * @param {string} locale 要修改的语言标签（主标签或同义标签），匹配规则同公开端
   * @param {{locale?: string, aliases?: string[], label?: string|null}} input
   *   新主标签、整体替换的同义标签列表（空数组即清空）与展示名（null 或空串即清空）
   */
  updateProjectLocale(locale, input) {
    return this.http.request("PATCH", "/admin/projects/{projectKey}/locales/{locale}", {
      pathParams: { projectKey: this.http.requireProjectKey(), locale },
      body: compact(Object.assign({}, input)),
      auth: true,
    })
  }

  /**
   * 注销一个语言。已录入的公告译文不会被删除，只是暂时不可达，重新注册即恢复。
   *
   * @param {string} locale 要注销的语言标签（主标签或同义标签），匹配规则同公开端
   */
  deleteProjectLocale(locale) {
    return this.http.request("DELETE", "/admin/projects/{projectKey}/locales/{locale}", {
      pathParams: { projectKey: this.http.requireProjectKey(), locale },
      auth: true,
    })
  }

  /** @returns 项目总数 */
  getProjectStatistics() {
    return this.http.request("GET", "/admin/projects/statistics", { auth: true })
  }

  /**
   * @param {string} repoUrl GitHub 仓库地址
   * @returns 可直接用于建项目的字段草稿
   */
  previewGithubRepo(repoUrl) {
    return this.http.request("GET", "/admin/projects/github-repo-preview", {
      query: { repo_url: repoUrl },
      auth: true,
    })
  }

  // ---- 版本 ----

  /**
   * @param {{limit?: number, offset?: number}} [options] 分页参数
   */
  listVersions(options = {}) {
    return this.http.request("GET", "/admin/projects/{projectKey}/versions", {
      pathParams: { projectKey: this.http.requireProjectKey() },
      query: { limit: options.limit, offset: options.offset },
      auth: true,
    })
  }

  /**
   * @param {object} input 版本字段，version 与 comparable_version 必填。
   *   `translations` 是标题与更新说明的译文数组（`{locale, title?, content?}`），
   *   传了即整体替换全部译文、空数组即清空；语言须先在项目里注册。
   */
  createVersion(input) {
    return this.http.request("POST", "/admin/projects/{projectKey}/versions", {
      pathParams: { projectKey: this.http.requireProjectKey() },
      body: compact(Object.assign({}, input)),
      auth: true,
    })
  }

  /**
   * @param {string} versionId 版本记录 id
   */
  getVersion(versionId) {
    return this.http.request("GET", "/admin/projects/{projectKey}/versions/{id}", {
      pathParams: { projectKey: this.http.requireProjectKey(), id: versionId },
      auth: true,
    })
  }

  /**
   * 省略的字段保持原值；显式传 null 的字段被置空（如 download_url: null）。
   *
   * @param {string} versionId 版本记录 id
   * @param {object} input 要改的字段
   */
  updateVersion(versionId, input) {
    return this.http.request("PATCH", "/admin/projects/{projectKey}/versions/{id}", {
      pathParams: { projectKey: this.http.requireProjectKey(), id: versionId },
      body: compact(Object.assign({}, input)),
      auth: true,
    })
  }

  /**
   * 按版本号创建或更新，适合在 CI 里幂等地发版。
   *
   * 目标版本号取自路径。新建时省略 comparable_version 会由版本号推导（去掉
   * 前导 v）；更新时省略的字段保持原值。
   *
   * @param {string} version 版本号
   * @param {object} [input] 版本字段
   */
  upsertVersion(version, input = {}) {
    return this.http.request("PUT", "/admin/projects/{projectKey}/versions/by-version/{version}", {
      pathParams: { projectKey: this.http.requireProjectKey(), version },
      body: compact(Object.assign({}, input)),
      auth: true,
    })
  }

  /**
   * @param {string} versionId 版本记录 id
   */
  deleteVersion(versionId) {
    return this.http.request("DELETE", "/admin/projects/{projectKey}/versions/{id}", {
      pathParams: { projectKey: this.http.requireProjectKey(), id: versionId },
      auth: true,
    })
  }

  /** @returns 版本总量与时间跨度 */
  getVersionStatistics() {
    return this.http.request("GET", "/admin/versions/statistics", { auth: true })
  }

  /**
   * @param {{tag?: string}} [options] Release tag；省略则取最新一个
   */
  previewGithubRelease(options = {}) {
    return this.http.request(
      "GET",
      "/admin/projects/{projectKey}/versions/github-release-preview",
      {
        pathParams: { projectKey: this.http.requireProjectKey() },
        query: { tag: options.tag },
        auth: true,
      },
    )
  }

  /**
   * @returns 导入结果；已存在的版本计入 skipped
   */
  importGithubReleases() {
    return this.http.request(
      "POST",
      "/admin/projects/{projectKey}/versions/github-release-import",
      {
        pathParams: { projectKey: this.http.requireProjectKey() },
        auth: true,
      },
    )
  }

  // ---- 公告 ----

  /**
   * @param {{limit?: number, offset?: number}} [options] 分页参数
   */
  listAnnouncements(options = {}) {
    return this.http.request("GET", "/admin/projects/{projectKey}/announcements", {
      pathParams: { projectKey: this.http.requireProjectKey() },
      query: { limit: options.limit, offset: options.offset },
      auth: true,
    })
  }

  /**
   * @param {{title: string, content: string, is_pinned?: boolean, is_hidden?: boolean, platforms?: string[], author?: string, min_comparable_version?: string|null, max_comparable_version?: string|null, translations?: Array<{locale: string, title?: string|null, content?: string|null, is_hidden?: boolean}>, published_at?: number}} input
   *   公告字段。`min/max_comparable_version` 是可见版本范围（闭区间，留空即该端不限）；
   *   `translations` 传了即整体替换全部译文，语言必须先在项目里注册。
   */
  createAnnouncement(input) {
    return this.http.request("POST", "/admin/projects/{projectKey}/announcements", {
      pathParams: { projectKey: this.http.requireProjectKey() },
      body: compact(Object.assign({}, input)),
      auth: true,
    })
  }

  /**
   * @param {string} announcementId 公告 id
   */
  getAnnouncement(announcementId) {
    return this.http.request("GET", "/admin/projects/{projectKey}/announcements/{id}", {
      pathParams: { projectKey: this.http.requireProjectKey(), id: announcementId },
      auth: true,
    })
  }

  /**
   * @param {string} announcementId 公告 id
   * @param {object} input 要改的字段
   */
  updateAnnouncement(announcementId, input) {
    return this.http.request("PATCH", "/admin/projects/{projectKey}/announcements/{id}", {
      pathParams: { projectKey: this.http.requireProjectKey(), id: announcementId },
      body: compact(Object.assign({}, input)),
      auth: true,
    })
  }

  /**
   * @param {string} announcementId 公告 id
   */
  deleteAnnouncement(announcementId) {
    return this.http.request("DELETE", "/admin/projects/{projectKey}/announcements/{id}", {
      pathParams: { projectKey: this.http.requireProjectKey(), id: announcementId },
      auth: true,
    })
  }

  /** @returns 公告总数与置顶数 */
  getAnnouncementStatistics() {
    return this.http.request("GET", "/admin/announcements/statistics", { auth: true })
  }

  // ---- 反馈 ----

  /**
   * @param {{limit?: number, offset?: number, include_hidden?: boolean}} [options] 分页参数与是否包含隐藏反馈
   */
  listFeedbacks(options = {}) {
    return this.http.request("GET", "/admin/projects/{projectKey}/feedbacks", {
      pathParams: { projectKey: this.http.requireProjectKey() },
      query: {
        limit: options.limit,
        offset: options.offset,
        include_hidden: options.include_hidden,
      },
      auth: true,
    })
  }

  /**
   * 后台手动补录反馈。客户端上报请用 public.createFeedback。
   *
   * @param {object} input 反馈字段
   */
  createFeedback(input) {
    return this.http.request("POST", "/admin/projects/{projectKey}/feedbacks", {
      pathParams: { projectKey: this.http.requireProjectKey() },
      body: compact(Object.assign({}, input)),
      auth: true,
    })
  }

  /**
   * @param {string} feedbackId 反馈 id
   */
  getFeedback(feedbackId) {
    return this.http.request("GET", "/admin/projects/{projectKey}/feedbacks/{id}", {
      pathParams: { projectKey: this.http.requireProjectKey(), id: feedbackId },
      auth: true,
    })
  }

  /**
   * @param {string} feedbackId 反馈 id
   * @param {object} input 要改的字段
   */
  updateFeedback(feedbackId, input) {
    return this.http.request("PATCH", "/admin/projects/{projectKey}/feedbacks/{id}", {
      pathParams: { projectKey: this.http.requireProjectKey(), id: feedbackId },
      body: compact(Object.assign({}, input)),
      auth: true,
    })
  }

  /**
   * @param {string} feedbackId 反馈 id
   */
  deleteFeedback(feedbackId) {
    return this.http.request("DELETE", "/admin/projects/{projectKey}/feedbacks/{id}", {
      pathParams: { projectKey: this.http.requireProjectKey(), id: feedbackId },
      auth: true,
    })
  }

  /** @returns 反馈总数与平均分 */
  getFeedbackStatistics() {
    return this.http.request("GET", "/admin/feedbacks/statistics", { auth: true })
  }

  // ---- 日志 ----

  /**
   * @param {{limit?: number, offset?: number, level?: number, start_time?: number, end_time?: number}} [options] 分页、等级与时间范围
   */
  listLogs(options = {}) {
    return this.http.request("GET", "/admin/projects/{projectKey}/logs", {
      pathParams: { projectKey: this.http.requireProjectKey() },
      query: {
        limit: options.limit,
        offset: options.offset,
        level: options.level,
        start_time: options.start_time,
        end_time: options.end_time,
      },
      auth: true,
    })
  }

  /**
   * 后台手动补录日志。客户端上报请用 public.uploadLog。
   *
   * @param {object} input 日志字段
   */
  createLog(input) {
    return this.http.request("POST", "/admin/projects/{projectKey}/logs", {
      pathParams: { projectKey: this.http.requireProjectKey() },
      body: compact(Object.assign({}, input)),
      auth: true,
    })
  }

  /** @returns 各等级日志条数 */
  getLogStatistics() {
    return this.http.request("GET", "/admin/logs/statistics", { auth: true })
  }

  // ---- 事件分析 ----

  /**
   * 自动发现的事件清单。定义由采集端在第一次收到某个事件名时登记。
   *
   * @param {object} [options] 区间、分页与搜索
   */
  listEventDefinitions(options = {}) {
    return this.http.request("GET", "/admin/projects/{projectKey}/events/definitions", {
      pathParams: { projectKey: this.http.requireProjectKey() },
      query: {
        start_time: options.start_time,
        end_time: options.end_time,
        tz_offset_minutes: options.tz_offset_minutes,
        limit: options.limit,
        offset: options.offset,
        search: options.search,
        include_archived: options.include_archived,
      },
      auth: true,
    })
  }

  /**
   * 手工登记一个事件名。
   *
   * 平时用不上——定义由采集端自动发现。它是给事件名白名单（项目的
   * `event_allowlist_enabled`）准备的：开启后未登记的事件名会被拒收。
   * 已存在时服务端返回 409。
   *
   * @param {{name: string, display_name?: string, description?: string}} input
   *   事件名，以及可选的显示名与描述
   */
  createEventDefinition(input) {
    return this.http.request("POST", "/admin/projects/{projectKey}/events/definitions", {
      pathParams: { projectKey: this.http.requireProjectKey() },
      body: compact(Object.assign({}, input)),
      auth: true,
    })
  }

  /**
   * @param {string} definitionId 事件定义 id
   * @param {{display_name?: string, description?: string, archived?: boolean}} input
   *   事件名不可改——它是客户端上报时使用的键。
   */
  updateEventDefinition(definitionId, input) {
    return this.http.request(
      "PATCH",
      "/admin/projects/{projectKey}/events/definitions/{definitionId}",
      {
        pathParams: { projectKey: this.http.requireProjectKey(), definitionId },
        body: compact(Object.assign({}, input)),
        auth: true,
      },
    )
  }

  /**
   * 删除事件定义本身；明细与统计保留，下一次上报会把定义重新建回来。
   *
   * @param {string} definitionId 事件定义 id
   */
  deleteEventDefinition(definitionId) {
    return this.http.request(
      "DELETE",
      "/admin/projects/{projectKey}/events/definitions/{definitionId}",
      {
        pathParams: { projectKey: this.http.requireProjectKey(), definitionId },
        auth: true,
      },
    )
  }

  /**
   * @param {object} [options] 统计区间
   */
  getEventOverview(options = {}) {
    return this.http.request("GET", "/admin/projects/{projectKey}/events/stats/overview", {
      pathParams: { projectKey: this.http.requireProjectKey() },
      query: Object.assign({}, options),
      auth: true,
    })
  }

  /**
   * 事件量趋势。data 是总量，永远返回；给了 group_by 时额外返回拆开的 series。
   *
   * @param {object} [options] 区间、粒度与拆分维度
   */
  getEventTimeseries(options = {}) {
    return this.http.request("GET", "/admin/projects/{projectKey}/events/stats/timeseries", {
      pathParams: { projectKey: this.http.requireProjectKey() },
      query: Object.assign({}, options),
      auth: true,
    })
  }

  /**
   * 事件分布。total 是全量而非本页之和。
   *
   * @param {object} [options] dimension 为 "property" 时必须给 property_key
   */
  getEventBreakdown(options = {}) {
    return this.http.request("GET", "/admin/projects/{projectKey}/events/stats/breakdown", {
      pathParams: { projectKey: this.http.requireProjectKey() },
      query: Object.assign({}, options),
      auth: true,
    })
  }

  /**
   * 星期 × 小时活跃热力图，固定 168 格。按每条上报来源国家的时区折叠。
   *
   * @param {object} [options] 区间与可选的单事件筛选
   */
  getEventHeatmap(options = {}) {
    return this.http.request("GET", "/admin/projects/{projectKey}/events/stats/heatmap", {
      pathParams: { projectKey: this.http.requireProjectKey() },
      query: Object.assign({}, options),
      auth: true,
    })
  }

  /**
   * 漏斗转化。只读接口，所需 scope 是 events:read。
   *
   * @param {{steps: Array<object>, window_seconds?: number, app_version?: string}} options
   *   步骤数组（2 到 8 步）；app_version 只把该应用版本的用户纳入漏斗
   */
  getFunnel(options) {
    return this.http.request("POST", "/admin/projects/{projectKey}/events/analysis/funnel", {
      pathParams: { projectKey: this.http.requireProjectKey() },
      body: compact(Object.assign({}, options)),
      auth: true,
    })
  }

  /**
   * 留存矩阵。尚未走完的周期返回 null 而不是 0。
   *
   * @param {{start_event: string, return_event?: string, app_version?: string, date_property?: string}} options
   *   起始与回访事件；date_property 以该属性里的日期（YYYY-MM-DD）为准而不是上报时间
   */
  getRetention(options) {
    return this.http.request("POST", "/admin/projects/{projectKey}/events/analysis/retention", {
      pathParams: { projectKey: this.http.requireProjectKey() },
      body: compact(Object.assign({}, options)),
      auth: true,
    })
  }

  /**
   * 路径分析（桑基图边集）。默认按会话串联。
   *
   * @param {object} [options] 起点、深度与分支数
   */
  getPaths(options = {}) {
    return this.http.request("POST", "/admin/projects/{projectKey}/events/analysis/paths", {
      pathParams: { projectKey: this.http.requireProjectKey() },
      body: compact(Object.assign({}, options)),
      auth: true,
    })
  }

  /**
   * 指标 DSL 求值。查询构建器与看板卡片共用这一个入口。
   *
   * @param {object} query 指标定义；formula 支持 "A / B * 100" 形式的跨事件运算，
   *   app_version 限定应用版本，date_property 以属性里的日期为准；
   *   sum / avg / p95 等数值度量须同时给 property
   */
  runEventQuery(query) {
    return this.http.request("POST", "/admin/projects/{projectKey}/events/analysis/query", {
      pathParams: { projectKey: this.http.requireProjectKey() },
      body: compact(Object.assign({}, query)),
      auth: true,
    })
  }

  /**
   * @returns 该项目保存的分析卡片，按 sort_order 升序
   */
  listDashboardCards() {
    return this.http.request("GET", "/admin/projects/{projectKey}/events/dashboards/cards", {
      pathParams: { projectKey: this.http.requireProjectKey() },
      auth: true,
    })
  }

  /**
   * @param {{title: string, query: object}} input 查询定义在写入时就完整校验
   */
  createDashboardCard(input) {
    return this.http.request("POST", "/admin/projects/{projectKey}/events/dashboards/cards", {
      pathParams: { projectKey: this.http.requireProjectKey() },
      body: compact(Object.assign({}, input)),
      auth: true,
    })
  }

  /**
   * @param {string} cardId 卡片 id
   * @param {object} input 要改的字段
   */
  updateDashboardCard(cardId, input) {
    return this.http.request(
      "PATCH",
      "/admin/projects/{projectKey}/events/dashboards/cards/{cardId}",
      {
        pathParams: { projectKey: this.http.requireProjectKey(), cardId },
        body: compact(Object.assign({}, input)),
        auth: true,
      },
    )
  }

  /**
   * @param {string} cardId 卡片 id
   */
  deleteDashboardCard(cardId) {
    return this.http.request(
      "DELETE",
      "/admin/projects/{projectKey}/events/dashboards/cards/{cardId}",
      {
        pathParams: { projectKey: this.http.requireProjectKey(), cardId },
        auth: true,
      },
    )
  }

  /**
   * 代最终用户删除其全部事件明细与调查答卷（GDPR Art.17）。小时汇总不在删除范围内。
   *
   * @param {string} distinctId 要删除的匿名标识
   */
  deleteEventSubject(distinctId) {
    return this.http.request(
      "DELETE",
      "/admin/projects/{projectKey}/events/subjects/{distinctId}",
      {
        pathParams: { projectKey: this.http.requireProjectKey(), distinctId },
        auth: true,
      },
    )
  }

  /**
   * 按条件批量清除事件明细，并从小时汇总与日活里扣掉对应的量。
   * 用于清理被刷进来的垃圾数据。
   *
   * 默认只预览：不显式传 `dry_run: false` 不会删除任何数据。
   *
   * @param {{start_time: number, end_time: number, distinct_ids?: string[], ip_prefix?: string, event_name?: string, dry_run?: boolean}} input
   *   接收时间段，加上标识、来源地址前缀、事件名中的至少一项
   * @returns 命中与删除的数量
   */
  purgeEvents(input) {
    return this.http.request("POST", "/admin/projects/{projectKey}/events/purge", {
      pathParams: { projectKey: this.http.requireProjectKey() },
      body: compact(Object.assign({}, input)),
      auth: true,
    })
  }

  // ---- 快速调查 ----

  /**
   * @param {{limit?: number, offset?: number, status?: "draft"|"active"|"paused"|"ended", search?: string}} [options] 分页参数、状态筛选与标题 / 标识搜索
   * @returns 绑定项目的调查，按创建时间倒序
   */
  listSurveys(options = {}) {
    return this.http.request("GET", "/admin/projects/{projectKey}/surveys", {
      pathParams: { projectKey: this.http.requireProjectKey() },
      query: {
        limit: options.limit,
        offset: options.offset,
        status: options.status,
        search: options.search,
      },
      auth: true,
    })
  }

  /**
   * @param {string} surveyId 调查 id
   */
  getSurvey(surveyId) {
    return this.http.request("GET", "/admin/projects/{projectKey}/surveys/{id}", {
      pathParams: { projectKey: this.http.requireProjectKey(), id: surveyId },
      auth: true,
    })
  }

  /**
   * 创建调查，默认是草稿。
   *
   * @param {{key: string, title: string, questions: object[], status?: "draft"|"active", trigger?: object}} input 调查字段，其余字段同 getSurvey 的返回值；status: "active" 时创建即发布
   */
  createSurvey(input) {
    return this.http.request("POST", "/admin/projects/{projectKey}/surveys", {
      pathParams: { projectKey: this.http.requireProjectKey() },
      body: compact(Object.assign({}, input)),
      auth: true,
    })
  }

  /**
   * 更新调查，发布、暂停与结束也用它（改 status）。省略的字段保持原值，可空字段传
   * null 清空，trigger 与 translations 传了就整体替换。
   *
   * 发布过的调查只能改题目文案，改动题目结构会得到 409，请改用 duplicateSurvey。
   *
   * @param {string} surveyId 调查 id
   * @param {object} input 要改的字段
   */
  updateSurvey(surveyId, input) {
    return this.http.request("PATCH", "/admin/projects/{projectKey}/surveys/{id}", {
      pathParams: { projectKey: this.http.requireProjectKey(), id: surveyId },
      body: compact(Object.assign({}, input)),
      auth: true,
    })
  }

  /**
   * 删除调查，连同已收集的答卷。
   *
   * @param {string} surveyId 调查 id
   */
  deleteSurvey(surveyId) {
    return this.http.request("DELETE", "/admin/projects/{projectKey}/surveys/{id}", {
      pathParams: { projectKey: this.http.requireProjectKey(), id: surveyId },
      auth: true,
    })
  }

  /**
   * 复制成一份新草稿，标识自动加后缀，不含答卷与起止时间。
   *
   * @param {string} surveyId 被复制的调查 id
   * @returns 新建的草稿
   */
  duplicateSurvey(surveyId) {
    return this.http.request("POST", "/admin/projects/{projectKey}/surveys/{id}/duplicate", {
      pathParams: { projectKey: this.http.requireProjectKey(), id: surveyId },
      auth: true,
    })
  }

  /**
   * @param {string} surveyId 调查 id
   * @param {{platform?: string, app_version?: string, country_code?: string, start_time?: number, end_time?: number}} [options] 平台、应用版本、国家与时间筛选
   * @returns 回收情况与各题统计
   */
  getSurveyResults(surveyId, options = {}) {
    return this.http.request("GET", "/admin/projects/{projectKey}/surveys/{id}/results", {
      pathParams: { projectKey: this.http.requireProjectKey(), id: surveyId },
      query: Object.assign({}, options),
      auth: true,
    })
  }

  /**
   * @param {string} surveyId 调查 id
   * @param {object} [options] 分页参数，以及与 getSurveyResults 相同的筛选项
   * @returns 答卷明细，按提交时间倒序
   */
  listSurveyResponses(surveyId, options = {}) {
    return this.http.request("GET", "/admin/projects/{projectKey}/surveys/{id}/responses", {
      pathParams: { projectKey: this.http.requireProjectKey(), id: surveyId },
      query: Object.assign({}, options),
      auth: true,
    })
  }

  // ---- GitHub Webhook ----

  /**
   * @returns 绑定项目的 webhook 配置；secret 不回显，只给末 6 位提示
   */
  getGithubWebhook() {
    return this.http.request("GET", "/admin/projects/{projectKey}/github-webhook", {
      pathParams: { projectKey: this.http.requireProjectKey() },
      auth: true,
    })
  }

  /**
   * @param {string} secret GitHub Webhook 表单里填的 secret 原文，16..256 字符
   * @returns 含完整 secret 的配置，仅此一次返回
   */
  setGithubWebhookSecret(secret) {
    return this.http.request("PUT", "/admin/projects/{projectKey}/github-webhook", {
      pathParams: { projectKey: this.http.requireProjectKey() },
      body: { secret },
      auth: true,
    })
  }

  /**
   * @returns 含新 secret 的配置；旧 secret 立即失效，记得同步改 GitHub
   */
  regenerateGithubWebhookSecret() {
    return this.http.request("POST", "/admin/projects/{projectKey}/github-webhook/regenerate", {
      pathParams: { projectKey: this.http.requireProjectKey() },
      auth: true,
    })
  }

  /**
   * @returns 清除后的配置；接收端点随即拒绝所有推送
   */
  clearGithubWebhookSecret() {
    return this.http.request("DELETE", "/admin/projects/{projectKey}/github-webhook", {
      pathParams: { projectKey: this.http.requireProjectKey() },
      auth: true,
    })
  }

  // ---- GitHub App ----

  /**
   * 实例级 GitHub App 配置。仅管理员 JWT 可访问，API key 会得到 401。
   * 私钥永不回读，只返回指纹。
   */
  getGithubAppConfig() {
    return this.http.request("GET", "/admin/github-app", { auth: true })
  }

  /**
   * 部分更新实例级 GitHub App 配置。private_key / webhook_secret 传空串表示清除。
   *
   * @param {{app_id?: string, private_key?: string, webhook_secret?: string, enabled_features?: string[], feedback_issue_custom_template?: boolean, feedback_issue_title_template?: string, feedback_issue_body_template?: string}} input 要改的字段
   */
  updateGithubAppConfig(input) {
    return this.http.request("PUT", "/admin/github-app", {
      body: compact(Object.assign({}, input)),
      auth: true,
    })
  }

  /** 清空实例级 GitHub App 配置。所有项目的 GitHub App 功能随即失效。 */
  clearGithubAppConfig() {
    return this.http.request("DELETE", "/admin/github-app", { auth: true })
  }

  /** 查绑定项目的 GitHub 集成配置。 */
  getGithubIntegration() {
    return this.http.request("GET", "/admin/projects/{projectKey}/github-integration", {
      pathParams: { projectKey: this.http.requireProjectKey() },
      auth: true,
    })
  }

  /**
   * 部分更新绑定项目的 GitHub 集成配置。打开功能开关要求实例级已启用对应功能。
   *
   * @param {{repo_full_name?: string, feedback_issue_enabled?: boolean, feedback_issue_template_source?: "inherit"|"custom"|"repo", feedback_issue_template_repo_path?: string, feedback_issue_template_repo_ref?: string, feedback_issue_title_template?: string, feedback_issue_body_template?: string, feedback_issue_labels?: string[], comment_commands_enabled?: boolean, command_allowed_associations?: string[], command_allowed_users?: string[], commands?: Array<{name: string, workflow: string, ref: string, input?: string}>}} input 要改的字段
   */
  updateGithubIntegration(input) {
    return this.http.request("PUT", "/admin/projects/{projectKey}/github-integration", {
      pathParams: { projectKey: this.http.requireProjectKey() },
      body: compact(Object.assign({}, input)),
      auth: true,
    })
  }

  /**
   * 预览目标仓库里的反馈 Issue 模板（模板来源为 repo 时使用）。
   * 拉取失败不抛异常，原因放在返回值的 error 字段里。
   *
   * @param {{refresh?: boolean}} [options] refresh 为 true 时先作废服务端缓存再重新拉取
   */
  getGithubIntegrationRepoTemplate(options = {}) {
    return this.http.request(
      "GET",
      "/admin/projects/{projectKey}/github-integration/repo-template",
      {
        pathParams: { projectKey: this.http.requireProjectKey() },
        query: { refresh: options.refresh ? "true" : undefined },
        auth: true,
      },
    )
  }

  // ---- 条款文档 ----

  /**
   * 列出全部条款文档的设置视图（含生效正文、自定义草稿与内置原文）。
   *
   * 条款接口只接受管理员 JWT，API Key 会得到 401。不作用于绑定项目。
   */
  listTermsDocuments() {
    return this.http.request("GET", "/admin/terms/documents", { auth: true })
  }

  /**
   * @param {"privacy-policy" | "sdk-compliance"} slug 文档标识
   * @returns 单份条款文档的设置视图
   */
  getTermsDocument(slug) {
    return this.http.request("GET", "/admin/terms/documents/{slug}", {
      pathParams: { slug },
      auth: true,
    })
  }

  /**
   * 部分更新条款文档，只修改传入的字段。
   *
   * custom 关闭时 content 仍会保存为草稿，重新打开即可继续编辑；content 传空串
   * 表示清除草稿。
   *
   * @param {"privacy-policy" | "sdk-compliance"} slug 文档标识
   * @param {{custom?: boolean, content?: string}} input 自定义开关与正文
   */
  updateTermsDocument(slug, input) {
    return this.http.request("PUT", "/admin/terms/documents/{slug}", {
      pathParams: { slug },
      body: compact(Object.assign({}, input)),
      auth: true,
    })
  }

  /**
   * 恢复内置条款正文：关闭自定义开关并丢弃草稿，前台随即回到内置正文。
   *
   * @param {"privacy-policy" | "sdk-compliance"} slug 文档标识
   */
  resetTermsDocument(slug) {
    return this.http.request("DELETE", "/admin/terms/documents/{slug}", {
      pathParams: { slug },
      auth: true,
    })
  }

  // ---- AI 翻译 ----

  /**
   * 实例级 AI 翻译配置。仅管理员 JWT 可访问，API key 会得到 401 ——
   * 这是一份能直接产生上游账单的出站凭据。API Key 永不回读，只返回指纹。
   */
  getTranslationConfig() {
    return this.http.request("GET", "/admin/translation", { auth: true })
  }

  /**
   * 部分更新实例级 AI 翻译配置。api_key 传空串表示清除。
   *
   * base_url 只填路径前缀（如 https://api.openai.com/v1），后缀按 provider 固定拼接。
   *
   * @param {{enabled?: boolean, provider?: "openai"|"anthropic", base_url?: string, api_key?: string, model?: string, custom_prompt?: boolean, system_prompt?: string, auto_translate_versions?: boolean}} input 要改的字段
   */
  updateTranslationConfig(input) {
    return this.http.request("PUT", "/admin/translation", {
      body: compact(Object.assign({}, input)),
      auth: true,
    })
  }

  /** 清空实例级 AI 翻译配置，总闸一并关闭。 */
  clearTranslationConfig() {
    return this.http.request("DELETE", "/admin/translation", { auth: true })
  }

  /**
   * 用当前配置译一句样例，验证地址、凭据与模型是否配得通。
   * 上游失败不抛异常，原因在结果的 error 里。
   */
  testTranslation() {
    return this.http.request("POST", "/admin/translation/test", { auth: true })
  }

  /**
   * 把绑定项目下一条内容的若干字段译成目标语言，一次往返翻完整条。
   *
   * 结果只返回不入库：调用方拿它填草稿，由人确认后再走各自的保存接口。
   *
   * @param {{kind: "announcement"|"project", target_locale: string, source_locale?: string, fields: Record<string, string>}} input 内容类型、目标语言与待译字段
   */
  translate(input) {
    return this.http.request("POST", "/admin/projects/{projectKey}/translate", {
      pathParams: { projectKey: this.http.requireProjectKey() },
      body: compact(Object.assign({}, input)),
      auth: true,
    })
  }
}

/**
 * Verhub SDK 入口。
 *
 * 配置里传入 projectKey 后，项目作用域的方法都用它，不必再逐次传项目参数。
 * 两个命名空间共用一份连接、凭据与来源声明：client.public 不需要凭据，
 * client.admin 需要管理员 JWT 或 API Key。
 */
class VerhubClient {
  /**
   * @param {{
   *   baseUrl: string,
   *   projectKey?: string,
   *   token?: string,
   *   platform?: string | null,
   *   platformVersion?: string | null,
   *   sendClientTime?: boolean,
   *   timeoutMs?: number,
   *   retries?: number,
   *   fetch?: typeof fetch,
   *   headers?: Record<string, string>,
   *   appIdentifier?: string,
   *   logger?: (event: {method: string, url: string, status?: number, attempt: number}) => void,
   *   analytics?: object,
   * }} options 客户端配置；baseUrl 须包含 /api/v1 前缀。
   *   analytics 是事件采集配置，省略即启用默认行为（设备级匿名标识 + 本地待发
   *   队列）；面向欧盟用户的接入方应当设置 analytics.requireConsent 为 true。
   *   sendClientTime 默认 true，即每个请求带上 x-verhub-client-time（设备本地
   *   时间与 UTC 偏移），供服务端按用户当地时间统计、校正设备时钟偏差；传 false 则不发。
   */
  constructor(options) {
    this.http = new HttpClient(options)
    this.public = new PublicApi(this.http, options.analytics)
    this.admin = new AdminApi(this.http)
  }

  /**
   * @param {object} options 客户端配置
   * @returns {VerhubClient}
   */
  static create(options) {
    return new VerhubClient(options)
  }

  /** 当前绑定的项目标识。 */
  get projectKey() {
    return this.http.projectKey
  }

  /**
   * @param {string} projectKey 新的绑定项目标识
   */
  setProjectKey(projectKey) {
    this.http.setProjectKey(projectKey)
  }

  /**
   * @param {string} token 管理员 JWT 或 API Key
   */
  setToken(token) {
    this.http.setToken(token)
  }

  /** 清除当前凭据，之后调用 admin 接口会抛 VerhubAuthError。 */
  clearToken() {
    this.http.clearToken()
  }

  /**
   * @param {string | null} platform 平台声明；传 null 则不再声明平台
   */
  setPlatform(platform) {
    this.http.setPlatform(platform)
  }

  /**
   * @param {string | null} platformVersion 系统版本明细；传 null 则不再声明
   */
  setPlatformVersion(platformVersion) {
    this.http.setPlatformVersion(platformVersion)
  }

  /** @returns 服务健康状态 */
  health() {
    return this.http.request("GET", "/health")
  }
}

VerhubClient.version = VERHUB_SDK_VERSION

/** VerhubClient 的别名。 */
const VerhubSDK = VerhubClient

    root.VerhubClient = VerhubClient
    root.VerhubSDK = VerhubSDK
    root.PublicApi = PublicApi
    root.AdminApi = AdminApi
    root.EventQueue = EventQueue
    root.VerhubError = VerhubError
    root.VerhubApiError = VerhubApiError
    root.VerhubAuthError = VerhubAuthError
    root.VerhubConnectionError = VerhubConnectionError
    root.detectPlatform = detectPlatform
    root.detectPlatformVersion = detectPlatformVersion
    root.detectDoNotTrack = detectDoNotTrack
    root.analyticsNamespace = analyticsNamespace
    root.fnv1a32Hex = fnv1a32Hex
    root.originOf = originOf
    root.memoryStorage = memoryStorage
    root.nullStorage = nullStorage
    root.randomId = randomId
    root.sanitizePlatformVersion = sanitizePlatformVersion
    root.formatClientTime = formatClientTime
    root.compact = compact
    root.CLIENT_TIME_HEADER = CLIENT_TIME_HEADER
    root.PLATFORM_HEADER = PLATFORM_HEADER
    root.PLATFORM_VERSION_HEADER = PLATFORM_VERSION_HEADER
    root.VERHUB_SDK_VERSION = VERHUB_SDK_VERSION
})
