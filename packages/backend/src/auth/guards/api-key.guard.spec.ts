import { ExecutionContext, UnauthorizedException } from "@nestjs/common"

import { ApiKeyGuard } from "./api-key.guard"
import { API_KEY_PROJECT_KEY, API_SCOPE_KEY, type ApiKeyProjectSource } from "./api-scope.decorator"

function createMockExecutionContext(
  headers: Record<string, string | undefined>,
  params?: Record<string, unknown>,
  query?: Record<string, unknown>,
  body?: Record<string, unknown>,
): ExecutionContext {
  return {
    switchToHttp: () => ({
      getRequest: () => ({ headers, params, query, body }),
    }),
    getHandler: () => ({}),
    getClass: () => ({}),
  } as unknown as ExecutionContext
}

describe("ApiKeyGuard", () => {
  const reflector = {
    getAllAndOverride: jest.fn(),
  }

  /** 让 reflector 按元数据键分别返回权限范围与项目来源声明。 */
  function declare(scope: string | undefined, source?: ApiKeyProjectSource): void {
    reflector.getAllAndOverride.mockImplementation((key: string) =>
      key === API_SCOPE_KEY ? scope : key === API_KEY_PROJECT_KEY ? source : undefined,
    )
  }

  beforeEach(() => {
    reflector.getAllAndOverride.mockReset()
  })

  it("rejects requests without x-api-key header", async () => {
    const apiKeyService = { validateApiKey: jest.fn() }
    declare("versions:write")
    const guard = new ApiKeyGuard(apiKeyService as never, reflector as never)
    const context = createMockExecutionContext({})

    await expect(guard.canActivate(context)).rejects.toThrow(UnauthorizedException)
  })

  it("rejects when api key validation fails", async () => {
    const apiKeyService = { validateApiKey: jest.fn().mockResolvedValue(false) }
    declare("versions:write")
    const guard = new ApiKeyGuard(apiKeyService as never, reflector as never)
    const context = createMockExecutionContext({ "x-api-key": "bad-key" })

    await expect(guard.canActivate(context)).rejects.toThrow(UnauthorizedException)
    expect(apiKeyService.validateApiKey).toHaveBeenCalledWith("bad-key", "versions:write", {
      projectId: undefined,
      projectKey: undefined,
    })
  })

  it("allows when api key is valid", async () => {
    const apiKeyService = { validateApiKey: jest.fn().mockResolvedValue(true) }
    declare("versions:write")
    const guard = new ApiKeyGuard(apiKeyService as never, reflector as never)
    const context = createMockExecutionContext({ "x-api-key": "valid-key" })

    const result = await guard.canActivate(context)
    expect(result).toBe(true)
  })

  it("extracts projectKey from params", async () => {
    const apiKeyService = { validateApiKey: jest.fn().mockResolvedValue(true) }
    declare("versions:write")
    const guard = new ApiKeyGuard(apiKeyService as never, reflector as never)
    const context = createMockExecutionContext(
      { "x-api-key": "valid-key" },
      { projectKey: "my-project" },
    )

    await guard.canActivate(context)
    expect(apiKeyService.validateApiKey).toHaveBeenCalledWith("valid-key", "versions:write", {
      projectId: undefined,
      projectKey: "my-project",
    })
  })

  it("never takes the project from the query string or an undeclared body field", async () => {
    // 否则限定项目的 Key 在只带记录 ID 的接口上附一个自己有权的项目就能越权。
    const apiKeyService = { validateApiKey: jest.fn().mockResolvedValue(true) }
    declare("versions:write")
    const guard = new ApiKeyGuard(apiKeyService as never, reflector as never)
    const context = createMockExecutionContext(
      { "x-api-key": "valid-key" },
      { version_id: "v1" },
      { project_key: "queried-project", projectId: "queried-id" },
      { project_key: "body-project", projectId: "body-id" },
    )

    await guard.canActivate(context)
    expect(apiKeyService.validateApiKey).toHaveBeenCalledWith("valid-key", "versions:write", {
      projectId: undefined,
      projectKey: undefined,
    })
  })

  it("takes the project from a declared body field", async () => {
    const apiKeyService = { validateApiKey: jest.fn().mockResolvedValue(true) }
    declare("versions:write", { body: "project_key" })
    const guard = new ApiKeyGuard(apiKeyService as never, reflector as never)
    const context = createMockExecutionContext(
      { "x-api-key": "valid-key" },
      {},
      { project_key: "queried-project" },
      { project_key: "body-project" },
    )

    await guard.canActivate(context)
    expect(apiKeyService.validateApiKey).toHaveBeenCalledWith("valid-key", "versions:write", {
      projectId: undefined,
      projectKey: "body-project",
    })
  })

  it("resolves the project of a record addressed by id", async () => {
    const apiKeyService = {
      validateApiKey: jest.fn().mockResolvedValue(true),
      resolveRecordProject: jest.fn().mockResolvedValue("owner-project"),
    }
    declare("versions:write", { record: "version", param: "version_id" })
    const guard = new ApiKeyGuard(apiKeyService as never, reflector as never)
    const context = createMockExecutionContext(
      { "x-api-key": "valid-key" },
      { version_id: "v1" },
      { projectKey: "another-project" },
    )

    await guard.canActivate(context)
    expect(apiKeyService.resolveRecordProject).toHaveBeenCalledWith("version", "v1")
    expect(apiKeyService.validateApiKey).toHaveBeenCalledWith("valid-key", "versions:write", {
      projectId: undefined,
      projectKey: "owner-project",
    })
  })

  it("handles array x-api-key header (takes first)", async () => {
    const apiKeyService = { validateApiKey: jest.fn().mockResolvedValue(true) }
    declare("versions:write")
    const guard = new ApiKeyGuard(apiKeyService as never, reflector as never)
    const context = {
      switchToHttp: () => ({
        getRequest: () => ({
          headers: { "x-api-key": ["first-key", "second-key"] },
          params: {},
          query: {},
          body: {},
        }),
      }),
      getHandler: () => ({}),
      getClass: () => ({}),
    } as unknown as ExecutionContext

    await guard.canActivate(context)
    expect(apiKeyService.validateApiKey).toHaveBeenCalledWith("first-key", "versions:write", {
      projectId: undefined,
      projectKey: undefined,
    })
  })

  it("denies an api key on an endpoint that declares no scope", async () => {
    const apiKeyService = { validateApiKey: jest.fn().mockResolvedValue(true) }
    declare(undefined)
    const guard = new ApiKeyGuard(apiKeyService as never, reflector as never)
    const context = createMockExecutionContext({ "x-api-key": "valid-key" })

    // Fail closed: a missing @RequireApiScope must never mean "any key allowed".
    await expect(guard.canActivate(context)).rejects.toThrow(UnauthorizedException)
    expect(apiKeyService.validateApiKey).not.toHaveBeenCalled()
  })

  it("accepts an api key sent as a bearer token", async () => {
    const apiKeyService = { validateApiKey: jest.fn().mockResolvedValue(true) }
    declare("versions:write")
    const guard = new ApiKeyGuard(apiKeyService as never, reflector as never)
    const context = createMockExecutionContext({ authorization: "Bearer vh_abc123" })

    expect(await guard.canActivate(context)).toBe(true)
    expect(apiKeyService.validateApiKey).toHaveBeenCalledWith("vh_abc123", "versions:write", {
      projectId: undefined,
      projectKey: undefined,
    })
  })

  it("ignores a bearer token that is a JWT rather than an api key", async () => {
    const apiKeyService = { validateApiKey: jest.fn() }
    declare("versions:write")
    const guard = new ApiKeyGuard(apiKeyService as never, reflector as never)
    const context = createMockExecutionContext({ authorization: "Bearer eyJhbGci.eyJzdWIi.sig" })

    await expect(guard.canActivate(context)).rejects.toThrow(UnauthorizedException)
    expect(apiKeyService.validateApiKey).not.toHaveBeenCalled()
  })

  it("ignores empty/whitespace string values for project fields", async () => {
    const apiKeyService = { validateApiKey: jest.fn().mockResolvedValue(true) }
    declare("versions:write")
    const guard = new ApiKeyGuard(apiKeyService as never, reflector as never)
    const context = createMockExecutionContext({ "x-api-key": "valid-key" }, { projectKey: "  " })

    await guard.canActivate(context)
    expect(apiKeyService.validateApiKey).toHaveBeenCalledWith("valid-key", "versions:write", {
      projectId: undefined,
      projectKey: undefined,
    })
  })
})
