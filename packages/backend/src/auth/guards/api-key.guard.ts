import {
  CanActivate,
  ExecutionContext,
  Injectable,
  Logger,
  UnauthorizedException,
} from "@nestjs/common"
import { Reflector } from "@nestjs/core"

import { ApiKeyManagementService } from "../api-key-management.service"
import { API_KEY_PROJECT_KEY, API_SCOPE_KEY, type ApiKeyProjectSource } from "./api-scope.decorator"
import { extractApiKey } from "./credential"

type RequestLike = {
  headers: Record<string, string | string[] | undefined>
  params?: Record<string, unknown>
  body?: Record<string, unknown>
}

function pickString(value: unknown): string | undefined {
  if (typeof value !== "string") {
    return undefined
  }

  const trimmed = value.trim()
  return trimmed.length > 0 ? trimmed : undefined
}

@Injectable()
export class ApiKeyGuard implements CanActivate {
  private readonly logger = new Logger(ApiKeyGuard.name)

  constructor(
    private readonly apiKeyManagementService: ApiKeyManagementService,
    private readonly reflector: Reflector,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<RequestLike>()
    const requiredScope = this.reflector.getAllAndOverride<string | undefined>(API_SCOPE_KEY, [
      context.getHandler(),
      context.getClass(),
    ])
    const apiKey = extractApiKey(request)

    if (!apiKey) {
      throw new UnauthorizedException("Missing api key")
    }

    // Fail closed: an endpoint that declares no scope has not opted into API
    // key access, so a forgotten @RequireApiScope can never widen what a key
    // can reach. Admin JWT callers are unaffected — they never reach here.
    if (!requiredScope) {
      this.logger.error(
        `[auth][api-key] endpoint ${context.getClass().name}.${context.getHandler().name} accepts api keys but declares no @RequireApiScope; denying`,
      )
      throw new UnauthorizedException("API key is not accepted on this endpoint")
    }

    // 项目只取自路径参数，或接口用 @ApiKeyProject 显式声明的来源。查询串与
    // 未声明的请求体字段一律不看：调用方可以随手附加它们，而处理函数并不使用，
    // 那样限定项目的 Key 报一个自己有权的项目就能操作别的项目。
    const projectId =
      pickString(request.params?.projectId) ?? pickString(request.params?.project_id)
    let projectKey =
      pickString(request.params?.projectKey) ?? pickString(request.params?.project_key)

    if (!projectId && !projectKey) {
      const source = this.reflector.getAllAndOverride<ApiKeyProjectSource | undefined>(
        API_KEY_PROJECT_KEY,
        [context.getHandler(), context.getClass()],
      )
      if (source && "body" in source) {
        projectKey = pickString(request.body?.[source.body])
      } else if (source) {
        const recordId = pickString(request.params?.[source.param])
        projectKey = recordId
          ? await this.apiKeyManagementService.resolveRecordProject(source.record, recordId)
          : undefined
      }
    }

    const valid = await this.apiKeyManagementService.validateApiKey(apiKey, requiredScope, {
      projectId,
      projectKey,
    })
    if (!valid) {
      throw new UnauthorizedException("Invalid api key")
    }

    return true
  }
}
