import { CallHandler, ExecutionContext, Injectable, NestInterceptor } from "@nestjs/common"
import type { Request } from "express"
import { Observable, tap } from "rxjs"

import { PublicCacheService } from "./public-cache.service"

const READ_METHODS = new Set(["GET", "HEAD", "OPTIONS"])

/** 公开端点的写请求（日志、反馈、事件、检查更新）不改动公开内容，且频率很高。 */
const PUBLIC_PATH = /^\/(?:api\/v1\/)?public\//

/**
 * 管理端与 webhook 的写请求处理完、响应发出之前清空公开读缓存，保证写完立刻读到新内容。
 * 失败的请求同样清空：它可能已经写入了一部分。
 */
@Injectable()
export class PublicCacheInvalidationInterceptor implements NestInterceptor {
  constructor(private readonly cache: PublicCacheService) {}

  intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
    const request = context.switchToHttp().getRequest<Request>()
    if (READ_METHODS.has(request.method) || PUBLIC_PATH.test(request.path)) {
      return next.handle()
    }

    const invalidate = () => this.cache.invalidate()
    return next.handle().pipe(tap({ complete: invalidate, error: invalidate }))
  }
}
