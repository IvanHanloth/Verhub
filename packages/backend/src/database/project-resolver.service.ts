import { Injectable, NotFoundException } from "@nestjs/common"

import { normalizeProjectKey } from "../common/utils"
import { PrismaService } from "./prisma.service"

/** 兜底有效期。正常由 invalidate() 与 PublicCacheService 的修订号轮询驱动失效。 */
const CACHE_TTL_MS = 30_000

/**
 * 把外部传入的 project key 解析成当前项目的规范 key。
 *
 * 项目改名（变更 projectKey）后，旧 key 会被登记为别名。任何以旧 key 发来的
 * 读/写请求都先经此解析成当前 projectKey，从而透明访问到同一项目的内容，
 * 无需客户端或 SDK 感知改名。所有按 project key 定位项目的路径共用它，
 * 别名支持因此只在一处实现。
 */
@Injectable()
export class ProjectResolverService {
  /**
   * 只缓存命中的结果，大小因此以项目与别名总数为界；未命中的 key 由调用方随意填写，
   * 缓存它们等于让人撑大内存，也会让刚创建的项目继续 404。
   */
  private readonly cache = new Map<string, { projectKey: string; expiresAt: number }>()
  private generation = 0

  constructor(private readonly prisma: PrismaService) {}

  /** 改名、删除项目或别名后调用。 */
  invalidate(): void {
    this.generation += 1
    this.cache.clear()
  }

  /** 先查项目本身，未命中再查别名；都未命中返回 null。 */
  async resolveCanonicalKey(inputKey: string): Promise<string | null> {
    const key = normalizeProjectKey(inputKey)

    const cached = this.cache.get(key)
    if (cached && cached.expiresAt > Date.now()) {
      return cached.projectKey
    }

    const { generation } = this
    const projectKey = await this.lookup(key)
    if (!projectKey) {
      this.cache.delete(key)
    } else if (generation === this.generation) {
      // 查询期间发生过失效，说明读到的可能是改动前的数据，不写回缓存。
      this.cache.set(key, { projectKey, expiresAt: Date.now() + CACHE_TTL_MS })
    }
    return projectKey
  }

  private async lookup(key: string): Promise<string | null> {
    const project = await this.prisma.project.findUnique({
      where: { projectKey: key },
      select: { projectKey: true },
    })
    if (project) {
      return project.projectKey
    }

    const alias = await this.prisma.projectAlias.findUnique({
      where: { alias: key },
      select: { projectKey: true },
    })
    return alias ? alias.projectKey : null
  }

  /** 解析失败即抛 404，用于替换各服务原有的 ensureProjectExists。 */
  async resolveCanonicalKeyOrThrow(inputKey: string): Promise<string> {
    const key = await this.resolveCanonicalKey(inputKey)
    if (!key) {
      throw new NotFoundException("Project not found")
    }
    return key
  }
}
