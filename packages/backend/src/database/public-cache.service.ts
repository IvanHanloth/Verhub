import { Injectable, Logger, type OnModuleDestroy, type OnModuleInit } from "@nestjs/common"

import { PrismaService } from "./prisma.service"
import { ProjectResolverService } from "./project-resolver.service"

/** 轮询内容修订号的间隔，即其他实例或后台任务的改动最迟多久生效。 */
export const REVISION_POLL_INTERVAL_MS = 1000

/** 兜底有效期。正常由修订号驱动失效，它只约束轮询失败的情形。 */
export const PUBLIC_CACHE_TTL_MS = 30_000

/** 全部条目序列化后的总字符数上限。键里含客户端填写的参数，必须有界。 */
export const MAX_CACHE_CHARS = 16_000_000

/** 单个条目的上限，避免一份超大响应挤掉其余全部。 */
const MAX_ENTRY_CHARS = MAX_CACHE_CHARS / 8

/** 键超过这个长度说明参数异常，直接查库。 */
const MAX_KEY_LENGTH = 512

type Entry = { value: unknown; size: number; expiresAt: number }

/**
 * 公开读接口的进程内结果缓存。
 *
 * 失效按整体清空，不分项目：内容改动远少于读取，重建成本只是每个键一次查询。两个来源：
 * - 本实例处理的管理端写请求，由 PublicCacheInvalidationInterceptor 在响应前清空，
 *   写完立刻读到新内容；
 * - 其余一切写入（其他实例、后台任务、直接改库）由数据库触发器更新 ContentRevision，
 *   轮询发现变化后清空。
 *
 * 返回值由多个请求共享，调用方不得修改。
 */
@Injectable()
export class PublicCacheService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(PublicCacheService.name)
  /** Map 保持插入顺序，命中时重新插入，最前面的就是最久未用的。 */
  private readonly entries = new Map<string, Entry>()
  private readonly inFlight = new Map<string, Promise<unknown>>()
  private totalChars = 0
  private generation = 0

  private revision: bigint | undefined
  private timer: NodeJS.Timeout | undefined
  private polling = false
  private pollFailed = false

  constructor(
    private readonly prisma: PrismaService,
    private readonly projectResolver: ProjectResolverService,
  ) {}

  onModuleInit(): void {
    this.timer = setInterval(() => void this.poll(), REVISION_POLL_INTERVAL_MS)
    this.timer.unref()
  }

  onModuleDestroy(): void {
    clearInterval(this.timer)
  }

  /** 取缓存，未命中则执行 load 并存下结果；并发的相同请求只执行一次。抛错不缓存。 */
  async remember<T>(keyParts: readonly unknown[], load: () => Promise<T>): Promise<T> {
    const key = JSON.stringify(keyParts)
    if (key.length > MAX_KEY_LENGTH) {
      return load()
    }

    const cached = this.entries.get(key)
    if (cached) {
      this.remove(key, cached)
      if (cached.expiresAt > Date.now()) {
        this.insert(key, cached)
        return cached.value as T
      }
    }

    const pending = this.inFlight.get(key)
    if (pending) {
      return pending as Promise<T>
    }

    const promise = this.loadAndStore(key, load).finally(() => {
      if (this.inFlight.get(key) === promise) {
        this.inFlight.delete(key)
      }
    })
    this.inFlight.set(key, promise)
    return promise
  }

  /** 清空全部缓存，连同项目 key 的解析缓存。 */
  invalidate(): void {
    this.generation += 1
    this.entries.clear()
    // 在途查询可能读到改动前的数据，之后的请求不能再搭它的车。
    this.inFlight.clear()
    this.totalChars = 0
    this.projectResolver.invalidate()
  }

  /** 读一次修订号，变化则清空缓存。从不抛错。 */
  async poll(): Promise<void> {
    if (this.polling) {
      return
    }
    this.polling = true
    try {
      const row = await this.prisma.contentRevision.findUnique({ where: { id: 1 } })
      const revision = row?.txid
      if (revision !== this.revision) {
        this.revision = revision
        this.invalidate()
      }
      this.pollFailed = false
    } catch (error: unknown) {
      if (!this.pollFailed) {
        this.pollFailed = true
        this.logger.warn(
          `Failed to poll content revision, falling back to TTL: ${
            error instanceof Error ? error.message : String(error)
          }`,
        )
      }
    } finally {
      this.polling = false
    }
  }

  private async loadAndStore<T>(key: string, load: () => Promise<T>): Promise<T> {
    const { generation } = this
    const value = await load()
    const size = key.length + (JSON.stringify(value)?.length ?? 0)
    if (generation === this.generation && size <= MAX_ENTRY_CHARS) {
      this.insert(key, { value, size, expiresAt: Date.now() + PUBLIC_CACHE_TTL_MS })
      this.evict()
    }
    return value
  }

  private insert(key: string, entry: Entry): void {
    this.entries.set(key, entry)
    this.totalChars += entry.size
  }

  private remove(key: string, entry: Entry): void {
    this.entries.delete(key)
    this.totalChars -= entry.size
  }

  private evict(): void {
    for (const [key, entry] of this.entries) {
      if (this.totalChars <= MAX_CACHE_CHARS) {
        return
      }
      this.remove(key, entry)
    }
  }
}
