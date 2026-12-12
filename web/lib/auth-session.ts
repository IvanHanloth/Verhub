export const SESSION_TOKEN_KEY = "verhub-admin-token"
export const SESSION_COOKIE_KEY = "verhub_session"

export function normalizeReturnTo(input?: string | null): string {
  if (!input || !input.startsWith("/")) {
    return "/admin"
  }

  if (input.startsWith("//") || input.includes("://")) {
    return "/admin"
  }

  return input
}

/**
 * Cookie 只是给服务端路由守卫看的「已登录」标记，不放令牌本身：它没法设成
 * HttpOnly（由前端脚本写入），放令牌等于多一处可被读走的副本。
 */
const SESSION_COOKIE_FLAG = "1"

function cookieAttributes(maxAgeSeconds: number): string {
  const secure = window.location.protocol === "https:" ? "; Secure" : ""
  return `Path=/; Max-Age=${maxAgeSeconds}; SameSite=Lax${secure}`
}

export function getSessionToken(): string {
  if (typeof window === "undefined") {
    return ""
  }

  return window.localStorage.getItem(SESSION_TOKEN_KEY) ?? ""
}

export function setSessionToken(token: string, maxAgeSeconds: number): void {
  if (typeof window === "undefined") {
    return
  }

  window.localStorage.setItem(SESSION_TOKEN_KEY, token)
  document.cookie = `${SESSION_COOKIE_KEY}=${SESSION_COOKIE_FLAG}; ${cookieAttributes(maxAgeSeconds)}`
}

export function clearSessionToken(): void {
  if (typeof window === "undefined") {
    return
  }

  window.localStorage.removeItem(SESSION_TOKEN_KEY)
  document.cookie = `${SESSION_COOKIE_KEY}=; ${cookieAttributes(0)}`
}
