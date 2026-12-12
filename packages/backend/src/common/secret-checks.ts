/**
 * 启动时对安全相关配置的体检。只告警、不拒绝启动：把一个正在运行的实例直接
 * 拦在升级之后，比留着一个已知的弱配置更糟——但日志里必须说清楚问题。
 */

/** 模板与文档里出现过的占位值；照抄它们等于没有密钥。 */
const PLACEHOLDER_SECRETS = new Set([
  "replace-with-a-strong-secret",
  "change-this-very-strong-jwt-secret",
  "change-this-unique-api-key-salt",
])

const MIN_JWT_SECRET_LENGTH = 32

export function findSecretProblems(env: Record<string, string | undefined>): string[] {
  const problems: string[] = []

  const jwtSecret = env.JWT_SECRET?.trim() ?? ""
  if (!jwtSecret) {
    problems.push("JWT_SECRET is not set: admin login is disabled until it is configured")
  } else if (PLACEHOLDER_SECRETS.has(jwtSecret)) {
    problems.push(
      "JWT_SECRET is still the template placeholder: anyone can forge an admin token, replace it now",
    )
  } else if (jwtSecret.length < MIN_JWT_SECRET_LENGTH) {
    problems.push(
      `JWT_SECRET is shorter than ${MIN_JWT_SECRET_LENGTH} characters: use a long random value`,
    )
  }

  const salt = env.API_KEY_SALT?.trim() ?? ""
  if (!salt) {
    problems.push("API_KEY_SALT is not set: api key hashes are stored unsalted")
  } else if (PLACEHOLDER_SECRETS.has(salt)) {
    problems.push("API_KEY_SALT is still the template placeholder")
  }

  return problems
}
