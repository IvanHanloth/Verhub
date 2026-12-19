import { Injectable } from "@nestjs/common"
import { PrismaClient } from "@prisma/client"

/**
 * Prisma 默认按「CPU 核数 × 2 + 1」开连接，32 核机器上是 65 条：远超 Postgres 能有效
 * 并行的数量，还会逼近它默认 100 条的连接上限。
 */
export const DEFAULT_DB_POOL_SIZE = 20

/** 连接串里没写 connection_limit 时按 `VERHUB_DB_POOL_SIZE` 补上，写了则以它为准。 */
export function withPoolSize(url: string | undefined): string | undefined {
  if (!url || /[?&]connection_limit=/.test(url)) {
    return url
  }

  const parsed = Math.trunc(Number(process.env.VERHUB_DB_POOL_SIZE))
  const size = Number.isFinite(parsed) && parsed > 0 ? parsed : DEFAULT_DB_POOL_SIZE
  return `${url}${url.includes("?") ? "&" : "?"}connection_limit=${size}`
}

@Injectable()
export class PrismaService extends PrismaClient {
  constructor() {
    const datasourceUrl = withPoolSize(process.env.DATABASE_URL)
    super(datasourceUrl ? { datasourceUrl } : undefined)
  }
}
