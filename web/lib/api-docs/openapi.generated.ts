// 本文件由 scripts/generate-api-docs.mjs 自动生成，请勿手工编辑。
// 数据源：verhub.openapi.yaml —— 修改接口契约后执行 `pnpm api:sync` 重新生成。

import type { OpenApiDocument } from "./openapi-types"

export const openApiDocument: OpenApiDocument = {
  openapi: "3.1.0",
  info: {
    title: "Verhub API",
    version: "1.2.0",
    description:
      "Verhub 后端接口契约（与当前 NestJS Controller + DTO 保持一致）。\n基础路径统一为 /api/v1。\n",
  },
  servers: [
    {
      url: "/api/v1",
      description: "默认 API 前缀",
    },
  ],
  tags: [
    {
      name: "Health",
    },
    {
      name: "Auth",
    },
    {
      name: "Projects",
    },
    {
      name: "Versions",
    },
    {
      name: "Announcements",
    },
    {
      name: "Feedbacks",
    },
    {
      name: "Logs",
    },
    {
      name: "Events",
    },
    {
      name: "Surveys",
    },
    {
      name: "Statistics",
    },
    {
      name: "Webhooks",
    },
    {
      name: "GitHubApp",
    },
    {
      name: "Terms",
    },
    {
      name: "Translation",
    },
    {
      name: "Files",
    },
  ],
  paths: {
    "/health": {
      get: {
        tags: ["Health"],
        summary: "健康检查",
        responses: {
          "200": {
            description: "服务可用",
            content: {
              "application/json": {
                schema: {
                  $ref: "#/components/schemas/HealthResponse",
                },
              },
            },
          },
        },
      },
    },
    "/auth/login": {
      post: {
        tags: ["Auth"],
        summary: "管理员登录",
        requestBody: {
          required: true,
          content: {
            "application/json": {
              schema: {
                $ref: "#/components/schemas/LoginDto",
              },
            },
          },
        },
        responses: {
          "201": {
            description: "登录成功",
            content: {
              "application/json": {
                schema: {
                  $ref: "#/components/schemas/LoginResponse",
                },
              },
            },
          },
          "401": {
            description: "用户名或密码错误",
            content: {
              "application/json": {
                schema: {
                  $ref: "#/components/schemas/ErrorResponse",
                },
              },
            },
          },
          "429": {
            description:
              "同一来源连续登录失败次数过多，已被暂时锁定；响应体的 retry_after 为剩余秒数。",
            content: {
              "application/json": {
                schema: {
                  $ref: "#/components/schemas/ErrorResponse",
                },
              },
            },
          },
        },
      },
    },
    "/auth/status": {
      get: {
        tags: ["Auth"],
        summary: "Auth 模块状态",
        responses: {
          "200": {
            content: {
              "application/json": {
                schema: {
                  $ref: "#/components/schemas/ModuleStatusResponse",
                },
              },
            },
          },
        },
      },
    },
    "/auth/me": {
      get: {
        tags: ["Auth"],
        summary: "获取当前管理员信息",
        security: [
          {
            BearerAuth: [],
          },
        ],
        responses: {
          "200": {
            content: {
              "application/json": {
                schema: {
                  $ref: "#/components/schemas/AdminProfileResponse",
                },
              },
            },
          },
          "401": {
            $ref: "#/components/responses/Unauthorized",
          },
        },
      },
    },
    "/auth/admin-profile": {
      get: {
        tags: ["Auth"],
        summary: "获取管理员资料",
        security: [
          {
            BearerAuth: [],
          },
        ],
        responses: {
          "200": {
            content: {
              "application/json": {
                schema: {
                  $ref: "#/components/schemas/AdminProfileResponse",
                },
              },
            },
          },
          "401": {
            $ref: "#/components/responses/Unauthorized",
          },
        },
      },
      patch: {
        tags: ["Auth"],
        summary: "更新管理员资料",
        security: [
          {
            BearerAuth: [],
          },
        ],
        requestBody: {
          required: true,
          content: {
            "application/json": {
              schema: {
                $ref: "#/components/schemas/UpdateAdminProfileDto",
              },
            },
          },
        },
        responses: {
          "200": {
            content: {
              "application/json": {
                schema: {
                  $ref: "#/components/schemas/AdminProfileResponse",
                },
              },
            },
          },
          "401": {
            $ref: "#/components/responses/Unauthorized",
          },
        },
      },
    },
    "/auth/password": {
      patch: {
        tags: ["Auth"],
        summary: "修改管理员密码",
        security: [
          {
            BearerAuth: [],
          },
        ],
        requestBody: {
          required: true,
          content: {
            "application/json": {
              schema: {
                $ref: "#/components/schemas/ChangePasswordDto",
              },
            },
          },
        },
        responses: {
          "200": {
            content: {
              "application/json": {
                schema: {
                  $ref: "#/components/schemas/DeleteSuccessResponse",
                },
              },
            },
          },
          "401": {
            $ref: "#/components/responses/Unauthorized",
          },
        },
      },
    },
    "/auth/account": {
      patch: {
        tags: ["Auth"],
        summary: "修改管理员账号（用户名）",
        security: [
          {
            BearerAuth: [],
          },
        ],
        requestBody: {
          required: true,
          content: {
            "application/json": {
              schema: {
                $ref: "#/components/schemas/UpdateAdminAccountDto",
              },
            },
          },
        },
        responses: {
          "200": {
            content: {
              "application/json": {
                schema: {
                  $ref: "#/components/schemas/DeleteSuccessResponse",
                },
              },
            },
          },
          "401": {
            $ref: "#/components/responses/Unauthorized",
          },
          "409": {
            description: "用户名冲突",
            content: {
              "application/json": {
                schema: {
                  $ref: "#/components/schemas/ErrorResponse",
                },
              },
            },
          },
        },
      },
    },
    "/auth/api-scopes": {
      get: {
        tags: ["Auth"],
        summary: "获取可用的 API 作用域列表",
        security: [
          {
            BearerAuth: [],
          },
        ],
        responses: {
          "200": {
            description: "获取可用作用域列表及默认值",
            content: {
              "application/json": {
                schema: {
                  $ref: "#/components/schemas/ListApiScopesResponse",
                },
              },
            },
          },
          "401": {
            $ref: "#/components/responses/Unauthorized",
          },
        },
      },
    },
    "/auth/tokens": {
      get: {
        tags: ["Auth"],
        summary: "获取长期 Token 列表",
        security: [
          {
            BearerAuth: [],
          },
        ],
        responses: {
          "200": {
            content: {
              "application/json": {
                schema: {
                  type: "array",
                  items: {
                    $ref: "#/components/schemas/ApiTokenItem",
                  },
                },
              },
            },
          },
          "401": {
            $ref: "#/components/responses/Unauthorized",
          },
        },
      },
      post: {
        tags: ["Auth"],
        summary: "创建长期 Token",
        security: [
          {
            BearerAuth: [],
          },
        ],
        requestBody: {
          required: true,
          content: {
            "application/json": {
              schema: {
                $ref: "#/components/schemas/CreateApiTokenDto",
              },
            },
          },
        },
        responses: {
          "201": {
            content: {
              "application/json": {
                schema: {
                  $ref: "#/components/schemas/CreateApiTokenResponse",
                },
              },
            },
          },
          "401": {
            $ref: "#/components/responses/Unauthorized",
          },
        },
      },
    },
    "/auth/api-keys": {
      get: {
        tags: ["Auth"],
        summary: "获取长期 Token 列表（包装响应）",
        security: [
          {
            BearerAuth: [],
          },
        ],
        responses: {
          "200": {
            content: {
              "application/json": {
                schema: {
                  $ref: "#/components/schemas/ApiTokenListResponse",
                },
              },
            },
          },
          "401": {
            $ref: "#/components/responses/Unauthorized",
          },
        },
      },
      post: {
        tags: ["Auth"],
        summary: "创建长期 Token（包装响应）",
        security: [
          {
            BearerAuth: [],
          },
        ],
        requestBody: {
          required: true,
          content: {
            "application/json": {
              schema: {
                $ref: "#/components/schemas/CreateApiTokenDto",
              },
            },
          },
        },
        responses: {
          "201": {
            content: {
              "application/json": {
                schema: {
                  $ref: "#/components/schemas/CreateApiTokenResponse",
                },
              },
            },
          },
          "401": {
            $ref: "#/components/responses/Unauthorized",
          },
        },
      },
    },
    "/auth/tokens/{id}": {
      parameters: [
        {
          $ref: "#/components/parameters/EntityId",
        },
      ],
      patch: {
        tags: ["Auth"],
        summary: "在线更新长期 Token（权限/范围/有效期，token 值不变）",
        security: [
          {
            BearerAuth: [],
          },
        ],
        requestBody: {
          required: true,
          content: {
            "application/json": {
              schema: {
                $ref: "#/components/schemas/UpdateApiTokenDto",
              },
            },
          },
        },
        responses: {
          "200": {
            content: {
              "application/json": {
                schema: {
                  $ref: "#/components/schemas/UpdateApiTokenResponse",
                },
              },
            },
          },
          "401": {
            $ref: "#/components/responses/Unauthorized",
          },
          "404": {
            $ref: "#/components/responses/NotFound",
          },
        },
      },
      delete: {
        tags: ["Auth"],
        summary: "撤销长期 Token",
        security: [
          {
            BearerAuth: [],
          },
        ],
        responses: {
          "200": {
            content: {
              "application/json": {
                schema: {
                  $ref: "#/components/schemas/DeleteSuccessResponse",
                },
              },
            },
          },
          "401": {
            $ref: "#/components/responses/Unauthorized",
          },
          "404": {
            $ref: "#/components/responses/NotFound",
          },
        },
      },
    },
    "/auth/tokens/{id}/rotate": {
      parameters: [
        {
          $ref: "#/components/parameters/EntityId",
        },
      ],
      post: {
        tags: ["Auth"],
        summary: "轮转长期 Token（支持旧 token 宽限期）",
        security: [
          {
            BearerAuth: [],
          },
        ],
        requestBody: {
          required: false,
          content: {
            "application/json": {
              schema: {
                $ref: "#/components/schemas/RotateApiTokenDto",
              },
            },
          },
        },
        responses: {
          "201": {
            content: {
              "application/json": {
                schema: {
                  $ref: "#/components/schemas/RotateApiTokenResponse",
                },
              },
            },
          },
          "401": {
            $ref: "#/components/responses/Unauthorized",
          },
          "404": {
            $ref: "#/components/responses/NotFound",
          },
        },
      },
    },
    "/auth/api-keys/{id}": {
      parameters: [
        {
          $ref: "#/components/parameters/EntityId",
        },
      ],
      patch: {
        tags: ["Auth"],
        summary: "在线更新长期 Token（包装响应，token 值不变）",
        security: [
          {
            BearerAuth: [],
          },
        ],
        requestBody: {
          required: true,
          content: {
            "application/json": {
              schema: {
                $ref: "#/components/schemas/UpdateApiTokenDto",
              },
            },
          },
        },
        responses: {
          "200": {
            content: {
              "application/json": {
                schema: {
                  $ref: "#/components/schemas/UpdateApiTokenResponse",
                },
              },
            },
          },
          "401": {
            $ref: "#/components/responses/Unauthorized",
          },
          "404": {
            $ref: "#/components/responses/NotFound",
          },
        },
      },
      delete: {
        tags: ["Auth"],
        summary: "撤销长期 Token（包装响应）",
        security: [
          {
            BearerAuth: [],
          },
        ],
        responses: {
          "200": {
            content: {
              "application/json": {
                schema: {
                  $ref: "#/components/schemas/DeleteSuccessResponse",
                },
              },
            },
          },
          "401": {
            $ref: "#/components/responses/Unauthorized",
          },
          "404": {
            $ref: "#/components/responses/NotFound",
          },
        },
      },
    },
    "/auth/api-keys/{id}/rotate": {
      parameters: [
        {
          $ref: "#/components/parameters/EntityId",
        },
      ],
      post: {
        tags: ["Auth"],
        summary: "轮转长期 Token（包装响应，支持旧 token 宽限期）",
        security: [
          {
            BearerAuth: [],
          },
        ],
        requestBody: {
          required: false,
          content: {
            "application/json": {
              schema: {
                $ref: "#/components/schemas/RotateApiTokenDto",
              },
            },
          },
        },
        responses: {
          "201": {
            content: {
              "application/json": {
                schema: {
                  $ref: "#/components/schemas/RotateApiTokenResponse",
                },
              },
            },
          },
          "401": {
            $ref: "#/components/responses/Unauthorized",
          },
          "404": {
            $ref: "#/components/responses/NotFound",
          },
        },
      },
    },
    "/admin/projects": {
      get: {
        tags: ["Projects"],
        summary: "获取项目列表",
        description: "分页返回全部项目，支持关键字搜索。",
        security: [
          {
            BearerAuth: [],
          },
          {
            ApiKeyAuth: [],
          },
        ],
        parameters: [
          {
            $ref: "#/components/parameters/Limit",
          },
          {
            $ref: "#/components/parameters/Offset",
          },
          {
            name: "search",
            in: "query",
            required: false,
            schema: {
              type: "string",
              maxLength: 128,
            },
            description:
              "关键字，不区分大小写地匹配 project_key、name、description、author、repo_url 与历史别名——项目改名后按旧 key 搜索仍能找到它。",
            example: "verhub",
          },
        ],
        responses: {
          "200": {
            content: {
              "application/json": {
                schema: {
                  $ref: "#/components/schemas/ProjectListResponse",
                },
              },
            },
          },
          "401": {
            $ref: "#/components/responses/Unauthorized",
          },
        },
      },
      post: {
        tags: ["Projects"],
        summary: "创建项目",
        description: "创建新的项目元数据。",
        "x-verhub-doc": true,
        security: [
          {
            BearerAuth: [],
          },
          {
            ApiKeyAuth: [],
          },
        ],
        requestBody: {
          required: true,
          content: {
            "application/json": {
              schema: {
                $ref: "#/components/schemas/CreateProjectDto",
              },
            },
          },
        },
        responses: {
          "201": {
            content: {
              "application/json": {
                schema: {
                  $ref: "#/components/schemas/ProjectItem",
                },
              },
            },
          },
          "401": {
            $ref: "#/components/responses/Unauthorized",
          },
          "409": {
            description: "project_key 冲突",
            content: {
              "application/json": {
                schema: {
                  $ref: "#/components/schemas/ErrorResponse",
                },
              },
            },
          },
        },
      },
    },
    "/admin/projects/statistics": {
      get: {
        tags: ["Projects"],
        summary: "获取项目统计信息",
        security: [
          {
            BearerAuth: [],
          },
          {
            ApiKeyAuth: [],
          },
        ],
        responses: {
          "200": {
            content: {
              "application/json": {
                schema: {
                  type: "object",
                  required: ["count"],
                  properties: {
                    count: {
                      type: "integer",
                    },
                  },
                },
              },
            },
          },
          "401": {
            $ref: "#/components/responses/Unauthorized",
          },
        },
      },
    },
    "/admin/projects/github-repo-preview": {
      get: {
        tags: ["Projects"],
        summary: "从 GitHub 仓库地址预览项目信息",
        security: [
          {
            BearerAuth: [],
          },
          {
            ApiKeyAuth: [],
          },
        ],
        parameters: [
          {
            name: "repo_url",
            in: "query",
            required: true,
            schema: {
              type: "string",
              format: "uri",
              maxLength: 512,
            },
          },
        ],
        responses: {
          "200": {
            content: {
              "application/json": {
                schema: {
                  $ref: "#/components/schemas/GithubRepoProjectPreview",
                },
              },
            },
          },
          "401": {
            $ref: "#/components/responses/Unauthorized",
          },
          "404": {
            $ref: "#/components/responses/NotFound",
          },
        },
      },
    },
    "/admin/projects/{projectKey}": {
      parameters: [
        {
          $ref: "#/components/parameters/ProjectKeyByPath",
        },
      ],
      get: {
        tags: ["Projects"],
        summary: "获取单个项目",
        security: [
          {
            BearerAuth: [],
          },
          {
            ApiKeyAuth: [],
          },
        ],
        responses: {
          "200": {
            content: {
              "application/json": {
                schema: {
                  $ref: "#/components/schemas/ProjectItem",
                },
              },
            },
          },
          "401": {
            $ref: "#/components/responses/Unauthorized",
          },
          "404": {
            $ref: "#/components/responses/NotFound",
          },
        },
      },
      patch: {
        tags: ["Projects"],
        summary: "更新项目",
        description:
          "更新项目字段。若变更 project_key（改名），旧 key 会被自动登记为别名并继续 指向本项目——旧 key 下的内容仍可透明访问。新 key 不能与任何现有项目或别名冲突。",
        security: [
          {
            BearerAuth: [],
          },
          {
            ApiKeyAuth: [],
          },
        ],
        requestBody: {
          required: true,
          content: {
            "application/json": {
              schema: {
                $ref: "#/components/schemas/UpdateProjectDto",
              },
            },
          },
        },
        responses: {
          "200": {
            content: {
              "application/json": {
                schema: {
                  $ref: "#/components/schemas/ProjectItem",
                },
              },
            },
          },
          "401": {
            $ref: "#/components/responses/Unauthorized",
          },
          "404": {
            $ref: "#/components/responses/NotFound",
          },
          "409": {
            description: "project_key 冲突",
            content: {
              "application/json": {
                schema: {
                  $ref: "#/components/schemas/ErrorResponse",
                },
              },
            },
          },
        },
      },
      delete: {
        tags: ["Projects"],
        summary: "删除项目",
        description: "删除项目及其关联管理数据。",
        "x-verhub-doc": true,
        security: [
          {
            BearerAuth: [],
          },
          {
            ApiKeyAuth: [],
          },
        ],
        responses: {
          "200": {
            content: {
              "application/json": {
                schema: {
                  $ref: "#/components/schemas/DeleteSuccessResponse",
                },
              },
            },
          },
          "401": {
            $ref: "#/components/responses/Unauthorized",
          },
          "404": {
            $ref: "#/components/responses/NotFound",
          },
        },
      },
    },
    "/admin/projects/{projectKey}/aliases": {
      parameters: [
        {
          $ref: "#/components/parameters/ProjectKeyByPath",
        },
      ],
      get: {
        tags: ["Projects"],
        summary: "列出项目别名",
        description:
          "列出该项目改名后保留的旧 Project Key（别名）。以别名访问项目的公共与 管理接口都会透明命中当前项目，别名因此是旧 key 的跳转来源。",
        "x-verhub-doc": true,
        security: [
          {
            BearerAuth: [],
          },
          {
            ApiKeyAuth: [],
          },
        ],
        responses: {
          "200": {
            content: {
              "application/json": {
                schema: {
                  $ref: "#/components/schemas/ProjectAliasListResponse",
                },
              },
            },
          },
          "401": {
            $ref: "#/components/responses/Unauthorized",
          },
          "404": {
            $ref: "#/components/responses/NotFound",
          },
        },
      },
    },
    "/admin/projects/{projectKey}/aliases/{alias}": {
      parameters: [
        {
          $ref: "#/components/parameters/ProjectKeyByPath",
        },
        {
          name: "alias",
          in: "path",
          required: true,
          schema: {
            type: "string",
          },
          description: "要删除的别名（旧 Project Key）。",
        },
      ],
      delete: {
        tags: ["Projects"],
        summary: "删除项目别名",
        description:
          "删除一个别名。删除后旧 key 不再指向本项目，此后以它访问会返回 404， 且该 key 重新变为可用的 Project Key。",
        "x-verhub-doc": true,
        security: [
          {
            BearerAuth: [],
          },
          {
            ApiKeyAuth: [],
          },
        ],
        responses: {
          "200": {
            content: {
              "application/json": {
                schema: {
                  $ref: "#/components/schemas/DeleteSuccessResponse",
                },
              },
            },
          },
          "401": {
            $ref: "#/components/responses/Unauthorized",
          },
          "404": {
            $ref: "#/components/responses/NotFound",
          },
        },
      },
    },
    "/admin/projects/{projectKey}/locales": {
      parameters: [
        {
          $ref: "#/components/parameters/ProjectKeyByPath",
        },
      ],
      get: {
        tags: ["Projects"],
        summary: "列出项目注册的语言",
        description:
          "列出该项目注册的语言，先注册的在前。只有这里注册过的语言才能存公告译文， 也只有这些语言的偏好会被公开接口认账——公开端收到未注册的语言偏好时， 一律返回公告的默认内容。",
        "x-verhub-doc": true,
        security: [
          {
            BearerAuth: [],
          },
          {
            ApiKeyAuth: [],
          },
        ],
        responses: {
          "200": {
            content: {
              "application/json": {
                schema: {
                  $ref: "#/components/schemas/ProjectLocaleListResponse",
                },
              },
            },
          },
          "401": {
            $ref: "#/components/responses/Unauthorized",
          },
          "404": {
            $ref: "#/components/responses/NotFound",
          },
        },
      },
      post: {
        tags: ["Projects"],
        summary: "注册项目语言",
        description:
          "注册一个语言。该语言已注册（匹配大小写不敏感）时只更新展示名，不会新建第二行—— 同一语言存成 `zh-CN` 与 `zh-cn` 两份会让公告译文分裂到两个语言下。",
        "x-verhub-doc": true,
        security: [
          {
            BearerAuth: [],
          },
          {
            ApiKeyAuth: [],
          },
        ],
        requestBody: {
          required: true,
          content: {
            "application/json": {
              schema: {
                $ref: "#/components/schemas/CreateProjectLocaleDto",
              },
            },
          },
        },
        responses: {
          "201": {
            content: {
              "application/json": {
                schema: {
                  $ref: "#/components/schemas/ProjectLocaleItem",
                },
              },
            },
          },
          "400": {
            $ref: "#/components/responses/BadRequest",
          },
          "401": {
            $ref: "#/components/responses/Unauthorized",
          },
          "404": {
            $ref: "#/components/responses/NotFound",
          },
        },
      },
    },
    "/admin/projects/{projectKey}/locales/{locale}": {
      parameters: [
        {
          $ref: "#/components/parameters/ProjectKeyByPath",
        },
        {
          name: "locale",
          in: "path",
          required: true,
          schema: {
            type: "string",
          },
          description: "要修改或注销的语言标签（主标签或同义标签），匹配规则同公开端。",
        },
      ],
      patch: {
        tags: ["Projects"],
        summary: "修改项目语言",
        description:
          "修改已注册的语言，缺省字段保持原值。改主标签时，本项目下该语言的项目、版本与公告 译文在同一事务里迁到新标签；客户端若仍会提交旧标签，把它放进 aliases。 新主标签或同义标签与本项目其它语言相撞时 400；新主标签下已有注销语言遗留的译文时 409。",
        "x-verhub-doc": true,
        security: [
          {
            BearerAuth: [],
          },
          {
            ApiKeyAuth: [],
          },
        ],
        requestBody: {
          required: true,
          content: {
            "application/json": {
              schema: {
                $ref: "#/components/schemas/UpdateProjectLocaleDto",
              },
            },
          },
        },
        responses: {
          "200": {
            content: {
              "application/json": {
                schema: {
                  $ref: "#/components/schemas/ProjectLocaleItem",
                },
              },
            },
          },
          "400": {
            $ref: "#/components/responses/BadRequest",
          },
          "401": {
            $ref: "#/components/responses/Unauthorized",
          },
          "404": {
            $ref: "#/components/responses/NotFound",
          },
          "409": {
            description: "新主标签下已有注销语言遗留的译文",
            content: {
              "application/json": {
                schema: {
                  $ref: "#/components/schemas/ErrorResponse",
                },
              },
            },
          },
        },
      },
      delete: {
        tags: ["Projects"],
        summary: "注销项目语言",
        description:
          "注销一个语言。**已有的公告译文不会被删除**：它们留在库里，只是因为语言未注册 而暂时不可达（公开端回落到默认内容），重新注册该语言即恢复。",
        "x-verhub-doc": true,
        security: [
          {
            BearerAuth: [],
          },
          {
            ApiKeyAuth: [],
          },
        ],
        responses: {
          "200": {
            content: {
              "application/json": {
                schema: {
                  $ref: "#/components/schemas/DeleteSuccessResponse",
                },
              },
            },
          },
          "401": {
            $ref: "#/components/responses/Unauthorized",
          },
          "404": {
            $ref: "#/components/responses/NotFound",
          },
        },
      },
    },
    "/admin/projects/{projectKey}/github-webhook": {
      parameters: [
        {
          $ref: "#/components/parameters/ProjectKeyByPath",
        },
      ],
      get: {
        tags: ["Webhooks"],
        summary: "查询 GitHub Release Webhook 配置",
        description:
          "返回该项目的 GitHub Release Webhook 配置状态与需要填入 GitHub 的 Payload 路径。\n出于安全考虑只返回 secret 末 6 位提示，完整 secret 仅在设置或重新生成时返回一次。\n",
        "x-verhub-doc": true,
        security: [
          {
            BearerAuth: [],
          },
          {
            ApiKeyAuth: [],
          },
        ],
        responses: {
          "200": {
            content: {
              "application/json": {
                schema: {
                  $ref: "#/components/schemas/GithubWebhookSettings",
                },
              },
            },
          },
          "401": {
            $ref: "#/components/responses/Unauthorized",
          },
          "404": {
            $ref: "#/components/responses/NotFound",
          },
        },
      },
      put: {
        tags: ["Webhooks"],
        summary: "设置 GitHub Release Webhook Secret",
        description:
          "手动填入 secret，用于仓库上已经配置好 webhook 的场景。\n完整 secret 在本次响应中返回，之后不再可读。\n",
        "x-verhub-doc": true,
        security: [
          {
            BearerAuth: [],
          },
          {
            ApiKeyAuth: [],
          },
        ],
        requestBody: {
          required: true,
          content: {
            "application/json": {
              schema: {
                $ref: "#/components/schemas/SetGithubWebhookSecretDto",
              },
            },
          },
        },
        responses: {
          "200": {
            content: {
              "application/json": {
                schema: {
                  $ref: "#/components/schemas/GithubWebhookSecretRevealed",
                },
              },
            },
          },
          "400": {
            $ref: "#/components/responses/BadRequest",
          },
          "401": {
            $ref: "#/components/responses/Unauthorized",
          },
          "404": {
            $ref: "#/components/responses/NotFound",
          },
        },
      },
      delete: {
        tags: ["Webhooks"],
        summary: "清除 GitHub Release Webhook Secret",
        description: "清除后该项目的 webhook 接收端点会拒绝所有推送。",
        "x-verhub-doc": true,
        security: [
          {
            BearerAuth: [],
          },
          {
            ApiKeyAuth: [],
          },
        ],
        responses: {
          "200": {
            content: {
              "application/json": {
                schema: {
                  $ref: "#/components/schemas/GithubWebhookSettings",
                },
              },
            },
          },
          "401": {
            $ref: "#/components/responses/Unauthorized",
          },
          "404": {
            $ref: "#/components/responses/NotFound",
          },
        },
      },
    },
    "/admin/projects/{projectKey}/github-webhook/regenerate": {
      parameters: [
        {
          $ref: "#/components/parameters/ProjectKeyByPath",
        },
      ],
      post: {
        tags: ["Webhooks"],
        summary: "重新生成 GitHub Release Webhook Secret",
        description:
          "生成一个新的随机 secret 并覆盖原值，完整 secret 仅在本次响应中返回一次。\n旧 secret 立即失效，需要同步更新 GitHub 仓库上的 webhook 配置。\n",
        "x-verhub-doc": true,
        security: [
          {
            BearerAuth: [],
          },
          {
            ApiKeyAuth: [],
          },
        ],
        responses: {
          "200": {
            content: {
              "application/json": {
                schema: {
                  $ref: "#/components/schemas/GithubWebhookSecretRevealed",
                },
              },
            },
          },
          "401": {
            $ref: "#/components/responses/Unauthorized",
          },
          "404": {
            $ref: "#/components/responses/NotFound",
          },
        },
      },
    },
    "/webhooks/github/{projectKey}": {
      parameters: [
        {
          $ref: "#/components/parameters/ProjectKeyByPath",
        },
      ],
      post: {
        tags: ["Webhooks"],
        summary: "接收 GitHub Release Webhook 推送",
        description:
          "供 GitHub 仓库 Webhook 直接调用，不使用管理员 JWT 或 API Key，\n唯一凭据是项目上配置的 secret（`X-Hub-Signature-256` HMAC-SHA256 校验）。\n\n- 仅处理 `release` 事件的 `published` / `released` / `prereleased` / `created` / `edited` 动作\n- `deleted` / `unpublished` 不会删除已有版本，需人工在后台处理\n- 草稿（draft）release、无法解析为可比较版本号的 tag 会被跳过并返回 `ignored`\n- 版本号已存在时按 GitHub 推送内容覆盖，不存在时创建\n- 直接使用推送 payload 中的 release 数据，不再回查 GitHub API\n",
        "x-verhub-doc": true,
        security: [
          {
            GithubSignatureAuth: [],
          },
        ],
        parameters: [
          {
            name: "X-GitHub-Event",
            in: "header",
            required: true,
            description: "GitHub 事件名，仅 `release` 会触发同步，`ping` 返回 pong",
            example: "release",
            schema: {
              type: "string",
            },
          },
          {
            name: "X-GitHub-Delivery",
            in: "header",
            required: false,
            description: "GitHub 投递 ID，仅用于日志关联",
            schema: {
              type: "string",
            },
          },
        ],
        requestBody: {
          required: true,
          description: "GitHub release 事件原始负载",
          content: {
            "application/json": {
              schema: {
                $ref: "#/components/schemas/GithubReleaseEventPayload",
              },
            },
          },
        },
        responses: {
          "200": {
            content: {
              "application/json": {
                schema: {
                  $ref: "#/components/schemas/GithubWebhookDeliveryResult",
                },
              },
            },
          },
          "401": {
            description: "签名缺失或校验失败",
            content: {
              "application/json": {
                schema: {
                  $ref: "#/components/schemas/ErrorResponse",
                },
              },
            },
          },
          "403": {
            description: "项目未配置 webhook secret",
            content: {
              "application/json": {
                schema: {
                  $ref: "#/components/schemas/ErrorResponse",
                },
              },
            },
          },
          "404": {
            $ref: "#/components/responses/NotFound",
          },
        },
      },
    },
    "/admin/github-app": {
      get: {
        tags: ["GitHubApp"],
        summary: "查询实例级 GitHub App 配置",
        description:
          "返回 GitHub App 凭据的配置状态（私钥永不回读，仅返回 SHA-256 指纹）、\n已启用的功能列表与实例级反馈转发模板。仅接受管理员 JWT，不开放给 API Key。\n",
        "x-verhub-doc": true,
        security: [
          {
            BearerAuth: [],
          },
        ],
        responses: {
          "200": {
            content: {
              "application/json": {
                schema: {
                  $ref: "#/components/schemas/GithubAppConfigView",
                },
              },
            },
          },
          "401": {
            $ref: "#/components/responses/Unauthorized",
          },
        },
      },
      put: {
        tags: ["GitHubApp"],
        summary: "更新实例级 GitHub App 配置",
        description:
          "部分更新：只修改请求中出现的字段。`private_key` / `webhook_secret` 传空字符串表示清除。\n私钥以 AES-256-GCM 加密落库，密钥派生自实例的 JWT_SECRET。\n\n各功能所需的 GitHub App 权限：\n- `feedback_issue`（反馈转发 Issue）：Repository permissions → Issues: Read and write\n- `comment_commands`（评论命令触发工作流）：Repository permissions → Actions: Read and write，\n  并在 App 设置中订阅 Issue comment 事件、配置 Webhook URL 与 secret\n",
        "x-verhub-doc": true,
        security: [
          {
            BearerAuth: [],
          },
        ],
        requestBody: {
          required: true,
          content: {
            "application/json": {
              schema: {
                $ref: "#/components/schemas/UpdateGithubAppConfigDto",
              },
            },
          },
        },
        responses: {
          "200": {
            content: {
              "application/json": {
                schema: {
                  $ref: "#/components/schemas/GithubAppConfigView",
                },
              },
            },
          },
          "400": {
            $ref: "#/components/responses/BadRequest",
          },
          "401": {
            $ref: "#/components/responses/Unauthorized",
          },
        },
      },
      delete: {
        tags: ["GitHubApp"],
        summary: "清空实例级 GitHub App 配置",
        description: "清除凭据、功能开关与模板。项目级相关开关随即失效（active=false）。",
        "x-verhub-doc": true,
        security: [
          {
            BearerAuth: [],
          },
        ],
        responses: {
          "200": {
            content: {
              "application/json": {
                schema: {
                  $ref: "#/components/schemas/GithubAppConfigView",
                },
              },
            },
          },
          "401": {
            $ref: "#/components/responses/Unauthorized",
          },
        },
      },
    },
    "/admin/projects/{projectKey}/github-integration": {
      parameters: [
        {
          $ref: "#/components/parameters/ProjectKeyByPath",
        },
      ],
      get: {
        tags: ["GitHubApp"],
        summary: "查询项目级 GitHub 集成配置",
        description:
          "返回项目的 GitHub App 功能配置。`*_active` 字段是综合实例配置得出的实际生效状态：\n项目开关打开但实例功能未启用/凭据不全时为 false。\n",
        "x-verhub-doc": true,
        security: [
          {
            BearerAuth: [],
          },
          {
            ApiKeyAuth: [],
          },
        ],
        responses: {
          "200": {
            content: {
              "application/json": {
                schema: {
                  $ref: "#/components/schemas/ProjectGithubIntegrationView",
                },
              },
            },
          },
          "401": {
            $ref: "#/components/responses/Unauthorized",
          },
          "404": {
            $ref: "#/components/responses/NotFound",
          },
        },
      },
      put: {
        tags: ["GitHubApp"],
        summary: "更新项目级 GitHub 集成配置",
        description:
          "部分更新：只修改请求中出现的字段。打开某项功能要求实例级已启用对应功能且已配置仓库，\n否则返回 400。清空 `repo_full_name` 会连带关闭依赖仓库的开关。\n\n`feedback_issue_enabled` 只表示「允许转发」：是否转发由提交者在\n`POST /public/{projectKey}/feedbacks` 里用 `forward_to_github` 逐条选择。\n只有选了转发的提交才要求携带 `contact` 并受单 IP 转发限流约束。\n",
        "x-verhub-doc": true,
        security: [
          {
            BearerAuth: [],
          },
          {
            ApiKeyAuth: [],
          },
        ],
        requestBody: {
          required: true,
          content: {
            "application/json": {
              schema: {
                $ref: "#/components/schemas/UpdateProjectGithubIntegrationDto",
              },
            },
          },
        },
        responses: {
          "200": {
            content: {
              "application/json": {
                schema: {
                  $ref: "#/components/schemas/ProjectGithubIntegrationView",
                },
              },
            },
          },
          "400": {
            $ref: "#/components/responses/BadRequest",
          },
          "401": {
            $ref: "#/components/responses/Unauthorized",
          },
          "404": {
            $ref: "#/components/responses/NotFound",
          },
        },
      },
    },
    "/admin/projects/{projectKey}/github-integration/repo-template": {
      parameters: [
        {
          $ref: "#/components/parameters/ProjectKeyByPath",
        },
      ],
      get: {
        tags: ["GitHubApp"],
        summary: "预览仓库中的反馈 Issue 模板",
        description:
          "按项目已保存的 `feedback_issue_template_repo_path` 拉取目标仓库里的模板文件并解析。\n文件可带 `---` front matter 声明 `title` 与 `labels`，其余内容作为正文；\n没有 front matter 时整个文件即正文，标题退回内置模板。\n\n需要 GitHub App 的 Repository permissions → Contents: Read-only 权限。\n拉取失败不会返回 4xx/5xx，而是把原因放在 `error` 字段里返回 200。\n",
        "x-verhub-doc": true,
        security: [
          {
            BearerAuth: [],
          },
          {
            ApiKeyAuth: [],
          },
        ],
        parameters: [
          {
            in: "query",
            name: "refresh",
            required: false,
            schema: {
              type: "string",
              enum: ["true", "1"],
            },
            description: "传入后先作废服务端缓存再重新拉取",
          },
        ],
        responses: {
          "200": {
            content: {
              "application/json": {
                schema: {
                  $ref: "#/components/schemas/FeedbackIssueRepoTemplatePreview",
                },
              },
            },
          },
          "401": {
            $ref: "#/components/responses/Unauthorized",
          },
          "404": {
            $ref: "#/components/responses/NotFound",
          },
        },
      },
    },
    "/webhooks/github-app": {
      post: {
        tags: ["GitHubApp"],
        summary: "接收 GitHub App 事件推送",
        description:
          "GitHub App 的实例级事件入口（配置在 App 设置的 Webhook URL）。\n以实例级 GitHub App webhook secret 做 `X-Hub-Signature-256` HMAC-SHA256 校验。\n\n当前仅消费 `issue_comment` 的 `created` 动作：评论首行形如\n`/verhub-<命令名> <参数>` 时，按仓库路由到配置了该仓库且开启评论命令的项目，\n校验评论者的 author_association / 用户白名单后触发对应 workflow_dispatch。\n",
        "x-verhub-doc": true,
        security: [
          {
            GithubSignatureAuth: [],
          },
        ],
        parameters: [
          {
            name: "X-GitHub-Event",
            in: "header",
            required: true,
            description: "GitHub 事件名，仅 `issue_comment` 会被消费，`ping` 返回 pong",
            example: "issue_comment",
            schema: {
              type: "string",
            },
          },
          {
            name: "X-GitHub-Delivery",
            in: "header",
            required: false,
            description: "GitHub 投递 ID，仅用于日志关联",
            schema: {
              type: "string",
            },
          },
        ],
        requestBody: {
          required: true,
          description: "GitHub issue_comment 事件原始负载",
          content: {
            "application/json": {
              schema: {
                type: "object",
                additionalProperties: true,
              },
            },
          },
        },
        responses: {
          "200": {
            content: {
              "application/json": {
                schema: {
                  $ref: "#/components/schemas/GithubAppWebhookResult",
                },
              },
            },
          },
          "401": {
            description: "签名缺失或校验失败",
            content: {
              "application/json": {
                schema: {
                  $ref: "#/components/schemas/ErrorResponse",
                },
              },
            },
          },
          "403": {
            description: "实例未配置 GitHub App webhook secret",
            content: {
              "application/json": {
                schema: {
                  $ref: "#/components/schemas/ErrorResponse",
                },
              },
            },
          },
        },
      },
    },
    "/admin/projects/_status": {
      get: {
        tags: ["Projects"],
        summary: "Projects 模块状态",
        security: [
          {
            BearerAuth: [],
          },
          {
            ApiKeyAuth: [],
          },
        ],
        responses: {
          "200": {
            content: {
              "application/json": {
                schema: {
                  $ref: "#/components/schemas/ModuleStatusResponse",
                },
              },
            },
          },
          "401": {
            $ref: "#/components/responses/Unauthorized",
          },
        },
      },
    },
    "/admin/projects/{projectKey}/versions": {
      parameters: [
        {
          $ref: "#/components/parameters/ProjectKeyByPath",
        },
      ],
      get: {
        tags: ["Versions"],
        summary: "获取版本列表",
        description: "分页返回项目下的版本，支持关键字搜索与平台、状态位筛选。",
        security: [
          {
            BearerAuth: [],
          },
          {
            ApiKeyAuth: [],
          },
        ],
        parameters: [
          {
            $ref: "#/components/parameters/Limit",
          },
          {
            $ref: "#/components/parameters/Offset",
          },
          {
            name: "search",
            in: "query",
            required: false,
            schema: {
              type: "string",
              maxLength: 128,
            },
            description:
              "关键字，不区分大小写地匹配 version、comparable_version、title 与 content。",
            example: 1.2,
          },
          {
            $ref: "#/components/parameters/ListPlatform",
          },
          {
            name: "is_preview",
            in: "query",
            required: false,
            schema: {
              type: "boolean",
            },
            description: "只看预览版 / 只看正式版；不传则不限。",
          },
          {
            name: "is_deprecated",
            in: "query",
            required: false,
            schema: {
              type: "boolean",
            },
            description: "只看已废弃 / 只看未废弃；不传则不限。",
          },
          {
            name: "is_milestone",
            in: "query",
            required: false,
            schema: {
              type: "boolean",
            },
            description: "只看里程碑版本；不传则不限。",
          },
          {
            name: "forced",
            in: "query",
            required: false,
            schema: {
              type: "boolean",
            },
            description: "只看强制更新版本；不传则不限。",
          },
        ],
        responses: {
          "200": {
            content: {
              "application/json": {
                schema: {
                  $ref: "#/components/schemas/VersionListResponse",
                },
              },
            },
          },
          "401": {
            $ref: "#/components/responses/Unauthorized",
          },
          "404": {
            $ref: "#/components/responses/NotFound",
          },
        },
      },
      post: {
        tags: ["Versions"],
        summary: "创建版本",
        description: "为指定项目新增版本。",
        "x-verhub-doc": true,
        security: [
          {
            BearerAuth: [],
          },
          {
            ApiKeyAuth: [],
          },
        ],
        requestBody: {
          required: true,
          content: {
            "application/json": {
              schema: {
                $ref: "#/components/schemas/CreateVersionDto",
              },
            },
          },
        },
        responses: {
          "201": {
            content: {
              "application/json": {
                schema: {
                  $ref: "#/components/schemas/VersionItem",
                },
              },
            },
          },
          "401": {
            $ref: "#/components/responses/Unauthorized",
          },
          "404": {
            $ref: "#/components/responses/NotFound",
          },
          "409": {
            description: "同项目 version 冲突",
            content: {
              "application/json": {
                schema: {
                  $ref: "#/components/schemas/ErrorResponse",
                },
              },
            },
          },
        },
      },
    },
    "/admin/projects/{projectKey}/versions/github-release-preview": {
      parameters: [
        {
          $ref: "#/components/parameters/ProjectKeyByPath",
        },
      ],
      get: {
        tags: ["Versions"],
        summary: "从 GitHub Release 预填版本草稿",
        security: [
          {
            BearerAuth: [],
          },
          {
            ApiKeyAuth: [],
          },
        ],
        parameters: [
          {
            name: "tag",
            in: "query",
            required: false,
            schema: {
              type: "string",
              maxLength: 128,
            },
          },
        ],
        responses: {
          "200": {
            content: {
              "application/json": {
                schema: {
                  $ref: "#/components/schemas/GithubReleaseVersionPreview",
                },
              },
            },
          },
          "400": {
            $ref: "#/components/responses/BadRequest",
          },
          "401": {
            $ref: "#/components/responses/Unauthorized",
          },
          "404": {
            $ref: "#/components/responses/NotFound",
          },
        },
      },
    },
    "/admin/projects/{projectKey}/versions/github-release-import": {
      parameters: [
        {
          $ref: "#/components/parameters/ProjectKeyByPath",
        },
      ],
      post: {
        tags: ["Versions"],
        summary: "从 GitHub Release 导入历史版本",
        security: [
          {
            BearerAuth: [],
          },
          {
            ApiKeyAuth: [],
          },
        ],
        responses: {
          "200": {
            content: {
              "application/json": {
                schema: {
                  $ref: "#/components/schemas/VersionImportResult",
                },
              },
            },
          },
          "400": {
            $ref: "#/components/responses/BadRequest",
          },
          "401": {
            $ref: "#/components/responses/Unauthorized",
          },
          "404": {
            $ref: "#/components/responses/NotFound",
          },
        },
      },
    },
    "/admin/projects/{projectKey}/versions/by-version/{version}": {
      parameters: [
        {
          $ref: "#/components/parameters/ProjectKeyByPath",
        },
        {
          name: "version",
          in: "path",
          required: true,
          description: "目标版本号，按 version 字段精确匹配",
          schema: {
            type: "string",
            maxLength: 64,
          },
        },
      ],
      put: {
        tags: ["Versions"],
        summary: "按版本号创建或更新版本（支持管理员 JWT 或 API Key）",
        description:
          "幂等发布端点：项目下不存在该版本号时创建，已存在则就地更新， 调用方无需先查出版本 id。API Key 需要 `versions:write` scope。\n",
        security: [
          {
            BearerAuth: [],
          },
          {
            ApiKeyAuth: [],
          },
        ],
        requestBody: {
          required: true,
          content: {
            "application/json": {
              schema: {
                $ref: "#/components/schemas/UpsertVersionDto",
              },
            },
          },
        },
        responses: {
          "200": {
            description: "已有版本被更新",
            content: {
              "application/json": {
                schema: {
                  $ref: "#/components/schemas/VersionItem",
                },
              },
            },
          },
          "201": {
            description: "版本被创建",
            content: {
              "application/json": {
                schema: {
                  $ref: "#/components/schemas/VersionItem",
                },
              },
            },
          },
          "400": {
            $ref: "#/components/responses/BadRequest",
          },
          "401": {
            $ref: "#/components/responses/Unauthorized",
          },
          "404": {
            $ref: "#/components/responses/NotFound",
          },
        },
      },
    },
    "/admin/projects/{projectKey}/versions/{id}": {
      parameters: [
        {
          $ref: "#/components/parameters/ProjectKeyByPath",
        },
        {
          $ref: "#/components/parameters/EntityId",
        },
      ],
      get: {
        tags: ["Versions"],
        summary: "获取单个版本",
        security: [
          {
            BearerAuth: [],
          },
          {
            ApiKeyAuth: [],
          },
        ],
        responses: {
          "200": {
            content: {
              "application/json": {
                schema: {
                  $ref: "#/components/schemas/VersionItem",
                },
              },
            },
          },
          "401": {
            $ref: "#/components/responses/Unauthorized",
          },
          "404": {
            $ref: "#/components/responses/NotFound",
          },
        },
      },
      patch: {
        tags: ["Versions"],
        summary: "更新版本",
        description: "修改版本字段，支持 latest/preview/published_at。",
        "x-verhub-doc": true,
        security: [
          {
            BearerAuth: [],
          },
          {
            ApiKeyAuth: [],
          },
        ],
        requestBody: {
          required: true,
          content: {
            "application/json": {
              schema: {
                $ref: "#/components/schemas/UpdateVersionDto",
              },
            },
          },
        },
        responses: {
          "200": {
            content: {
              "application/json": {
                schema: {
                  $ref: "#/components/schemas/VersionItem",
                },
              },
            },
          },
          "401": {
            $ref: "#/components/responses/Unauthorized",
          },
          "404": {
            $ref: "#/components/responses/NotFound",
          },
          "409": {
            description: "同项目 version 冲突",
            content: {
              "application/json": {
                schema: {
                  $ref: "#/components/schemas/ErrorResponse",
                },
              },
            },
          },
        },
      },
      delete: {
        tags: ["Versions"],
        summary: "删除版本",
        description: "删除指定版本。",
        "x-verhub-doc": true,
        security: [
          {
            BearerAuth: [],
          },
          {
            ApiKeyAuth: [],
          },
        ],
        responses: {
          "200": {
            content: {
              "application/json": {
                schema: {
                  $ref: "#/components/schemas/DeleteSuccessResponse",
                },
              },
            },
          },
          "401": {
            $ref: "#/components/responses/Unauthorized",
          },
          "404": {
            $ref: "#/components/responses/NotFound",
          },
        },
      },
    },
    "/admin/projects/{projectKey}/versions/_status": {
      parameters: [
        {
          $ref: "#/components/parameters/ProjectKeyByPath",
        },
      ],
      get: {
        tags: ["Versions"],
        summary: "Versions 模块状态",
        security: [
          {
            BearerAuth: [],
          },
          {
            ApiKeyAuth: [],
          },
        ],
        responses: {
          "200": {
            content: {
              "application/json": {
                schema: {
                  $ref: "#/components/schemas/ModuleStatusResponse",
                },
              },
            },
          },
          "401": {
            $ref: "#/components/responses/Unauthorized",
          },
        },
      },
    },
    "/admin/projects/versions": {
      post: {
        tags: ["Versions"],
        summary: "通过 project_key 创建版本（兼容路径）",
        security: [
          {
            BearerAuth: [],
          },
          {
            ApiKeyAuth: [],
          },
        ],
        requestBody: {
          required: true,
          content: {
            "application/json": {
              schema: {
                $ref: "#/components/schemas/CreateProjectVersionDto",
              },
            },
          },
        },
        responses: {
          "201": {
            content: {
              "application/json": {
                schema: {
                  $ref: "#/components/schemas/VersionItem",
                },
              },
            },
          },
          "401": {
            $ref: "#/components/responses/Unauthorized",
          },
          "404": {
            $ref: "#/components/responses/NotFound",
          },
        },
      },
    },
    "/admin/versions/{version_id}": {
      parameters: [
        {
          name: "version_id",
          in: "path",
          required: true,
          schema: {
            type: "string",
          },
        },
      ],
      get: {
        tags: ["Versions"],
        summary: "按版本ID获取版本（兼容路径）",
        security: [
          {
            BearerAuth: [],
          },
          {
            ApiKeyAuth: [],
          },
        ],
        responses: {
          "200": {
            content: {
              "application/json": {
                schema: {
                  $ref: "#/components/schemas/VersionItem",
                },
              },
            },
          },
          "401": {
            $ref: "#/components/responses/Unauthorized",
          },
          "404": {
            $ref: "#/components/responses/NotFound",
          },
        },
      },
      patch: {
        tags: ["Versions"],
        summary: "按版本ID更新版本（兼容路径）",
        security: [
          {
            BearerAuth: [],
          },
          {
            ApiKeyAuth: [],
          },
        ],
        requestBody: {
          required: true,
          content: {
            "application/json": {
              schema: {
                $ref: "#/components/schemas/UpdateVersionDto",
              },
            },
          },
        },
        responses: {
          "200": {
            content: {
              "application/json": {
                schema: {
                  $ref: "#/components/schemas/VersionItem",
                },
              },
            },
          },
          "401": {
            $ref: "#/components/responses/Unauthorized",
          },
          "404": {
            $ref: "#/components/responses/NotFound",
          },
          "409": {
            description: "同项目 version 冲突",
            content: {
              "application/json": {
                schema: {
                  $ref: "#/components/schemas/ErrorResponse",
                },
              },
            },
          },
        },
      },
      delete: {
        tags: ["Versions"],
        summary: "按版本ID删除版本（兼容路径）",
        security: [
          {
            BearerAuth: [],
          },
          {
            ApiKeyAuth: [],
          },
        ],
        responses: {
          "200": {
            content: {
              "application/json": {
                schema: {
                  $ref: "#/components/schemas/DeleteSuccessResponse",
                },
              },
            },
          },
          "401": {
            $ref: "#/components/responses/Unauthorized",
          },
          "404": {
            $ref: "#/components/responses/NotFound",
          },
        },
      },
    },
    "/admin/versions/statistics": {
      get: {
        tags: ["Versions"],
        summary: "获取版本统计信息",
        security: [
          {
            BearerAuth: [],
          },
          {
            ApiKeyAuth: [],
          },
        ],
        responses: {
          "200": {
            content: {
              "application/json": {
                schema: {
                  type: "object",
                  required: [
                    "total_versions",
                    "total_projects",
                    "forced_versions",
                    "latest_version_time",
                    "first_version_time",
                  ],
                  properties: {
                    total_versions: {
                      type: "integer",
                    },
                    total_projects: {
                      type: "integer",
                    },
                    forced_versions: {
                      type: "integer",
                    },
                    latest_version_time: {
                      type: ["integer", "null"],
                    },
                    first_version_time: {
                      type: ["integer", "null"],
                    },
                  },
                },
              },
            },
          },
          "401": {
            $ref: "#/components/responses/Unauthorized",
          },
        },
      },
    },
    "/admin/projects/{projectKey}/announcements": {
      parameters: [
        {
          $ref: "#/components/parameters/ProjectKeyByPath",
        },
      ],
      get: {
        tags: ["Announcements"],
        summary: "获取公告列表",
        description: "分页返回项目下的公告（含已隐藏的），支持关键字搜索与平台、置顶、隐藏筛选。",
        security: [
          {
            BearerAuth: [],
          },
          {
            ApiKeyAuth: [],
          },
        ],
        parameters: [
          {
            $ref: "#/components/parameters/Limit",
          },
          {
            $ref: "#/components/parameters/Offset",
          },
          {
            name: "search",
            in: "query",
            required: false,
            schema: {
              type: "string",
              maxLength: 128,
            },
            description: "关键字，不区分大小写地匹配 title、content 与 author。",
            example: "维护",
          },
          {
            $ref: "#/components/parameters/ListPlatform",
          },
          {
            name: "is_pinned",
            in: "query",
            required: false,
            schema: {
              type: "boolean",
            },
            description: "只看置顶 / 只看非置顶；不传则不限。",
          },
          {
            name: "is_hidden",
            in: "query",
            required: false,
            schema: {
              type: "boolean",
            },
            description:
              "只看已隐藏 / 只看未隐藏；不传则不限。与反馈、日志的 include_hidden 不同： 公告的隐藏是发布流程的一部分（先建后放），后台默认就会列出隐藏的公告。",
          },
        ],
        responses: {
          "200": {
            content: {
              "application/json": {
                schema: {
                  $ref: "#/components/schemas/AnnouncementListResponse",
                },
              },
            },
          },
          "401": {
            $ref: "#/components/responses/Unauthorized",
          },
          "404": {
            $ref: "#/components/responses/NotFound",
          },
        },
      },
      post: {
        tags: ["Announcements"],
        summary: "新增公告",
        description: "创建对外公告。",
        "x-verhub-doc": true,
        security: [
          {
            BearerAuth: [],
          },
          {
            ApiKeyAuth: [],
          },
        ],
        requestBody: {
          required: true,
          content: {
            "application/json": {
              schema: {
                $ref: "#/components/schemas/CreateAnnouncementDto",
              },
            },
          },
        },
        responses: {
          "201": {
            content: {
              "application/json": {
                schema: {
                  $ref: "#/components/schemas/AnnouncementItem",
                },
              },
            },
          },
          "401": {
            $ref: "#/components/responses/Unauthorized",
          },
          "404": {
            $ref: "#/components/responses/NotFound",
          },
        },
      },
    },
    "/admin/projects/{projectKey}/announcements/{id}": {
      parameters: [
        {
          $ref: "#/components/parameters/ProjectKeyByPath",
        },
        {
          $ref: "#/components/parameters/EntityId",
        },
      ],
      get: {
        tags: ["Announcements"],
        summary: "获取单条公告",
        security: [
          {
            BearerAuth: [],
          },
          {
            ApiKeyAuth: [],
          },
        ],
        responses: {
          "200": {
            content: {
              "application/json": {
                schema: {
                  $ref: "#/components/schemas/AnnouncementItem",
                },
              },
            },
          },
          "401": {
            $ref: "#/components/responses/Unauthorized",
          },
          "404": {
            $ref: "#/components/responses/NotFound",
          },
        },
      },
      patch: {
        tags: ["Announcements"],
        summary: "更新公告",
        description: "编辑指定公告的标题、内容、置顶状态与发布时间。",
        "x-verhub-doc": true,
        security: [
          {
            BearerAuth: [],
          },
          {
            ApiKeyAuth: [],
          },
        ],
        requestBody: {
          required: true,
          content: {
            "application/json": {
              schema: {
                $ref: "#/components/schemas/UpdateAnnouncementDto",
              },
            },
          },
        },
        responses: {
          "200": {
            content: {
              "application/json": {
                schema: {
                  $ref: "#/components/schemas/AnnouncementItem",
                },
              },
            },
          },
          "401": {
            $ref: "#/components/responses/Unauthorized",
          },
          "404": {
            $ref: "#/components/responses/NotFound",
          },
        },
      },
      delete: {
        tags: ["Announcements"],
        summary: "删除公告",
        description: "删除公告记录。",
        "x-verhub-doc": true,
        security: [
          {
            BearerAuth: [],
          },
          {
            ApiKeyAuth: [],
          },
        ],
        responses: {
          "200": {
            content: {
              "application/json": {
                schema: {
                  $ref: "#/components/schemas/DeleteSuccessResponse",
                },
              },
            },
          },
          "401": {
            $ref: "#/components/responses/Unauthorized",
          },
          "404": {
            $ref: "#/components/responses/NotFound",
          },
        },
      },
    },
    "/admin/projects/{projectKey}/announcements/_status": {
      parameters: [
        {
          $ref: "#/components/parameters/ProjectKeyByPath",
        },
      ],
      get: {
        tags: ["Announcements"],
        summary: "Announcements 模块状态",
        security: [
          {
            BearerAuth: [],
          },
          {
            ApiKeyAuth: [],
          },
        ],
        responses: {
          "200": {
            content: {
              "application/json": {
                schema: {
                  $ref: "#/components/schemas/ModuleStatusResponse",
                },
              },
            },
          },
          "401": {
            $ref: "#/components/responses/Unauthorized",
          },
        },
      },
    },
    "/admin/projects/announcements": {
      post: {
        tags: ["Announcements"],
        summary: "通过 project_key 创建公告（兼容路径）",
        security: [
          {
            BearerAuth: [],
          },
          {
            ApiKeyAuth: [],
          },
        ],
        requestBody: {
          required: true,
          content: {
            "application/json": {
              schema: {
                $ref: "#/components/schemas/CreateProjectAnnouncementDto",
              },
            },
          },
        },
        responses: {
          "201": {
            content: {
              "application/json": {
                schema: {
                  $ref: "#/components/schemas/AnnouncementItem",
                },
              },
            },
          },
          "401": {
            $ref: "#/components/responses/Unauthorized",
          },
          "404": {
            $ref: "#/components/responses/NotFound",
          },
        },
      },
    },
    "/admin/announcements/{announcement_id}": {
      parameters: [
        {
          name: "announcement_id",
          in: "path",
          required: true,
          schema: {
            type: "string",
          },
        },
      ],
      patch: {
        tags: ["Announcements"],
        summary: "按公告ID更新公告（兼容路径）",
        security: [
          {
            BearerAuth: [],
          },
          {
            ApiKeyAuth: [],
          },
        ],
        requestBody: {
          required: true,
          content: {
            "application/json": {
              schema: {
                $ref: "#/components/schemas/UpdateAnnouncementDto",
              },
            },
          },
        },
        responses: {
          "200": {
            content: {
              "application/json": {
                schema: {
                  $ref: "#/components/schemas/AnnouncementItem",
                },
              },
            },
          },
          "401": {
            $ref: "#/components/responses/Unauthorized",
          },
          "404": {
            $ref: "#/components/responses/NotFound",
          },
        },
      },
      delete: {
        tags: ["Announcements"],
        summary: "按公告ID删除公告（兼容路径）",
        security: [
          {
            BearerAuth: [],
          },
          {
            ApiKeyAuth: [],
          },
        ],
        responses: {
          "200": {
            content: {
              "application/json": {
                schema: {
                  $ref: "#/components/schemas/DeleteSuccessResponse",
                },
              },
            },
          },
          "401": {
            $ref: "#/components/responses/Unauthorized",
          },
          "404": {
            $ref: "#/components/responses/NotFound",
          },
        },
      },
    },
    "/admin/announcements/statistics": {
      get: {
        tags: ["Announcements"],
        summary: "获取公告统计信息",
        security: [
          {
            BearerAuth: [],
          },
          {
            ApiKeyAuth: [],
          },
        ],
        responses: {
          "200": {
            content: {
              "application/json": {
                schema: {
                  type: "object",
                  required: ["count", "pinned_count"],
                  properties: {
                    count: {
                      type: "integer",
                    },
                    pinned_count: {
                      type: "integer",
                    },
                  },
                },
              },
            },
          },
          "401": {
            $ref: "#/components/responses/Unauthorized",
          },
        },
      },
    },
    "/admin/projects/{projectKey}/feedbacks": {
      parameters: [
        {
          $ref: "#/components/parameters/ProjectKeyByPath",
        },
      ],
      get: {
        tags: ["Feedbacks"],
        summary: "查询反馈列表",
        description:
          "按项目分页查询反馈，支持关键字搜索与平台、评分筛选。默认不返回已隐藏的反馈， `include_hidden=true` 时一并返回。",
        "x-verhub-doc": true,
        security: [
          {
            BearerAuth: [],
          },
          {
            ApiKeyAuth: [],
          },
        ],
        parameters: [
          {
            $ref: "#/components/parameters/Limit",
          },
          {
            $ref: "#/components/parameters/Offset",
          },
          {
            name: "include_hidden",
            in: "query",
            required: false,
            schema: {
              type: "boolean",
              default: false,
            },
            description: "是否连已隐藏的反馈一起返回。",
          },
          {
            name: "search",
            in: "query",
            required: false,
            schema: {
              type: "string",
              maxLength: 128,
            },
            description:
              "关键字，不区分大小写地匹配 content、user_id、contact、ip、city、country_name、 region_name 与 platform_version；custom_data 为 JSON 列，不参与匹配。",
            example: "user@example.com",
          },
          {
            $ref: "#/components/parameters/ListPlatform",
          },
          {
            name: "rating",
            in: "query",
            required: false,
            schema: {
              type: "integer",
              minimum: 1,
              maximum: 5,
            },
            description: "只看该评分的反馈；未评分的反馈不会命中任何评分值。",
          },
        ],
        responses: {
          "200": {
            content: {
              "application/json": {
                schema: {
                  $ref: "#/components/schemas/FeedbackListResponse",
                },
              },
            },
          },
          "401": {
            $ref: "#/components/responses/Unauthorized",
          },
          "404": {
            $ref: "#/components/responses/NotFound",
          },
        },
      },
      post: {
        tags: ["Feedbacks"],
        summary: "后台手动新增反馈",
        description:
          "后台补录渠道外收集到的反馈。与客户端提交端点不同：不做重复抑制，也不写入 ip / user_agent / 地理位置等来源字段（这些只在真实客户端上报时才有意义）。",
        "x-verhub-doc": true,
        security: [
          {
            BearerAuth: [],
          },
          {
            ApiKeyAuth: [],
          },
        ],
        requestBody: {
          required: true,
          content: {
            "application/json": {
              schema: {
                $ref: "#/components/schemas/CreateFeedbackDto",
              },
            },
          },
        },
        responses: {
          "201": {
            description: "创建成功",
            content: {
              "application/json": {
                schema: {
                  $ref: "#/components/schemas/FeedbackItem",
                },
              },
            },
          },
          "401": {
            $ref: "#/components/responses/Unauthorized",
          },
          "404": {
            $ref: "#/components/responses/NotFound",
          },
        },
      },
    },
    "/admin/projects/{projectKey}/feedbacks/{id}": {
      parameters: [
        {
          $ref: "#/components/parameters/ProjectKeyByPath",
        },
        {
          $ref: "#/components/parameters/EntityId",
        },
      ],
      get: {
        tags: ["Feedbacks"],
        summary: "获取单条反馈",
        security: [
          {
            BearerAuth: [],
          },
          {
            ApiKeyAuth: [],
          },
        ],
        responses: {
          "200": {
            content: {
              "application/json": {
                schema: {
                  $ref: "#/components/schemas/FeedbackItem",
                },
              },
            },
          },
          "401": {
            $ref: "#/components/responses/Unauthorized",
          },
          "404": {
            $ref: "#/components/responses/NotFound",
          },
        },
      },
      patch: {
        tags: ["Feedbacks"],
        summary: "编辑反馈",
        description: "编辑指定反馈内容与评分。",
        "x-verhub-doc": true,
        security: [
          {
            BearerAuth: [],
          },
          {
            ApiKeyAuth: [],
          },
        ],
        requestBody: {
          required: true,
          content: {
            "application/json": {
              schema: {
                $ref: "#/components/schemas/UpdateFeedbackDto",
              },
            },
          },
        },
        responses: {
          "200": {
            description: "更新后的反馈",
            content: {
              "application/json": {
                schema: {
                  $ref: "#/components/schemas/FeedbackItem",
                },
              },
            },
          },
          "401": {
            $ref: "#/components/responses/Unauthorized",
          },
          "404": {
            $ref: "#/components/responses/NotFound",
          },
        },
      },
      delete: {
        tags: ["Feedbacks"],
        summary: "删除反馈",
        description: "删除指定反馈记录。",
        "x-verhub-doc": true,
        security: [
          {
            BearerAuth: [],
          },
          {
            ApiKeyAuth: [],
          },
        ],
        responses: {
          "200": {
            description: "删除成功",
            content: {
              "application/json": {
                schema: {
                  $ref: "#/components/schemas/DeleteSuccessResponse",
                },
              },
            },
          },
          "401": {
            $ref: "#/components/responses/Unauthorized",
          },
          "404": {
            $ref: "#/components/responses/NotFound",
          },
        },
      },
    },
    "/admin/feedbacks/statistics": {
      get: {
        tags: ["Feedbacks"],
        summary: "获取反馈统计信息",
        security: [
          {
            BearerAuth: [],
          },
          {
            ApiKeyAuth: [],
          },
        ],
        responses: {
          "200": {
            content: {
              "application/json": {
                schema: {
                  type: "object",
                  required: ["count", "rate_count", "rate_avg"],
                  properties: {
                    count: {
                      type: "integer",
                    },
                    rate_count: {
                      type: "integer",
                    },
                    rate_avg: {
                      type: ["number", "null"],
                    },
                  },
                },
              },
            },
          },
          "401": {
            $ref: "#/components/responses/Unauthorized",
          },
        },
      },
    },
    "/admin/feedbacks/{feedback_id}": {
      parameters: [
        {
          name: "feedback_id",
          in: "path",
          required: true,
          schema: {
            type: "string",
          },
        },
      ],
      patch: {
        tags: ["Feedbacks"],
        summary: "按反馈ID更新反馈（兼容路径）",
        security: [
          {
            BearerAuth: [],
          },
          {
            ApiKeyAuth: [],
          },
        ],
        requestBody: {
          required: true,
          content: {
            "application/json": {
              schema: {
                $ref: "#/components/schemas/UpdateFeedbackDto",
              },
            },
          },
        },
        responses: {
          "200": {
            content: {
              "application/json": {
                schema: {
                  $ref: "#/components/schemas/FeedbackItem",
                },
              },
            },
          },
          "401": {
            $ref: "#/components/responses/Unauthorized",
          },
          "404": {
            $ref: "#/components/responses/NotFound",
          },
        },
      },
      delete: {
        tags: ["Feedbacks"],
        summary: "按反馈ID删除反馈（兼容路径）",
        security: [
          {
            BearerAuth: [],
          },
          {
            ApiKeyAuth: [],
          },
        ],
        responses: {
          "200": {
            content: {
              "application/json": {
                schema: {
                  $ref: "#/components/schemas/DeleteSuccessResponse",
                },
              },
            },
          },
          "401": {
            $ref: "#/components/responses/Unauthorized",
          },
          "404": {
            $ref: "#/components/responses/NotFound",
          },
        },
      },
    },
    "/feedbacks/_status": {
      get: {
        tags: ["Feedbacks"],
        summary: "Feedbacks 模块状态",
        responses: {
          "200": {
            content: {
              "application/json": {
                schema: {
                  $ref: "#/components/schemas/ModuleStatusResponse",
                },
              },
            },
          },
        },
      },
    },
    "/admin/terms/documents": {
      get: {
        tags: ["Terms"],
        summary: "列出条款文档设置",
        description:
          "返回全部条款文档的设置视图（含生效正文、自定义草稿与内置原文）。\n条款接口仅接受管理员 JWT，不开放给 API Key：条款是站点对外的法律声明，\n改动影响每一个访问者。\n",
        "x-verhub-doc": true,
        security: [
          {
            BearerAuth: [],
          },
        ],
        responses: {
          "200": {
            content: {
              "application/json": {
                schema: {
                  $ref: "#/components/schemas/TermsDocumentConfigListResponse",
                },
              },
            },
          },
          "401": {
            $ref: "#/components/responses/Unauthorized",
          },
        },
      },
    },
    "/admin/terms/documents/{slug}": {
      parameters: [
        {
          $ref: "#/components/parameters/TermsSlugByPath",
        },
      ],
      get: {
        tags: ["Terms"],
        summary: "查询单份条款文档设置",
        "x-verhub-doc": true,
        security: [
          {
            BearerAuth: [],
          },
        ],
        responses: {
          "200": {
            content: {
              "application/json": {
                schema: {
                  $ref: "#/components/schemas/TermsDocumentConfigView",
                },
              },
            },
          },
          "401": {
            $ref: "#/components/responses/Unauthorized",
          },
          "404": {
            $ref: "#/components/responses/NotFound",
          },
        },
      },
      put: {
        tags: ["Terms"],
        summary: "更新条款文档",
        description:
          "部分更新：只修改请求中出现的字段。`custom` 关闭时 `content` 仍会保存为草稿，\n重新打开即可继续编辑；`content` 传空字符串表示清除草稿。\n",
        "x-verhub-doc": true,
        security: [
          {
            BearerAuth: [],
          },
        ],
        requestBody: {
          required: true,
          content: {
            "application/json": {
              schema: {
                $ref: "#/components/schemas/UpdateTermsDocumentDto",
              },
            },
          },
        },
        responses: {
          "200": {
            content: {
              "application/json": {
                schema: {
                  $ref: "#/components/schemas/TermsDocumentConfigView",
                },
              },
            },
          },
          "400": {
            $ref: "#/components/responses/BadRequest",
          },
          "401": {
            $ref: "#/components/responses/Unauthorized",
          },
          "404": {
            $ref: "#/components/responses/NotFound",
          },
        },
      },
      delete: {
        tags: ["Terms"],
        summary: "恢复内置条款正文",
        description: "关闭自定义开关并丢弃草稿，前台随即回到内置正文。",
        "x-verhub-doc": true,
        security: [
          {
            BearerAuth: [],
          },
        ],
        responses: {
          "200": {
            content: {
              "application/json": {
                schema: {
                  $ref: "#/components/schemas/TermsDocumentConfigView",
                },
              },
            },
          },
          "401": {
            $ref: "#/components/responses/Unauthorized",
          },
          "404": {
            $ref: "#/components/responses/NotFound",
          },
        },
      },
    },
    "/public/terms": {
      get: {
        tags: ["Terms"],
        summary: "列出条款文档",
        description: "返回全部条款文档的标题与最后更新时间，不含正文，供前台在文档之间导航。",
        "x-verhub-doc": true,
        responses: {
          "200": {
            content: {
              "application/json": {
                schema: {
                  $ref: "#/components/schemas/TermsDocumentListResponse",
                },
              },
            },
          },
        },
      },
    },
    "/public/terms/{slug}": {
      parameters: [
        {
          $ref: "#/components/parameters/TermsSlugByPath",
        },
      ],
      get: {
        tags: ["Terms"],
        summary: "获取条款文档正文",
        description:
          "返回当前生效的正文（Markdown）。实例未自定义时返回内置正文，\n因此已登记的文档任何时候都有正文可读。\n",
        "x-verhub-doc": true,
        responses: {
          "200": {
            content: {
              "application/json": {
                schema: {
                  $ref: "#/components/schemas/TermsDocumentView",
                },
              },
            },
          },
          "404": {
            $ref: "#/components/responses/NotFound",
          },
        },
      },
    },
    "/admin/translation": {
      get: {
        tags: ["Translation"],
        summary: "查询实例级 AI 翻译配置",
        description:
          "返回上游模型的配置状态（API Key 永不回读，仅返回 SHA-256 指纹）、内置提示词原文\n与按当前协议拼出的完整请求地址。仅接受管理员 JWT，不开放给 API Key ——\n这是一份能直接产生上游账单的出站凭据。\n",
        "x-verhub-doc": true,
        security: [
          {
            BearerAuth: [],
          },
        ],
        responses: {
          "200": {
            content: {
              "application/json": {
                schema: {
                  $ref: "#/components/schemas/TranslationConfigView",
                },
              },
            },
          },
          "401": {
            $ref: "#/components/responses/Unauthorized",
          },
        },
      },
      put: {
        tags: ["Translation"],
        summary: "更新实例级 AI 翻译配置",
        description:
          "部分更新：只修改请求中出现的字段。`api_key` 传空字符串表示清除，\n以 AES-256-GCM 加密落库，密钥派生自实例的 JWT_SECRET。\n\n`base_url` 只填路径前缀，后缀按协议固定拼接：\n- `openai`：`{base_url}/chat/completions`，例如填 `https://api.openai.com/v1`\n- `anthropic`：`{base_url}/v1/messages`，例如填 `https://api.anthropic.com`\n\n`api_key` 可以留空：自建的 Ollama / vLLM 常常无鉴权，此时请求不带鉴权头。\n`custom_prompt` 关闭时 `system_prompt` 一律被忽略，使用内置提示词。\n\n`auto_translate_versions` 打开后，GitHub Release Webhook 每**新建**一个带更新说明的版本，\n后台就把它译成项目注册的各语言并直接入库，没有人工检查这一步。已有的译文不会被覆盖，\n单个语言失败不影响其他语言，该语言照常回落默认内容。\n",
        "x-verhub-doc": true,
        security: [
          {
            BearerAuth: [],
          },
        ],
        requestBody: {
          required: true,
          content: {
            "application/json": {
              schema: {
                $ref: "#/components/schemas/UpdateTranslationConfigDto",
              },
            },
          },
        },
        responses: {
          "200": {
            content: {
              "application/json": {
                schema: {
                  $ref: "#/components/schemas/TranslationConfigView",
                },
              },
            },
          },
          "400": {
            $ref: "#/components/responses/BadRequest",
          },
          "401": {
            $ref: "#/components/responses/Unauthorized",
          },
        },
      },
      delete: {
        tags: ["Translation"],
        summary: "清空实例级 AI 翻译配置",
        description: "清除地址、凭据、模型与提示词，总闸一并关闭。",
        "x-verhub-doc": true,
        security: [
          {
            BearerAuth: [],
          },
        ],
        responses: {
          "200": {
            content: {
              "application/json": {
                schema: {
                  $ref: "#/components/schemas/TranslationConfigView",
                },
              },
            },
          },
          "401": {
            $ref: "#/components/responses/Unauthorized",
          },
        },
      },
    },
    "/admin/translation/test": {
      post: {
        tags: ["Translation"],
        summary: "测试 AI 翻译配置",
        description:
          "用当前配置把一句样例译成英文，验证地址、凭据与模型是否配得通。\n上游失败也返回 200，原因写在 `error` 里 —— 管理员正在设置页上调参数，\n看到原因比拿到一个 5xx 有用。\n",
        "x-verhub-doc": true,
        security: [
          {
            BearerAuth: [],
          },
        ],
        responses: {
          "200": {
            content: {
              "application/json": {
                schema: {
                  $ref: "#/components/schemas/TranslationTestResult",
                },
              },
            },
          },
          "401": {
            $ref: "#/components/responses/Unauthorized",
          },
        },
      },
    },
    "/admin/projects/{projectKey}/translate": {
      parameters: [
        {
          $ref: "#/components/parameters/ProjectKeyByPath",
        },
      ],
      post: {
        tags: ["Translation"],
        summary: "AI 翻译内容",
        description:
          "把一条内容的若干字段译成目标语言，一次往返翻完整条 —— 标题与正文一起给模型，\n术语才对得上。\n\n结果**只返回，不入库**：后台用它填译文草稿，由人过一眼、改完再照常保存。\n\n`target_locale` 必须是该项目已注册的语言（同义标签同样算命中，大小写不敏感），\n返回的 `locale` 是注册表里的主标签。`fields` 的键取自 `kind` 的字段清单\n（`announcement` 与 `version`：title / content；`project`：name / description），\n空值字段会被丢弃、不发给模型。\n\nAI 翻译未启用或配置不全时返回 400；上游不可达或回包不是预期的 JSON 时返回 502/503。\n",
        "x-verhub-doc": true,
        security: [
          {
            BearerAuth: [],
          },
        ],
        requestBody: {
          required: true,
          content: {
            "application/json": {
              schema: {
                $ref: "#/components/schemas/TranslateDto",
              },
            },
          },
        },
        responses: {
          "200": {
            content: {
              "application/json": {
                schema: {
                  $ref: "#/components/schemas/TranslationResult",
                },
              },
            },
          },
          "400": {
            $ref: "#/components/responses/BadRequest",
          },
          "401": {
            $ref: "#/components/responses/Unauthorized",
          },
          "404": {
            $ref: "#/components/responses/NotFound",
          },
        },
      },
    },
    "/admin/storage": {
      get: {
        tags: ["Files"],
        summary: "查询文件存储配置",
        description:
          "返回分发域名（`VERHUB_DIST_BASE_URL`）、单文件大小上限、分片大小与全部存储后端。\nWebDAV 密码永不回读，只返回 SHA-256 指纹。仅接受管理员 JWT。\n",
        "x-verhub-doc": true,
        security: [
          {
            BearerAuth: [],
          },
        ],
        responses: {
          "200": {
            content: {
              "application/json": {
                schema: {
                  $ref: "#/components/schemas/StorageOverview",
                },
              },
            },
          },
          "401": {
            $ref: "#/components/responses/Unauthorized",
          },
        },
      },
    },
    "/admin/storage/backends": {
      post: {
        tags: ["Files"],
        summary: "新建 WebDAV 存储后端",
        description:
          "本机存储为内置项（id `local`），不可新建。`is_default: true` 会把新后端设为实例默认存储。\n密码以 AES-256-GCM 加密落库，密钥派生自实例的 JWT_SECRET。\n",
        "x-verhub-doc": true,
        security: [
          {
            BearerAuth: [],
          },
        ],
        requestBody: {
          required: true,
          content: {
            "application/json": {
              schema: {
                $ref: "#/components/schemas/CreateStorageBackendDto",
              },
            },
          },
        },
        responses: {
          "201": {
            content: {
              "application/json": {
                schema: {
                  $ref: "#/components/schemas/StorageBackendView",
                },
              },
            },
          },
          "400": {
            $ref: "#/components/responses/BadRequest",
          },
          "401": {
            $ref: "#/components/responses/Unauthorized",
          },
        },
      },
    },
    "/admin/storage/backends/{id}": {
      parameters: [
        {
          name: "id",
          in: "path",
          required: true,
          schema: {
            type: "string",
          },
          example: "local",
        },
      ],
      patch: {
        tags: ["Files"],
        summary: "更新存储后端",
        description:
          "部分更新。`password` 传空字符串表示清除；`is_default` 只接受 `true`，\n设为默认后其余后端自动取消默认。本机存储只能改名称与默认标记。\n\n修改 WebDAV 地址不会迁移已有文件：已有文件仍按新地址读取，需自行把数据搬到新地址。\n",
        "x-verhub-doc": true,
        security: [
          {
            BearerAuth: [],
          },
        ],
        requestBody: {
          required: true,
          content: {
            "application/json": {
              schema: {
                $ref: "#/components/schemas/UpdateStorageBackendDto",
              },
            },
          },
        },
        responses: {
          "200": {
            content: {
              "application/json": {
                schema: {
                  $ref: "#/components/schemas/StorageBackendView",
                },
              },
            },
          },
          "400": {
            $ref: "#/components/responses/BadRequest",
          },
          "401": {
            $ref: "#/components/responses/Unauthorized",
          },
          "404": {
            $ref: "#/components/responses/NotFound",
          },
        },
      },
      delete: {
        tags: ["Files"],
        summary: "删除存储后端",
        description: "内置本机存储、当前默认存储，以及仍存有文件的后端不可删除（400 / 409）。",
        security: [
          {
            BearerAuth: [],
          },
        ],
        responses: {
          "200": {
            content: {
              "application/json": {
                schema: {
                  $ref: "#/components/schemas/DeleteSuccessResponse",
                },
              },
            },
          },
          "400": {
            $ref: "#/components/responses/BadRequest",
          },
          "401": {
            $ref: "#/components/responses/Unauthorized",
          },
          "404": {
            $ref: "#/components/responses/NotFound",
          },
          "409": {
            description: "后端为默认存储或仍存有文件",
            content: {
              "application/json": {
                schema: {
                  $ref: "#/components/schemas/ErrorResponse",
                },
              },
            },
          },
        },
      },
    },
    "/admin/storage/backends/{id}/test": {
      parameters: [
        {
          name: "id",
          in: "path",
          required: true,
          schema: {
            type: "string",
          },
          example: "local",
        },
      ],
      post: {
        tags: ["Files"],
        summary: "测试存储后端",
        description:
          "用已保存的配置写入一个探测文件、以 Range 读回并删除，再写入并校验一个 2MB（设置了分片时为\n分片大小）的文件。存储不可用也返回 200，原因写在 `error` 里；`range_supported` 为 false 时\n分片缓存与断点下载不可用；`large_write_ok` 为 false 说明单次请求体受限（如宝塔 WAF），需要\n设置或调小分片大小。\n",
        "x-verhub-doc": true,
        security: [
          {
            BearerAuth: [],
          },
        ],
        responses: {
          "200": {
            content: {
              "application/json": {
                schema: {
                  $ref: "#/components/schemas/StorageProbeResult",
                },
              },
            },
          },
          "401": {
            $ref: "#/components/responses/Unauthorized",
          },
          "404": {
            $ref: "#/components/responses/NotFound",
          },
        },
      },
    },
    "/admin/storage/cdn": {
      get: {
        tags: ["Files"],
        summary: "查询 CDN 缓存刷新配置",
        description:
          "目前只支持阿里云 CDN。AccessKey Secret 永不回读，只返回 SHA-256 指纹。仅接受管理员 JWT。\n",
        "x-verhub-doc": true,
        security: [
          {
            BearerAuth: [],
          },
        ],
        responses: {
          "200": {
            content: {
              "application/json": {
                schema: {
                  $ref: "#/components/schemas/CdnConfigView",
                },
              },
            },
          },
          "401": {
            $ref: "#/components/responses/Unauthorized",
          },
        },
      },
      put: {
        tags: ["Files"],
        summary: "更新 CDN 缓存刷新配置",
        description:
          "部分更新。`access_key_secret` 传空字符串表示清除，以 AES-256-GCM 加密落库。\n启用后删除文件会自动刷新其直链的 CDN 缓存，文件列表也可手动刷新。\nRAM 用户需要 `cdn:RefreshObjectCaches` 与 `cdn:DescribeRefreshQuota` 权限。\n",
        "x-verhub-doc": true,
        security: [
          {
            BearerAuth: [],
          },
        ],
        requestBody: {
          required: true,
          content: {
            "application/json": {
              schema: {
                $ref: "#/components/schemas/UpdateCdnConfigDto",
              },
            },
          },
        },
        responses: {
          "200": {
            content: {
              "application/json": {
                schema: {
                  $ref: "#/components/schemas/CdnConfigView",
                },
              },
            },
          },
          "400": {
            $ref: "#/components/responses/BadRequest",
          },
          "401": {
            $ref: "#/components/responses/Unauthorized",
          },
        },
      },
      delete: {
        tags: ["Files"],
        summary: "清空 CDN 缓存刷新配置",
        description: "清除 AccessKey 并关闭刷新。",
        security: [
          {
            BearerAuth: [],
          },
        ],
        responses: {
          "200": {
            content: {
              "application/json": {
                schema: {
                  $ref: "#/components/schemas/CdnConfigView",
                },
              },
            },
          },
          "401": {
            $ref: "#/components/responses/Unauthorized",
          },
        },
      },
    },
    "/admin/storage/cdn/test": {
      post: {
        tags: ["Files"],
        summary: "测试 CDN 凭据",
        description:
          "用已保存的 AccessKey 查询当日 URL 刷新余量。失败也返回 200，原因写在 `error` 里。",
        "x-verhub-doc": true,
        security: [
          {
            BearerAuth: [],
          },
        ],
        responses: {
          "200": {
            content: {
              "application/json": {
                schema: {
                  $ref: "#/components/schemas/CdnTestResult",
                },
              },
            },
          },
          "401": {
            $ref: "#/components/responses/Unauthorized",
          },
        },
      },
    },
    "/admin/projects/{projectKey}/files/{fileId}/refresh-cdn": {
      parameters: [
        {
          $ref: "#/components/parameters/ProjectKeyByPath",
        },
        {
          $ref: "#/components/parameters/FileIdByPath",
        },
      ],
      post: {
        tags: ["Files"],
        summary: "刷新文件直链的 CDN 缓存",
        description:
          "提交阿里云 CDN URL 刷新任务。未启用 CDN 刷新或未配置 `VERHUB_DIST_BASE_URL` 时返回 400；\nCDN 接口失败也返回 200，原因写在 `error` 里。API Key 需要 `files:write` 作用域。\n",
        security: [
          {
            BearerAuth: [],
          },
        ],
        responses: {
          "200": {
            content: {
              "application/json": {
                schema: {
                  $ref: "#/components/schemas/CdnRefreshResult",
                },
              },
            },
          },
          "400": {
            $ref: "#/components/responses/BadRequest",
          },
          "401": {
            $ref: "#/components/responses/Unauthorized",
          },
          "404": {
            $ref: "#/components/responses/NotFound",
          },
        },
      },
    },
    "/admin/projects/{projectKey}/files": {
      parameters: [
        {
          $ref: "#/components/parameters/ProjectKeyByPath",
        },
      ],
      get: {
        tags: ["Files"],
        summary: "查询项目文件库",
        description:
          "按上传时间倒序分页。`search` 匹配文件名、文件 id 与 SHA-256。\n`referenced_by` 列出下载链接引用了该文件的版本号（按直链路径匹配，与域名无关）。\nAPI Key 需要 `files:read` 作用域。\n",
        "x-verhub-doc": true,
        security: [
          {
            BearerAuth: [],
          },
        ],
        parameters: [
          {
            $ref: "#/components/parameters/Limit",
          },
          {
            $ref: "#/components/parameters/Offset",
          },
          {
            $ref: "#/components/parameters/Search",
          },
          {
            name: "status",
            in: "query",
            required: false,
            schema: {
              $ref: "#/components/schemas/StoredFileStatus",
            },
          },
        ],
        responses: {
          "200": {
            content: {
              "application/json": {
                schema: {
                  $ref: "#/components/schemas/StoredFileListResponse",
                },
              },
            },
          },
          "401": {
            $ref: "#/components/responses/Unauthorized",
          },
          "404": {
            $ref: "#/components/responses/NotFound",
          },
        },
      },
    },
    "/admin/projects/{projectKey}/files/{fileId}": {
      parameters: [
        {
          $ref: "#/components/parameters/ProjectKeyByPath",
        },
        {
          $ref: "#/components/parameters/FileIdByPath",
        },
      ],
      get: {
        tags: ["Files"],
        summary: "查询单个文件",
        security: [
          {
            BearerAuth: [],
          },
        ],
        responses: {
          "200": {
            content: {
              "application/json": {
                schema: {
                  $ref: "#/components/schemas/StoredFileView",
                },
              },
            },
          },
          "401": {
            $ref: "#/components/responses/Unauthorized",
          },
          "404": {
            $ref: "#/components/responses/NotFound",
          },
        },
      },
      delete: {
        tags: ["Files"],
        summary: "删除文件",
        description:
          "删除存储中的对象与文件记录，直链随即在源站返回 404。启用了 CDN 刷新时随后提交\n该直链的刷新任务，结果在 `cdn_refresh` 里（刷新失败不影响删除）；未启用时 CDN 上\n已缓存的副本在过期前仍可访问。引用它的版本下载链接不会被改动。\nAPI Key 需要 `files:write` 作用域。\n",
        security: [
          {
            BearerAuth: [],
          },
        ],
        responses: {
          "200": {
            content: {
              "application/json": {
                schema: {
                  $ref: "#/components/schemas/DeleteFileResult",
                },
              },
            },
          },
          "401": {
            $ref: "#/components/responses/Unauthorized",
          },
          "404": {
            $ref: "#/components/responses/NotFound",
          },
        },
      },
    },
    "/admin/projects/{projectKey}/files/{fileId}/retry": {
      parameters: [
        {
          $ref: "#/components/parameters/ProjectKeyByPath",
        },
        {
          $ref: "#/components/parameters/FileIdByPath",
        },
      ],
      post: {
        tags: ["Files"],
        summary: "重试失败的文件任务",
        description:
          "仅 `status=failed` 的文件可重试。GitHub Release 附件会重新下载；上传的文件在写入存储失败后\n保留暂存 7 天，期间可重试，超过后返回 400，需重新上传。\n",
        security: [
          {
            BearerAuth: [],
          },
        ],
        responses: {
          "200": {
            content: {
              "application/json": {
                schema: {
                  $ref: "#/components/schemas/StoredFileView",
                },
              },
            },
          },
          "400": {
            $ref: "#/components/responses/BadRequest",
          },
          "401": {
            $ref: "#/components/responses/Unauthorized",
          },
          "404": {
            $ref: "#/components/responses/NotFound",
          },
          "409": {
            description: "文件不是失败状态",
            content: {
              "application/json": {
                schema: {
                  $ref: "#/components/schemas/ErrorResponse",
                },
              },
            },
          },
        },
      },
    },
    "/admin/projects/{projectKey}/files/uploads": {
      parameters: [
        {
          $ref: "#/components/parameters/ProjectKeyByPath",
        },
      ],
      post: {
        tags: ["Files"],
        summary: "创建分片上传会话",
        description:
          "上传分三步：创建会话 → 逐个 `PUT` 分片 → `complete` 合并。会话保留 24 小时，\n中断后可用 `GET` 查询已接收的分片继续上传。文件名会被收敛为安全文件名\n（路径分隔符与保留字符替换为 `_`），超过 `VERHUB_UPLOAD_MAX_MB` 返回 413。\nAPI Key 需要 `files:write` 作用域。\n",
        "x-verhub-doc": true,
        security: [
          {
            BearerAuth: [],
          },
        ],
        requestBody: {
          required: true,
          content: {
            "application/json": {
              schema: {
                $ref: "#/components/schemas/CreateUploadDto",
              },
            },
          },
        },
        responses: {
          "201": {
            content: {
              "application/json": {
                schema: {
                  $ref: "#/components/schemas/UploadSessionView",
                },
              },
            },
          },
          "400": {
            $ref: "#/components/responses/BadRequest",
          },
          "401": {
            $ref: "#/components/responses/Unauthorized",
          },
          "404": {
            $ref: "#/components/responses/NotFound",
          },
          "413": {
            description: "文件超过大小上限",
            content: {
              "application/json": {
                schema: {
                  $ref: "#/components/schemas/ErrorResponse",
                },
              },
            },
          },
        },
      },
    },
    "/admin/projects/{projectKey}/files/uploads/{uploadId}": {
      parameters: [
        {
          $ref: "#/components/parameters/ProjectKeyByPath",
        },
        {
          $ref: "#/components/parameters/UploadIdByPath",
        },
      ],
      get: {
        tags: ["Files"],
        summary: "查询上传会话",
        description: "返回已接收的分片序号，用于断点续传。",
        security: [
          {
            BearerAuth: [],
          },
        ],
        responses: {
          "200": {
            content: {
              "application/json": {
                schema: {
                  $ref: "#/components/schemas/UploadSessionView",
                },
              },
            },
          },
          "401": {
            $ref: "#/components/responses/Unauthorized",
          },
          "404": {
            $ref: "#/components/responses/NotFound",
          },
        },
      },
      delete: {
        tags: ["Files"],
        summary: "放弃上传会话",
        description: "删除会话与已上传的分片。",
        security: [
          {
            BearerAuth: [],
          },
        ],
        responses: {
          "200": {
            content: {
              "application/json": {
                schema: {
                  $ref: "#/components/schemas/DeleteSuccessResponse",
                },
              },
            },
          },
          "401": {
            $ref: "#/components/responses/Unauthorized",
          },
          "404": {
            $ref: "#/components/responses/NotFound",
          },
        },
      },
    },
    "/admin/projects/{projectKey}/files/uploads/{uploadId}/chunks/{index}": {
      parameters: [
        {
          $ref: "#/components/parameters/ProjectKeyByPath",
        },
        {
          $ref: "#/components/parameters/UploadIdByPath",
        },
        {
          name: "index",
          in: "path",
          required: true,
          schema: {
            type: "integer",
            minimum: 0,
          },
          description: "分片序号，从 0 开始",
          example: 0,
        },
      ],
      put: {
        tags: ["Files"],
        summary: "上传一个分片",
        description:
          "请求体为分片原始字节。除最后一片外每片长度必须等于会话的 `chunk_size`，\n最后一片为剩余字节数，长度不符返回 400。重复上传同一序号会覆盖旧分片。\n",
        security: [
          {
            BearerAuth: [],
          },
        ],
        requestBody: {
          required: true,
          content: {
            "application/octet-stream": {
              schema: {
                type: "string",
                format: "binary",
              },
            },
          },
        },
        responses: {
          "200": {
            content: {
              "application/json": {
                schema: {
                  $ref: "#/components/schemas/UploadChunkResult",
                },
              },
            },
          },
          "400": {
            $ref: "#/components/responses/BadRequest",
          },
          "401": {
            $ref: "#/components/responses/Unauthorized",
          },
          "404": {
            $ref: "#/components/responses/NotFound",
          },
        },
      },
    },
    "/admin/projects/{projectKey}/files/uploads/{uploadId}/complete": {
      parameters: [
        {
          $ref: "#/components/parameters/ProjectKeyByPath",
        },
        {
          $ref: "#/components/parameters/UploadIdByPath",
        },
      ],
      post: {
        tags: ["Files"],
        summary: "完成上传",
        description:
          "合并全部分片、计算 SHA-256 并登记文件。写入本机存储时同步完成，返回 `status=ready`；\n写入 WebDAV 时返回 `status=pending`，由后台转存，完成后变为 `ready`（失败为 `failed`）。\n分片不全返回 409。\n",
        "x-verhub-doc": true,
        security: [
          {
            BearerAuth: [],
          },
        ],
        responses: {
          "200": {
            content: {
              "application/json": {
                schema: {
                  $ref: "#/components/schemas/StoredFileView",
                },
              },
            },
          },
          "401": {
            $ref: "#/components/responses/Unauthorized",
          },
          "404": {
            $ref: "#/components/responses/NotFound",
          },
          "409": {
            description: "分片不全或合并后长度不符",
            content: {
              "application/json": {
                schema: {
                  $ref: "#/components/schemas/ErrorResponse",
                },
              },
            },
          },
        },
      },
    },
    "/admin/projects/{projectKey}/versions/{versionId}/mirror-assets": {
      parameters: [
        {
          $ref: "#/components/parameters/ProjectKeyByPath",
        },
        {
          name: "versionId",
          in: "path",
          required: true,
          schema: {
            type: "string",
          },
          example: "cm8versionid000001",
        },
      ],
      post: {
        tags: ["Files"],
        summary: "镜像版本的 GitHub Release 附件",
        description:
          "把版本下载链接中的 GitHub Release 附件（`https://github.com/{owner}/{repo}/releases/download/...`）\n下载到项目的存储，完成后把项目内所有版本中指向该附件的链接替换为分发直链。\n已镜像过的附件直接替换，不重复下载。不受项目「附件镜像」开关限制；\n未配置 `VERHUB_DIST_BASE_URL` 时返回 400。API Key 需要 `files:write` 作用域。\n",
        "x-verhub-doc": true,
        security: [
          {
            BearerAuth: [],
          },
        ],
        responses: {
          "200": {
            content: {
              "application/json": {
                schema: {
                  $ref: "#/components/schemas/MirrorAssetsResult",
                },
              },
            },
          },
          "400": {
            $ref: "#/components/responses/BadRequest",
          },
          "401": {
            $ref: "#/components/responses/Unauthorized",
          },
          "404": {
            $ref: "#/components/responses/NotFound",
          },
        },
      },
    },
    "/dist/f/{projectKey}/{fileId}/{filename}": {
      parameters: [
        {
          name: "projectKey",
          in: "path",
          required: true,
          schema: {
            type: "string",
          },
          description: "文件登记时的项目键（项目改名后仍为旧值）",
          example: "verhub",
        },
        {
          $ref: "#/components/parameters/FileIdByPath",
        },
        {
          name: "filename",
          in: "path",
          required: true,
          schema: {
            type: "string",
          },
          example: "Verhub-Setup-1.2.0.msi",
        },
      ],
      get: {
        tags: ["Files"],
        summary: "文件直链",
        description:
          "对外地址为 `{VERHUB_DIST_BASE_URL}/f/{projectKey}/{fileId}/{filename}`，由自带 nginx\n转发到本接口；`/api/v1/dist/` 不对外开放。无需鉴权，支持 `HEAD`、`Range`、\n`If-None-Match` / `If-Range`，查询串被忽略。\n\n路径与登记值不完全一致时返回 404（`Cache-Control: public, max-age=60`）。\n成功响应带 `Cache-Control: public, max-age=31536000, immutable` 与以 SHA-256 为值的强 ETag，\n同一 URL 的内容永不改变。存储不可用时返回 502（`no-store`）。\n",
        responses: {
          "200": {
            description: "文件内容",
            content: {
              "application/octet-stream": {
                schema: {
                  type: "string",
                  format: "binary",
                },
              },
            },
          },
          "206": {
            description: "Range 请求的部分内容",
            content: {
              "application/octet-stream": {
                schema: {
                  type: "string",
                  format: "binary",
                },
              },
            },
          },
          "304": {
            description: "If-None-Match 命中",
          },
          "404": {
            description: "文件不存在、未就绪或路径不匹配",
          },
          "502": {
            description: "存储不可用",
          },
        },
      },
    },
    "/public/{projectKey}": {
      parameters: [
        {
          $ref: "#/components/parameters/ProjectKeyByPath",
        },
        {
          $ref: "#/components/parameters/ClientPlatformHeader",
        },
        {
          $ref: "#/components/parameters/ClientPlatformVersionHeader",
        },
        {
          $ref: "#/components/parameters/ClientTimeHeader",
        },
        {
          $ref: "#/components/parameters/ClientPlatformQuery",
        },
        {
          $ref: "#/components/parameters/ClientPlatformVersionQuery",
        },
      ],
      get: {
        tags: ["Projects"],
        summary: "获取项目公开信息",
        description: "提供项目基础信息，通常用于客户端启动时初始化展示。",
        "x-verhub-doc": true,
        parameters: [
          {
            name: "locale",
            in: "query",
            required: false,
            description:
              "语言偏好。命中项目注册的语言（主标签或同义标签，大小写不敏感）且该语言的\n译文填了对应字段时，`name` / `description` 返回译文，`locale` 字段标出实际语言。\n\n没提本参数、语言未注册、或该语言的译文把字段留空，都回落项目自身的值且\n`locale` 为 `null`。两个字段各自独立回落。\n\n提交格式不设限：`en-US`、`en_US`、`en(US)` 视为同一个标签（`_` 与括号等同 `-`，\n大小写不敏感）；不含分隔符的写法整串比对。没命中时不报错，返回默认内容，并在\n返回对象上附 `locale_message` 说明提交的语言未命中。\n",
            example: "en-US",
            schema: {
              type: "string",
            },
          },
        ],
        responses: {
          "200": {
            content: {
              "application/json": {
                schema: {
                  $ref: "#/components/schemas/ProjectItem",
                },
              },
            },
          },
          "404": {
            $ref: "#/components/responses/NotFound",
          },
        },
      },
    },
    "/public/{projectKey}/versions": {
      parameters: [
        {
          $ref: "#/components/parameters/ProjectKeyByPath",
        },
        {
          $ref: "#/components/parameters/ClientPlatformHeader",
        },
        {
          $ref: "#/components/parameters/ClientPlatformVersionHeader",
        },
        {
          $ref: "#/components/parameters/ClientTimeHeader",
        },
        {
          $ref: "#/components/parameters/ClientPlatformQuery",
        },
        {
          $ref: "#/components/parameters/ClientPlatformVersionQuery",
        },
      ],
      get: {
        tags: ["Versions"],
        summary: "获取公开版本列表",
        description: "面向客户端查询某项目全部公开版本，按发布时间从新到旧排序。",
        "x-verhub-doc": true,
        parameters: [
          {
            $ref: "#/components/parameters/Limit",
          },
          {
            $ref: "#/components/parameters/Offset",
          },
          {
            name: "search",
            in: "query",
            required: false,
            schema: {
              type: "string",
              maxLength: 128,
            },
            description:
              "关键字，不区分大小写地匹配 version、comparable_version、title 与 content。",
          },
          {
            $ref: "#/components/parameters/ListPlatform",
          },
          {
            $ref: "#/components/parameters/VersionLocale",
          },
        ],
        responses: {
          "200": {
            content: {
              "application/json": {
                schema: {
                  $ref: "#/components/schemas/VersionListResponse",
                },
              },
            },
          },
          "404": {
            $ref: "#/components/responses/NotFound",
          },
        },
      },
    },
    "/public/{projectKey}/versions/latest": {
      parameters: [
        {
          $ref: "#/components/parameters/ProjectKeyByPath",
        },
        {
          $ref: "#/components/parameters/ClientPlatformHeader",
        },
        {
          $ref: "#/components/parameters/ClientPlatformVersionHeader",
        },
        {
          $ref: "#/components/parameters/ClientTimeHeader",
        },
        {
          $ref: "#/components/parameters/ClientPlatformQuery",
        },
        {
          $ref: "#/components/parameters/ClientPlatformVersionQuery",
        },
      ],
      get: {
        tags: ["Versions"],
        summary: "获取最新公开版本",
        description: "用于客户端启动时快速获取最新稳定版本。",
        "x-verhub-doc": true,
        parameters: [
          {
            $ref: "#/components/parameters/VersionLocale",
          },
        ],
        responses: {
          "200": {
            content: {
              "application/json": {
                schema: {
                  $ref: "#/components/schemas/VersionItem",
                },
              },
            },
          },
          "404": {
            $ref: "#/components/responses/NotFound",
          },
        },
      },
    },
    "/public/{projectKey}/versions/latest-preview": {
      parameters: [
        {
          $ref: "#/components/parameters/ProjectKeyByPath",
        },
        {
          $ref: "#/components/parameters/ClientPlatformHeader",
        },
        {
          $ref: "#/components/parameters/ClientPlatformVersionHeader",
        },
        {
          $ref: "#/components/parameters/ClientTimeHeader",
        },
        {
          $ref: "#/components/parameters/ClientPlatformQuery",
        },
        {
          $ref: "#/components/parameters/ClientPlatformVersionQuery",
        },
      ],
      get: {
        tags: ["Versions"],
        summary: "获取最新 preview 版本",
        description: "用于客户端测试通道获取最新预发布版本；没有预发布版本时返回 null。",
        "x-verhub-doc": true,
        parameters: [
          {
            $ref: "#/components/parameters/VersionLocale",
          },
        ],
        responses: {
          "200": {
            content: {
              "application/json": {
                schema: {
                  oneOf: [
                    {
                      $ref: "#/components/schemas/VersionItem",
                    },
                    {
                      type: "null",
                    },
                  ],
                },
              },
            },
          },
          "404": {
            $ref: "#/components/responses/NotFound",
          },
        },
      },
    },
    "/public/{projectKey}/versions/by-version/{version}": {
      parameters: [
        {
          $ref: "#/components/parameters/ProjectKeyByPath",
        },
        {
          $ref: "#/components/parameters/ClientPlatformHeader",
        },
        {
          $ref: "#/components/parameters/ClientPlatformVersionHeader",
        },
        {
          $ref: "#/components/parameters/ClientTimeHeader",
        },
        {
          $ref: "#/components/parameters/ClientPlatformQuery",
        },
        {
          $ref: "#/components/parameters/ClientPlatformVersionQuery",
        },
        {
          name: "version",
          in: "path",
          required: true,
          schema: {
            type: "string",
          },
          description: "语义化版本号或可比较版本号（可 URL 编码）",
        },
      ],
      get: {
        tags: ["Versions"],
        summary: "按版本号获取指定版本信息",
        description: "支持根据语义化版本号或可比较版本号读取单个版本详情。",
        "x-verhub-doc": true,
        parameters: [
          {
            $ref: "#/components/parameters/VersionLocale",
          },
        ],
        responses: {
          "200": {
            content: {
              "application/json": {
                schema: {
                  $ref: "#/components/schemas/VersionItem",
                },
              },
            },
          },
          "404": {
            $ref: "#/components/responses/NotFound",
          },
        },
      },
    },
    "/public/{projectKey}/versions/check-update": {
      parameters: [
        {
          $ref: "#/components/parameters/ProjectKeyByPath",
        },
        {
          $ref: "#/components/parameters/ClientPlatformHeader",
        },
        {
          $ref: "#/components/parameters/ClientPlatformVersionHeader",
        },
        {
          $ref: "#/components/parameters/ClientTimeHeader",
        },
      ],
      post: {
        tags: ["Versions"],
        summary: "提交当前版本并检查更新",
        description:
          "提交客户端当前版本，返回是否有更新、是否必须更新、里程碑约束与目标版本。 请求体须提交 current_version 与 current_comparable_version 中的至少一个： 仅提交 current_version 时依赖该版本已在服务端登记且配置了 comparable_version， 否则应改为（或同时）提交 current_comparable_version。详见 CheckVersionUpdateDto。",
        "x-verhub-doc": true,
        requestBody: {
          required: true,
          content: {
            "application/json": {
              schema: {
                $ref: "#/components/schemas/CheckVersionUpdateDto",
              },
            },
          },
        },
        responses: {
          "200": {
            content: {
              "application/json": {
                schema: {
                  $ref: "#/components/schemas/CheckVersionUpdateResponse",
                },
              },
            },
          },
          "400": {
            $ref: "#/components/responses/BadRequest",
          },
          "404": {
            $ref: "#/components/responses/NotFound",
          },
        },
      },
    },
    "/public/{projectKey}/announcements": {
      parameters: [
        {
          $ref: "#/components/parameters/ProjectKeyByPath",
        },
        {
          $ref: "#/components/parameters/ClientPlatformHeader",
        },
        {
          $ref: "#/components/parameters/ClientPlatformVersionHeader",
        },
        {
          $ref: "#/components/parameters/ClientTimeHeader",
        },
        {
          $ref: "#/components/parameters/ClientPlatformQuery",
        },
        {
          $ref: "#/components/parameters/ClientPlatformVersionQuery",
        },
      ],
      get: {
        tags: ["Announcements"],
        summary: "获取公开公告列表",
        description: "获取可展示给终端用户的公告列表。",
        "x-verhub-doc": true,
        parameters: [
          {
            $ref: "#/components/parameters/Limit",
          },
          {
            $ref: "#/components/parameters/Offset",
          },
          {
            name: "platform",
            in: "query",
            required: false,
            schema: {
              $ref: "#/components/schemas/Platform",
            },
            description: "平台过滤（仅返回该平台或全平台公告）",
          },
          {
            name: "search",
            in: "query",
            required: false,
            schema: {
              type: "string",
              maxLength: 128,
            },
            description: "关键字，不区分大小写地匹配 title、content 与 author。",
          },
          {
            $ref: "#/components/parameters/AnnouncementClientVersion",
          },
          {
            $ref: "#/components/parameters/AnnouncementLocale",
          },
        ],
        responses: {
          "200": {
            content: {
              "application/json": {
                schema: {
                  $ref: "#/components/schemas/AnnouncementListResponse",
                },
              },
            },
          },
          "404": {
            $ref: "#/components/responses/NotFound",
          },
        },
      },
    },
    "/public/{projectKey}/announcements/latest": {
      parameters: [
        {
          $ref: "#/components/parameters/ProjectKeyByPath",
        },
        {
          $ref: "#/components/parameters/ClientPlatformHeader",
        },
        {
          $ref: "#/components/parameters/ClientPlatformVersionHeader",
        },
        {
          $ref: "#/components/parameters/ClientTimeHeader",
        },
        {
          $ref: "#/components/parameters/ClientPlatformQuery",
        },
        {
          $ref: "#/components/parameters/ClientPlatformVersionQuery",
        },
      ],
      get: {
        tags: ["Announcements"],
        summary: "获取最新公告",
        description: "获取一条最新公告，常用于首页公告位。",
        "x-verhub-doc": true,
        parameters: [
          {
            name: "platform",
            in: "query",
            required: false,
            schema: {
              $ref: "#/components/schemas/Platform",
            },
            description: "平台过滤（仅返回该平台或全平台公告）",
          },
          {
            $ref: "#/components/parameters/AnnouncementClientVersion",
          },
          {
            $ref: "#/components/parameters/AnnouncementLocale",
          },
        ],
        responses: {
          "200": {
            content: {
              "application/json": {
                schema: {
                  $ref: "#/components/schemas/AnnouncementItem",
                },
              },
            },
          },
          "404": {
            $ref: "#/components/responses/NotFound",
          },
        },
      },
    },
    "/public/{projectKey}/feedbacks": {
      parameters: [
        {
          $ref: "#/components/parameters/ProjectKeyByPath",
        },
        {
          $ref: "#/components/parameters/ClientPlatformHeader",
        },
        {
          $ref: "#/components/parameters/ClientPlatformVersionHeader",
        },
        {
          $ref: "#/components/parameters/ClientTimeHeader",
        },
      ],
      post: {
        tags: ["Feedbacks"],
        summary: "提交用户反馈",
        description:
          "客户端提交评分与反馈内容。服务端会额外记录调用方 IP、User-Agent 与解析出的地区；\n未声明 platform 时按 User-Agent 推断。短时间内（默认 60 秒，可用\nVERHUB_DEDUP_WINDOW_SECONDS 调整）同一调用方提交完全相同的内容会被判为重复提交，\n直接返回已存在的那条记录而不新建。\n\n`forward_to_github` 由提交者逐条选择，默认 false。传 true 时：\n- 项目必须已开放转发（见 `GET /public/{projectKey}/feedbacks/options`），否则 400；\n- `contact` 必填，缺失时 400（SDK 在本地就会拒绝，请求不会发出）；\n- 受单 IP 转发限流约束（默认每小时 3 次，`VERHUB_GITHUB_FORWARD_RATE_LIMIT` 可调），\n  超额返回 429；\n- Issue 建成功才记录这条反馈：GitHub 侧失败时返回 503 且服务端不留任何记录，\n  客户端可提示用户稍后重试或去掉转发再提交。\n\n转发成功的记录会带上 `forwarded_to_github`、`github_issue_number` 与\n`github_issue_url`。上述错误 SDK 均原样透传给客户端处理。\n",
        "x-verhub-doc": true,
        requestBody: {
          required: true,
          content: {
            "application/json": {
              schema: {
                $ref: "#/components/schemas/CreateFeedbackDto",
              },
            },
          },
        },
        responses: {
          "201": {
            content: {
              "application/json": {
                schema: {
                  $ref: "#/components/schemas/FeedbackItem",
                },
              },
            },
          },
          "400": {
            $ref: "#/components/responses/BadRequest",
          },
          "404": {
            $ref: "#/components/responses/NotFound",
          },
          "429": {
            description: "转发请求超出单 IP 限流",
            content: {
              "application/json": {
                schema: {
                  $ref: "#/components/schemas/ErrorResponse",
                },
              },
            },
          },
          "503": {
            description: "GitHub Issue 创建失败，该反馈未被记录",
            content: {
              "application/json": {
                schema: {
                  $ref: "#/components/schemas/ErrorResponse",
                },
              },
            },
          },
        },
      },
    },
    "/public/{projectKey}/feedbacks/options": {
      parameters: [
        {
          $ref: "#/components/parameters/ProjectKeyByPath",
        },
      ],
      get: {
        tags: ["Feedbacks"],
        summary: "查询反馈提交选项",
        description:
          "客户端据此决定要不要在反馈表单里显示「转发到 GitHub Issue」的勾选框，\n以及勾选后是否把联系方式标成必填。项目未开放转发时两个字段都是 false。\n",
        "x-verhub-doc": true,
        responses: {
          "200": {
            content: {
              "application/json": {
                schema: {
                  $ref: "#/components/schemas/PublicFeedbackOptions",
                },
              },
            },
          },
          "404": {
            $ref: "#/components/responses/NotFound",
          },
        },
      },
    },
    "/admin/projects/{projectKey}/stats/requests/overview": {
      parameters: [
        {
          $ref: "#/components/parameters/ProjectKeyByPath",
        },
      ],
      get: {
        tags: ["Statistics"],
        summary: "查询接口请求统计概览",
        description:
          "按项目返回指定时间范围内的公开接口请求总数，以及按接口、平台、地区的分组汇总。未指定时间范围时默认统计最近 7 天。",
        "x-verhub-doc": true,
        security: [
          {
            BearerAuth: [],
          },
          {
            ApiKeyAuth: [],
          },
        ],
        parameters: [
          {
            $ref: "#/components/parameters/StartTime",
          },
          {
            $ref: "#/components/parameters/EndTime",
          },
        ],
        responses: {
          "200": {
            description: "统计概览",
            content: {
              "application/json": {
                schema: {
                  $ref: "#/components/schemas/RequestStatsOverview",
                },
              },
            },
          },
          "400": {
            description: "参数错误（如 start_time > end_time）",
            content: {
              "application/json": {
                schema: {
                  $ref: "#/components/schemas/ErrorResponse",
                },
              },
            },
          },
          "401": {
            $ref: "#/components/responses/Unauthorized",
          },
        },
      },
    },
    "/admin/projects/{projectKey}/stats/requests/timeseries": {
      parameters: [
        {
          $ref: "#/components/parameters/ProjectKeyByPath",
        },
      ],
      get: {
        tags: ["Statistics"],
        summary: "查询接口请求时间序列",
        description:
          "按小时或按天返回请求数序列。统计始终以小时为最小粒度存储，granularity=day 时在查询阶段汇总；范围内无请求的时间桶以 0 返回，便于直接绘制曲线。granularity=day 时按 tz_offset_minutes 所指时区的午夜切分，返回的 bucket 即该本地日开始的时刻。",
        "x-verhub-doc": true,
        security: [
          {
            BearerAuth: [],
          },
          {
            ApiKeyAuth: [],
          },
        ],
        parameters: [
          {
            $ref: "#/components/parameters/StartTime",
          },
          {
            $ref: "#/components/parameters/EndTime",
          },
          {
            $ref: "#/components/parameters/TzOffsetMinutes",
          },
          {
            name: "granularity",
            in: "query",
            schema: {
              type: "string",
              enum: ["hour", "day"],
              default: "hour",
            },
          },
          {
            name: "endpoint",
            in: "query",
            description: "仅统计指定接口，省略则统计全部接口",
            schema: {
              $ref: "#/components/schemas/PublicEndpoint",
            },
          },
          {
            name: "group_by",
            in: "query",
            description:
              "额外按维度拆出多条序列（响应的 `series`），用于堆叠面积图。\n总量 `data` 不受影响，始终返回。只开放低基数的枚举维度：\n自由文本维度拆出来的序列数没有上界。\n",
            schema: {
              type: "string",
              enum: ["endpoint", "platform"],
            },
          },
        ],
        responses: {
          "200": {
            description: "请求数时间序列",
            content: {
              "application/json": {
                schema: {
                  $ref: "#/components/schemas/RequestStatsTimeseries",
                },
              },
            },
          },
          "400": {
            description: "参数错误（如 start_time > end_time）",
            content: {
              "application/json": {
                schema: {
                  $ref: "#/components/schemas/ErrorResponse",
                },
              },
            },
          },
          "401": {
            $ref: "#/components/responses/Unauthorized",
          },
        },
      },
    },
    "/admin/projects/{projectKey}/stats/requests/version-adoption": {
      parameters: [
        {
          $ref: "#/components/parameters/ProjectKeyByPath",
        },
      ],
      get: {
        tags: ["Statistics"],
        summary: "查询版本采纳曲线",
        description:
          "各客户端版本的上报量随时间变化，用于看新版本推广得多快、旧版本退得多干净。只返回区间内总量最大的 limit 个版本；被截掉的尾巴不单独成序列，用 client-versions 的 total 减去各序列即可还原。",
        "x-verhub-doc": true,
        security: [
          {
            BearerAuth: [],
          },
          {
            ApiKeyAuth: [],
          },
        ],
        parameters: [
          {
            $ref: "#/components/parameters/StartTime",
          },
          {
            $ref: "#/components/parameters/EndTime",
          },
          {
            $ref: "#/components/parameters/TzOffsetMinutes",
          },
          {
            name: "granularity",
            in: "query",
            description: "聚合粒度，默认按天",
            schema: {
              type: "string",
              enum: ["hour", "day"],
              default: "day",
            },
          },
          {
            name: "limit",
            in: "query",
            description: "最多返回多少条版本序列",
            schema: {
              type: "integer",
              minimum: 1,
              maximum: 20,
              default: 6,
            },
          },
        ],
        responses: {
          "200": {
            description: "版本采纳曲线",
            content: {
              "application/json": {
                schema: {
                  $ref: "#/components/schemas/VersionAdoptionStats",
                },
              },
            },
          },
          "400": {
            description: "参数错误（如 start_time > end_time）",
            content: {
              "application/json": {
                schema: {
                  $ref: "#/components/schemas/ErrorResponse",
                },
              },
            },
          },
          "401": {
            $ref: "#/components/responses/Unauthorized",
          },
        },
      },
    },
    "/admin/projects/{projectKey}/stats/logs": {
      parameters: [
        {
          $ref: "#/components/parameters/ProjectKeyByPath",
        },
      ],
      get: {
        tags: ["Statistics"],
        summary: "查询日志等级分布",
        description:
          "范围内该项目各等级的日志条数。四个等级恒定返回（含 0 条的）——「这个范围内一条 ERROR 都没有」本身就是要传达的信息。",
        "x-verhub-doc": true,
        security: [
          {
            BearerAuth: [],
          },
          {
            ApiKeyAuth: [],
          },
        ],
        parameters: [
          {
            $ref: "#/components/parameters/StartTime",
          },
          {
            $ref: "#/components/parameters/EndTime",
          },
        ],
        responses: {
          "200": {
            description: "日志等级分布",
            content: {
              "application/json": {
                schema: {
                  $ref: "#/components/schemas/LogLevelStats",
                },
              },
            },
          },
          "400": {
            description: "参数错误（如 start_time > end_time）",
            content: {
              "application/json": {
                schema: {
                  $ref: "#/components/schemas/ErrorResponse",
                },
              },
            },
          },
          "401": {
            $ref: "#/components/responses/Unauthorized",
          },
        },
      },
    },
    "/admin/projects/{projectKey}/stats/feedbacks": {
      parameters: [
        {
          $ref: "#/components/parameters/ProjectKeyByPath",
        },
      ],
      get: {
        tags: ["Statistics"],
        summary: "查询反馈评分分布",
        description:
          "范围内该项目的评分直方图与平均分。档位固定 1..5，缺档也会返回 0。未打分的反馈计入 unrated，不并入任何档位：混进 1 星会让平均分变成谎话，丢掉又会让 total 对不上反馈列表条数。",
        "x-verhub-doc": true,
        security: [
          {
            BearerAuth: [],
          },
          {
            ApiKeyAuth: [],
          },
        ],
        parameters: [
          {
            $ref: "#/components/parameters/StartTime",
          },
          {
            $ref: "#/components/parameters/EndTime",
          },
        ],
        responses: {
          "200": {
            description: "反馈评分分布",
            content: {
              "application/json": {
                schema: {
                  $ref: "#/components/schemas/FeedbackRatingStats",
                },
              },
            },
          },
          "400": {
            description: "参数错误（如 start_time > end_time）",
            content: {
              "application/json": {
                schema: {
                  $ref: "#/components/schemas/ErrorResponse",
                },
              },
            },
          },
          "401": {
            $ref: "#/components/responses/Unauthorized",
          },
        },
      },
    },
    "/admin/projects/{projectKey}/stats/requests/client-versions": {
      parameters: [
        {
          $ref: "#/components/parameters/ProjectKeyByPath",
        },
      ],
      get: {
        tags: ["Statistics"],
        summary: "查询客户端版本分布",
        description:
          "统计客户端调用 check-update 时上报的 current_version，按上报次数降序返回，用于判断线上最主流的版本。版本号按客户端原文记录，未发布过的版本也会如实出现。",
        "x-verhub-doc": true,
        security: [
          {
            BearerAuth: [],
          },
          {
            ApiKeyAuth: [],
          },
        ],
        parameters: [
          {
            $ref: "#/components/parameters/StartTime",
          },
          {
            $ref: "#/components/parameters/EndTime",
          },
          {
            name: "limit",
            in: "query",
            description: "最多返回多少个版本，其余计入长尾",
            schema: {
              type: "integer",
              minimum: 1,
              maximum: 100,
              default: 15,
            },
          },
        ],
        responses: {
          "200": {
            description: "客户端版本分布",
            content: {
              "application/json": {
                schema: {
                  $ref: "#/components/schemas/ClientVersionStats",
                },
              },
            },
          },
          "400": {
            description: "参数错误（如 start_time > end_time）",
            content: {
              "application/json": {
                schema: {
                  $ref: "#/components/schemas/ErrorResponse",
                },
              },
            },
          },
          "401": {
            $ref: "#/components/responses/Unauthorized",
          },
        },
      },
    },
    "/admin/projects/{projectKey}/stats/requests/platform-versions": {
      parameters: [
        {
          $ref: "#/components/parameters/ProjectKeyByPath",
        },
      ],
      get: {
        tags: ["Statistics"],
        summary: "查询客户端系统版本分布",
        description:
          "统计调用方的操作系统版本，按次数降序返回，用于判断还有多少用户停留在旧系统上。与「客户端版本分布」的区别：那张表回答装的是本产品哪个版本，这张回答跑在什么系统上。平台取显式声明或 User-Agent 推断，版本明细取 platform_version（也接受混写在 platform 里的形式，服务端会拆开）。未上报版本的流量落在 platform_version 为空串的桶里，照常计入 total。",
        "x-verhub-doc": true,
        security: [
          {
            BearerAuth: [],
          },
          {
            ApiKeyAuth: [],
          },
        ],
        parameters: [
          {
            $ref: "#/components/parameters/StartTime",
          },
          {
            $ref: "#/components/parameters/EndTime",
          },
          {
            name: "limit",
            in: "query",
            description: "最多返回多少个系统版本桶，其余计入长尾",
            schema: {
              type: "integer",
              minimum: 1,
              maximum: 200,
              default: 30,
            },
          },
        ],
        responses: {
          "200": {
            description: "客户端系统版本分布",
            content: {
              "application/json": {
                schema: {
                  $ref: "#/components/schemas/PlatformVersionStats",
                },
              },
            },
          },
          "400": {
            description: "参数错误（如 start_time > end_time）",
            content: {
              "application/json": {
                schema: {
                  $ref: "#/components/schemas/ErrorResponse",
                },
              },
            },
          },
          "401": {
            $ref: "#/components/responses/Unauthorized",
          },
        },
      },
    },
    "/admin/projects/{projectKey}/stats/requests/heatmap": {
      parameters: [
        {
          $ref: "#/components/parameters/ProjectKeyByPath",
        },
      ],
      get: {
        tags: ["Statistics"],
        summary: "查询请求活跃度热力图",
        description:
          "把范围内的请求量折叠到「星期 × 小时」网格上，用于观察用户在其当地一周内的访问高峰时段。固定返回 168 个格子，无流量的格子为 0。折叠按每条请求的来源当地时区进行（由国家码推定，中国精确为 UTC+8，跨时区国家取代表时区近似）；tz_offset_minutes 仅作无法定位来源（UNKNOWN/LOCAL/表外国家）时的兜底，省略即按 UTC 兜底。",
        "x-verhub-doc": true,
        security: [
          {
            BearerAuth: [],
          },
          {
            ApiKeyAuth: [],
          },
        ],
        parameters: [
          {
            $ref: "#/components/parameters/StartTime",
          },
          {
            $ref: "#/components/parameters/EndTime",
          },
          {
            $ref: "#/components/parameters/TzOffsetMinutes",
          },
        ],
        responses: {
          "200": {
            description: "活跃度热力图",
            content: {
              "application/json": {
                schema: {
                  $ref: "#/components/schemas/RequestStatsHeatmap",
                },
              },
            },
          },
          "400": {
            description: "参数错误（如 start_time > end_time）",
            content: {
              "application/json": {
                schema: {
                  $ref: "#/components/schemas/ErrorResponse",
                },
              },
            },
          },
          "401": {
            $ref: "#/components/responses/Unauthorized",
          },
        },
      },
    },
    "/admin/projects/{projectKey}/logs": {
      parameters: [
        {
          $ref: "#/components/parameters/ProjectKeyByPath",
        },
      ],
      get: {
        tags: ["Logs"],
        summary: "查询日志列表",
        description:
          "按项目查询日志，支持级别、平台、时间范围与关键字筛选。默认不返回已隐藏的日志， `include_hidden=true` 时一并返回。",
        "x-verhub-doc": true,
        security: [
          {
            BearerAuth: [],
          },
          {
            ApiKeyAuth: [],
          },
        ],
        parameters: [
          {
            $ref: "#/components/parameters/Limit",
          },
          {
            $ref: "#/components/parameters/Offset",
          },
          {
            $ref: "#/components/parameters/StartTime",
          },
          {
            $ref: "#/components/parameters/EndTime",
          },
          {
            $ref: "#/components/parameters/LogLevel",
          },
          {
            $ref: "#/components/parameters/ListPlatform",
          },
          {
            name: "search",
            in: "query",
            required: false,
            schema: {
              type: "string",
              maxLength: 128,
            },
            description:
              "关键字，不区分大小写地匹配 content、ip、city、country_name、region_name 与 platform_version；device_info / custom_data 为 JSON 列，不参与匹配。",
            example: "timeout",
          },
          {
            name: "include_hidden",
            in: "query",
            required: false,
            schema: {
              type: "boolean",
              default: false,
            },
            description: "是否连已隐藏的日志一起返回。",
          },
        ],
        responses: {
          "200": {
            content: {
              "application/json": {
                schema: {
                  $ref: "#/components/schemas/LogListResponse",
                },
              },
            },
          },
          "400": {
            description: "参数错误（如 start_time > end_time）",
            content: {
              "application/json": {
                schema: {
                  $ref: "#/components/schemas/ErrorResponse",
                },
              },
            },
          },
          "401": {
            $ref: "#/components/responses/Unauthorized",
          },
          "404": {
            $ref: "#/components/responses/NotFound",
          },
        },
      },
      post: {
        tags: ["Logs"],
        summary: "后台手动新增日志",
        description:
          "后台补录一条日志。与客户端上报端点不同：不做重复抑制，也不写入 ip / user_agent / 地理位置等来源字段，platform 与 platform_version 由请求体显式指定。",
        "x-verhub-doc": true,
        security: [
          {
            BearerAuth: [],
          },
          {
            ApiKeyAuth: [],
          },
        ],
        requestBody: {
          required: true,
          content: {
            "application/json": {
              schema: {
                $ref: "#/components/schemas/CreateLogDto",
              },
            },
          },
        },
        responses: {
          "201": {
            description: "创建成功",
            content: {
              "application/json": {
                schema: {
                  $ref: "#/components/schemas/LogItem",
                },
              },
            },
          },
          "401": {
            $ref: "#/components/responses/Unauthorized",
          },
          "404": {
            $ref: "#/components/responses/NotFound",
          },
        },
      },
    },
    "/admin/projects/{projectKey}/logs/{logId}": {
      parameters: [
        {
          $ref: "#/components/parameters/ProjectKeyByPath",
        },
        {
          name: "logId",
          in: "path",
          required: true,
          description: "日志记录主键 id",
          schema: {
            type: "string",
          },
        },
      ],
      patch: {
        tags: ["Logs"],
        summary: "更新日志可见性",
        description:
          "只开放 `is_hidden`。日志是排障凭证，内容、级别与来源一经写入不再可改； 隐藏只影响后台列表的默认返回，记录仍在，等级统计照常计入。",
        "x-verhub-doc": true,
        security: [
          {
            BearerAuth: [],
          },
          {
            ApiKeyAuth: [],
          },
        ],
        requestBody: {
          required: true,
          content: {
            "application/json": {
              schema: {
                $ref: "#/components/schemas/UpdateLogDto",
              },
            },
          },
        },
        responses: {
          "200": {
            description: "更新成功",
            content: {
              "application/json": {
                schema: {
                  $ref: "#/components/schemas/LogItem",
                },
              },
            },
          },
          "401": {
            $ref: "#/components/responses/Unauthorized",
          },
          "404": {
            $ref: "#/components/responses/NotFound",
          },
        },
      },
    },
    "/admin/logs/statistics": {
      get: {
        tags: ["Logs"],
        summary: "获取日志统计信息",
        security: [
          {
            BearerAuth: [],
          },
          {
            ApiKeyAuth: [],
          },
        ],
        responses: {
          "200": {
            content: {
              "application/json": {
                schema: {
                  type: "object",
                  required: ["count", "debug_count", "info_count", "warning_count", "error_count"],
                  properties: {
                    count: {
                      type: "integer",
                    },
                    debug_count: {
                      type: "integer",
                    },
                    info_count: {
                      type: "integer",
                    },
                    warning_count: {
                      type: "integer",
                    },
                    error_count: {
                      type: "integer",
                    },
                  },
                },
              },
            },
          },
          "401": {
            $ref: "#/components/responses/Unauthorized",
          },
        },
      },
    },
    "/public/{projectKey}/logs": {
      parameters: [
        {
          $ref: "#/components/parameters/ProjectKeyByPath",
        },
        {
          $ref: "#/components/parameters/ClientPlatformHeader",
        },
        {
          $ref: "#/components/parameters/ClientPlatformVersionHeader",
        },
        {
          $ref: "#/components/parameters/ClientTimeHeader",
        },
      ],
      post: {
        tags: ["Logs"],
        summary: "上报日志",
        description:
          "客户端上报日志用于排障。服务端会额外记录调用方 IP、User-Agent、由 UA 推断的平台与解析出的地区。短时间内（默认 60 秒，可用 VERHUB_DEDUP_WINDOW_SECONDS 调整）同一调用方上报完全相同的日志会被判为重复上报，直接返回已存在的那条记录而不新建——崩溃重试循环因此不会淹没列表。",
        "x-verhub-doc": true,
        requestBody: {
          required: true,
          content: {
            "application/json": {
              schema: {
                $ref: "#/components/schemas/UploadLogDto",
              },
            },
          },
        },
        responses: {
          "201": {
            content: {
              "application/json": {
                schema: {
                  $ref: "#/components/schemas/LogItem",
                },
              },
            },
          },
          "400": {
            description: "参数错误（如非法日志级别）",
            content: {
              "application/json": {
                schema: {
                  $ref: "#/components/schemas/ErrorResponse",
                },
              },
            },
          },
          "404": {
            $ref: "#/components/responses/NotFound",
          },
        },
      },
    },
    "/logs/_status": {
      get: {
        tags: ["Logs"],
        summary: "Logs 模块状态",
        responses: {
          "200": {
            content: {
              "application/json": {
                schema: {
                  $ref: "#/components/schemas/ModuleStatusResponse",
                },
              },
            },
          },
        },
      },
    },
    "/public/{projectKey}/events": {
      parameters: [
        {
          $ref: "#/components/parameters/ProjectKeyByPath",
        },
        {
          $ref: "#/components/parameters/ClientPlatformHeader",
        },
        {
          $ref: "#/components/parameters/ClientPlatformVersionHeader",
        },
        {
          $ref: "#/components/parameters/ClientTimeHeader",
        },
        {
          $ref: "#/components/parameters/DoNotTrackHeader",
        },
      ],
      post: {
        tags: ["Events"],
        summary: "批量上报事件",
        description:
          "客户端批量上报行为事件。**事件名无需预先在服务端登记**：服务端第一次收到某个 事件名时自动创建对应的事件定义。\n\n每条事件带一个客户端生成的 `event_id` 作为幂等键，离线队列重试补发时服务端靠它 去重，同一个 `event_id` 只会入库一次。`occurred_at` 是客户端声明的发生时间，落在 可信窗口（默认往前 7 天、往后 5 分钟）之外时回退到服务端接收时间。\n\n返回 202 而非 201：接受请求与实际落库不是同一件事。命中退出信号 （`x-verhub-do-not-track: 1`）或项目关闭了事件采集时，本接口照常返回 202， 但不入库、不计数、不解析地理位置，此时 `suppressed` 为 true。\n\n服务端另行记录调用方 IP、User-Agent、平台与解析出的地区。IP 默认以匿名化形式 存储（IPv4 截末段、IPv6 截末 80 位），由 VERHUB_EVENT_IP_STORAGE 控制； 归属地解析在匿名化之前用完整地址完成，精度不受影响。\n",
        "x-verhub-doc": true,
        requestBody: {
          required: true,
          content: {
            "application/json": {
              schema: {
                $ref: "#/components/schemas/IngestEventsDto",
              },
            },
          },
        },
        responses: {
          "202": {
            content: {
              "application/json": {
                schema: {
                  $ref: "#/components/schemas/IngestEventsResponse",
                },
              },
            },
          },
          "404": {
            $ref: "#/components/responses/NotFound",
          },
        },
      },
    },
    "/public/{projectKey}/events/me": {
      parameters: [
        {
          $ref: "#/components/parameters/ProjectKeyByPath",
        },
        {
          name: "distinct_id",
          in: "query",
          required: true,
          schema: {
            type: "string",
            maxLength: 128,
          },
          description: "客户端持有的匿名标识。",
          example: "9f1c2a7e-5b40-4a1d-9d3f-2c8e6b4a1f07",
        },
      ],
      get: {
        tags: ["Events"],
        summary: "导出本人的事件数据",
        description:
          "供最终用户行使访问权与可携带权（GDPR Art.15 / Art.20），导出该匿名标识下的 全部事件明细与快速调查答卷。按来源 IP 限流，默认每小时 10 次。\n",
        "x-verhub-doc": true,
        responses: {
          "200": {
            content: {
              "application/json": {
                schema: {
                  $ref: "#/components/schemas/EventSubjectExport",
                },
              },
            },
          },
          "404": {
            $ref: "#/components/responses/NotFound",
          },
        },
      },
      delete: {
        tags: ["Events"],
        summary: "删除本人的事件数据",
        description:
          "供最终用户行使删除权（GDPR Art.17）。删除该匿名标识下的全部事件明细、日活 去重记录与快速调查答卷。\n\n小时汇总（事件量统计）不在删除范围内：它只保存计数，不含任何标识符，时间精度 为自然小时，无法回溯到具体设备或者还原访问序列，属于匿名信息。\n\n按来源 IP 限流，默认每小时 10 次。\n",
        "x-verhub-doc": true,
        responses: {
          "200": {
            content: {
              "application/json": {
                schema: {
                  $ref: "#/components/schemas/EventSubjectDeleteResponse",
                },
              },
            },
          },
          "404": {
            $ref: "#/components/responses/NotFound",
          },
        },
      },
    },
    "/admin/projects/{projectKey}/events/definitions": {
      parameters: [
        {
          $ref: "#/components/parameters/ProjectKeyByPath",
        },
      ],
      get: {
        tags: ["Events"],
        summary: "查询事件定义",
        description:
          "列出该项目已出现过的事件。定义通常由采集端自动发现——客户端上报什么事件名， 这里就会出现什么；开了事件名白名单的项目则需要先用 POST 手工登记。`range_count` 是查询区间内的上报量， 供选择器把常用事件排在前面。\n",
        "x-verhub-doc": true,
        security: [
          {
            BearerAuth: [],
          },
          {
            ApiKeyAuth: [],
          },
        ],
        parameters: [
          {
            $ref: "#/components/parameters/StartTime",
          },
          {
            $ref: "#/components/parameters/EndTime",
          },
          {
            $ref: "#/components/parameters/Limit",
          },
          {
            $ref: "#/components/parameters/Offset",
          },
          {
            name: "search",
            in: "query",
            required: false,
            schema: {
              type: "string",
              maxLength: 128,
            },
            description: "关键字，不区分大小写地匹配事件名、显示名与描述。",
            example: "checkout",
          },
          {
            name: "include_archived",
            in: "query",
            required: false,
            schema: {
              type: "boolean",
              default: false,
            },
            description: "是否包含已归档的事件。",
          },
        ],
        responses: {
          "200": {
            content: {
              "application/json": {
                schema: {
                  $ref: "#/components/schemas/EventDefinitionListResponse",
                },
              },
            },
          },
          "401": {
            $ref: "#/components/responses/Unauthorized",
          },
          "404": {
            $ref: "#/components/responses/NotFound",
          },
        },
      },
      post: {
        tags: ["Events"],
        summary: "手工登记事件",
        description:
          "登记一个事件名。平时用不上——定义由采集端自动发现。它是给事件名白名单 （项目的 `event_allowlist_enabled`）准备的：开启后未登记的事件名会被拒收， 需要先在这里登记。\n\n事件名的归一化规则同上报（小写、去首尾空白）。已存在时返回 409，不覆盖 既有的显示名与描述。\n",
        "x-verhub-doc": true,
        security: [
          {
            BearerAuth: [],
          },
          {
            ApiKeyAuth: [],
          },
        ],
        requestBody: {
          required: true,
          content: {
            "application/json": {
              schema: {
                $ref: "#/components/schemas/CreateEventDefinitionDto",
              },
            },
          },
        },
        responses: {
          "201": {
            content: {
              "application/json": {
                schema: {
                  $ref: "#/components/schemas/EventDefinitionItem",
                },
              },
            },
          },
          "400": {
            $ref: "#/components/responses/BadRequest",
          },
          "401": {
            $ref: "#/components/responses/Unauthorized",
          },
          "404": {
            $ref: "#/components/responses/NotFound",
          },
          "409": {
            description: "该事件名已登记",
          },
        },
      },
    },
    "/admin/projects/{projectKey}/events/purge": {
      parameters: [
        {
          $ref: "#/components/parameters/ProjectKeyByPath",
        },
      ],
      post: {
        tags: ["Events"],
        summary: "按条件批量清除事件",
        description:
          "按接收时间段加上标识、来源地址前缀、事件名中的至少一项，批量删除事件明细， 并从小时汇总与日活去重里扣掉对应的量。用于清理被刷进来的垃圾数据。\n\n默认是预览（`dry_run` 为 true），只返回命中的数量。时间段按**服务端接收时间** 匹配，因为伪造的上报可以随意填写发生时间。只给时间段不给其他条件会被拒绝。\n\n汇总是按删掉的量扣减而不是重算：总量准确，热力图的时区归属可能略有偏差。\n",
        "x-verhub-doc": true,
        security: [
          {
            BearerAuth: [],
          },
          {
            ApiKeyAuth: [],
          },
        ],
        requestBody: {
          required: true,
          content: {
            "application/json": {
              schema: {
                $ref: "#/components/schemas/PurgeEventsDto",
              },
            },
          },
        },
        responses: {
          "200": {
            content: {
              "application/json": {
                schema: {
                  $ref: "#/components/schemas/PurgeEventsResponse",
                },
              },
            },
          },
          "400": {
            $ref: "#/components/responses/BadRequest",
          },
          "401": {
            $ref: "#/components/responses/Unauthorized",
          },
          "404": {
            $ref: "#/components/responses/NotFound",
          },
        },
      },
    },
    "/admin/projects/{projectKey}/events/records": {
      parameters: [
        {
          $ref: "#/components/parameters/ProjectKeyByPath",
        },
      ],
      get: {
        tags: ["Events"],
        summary: "逐条读取事件明细",
        description:
          "按发生时间正序返回原始事件，供导出到外部工具做自定义分析。把返回的 `next_cursor` 作为下一次请求的 `cursor`，直到它为 null；翻页期间其余参数须 保持不变，`end_time` 建议显式给出，省略时每次都取当前时间。\n\n返回内容含匿名标识与来源信息，属于可关联到个人的数据。\n",
        "x-verhub-doc": true,
        security: [
          {
            BearerAuth: [],
          },
          {
            ApiKeyAuth: [],
          },
        ],
        parameters: [
          {
            $ref: "#/components/parameters/StartTime",
          },
          {
            $ref: "#/components/parameters/EndTime",
          },
          {
            name: "limit",
            in: "query",
            required: false,
            schema: {
              type: "integer",
              minimum: 1,
              maximum: 1000,
              default: 100,
            },
            description: "每页条数。",
          },
          {
            name: "cursor",
            in: "query",
            required: false,
            schema: {
              type: "string",
              maxLength: 64,
            },
            description: "上一页返回的 next_cursor，原样带回。",
          },
          {
            name: "event_name",
            in: "query",
            required: false,
            schema: {
              type: "string",
              maxLength: 64,
            },
            description: "只看某一个事件。",
          },
          {
            name: "distinct_id",
            in: "query",
            required: false,
            schema: {
              type: "string",
              maxLength: 128,
            },
            description: "只看某一个匿名标识。",
          },
          {
            name: "session_id",
            in: "query",
            required: false,
            schema: {
              type: "string",
              maxLength: 128,
            },
            description: "只看某一个会话。",
          },
          {
            name: "app_version",
            in: "query",
            required: false,
            schema: {
              type: "string",
              maxLength: 64,
            },
            description: "只看某一个应用版本。",
          },
        ],
        responses: {
          "200": {
            content: {
              "application/json": {
                schema: {
                  $ref: "#/components/schemas/EventRecordListResponse",
                },
              },
            },
          },
          "400": {
            $ref: "#/components/responses/BadRequest",
          },
          "401": {
            $ref: "#/components/responses/Unauthorized",
          },
          "404": {
            $ref: "#/components/responses/NotFound",
          },
        },
      },
    },
    "/admin/projects/{projectKey}/events/definitions/{definitionId}": {
      parameters: [
        {
          $ref: "#/components/parameters/ProjectKeyByPath",
        },
        {
          name: "definitionId",
          in: "path",
          required: true,
          schema: {
            type: "string",
          },
        },
      ],
      patch: {
        tags: ["Events"],
        summary: "编辑事件定义",
        description:
          "补充显示名与描述，或把停用的事件归档。事件名本身不可改——它是客户端上报时使用的键。",
        "x-verhub-doc": true,
        security: [
          {
            BearerAuth: [],
          },
          {
            ApiKeyAuth: [],
          },
        ],
        requestBody: {
          required: true,
          content: {
            "application/json": {
              schema: {
                $ref: "#/components/schemas/UpdateEventDefinitionDto",
              },
            },
          },
        },
        responses: {
          "200": {
            content: {
              "application/json": {
                schema: {
                  $ref: "#/components/schemas/EventDefinitionItem",
                },
              },
            },
          },
          "401": {
            $ref: "#/components/responses/Unauthorized",
          },
          "404": {
            $ref: "#/components/responses/NotFound",
          },
        },
      },
      delete: {
        tags: ["Events"],
        summary: "删除事件定义",
        description:
          "只删定义本身，事件明细与统计保留；下一次上报会把定义重新建回来。要停用某个事件请改用归档。",
        "x-verhub-doc": true,
        security: [
          {
            BearerAuth: [],
          },
          {
            ApiKeyAuth: [],
          },
        ],
        responses: {
          "200": {
            content: {
              "application/json": {
                schema: {
                  $ref: "#/components/schemas/DeleteSuccessResponse",
                },
              },
            },
          },
          "401": {
            $ref: "#/components/responses/Unauthorized",
          },
          "404": {
            $ref: "#/components/responses/NotFound",
          },
        },
      },
    },
    "/admin/projects/{projectKey}/events/stats/overview": {
      parameters: [
        {
          $ref: "#/components/parameters/ProjectKeyByPath",
        },
      ],
      get: {
        tags: ["Events"],
        summary: "事件概览",
        description:
          "区间内的事件总量、独立标识数、活跃会话数与事件种类数。总量来自小时汇总，独立数来自明细。",
        "x-verhub-doc": true,
        security: [
          {
            BearerAuth: [],
          },
          {
            ApiKeyAuth: [],
          },
        ],
        parameters: [
          {
            $ref: "#/components/parameters/StartTime",
          },
          {
            $ref: "#/components/parameters/EndTime",
          },
        ],
        responses: {
          "200": {
            content: {
              "application/json": {
                schema: {
                  $ref: "#/components/schemas/EventOverviewResponse",
                },
              },
            },
          },
          "401": {
            $ref: "#/components/responses/Unauthorized",
          },
          "404": {
            $ref: "#/components/responses/NotFound",
          },
        },
      },
    },
    "/admin/projects/{projectKey}/events/stats/timeseries": {
      parameters: [
        {
          $ref: "#/components/parameters/ProjectKeyByPath",
        },
      ],
      get: {
        tags: ["Events"],
        summary: "事件量趋势",
        description:
          "事件量随时间的变化。`data` 是总量，永远返回；给了 `group_by` 时额外返回按维度 拆开的 `series`，供堆叠图使用。两者并列而不是二选一——堆叠图的包络线就是总量。\n\n空桶补零，日桶按 `tz_offset_minutes` 断在查看者的午夜而不是 UTC 的午夜。\n",
        "x-verhub-doc": true,
        security: [
          {
            BearerAuth: [],
          },
          {
            ApiKeyAuth: [],
          },
        ],
        parameters: [
          {
            $ref: "#/components/parameters/StartTime",
          },
          {
            $ref: "#/components/parameters/EndTime",
          },
          {
            $ref: "#/components/parameters/TzOffsetMinutes",
          },
          {
            name: "granularity",
            in: "query",
            required: false,
            schema: {
              type: "string",
              enum: ["hour", "day"],
              default: "day",
            },
          },
          {
            name: "event_name",
            in: "query",
            required: false,
            schema: {
              type: "string",
              maxLength: 64,
            },
            description: "只看某一个事件；不传则是全部事件的总量。",
          },
          {
            name: "group_by",
            in: "query",
            required: false,
            schema: {
              type: "string",
              enum: ["event", "platform", "region"],
            },
            description: "额外按维度拆出多条序列。",
          },
          {
            name: "limit",
            in: "query",
            required: false,
            schema: {
              type: "integer",
              minimum: 1,
              maximum: 20,
              default: 8,
            },
            description: "拆分序列数上限。",
          },
        ],
        responses: {
          "200": {
            content: {
              "application/json": {
                schema: {
                  $ref: "#/components/schemas/EventTimeseriesResponse",
                },
              },
            },
          },
          "401": {
            $ref: "#/components/responses/Unauthorized",
          },
          "404": {
            $ref: "#/components/responses/NotFound",
          },
        },
      },
    },
    "/admin/projects/{projectKey}/events/stats/breakdown": {
      parameters: [
        {
          $ref: "#/components/parameters/ProjectKeyByPath",
        },
      ],
      get: {
        tags: ["Events"],
        summary: "事件分布",
        description:
          "按事件、平台、地区或者自定义属性取值的分布。`total` 是全量而非分页后的和， 调用方据此计算的占比在 `limit` 截尾后仍然真实。\n\n`dimension=property` 时必须提供 `property_key`，这一维走事件明细 （汇总表按设计不含 properties），可用 `event_name` 限定到单个事件。\n",
        "x-verhub-doc": true,
        security: [
          {
            BearerAuth: [],
          },
          {
            ApiKeyAuth: [],
          },
        ],
        parameters: [
          {
            $ref: "#/components/parameters/StartTime",
          },
          {
            $ref: "#/components/parameters/EndTime",
          },
          {
            name: "dimension",
            in: "query",
            required: false,
            schema: {
              type: "string",
              enum: ["event", "platform", "region", "property"],
              default: "event",
            },
          },
          {
            name: "property_key",
            in: "query",
            required: false,
            schema: {
              type: "string",
              maxLength: 128,
            },
            description: "dimension 为 property 时必填。",
            example: "plan",
          },
          {
            name: "event_name",
            in: "query",
            required: false,
            schema: {
              type: "string",
              maxLength: 64,
            },
          },
          {
            name: "limit",
            in: "query",
            required: false,
            schema: {
              type: "integer",
              minimum: 1,
              maximum: 200,
              default: 20,
            },
          },
        ],
        responses: {
          "200": {
            content: {
              "application/json": {
                schema: {
                  $ref: "#/components/schemas/EventBreakdownResponse",
                },
              },
            },
          },
          "400": {
            $ref: "#/components/responses/BadRequest",
          },
          "401": {
            $ref: "#/components/responses/Unauthorized",
          },
          "404": {
            $ref: "#/components/responses/NotFound",
          },
        },
      },
    },
    "/admin/projects/{projectKey}/events/stats/heatmap": {
      parameters: [
        {
          $ref: "#/components/parameters/ProjectKeyByPath",
        },
      ],
      get: {
        tags: ["Events"],
        summary: "事件活跃热力图",
        description:
          "事件量折到星期 × 小时的网格，固定 168 格（含无数据的空格）。\n\n折叠按每条上报**来源国家**的代表时区进行，回答的是「用户在当地几点活跃」； `tz_offset_minutes` 只是无法定位的来源的回退值。这与趋势图的口径不同—— 趋势图用统一的查询者时区画绝对时间轴。\n",
        "x-verhub-doc": true,
        security: [
          {
            BearerAuth: [],
          },
          {
            ApiKeyAuth: [],
          },
        ],
        parameters: [
          {
            $ref: "#/components/parameters/StartTime",
          },
          {
            $ref: "#/components/parameters/EndTime",
          },
          {
            $ref: "#/components/parameters/TzOffsetMinutes",
          },
          {
            name: "event_name",
            in: "query",
            required: false,
            schema: {
              type: "string",
              maxLength: 64,
            },
          },
        ],
        responses: {
          "200": {
            content: {
              "application/json": {
                schema: {
                  $ref: "#/components/schemas/EventHeatmapResponse",
                },
              },
            },
          },
          "401": {
            $ref: "#/components/responses/Unauthorized",
          },
          "404": {
            $ref: "#/components/responses/NotFound",
          },
        },
      },
    },
    "/admin/projects/{projectKey}/events/analysis/funnel": {
      parameters: [
        {
          $ref: "#/components/parameters/ProjectKeyByPath",
        },
      ],
      post: {
        tags: ["Events"],
        summary: "漏斗转化分析",
        description:
          "按步骤顺序统计同一标识的转化情况：每一步取「上一步之后、且仍在转化窗口内」 的最早一条命中。转化窗口锚定在第一步，因为业务上说的「7 天内完成下单」算的是 从进入漏斗起的总时长。\n\n这是只读接口，用 POST 只是因为步骤是带属性条件的结构化数组，塞进 query string 既超长又要自己发明一套编码。所需权限是 events:read。\n",
        "x-verhub-doc": true,
        security: [
          {
            BearerAuth: [],
          },
          {
            ApiKeyAuth: [],
          },
        ],
        requestBody: {
          required: true,
          content: {
            "application/json": {
              schema: {
                $ref: "#/components/schemas/QueryFunnelDto",
              },
            },
          },
        },
        responses: {
          "200": {
            content: {
              "application/json": {
                schema: {
                  $ref: "#/components/schemas/FunnelResponse",
                },
              },
            },
          },
          "400": {
            $ref: "#/components/responses/BadRequest",
          },
          "401": {
            $ref: "#/components/responses/Unauthorized",
          },
          "404": {
            $ref: "#/components/responses/NotFound",
          },
        },
      },
    },
    "/admin/projects/{projectKey}/events/analysis/retention": {
      parameters: [
        {
          $ref: "#/components/parameters/ProjectKeyByPath",
        },
      ],
      post: {
        tags: ["Events"],
        summary: "留存分析",
        description:
          "按「首次命中起始事件」的当地周期把用户分成队列，统计其后各周期的回访比例。 `return_event` 不传则任意事件都算回访。\n\n尚未走完的周期返回 `null` 而不是 0：把还没发生的时间显示成 0% 留存是不诚实的。\n\n只读接口，用 POST 的理由同漏斗；所需权限是 events:read。\n",
        "x-verhub-doc": true,
        security: [
          {
            BearerAuth: [],
          },
          {
            ApiKeyAuth: [],
          },
        ],
        requestBody: {
          required: true,
          content: {
            "application/json": {
              schema: {
                $ref: "#/components/schemas/QueryRetentionDto",
              },
            },
          },
        },
        responses: {
          "200": {
            content: {
              "application/json": {
                schema: {
                  $ref: "#/components/schemas/RetentionResponse",
                },
              },
            },
          },
          "400": {
            $ref: "#/components/responses/BadRequest",
          },
          "401": {
            $ref: "#/components/responses/Unauthorized",
          },
          "404": {
            $ref: "#/components/responses/NotFound",
          },
        },
      },
    },
    "/admin/projects/{projectKey}/events/analysis/paths": {
      parameters: [
        {
          $ref: "#/components/parameters/ProjectKeyByPath",
        },
      ],
      post: {
        tags: ["Events"],
        summary: "路径分析",
        description:
          "事件序列的相邻转移，用于桑基图。默认按会话串联而不是按人——跨会话会把 「昨天看了详情页、今天下了单」连成一条边，显示出用户从来没有连续做过的动作序列。\n\n每一层只保留分支最多的前 `branch_limit` 条，其余并成一条「（其他）」边， 此时响应里的 `truncated` 为 true。\n\n只读接口，用 POST 的理由同漏斗；所需权限是 events:read。\n",
        "x-verhub-doc": true,
        security: [
          {
            BearerAuth: [],
          },
          {
            ApiKeyAuth: [],
          },
        ],
        requestBody: {
          required: true,
          content: {
            "application/json": {
              schema: {
                $ref: "#/components/schemas/QueryPathsDto",
              },
            },
          },
        },
        responses: {
          "200": {
            content: {
              "application/json": {
                schema: {
                  $ref: "#/components/schemas/PathsResponse",
                },
              },
            },
          },
          "400": {
            $ref: "#/components/responses/BadRequest",
          },
          "401": {
            $ref: "#/components/responses/Unauthorized",
          },
          "404": {
            $ref: "#/components/responses/NotFound",
          },
        },
      },
    },
    "/admin/projects/{projectKey}/events/analysis/query": {
      parameters: [
        {
          $ref: "#/components/parameters/ProjectKeyByPath",
        },
      ],
      post: {
        tags: ["Events"],
        summary: "指标 DSL 求值",
        description:
          "查询构建器与看板卡片共用的执行入口。按结构化的指标定义计算趋势、分布或者单值， 支持按属性筛选、按维度分组，以及 `A / B * 100` 形式的跨事件公式。\n\n公式在服务端由一个只认「别名、数字、+ - * / ( )」的解析器求值，不使用 eval， 也不下推到 SQL；属性条件一律编译成参数化查询。\n\n只读接口，用 POST 的理由同漏斗；所需权限是 events:read。\n",
        "x-verhub-doc": true,
        security: [
          {
            BearerAuth: [],
          },
          {
            ApiKeyAuth: [],
          },
        ],
        requestBody: {
          required: true,
          content: {
            "application/json": {
              schema: {
                $ref: "#/components/schemas/EventQueryDto",
              },
            },
          },
        },
        responses: {
          "200": {
            content: {
              "application/json": {
                schema: {
                  $ref: "#/components/schemas/EventQueryResponse",
                },
              },
            },
          },
          "400": {
            $ref: "#/components/responses/BadRequest",
          },
          "401": {
            $ref: "#/components/responses/Unauthorized",
          },
          "404": {
            $ref: "#/components/responses/NotFound",
          },
        },
      },
    },
    "/admin/projects/{projectKey}/events/dashboards/cards": {
      parameters: [
        {
          $ref: "#/components/parameters/ProjectKeyByPath",
        },
      ],
      get: {
        tags: ["Events"],
        summary: "查询看板卡片",
        description: "列出该项目保存的分析卡片，按 sort_order 升序。",
        "x-verhub-doc": true,
        security: [
          {
            BearerAuth: [],
          },
          {
            ApiKeyAuth: [],
          },
        ],
        responses: {
          "200": {
            content: {
              "application/json": {
                schema: {
                  $ref: "#/components/schemas/DashboardCardListResponse",
                },
              },
            },
          },
          "401": {
            $ref: "#/components/responses/Unauthorized",
          },
          "404": {
            $ref: "#/components/responses/NotFound",
          },
        },
      },
      post: {
        tags: ["Events"],
        summary: "创建看板卡片",
        description:
          "保存一份指标 DSL 查询定义。只存定义不存结果——结果随时间范围变化， 缓存下来只会给出过期数字。\n\n`query` 在写入时就按指标 DSL 完整校验（含公式语法），不合法直接 400， 以免一张存坏的卡片在每次打开看板时炸一遍。\n",
        "x-verhub-doc": true,
        security: [
          {
            BearerAuth: [],
          },
          {
            ApiKeyAuth: [],
          },
        ],
        requestBody: {
          required: true,
          content: {
            "application/json": {
              schema: {
                $ref: "#/components/schemas/CreateDashboardCardDto",
              },
            },
          },
        },
        responses: {
          "201": {
            content: {
              "application/json": {
                schema: {
                  $ref: "#/components/schemas/DashboardCardItem",
                },
              },
            },
          },
          "400": {
            $ref: "#/components/responses/BadRequest",
          },
          "401": {
            $ref: "#/components/responses/Unauthorized",
          },
          "404": {
            $ref: "#/components/responses/NotFound",
          },
        },
      },
    },
    "/admin/projects/{projectKey}/events/dashboards/cards/{cardId}": {
      parameters: [
        {
          $ref: "#/components/parameters/ProjectKeyByPath",
        },
        {
          name: "cardId",
          in: "path",
          required: true,
          schema: {
            type: "string",
          },
        },
      ],
      patch: {
        tags: ["Events"],
        summary: "编辑看板卡片",
        "x-verhub-doc": true,
        security: [
          {
            BearerAuth: [],
          },
          {
            ApiKeyAuth: [],
          },
        ],
        requestBody: {
          required: true,
          content: {
            "application/json": {
              schema: {
                $ref: "#/components/schemas/UpdateDashboardCardDto",
              },
            },
          },
        },
        responses: {
          "200": {
            content: {
              "application/json": {
                schema: {
                  $ref: "#/components/schemas/DashboardCardItem",
                },
              },
            },
          },
          "400": {
            $ref: "#/components/responses/BadRequest",
          },
          "401": {
            $ref: "#/components/responses/Unauthorized",
          },
          "404": {
            $ref: "#/components/responses/NotFound",
          },
        },
      },
      delete: {
        tags: ["Events"],
        summary: "删除看板卡片",
        "x-verhub-doc": true,
        security: [
          {
            BearerAuth: [],
          },
          {
            ApiKeyAuth: [],
          },
        ],
        responses: {
          "200": {
            content: {
              "application/json": {
                schema: {
                  $ref: "#/components/schemas/DeleteSuccessResponse",
                },
              },
            },
          },
          "401": {
            $ref: "#/components/responses/Unauthorized",
          },
          "404": {
            $ref: "#/components/responses/NotFound",
          },
        },
      },
    },
    "/admin/projects/{projectKey}/events/subjects/{distinctId}": {
      parameters: [
        {
          $ref: "#/components/parameters/ProjectKeyByPath",
        },
        {
          name: "distinctId",
          in: "path",
          required: true,
          schema: {
            type: "string",
            maxLength: 128,
          },
          description: "要删除的匿名标识。",
        },
      ],
      delete: {
        tags: ["Events"],
        summary: "代最终用户删除事件数据",
        description:
          "接入方代最终用户行使删除权（GDPR Art.17）。删除范围与公开的自助端点一致： 事件明细、日活去重记录与快速调查答卷，不含小时汇总。\n\n需要它是因为用户往往通过客服而不是应用内按钮提出请求，而接入方手上只有 那个 distinct_id。\n",
        "x-verhub-doc": true,
        security: [
          {
            BearerAuth: [],
          },
          {
            ApiKeyAuth: [],
          },
        ],
        responses: {
          "200": {
            content: {
              "application/json": {
                schema: {
                  $ref: "#/components/schemas/EventSubjectDeleteResponse",
                },
              },
            },
          },
          "401": {
            $ref: "#/components/responses/Unauthorized",
          },
          "404": {
            $ref: "#/components/responses/NotFound",
          },
        },
      },
    },
    "/events/_status": {
      get: {
        tags: ["Events"],
        summary: "Events 模块状态",
        responses: {
          "200": {
            content: {
              "application/json": {
                schema: {
                  $ref: "#/components/schemas/ModuleStatusResponse",
                },
              },
            },
          },
        },
      },
    },
    "/admin/projects/{projectKey}/surveys": {
      parameters: [
        {
          $ref: "#/components/parameters/ProjectKeyByPath",
        },
      ],
      get: {
        tags: ["Surveys"],
        summary: "获取调查列表",
        description: "分页返回项目下的快速调查，按创建时间倒序，支持状态与关键字筛选。",
        "x-verhub-doc": true,
        security: [
          {
            BearerAuth: [],
          },
          {
            ApiKeyAuth: [],
          },
        ],
        parameters: [
          {
            $ref: "#/components/parameters/Limit",
          },
          {
            $ref: "#/components/parameters/Offset",
          },
          {
            name: "status",
            in: "query",
            required: false,
            schema: {
              $ref: "#/components/schemas/SurveyStatus",
            },
            description: "只看某个状态；不传则不限。",
          },
          {
            name: "search",
            in: "query",
            required: false,
            schema: {
              type: "string",
              maxLength: 128,
            },
            description: "关键字，不区分大小写地匹配 title 与 key。",
            example: "nps",
          },
        ],
        responses: {
          "200": {
            content: {
              "application/json": {
                schema: {
                  $ref: "#/components/schemas/SurveyListResponse",
                },
              },
            },
          },
          "401": {
            $ref: "#/components/responses/Unauthorized",
          },
          "404": {
            $ref: "#/components/responses/NotFound",
          },
        },
      },
      post: {
        tags: ["Surveys"],
        summary: "新增调查",
        description:
          "创建一份快速调查。默认为草稿；`status` 给 `active` 即创建并发布， 其他状态返回 400。\n\n首次发布时会自动登记 survey_shown、survey_dismissed、survey_submitted 三个 事件，开启了事件名白名单的项目也能收到它们。\n",
        "x-verhub-doc": true,
        security: [
          {
            BearerAuth: [],
          },
          {
            ApiKeyAuth: [],
          },
        ],
        requestBody: {
          required: true,
          content: {
            "application/json": {
              schema: {
                $ref: "#/components/schemas/CreateSurveyDto",
              },
            },
          },
        },
        responses: {
          "201": {
            content: {
              "application/json": {
                schema: {
                  $ref: "#/components/schemas/SurveyItem",
                },
              },
            },
          },
          "400": {
            $ref: "#/components/responses/BadRequest",
          },
          "401": {
            $ref: "#/components/responses/Unauthorized",
          },
          "404": {
            $ref: "#/components/responses/NotFound",
          },
          "409": {
            description: "key 在项目内已存在",
            content: {
              "application/json": {
                schema: {
                  $ref: "#/components/schemas/ErrorResponse",
                },
              },
            },
          },
        },
      },
    },
    "/admin/projects/{projectKey}/surveys/{id}": {
      parameters: [
        {
          $ref: "#/components/parameters/ProjectKeyByPath",
        },
        {
          $ref: "#/components/parameters/EntityId",
        },
      ],
      get: {
        tags: ["Surveys"],
        summary: "获取单个调查",
        description: "返回调查的完整定义，含全部译文与已收到的答卷数。",
        "x-verhub-doc": true,
        security: [
          {
            BearerAuth: [],
          },
          {
            ApiKeyAuth: [],
          },
        ],
        responses: {
          "200": {
            content: {
              "application/json": {
                schema: {
                  $ref: "#/components/schemas/SurveyItem",
                },
              },
            },
          },
          "401": {
            $ref: "#/components/responses/Unauthorized",
          },
          "404": {
            $ref: "#/components/responses/NotFound",
          },
        },
      },
      patch: {
        tags: ["Surveys"],
        summary: "更新调查",
        description:
          "部分更新，没传的字段不动，可空字段传 null 即清空；`trigger` 与 `translations` 传了就整体替换。起止时间与版本范围按更新后的值校验。\n\n状态只能这样流转：draft → active，active ↔ paused，active / paused → ended， ended → active（重新开放）。其余流转返回 409；已达 `max_responses` 时转为 active 同样返回 409。\n\n调查发布过之后（`questions_locked` 为 true）题目只能改文案，改动题目的增删、 顺序、key、类型、必答、取值范围或选项返回 409；需要调整结构请复制为新调查。 译文始终可改。草稿改动题目结构而没传 `translations` 时，已有译文里对不上的 部分会被去掉。\n",
        "x-verhub-doc": true,
        security: [
          {
            BearerAuth: [],
          },
          {
            ApiKeyAuth: [],
          },
        ],
        requestBody: {
          required: true,
          content: {
            "application/json": {
              schema: {
                $ref: "#/components/schemas/UpdateSurveyDto",
              },
            },
          },
        },
        responses: {
          "200": {
            content: {
              "application/json": {
                schema: {
                  $ref: "#/components/schemas/SurveyItem",
                },
              },
            },
          },
          "400": {
            $ref: "#/components/responses/BadRequest",
          },
          "401": {
            $ref: "#/components/responses/Unauthorized",
          },
          "404": {
            $ref: "#/components/responses/NotFound",
          },
          "409": {
            description: "key 重复、状态不允许这样流转、已达答卷上限，或改动了已锁定的题目结构",
            content: {
              "application/json": {
                schema: {
                  $ref: "#/components/schemas/ErrorResponse",
                },
              },
            },
          },
        },
      },
      delete: {
        tags: ["Surveys"],
        summary: "删除调查",
        description: "删除调查，连同全部译文与答卷，不可恢复。只想停止收集请改为 paused 或 ended。",
        "x-verhub-doc": true,
        security: [
          {
            BearerAuth: [],
          },
          {
            ApiKeyAuth: [],
          },
        ],
        responses: {
          "200": {
            content: {
              "application/json": {
                schema: {
                  $ref: "#/components/schemas/DeleteSuccessResponse",
                },
              },
            },
          },
          "401": {
            $ref: "#/components/responses/Unauthorized",
          },
          "404": {
            $ref: "#/components/responses/NotFound",
          },
        },
      },
    },
    "/admin/projects/{projectKey}/surveys/{id}/duplicate": {
      parameters: [
        {
          $ref: "#/components/parameters/ProjectKeyByPath",
        },
        {
          $ref: "#/components/parameters/EntityId",
        },
      ],
      post: {
        tags: ["Surveys"],
        summary: "复制调查",
        description:
          "复制成一份新草稿，key 自动取 `<key>-copy`、`<key>-copy-2` 依次类推。 题目、译文、触发与定向原样保留，起止时间清空，答卷不复制。\n",
        "x-verhub-doc": true,
        security: [
          {
            BearerAuth: [],
          },
          {
            ApiKeyAuth: [],
          },
        ],
        responses: {
          "201": {
            content: {
              "application/json": {
                schema: {
                  $ref: "#/components/schemas/SurveyItem",
                },
              },
            },
          },
          "401": {
            $ref: "#/components/responses/Unauthorized",
          },
          "404": {
            $ref: "#/components/responses/NotFound",
          },
        },
      },
    },
    "/admin/projects/{projectKey}/surveys/{id}/results": {
      parameters: [
        {
          $ref: "#/components/parameters/ProjectKeyByPath",
        },
        {
          $ref: "#/components/parameters/EntityId",
        },
      ],
      get: {
        tags: ["Surveys"],
        summary: "获取调查结果",
        description:
          "汇总各题的分布、平均分与 NPS，以及展示、关闭与提交数。筛选条件同时作用于 这些数字；`dimensions` 不受筛选影响，用来填充筛选项。\n\n`shown` 与 `dismissed` 来自 survey_shown、survey_dismissed 事件，按匿名标识去重， 因此只覆盖事件明细保留期内的数据，项目关闭事件采集时为 0。\n",
        "x-verhub-doc": true,
        security: [
          {
            BearerAuth: [],
          },
          {
            ApiKeyAuth: [],
          },
        ],
        parameters: [
          {
            $ref: "#/components/parameters/SurveyFilterPlatform",
          },
          {
            $ref: "#/components/parameters/SurveyFilterAppVersion",
          },
          {
            $ref: "#/components/parameters/SurveyFilterCountry",
          },
          {
            $ref: "#/components/parameters/StartTime",
          },
          {
            $ref: "#/components/parameters/EndTime",
          },
        ],
        responses: {
          "200": {
            content: {
              "application/json": {
                schema: {
                  $ref: "#/components/schemas/SurveyResults",
                },
              },
            },
          },
          "400": {
            $ref: "#/components/responses/BadRequest",
          },
          "401": {
            $ref: "#/components/responses/Unauthorized",
          },
          "404": {
            $ref: "#/components/responses/NotFound",
          },
        },
      },
    },
    "/admin/projects/{projectKey}/surveys/{id}/responses": {
      parameters: [
        {
          $ref: "#/components/parameters/ProjectKeyByPath",
        },
        {
          $ref: "#/components/parameters/EntityId",
        },
      ],
      get: {
        tags: ["Surveys"],
        summary: "获取答卷明细",
        description: "分页返回收到的答卷，按提交时间倒序，筛选条件与调查结果相同。",
        "x-verhub-doc": true,
        security: [
          {
            BearerAuth: [],
          },
          {
            ApiKeyAuth: [],
          },
        ],
        parameters: [
          {
            $ref: "#/components/parameters/Limit",
          },
          {
            $ref: "#/components/parameters/Offset",
          },
          {
            $ref: "#/components/parameters/SurveyFilterPlatform",
          },
          {
            $ref: "#/components/parameters/SurveyFilterAppVersion",
          },
          {
            $ref: "#/components/parameters/SurveyFilterCountry",
          },
          {
            $ref: "#/components/parameters/StartTime",
          },
          {
            $ref: "#/components/parameters/EndTime",
          },
        ],
        responses: {
          "200": {
            content: {
              "application/json": {
                schema: {
                  $ref: "#/components/schemas/SurveyResponseListResponse",
                },
              },
            },
          },
          "400": {
            $ref: "#/components/responses/BadRequest",
          },
          "401": {
            $ref: "#/components/responses/Unauthorized",
          },
          "404": {
            $ref: "#/components/responses/NotFound",
          },
        },
      },
    },
    "/public/{projectKey}/surveys": {
      parameters: [
        {
          $ref: "#/components/parameters/ProjectKeyByPath",
        },
        {
          $ref: "#/components/parameters/ClientPlatformHeader",
        },
        {
          $ref: "#/components/parameters/ClientPlatformVersionHeader",
        },
        {
          $ref: "#/components/parameters/ClientTimeHeader",
        },
        {
          $ref: "#/components/parameters/DoNotTrackHeader",
        },
      ],
      get: {
        tags: ["Surveys"],
        summary: "获取可用调查",
        description:
          "返回该匿名标识此刻可以看到的调查，最多 20 条，按创建时间升序。**使用官方 SDK 时不必直接调用本接口**，SDK 会负责拉取、触发、去重与补发。\n\n只返回投放中、在起止时间内、命中定向与采样、没收满且该标识没答过的调查。 调查限定了平台、版本、语言或国家，而客户端的对应信息未知时不返回。\n\n何时弹出由客户端按 `trigger` 决定；两次自动弹出至少间隔 `cooldown_seconds` 秒。 清单可以缓存 `ttl_seconds` 秒。响应带 `Cache-Control: no-store`， 因为结果因人而异，中间层不得缓存。\n\n命中退出信号（`x-verhub-do-not-track: 1`）时 `data` 为空数组。\n",
        "x-verhub-doc": true,
        parameters: [
          {
            name: "distinct_id",
            in: "query",
            required: true,
            schema: {
              type: "string",
              maxLength: 128,
            },
            description: "客户端持有的匿名标识，与上报事件时用的是同一个。",
            example: "9f1c2a7e-5b40-4a1d-9d3f-2c8e6b4a1f07",
          },
          {
            name: "version",
            in: "query",
            required: false,
            schema: {
              type: "string",
              maxLength: 64,
            },
            description:
              "客户端当前版本号。先当可比较版本号解析，解析不了再到项目的版本表里按 version 精确查找。不传或解析不出时，限定了版本范围的调查不返回。",
            example: "2.1.0",
          },
          {
            name: "locale",
            in: "query",
            required: false,
            schema: {
              type: "string",
            },
            description:
              "语言偏好，写法不设限，en-US、en_US、en(US) 视为同一个标签。命中项目注册的语言 且调查有对应译文时返回译文，逐字段回落到默认文案。不传或未注册时， 限定了语言的调查不返回。",
            example: "en-US",
          },
          {
            name: "platform",
            in: "query",
            required: false,
            schema: {
              $ref: "#/components/schemas/Platform",
            },
            description:
              "客户端平台，用于匹配平台定向，优先级低于 x-verhub-platform 请求头。 都没有时从 User-Agent 推断。",
          },
          {
            $ref: "#/components/parameters/ClientPlatformVersionQuery",
          },
        ],
        responses: {
          "200": {
            content: {
              "application/json": {
                schema: {
                  $ref: "#/components/schemas/PublicSurveyListResponse",
                },
              },
            },
          },
          "400": {
            $ref: "#/components/responses/BadRequest",
          },
          "404": {
            $ref: "#/components/responses/NotFound",
          },
        },
      },
    },
    "/public/{projectKey}/surveys/{surveyId}/responses": {
      parameters: [
        {
          $ref: "#/components/parameters/ProjectKeyByPath",
        },
        {
          name: "surveyId",
          in: "path",
          required: true,
          schema: {
            type: "string",
          },
          description: "调查 id，取自可用调查清单。",
          example: "cmsurvey0001",
        },
        {
          $ref: "#/components/parameters/ClientPlatformHeader",
        },
        {
          $ref: "#/components/parameters/ClientPlatformVersionHeader",
        },
        {
          $ref: "#/components/parameters/ClientTimeHeader",
        },
        {
          $ref: "#/components/parameters/DoNotTrackHeader",
        },
      ],
      post: {
        tags: ["Surveys"],
        summary: "提交调查答卷",
        description:
          "提交一份答卷。每个匿名标识对同一份调查只能提交一次，先到为准。\n\n没有收下时照常返回 200，`accepted` 为 false 且不入库，客户端不必重试：调查已暂停、 已结束、不在起止时间内或已收满，该标识已经提交过，命中退出信号，或来源地址带来的 新标识超过了项目的每日上限。收满 `max_responses` 后调查自动结束。\n\n答案不合法返回 400，改正后可以重新提交。调查不存在或仍是草稿返回 404。\n\n服务端另行记录平台、应用版本与解析出的国家和地区，不保存 IP 与 User-Agent。 项目的事件采集总开关不影响答卷收集。\n",
        "x-verhub-doc": true,
        requestBody: {
          required: true,
          content: {
            "application/json": {
              schema: {
                $ref: "#/components/schemas/SubmitSurveyResponseDto",
              },
            },
          },
        },
        responses: {
          "200": {
            content: {
              "application/json": {
                schema: {
                  $ref: "#/components/schemas/SubmitSurveyResponseResult",
                },
              },
            },
          },
          "400": {
            description: "答案不合法（未知题目、缺少必答、取值或长度超限、全部为空）",
            content: {
              "application/json": {
                schema: {
                  $ref: "#/components/schemas/ErrorResponse",
                },
              },
            },
          },
          "404": {
            $ref: "#/components/responses/NotFound",
          },
        },
      },
    },
  },
  components: {
    securitySchemes: {
      BearerAuth: {
        type: "http",
        scheme: "bearer",
        bearerFormat: "JWT",
        description:
          "Authorization: Bearer <凭据>。管理员 JWT（POST /auth/login 获取，默认 2 小时过期） 与 API Key（vh_ 前缀，长期有效）在所有 /admin/* 接口上等价，任一有效即放行； 服务端按凭据形态自动识别。/auth/* 下的凭据管理接口只接受管理员 JWT。\n",
      },
      ApiKeyAuth: {
        type: "apiKey",
        in: "header",
        name: "x-api-key",
        description:
          "传 API Key 的兼容别名，等价于把同一个 Key 放进 Authorization: Bearer； 新接入建议统一用 BearerAuth。API Key 按 scope 授权：读接口需要 <资源>:read， 写接口需要 <资源>:write，写权限不隐含读权限；资源为 projects / versions / announcements / feedbacks / logs / events / surveys，另有 stats:read 用于请求统计接口。 事件分析的只读接口里有几条用 POST（漏斗、留存、路径、指标 DSL），它们仍然 只需要 events:read——用 POST 只是因为入参是结构化数组，不是因为会写库。 scope 或项目范围不匹配返回 401。\n",
      },
      GithubSignatureAuth: {
        type: "apiKey",
        in: "header",
        name: "X-Hub-Signature-256",
        description:
          "GitHub Webhook 的 HMAC-SHA256 签名，形如 sha256=<hex>，密钥是项目上配置的 webhook secret。签名覆盖请求体原始字节，服务端按原样字节重算比对， 因此代理层不得改写请求体。这是 webhook 接收端点唯一的凭据， 不接受管理员 JWT 或 API Key。\n",
      },
    },
    parameters: {
      Limit: {
        name: "limit",
        in: "query",
        required: false,
        description: "分页大小",
        example: 20,
        schema: {
          type: "integer",
          minimum: 1,
          maximum: 100,
          default: 20,
        },
      },
      Offset: {
        name: "offset",
        in: "query",
        required: false,
        description: "分页偏移",
        example: 0,
        schema: {
          type: "integer",
          minimum: 0,
          default: 0,
        },
      },
      FileIdByPath: {
        name: "fileId",
        in: "path",
        required: true,
        description: "文件 id",
        example: "k3v9q2m7x1ab",
        schema: {
          type: "string",
        },
      },
      UploadIdByPath: {
        name: "uploadId",
        in: "path",
        required: true,
        description: "上传会话 id",
        example: "4f3c2b1a0e9d8c7b6a5f4e3d2c1b0a99",
        schema: {
          type: "string",
        },
      },
      ProjectKeyByPath: {
        name: "projectKey",
        in: "path",
        required: true,
        description: "项目主键 project_key（大小写不敏感）",
        example: "verhub",
        schema: {
          type: "string",
        },
      },
      TermsSlugByPath: {
        name: "slug",
        in: "path",
        required: true,
        description: "条款文档标识，取值见 TermsDocumentSlug",
        example: "privacy-policy",
        schema: {
          $ref: "#/components/schemas/TermsDocumentSlug",
        },
      },
      ClientPlatformHeader: {
        name: "x-verhub-platform",
        in: "header",
        required: false,
        description:
          "客户端平台声明，仅用于请求统计，不影响接口返回内容。\n识别优先级：本请求头 > query 参数 `platform` > 请求体 `platform` 字段 > User-Agent 推断。\n取值大小写不敏感，无法识别时统计为 OTHERS。\n具体系统版本请用 `x-verhub-platform-version` 单独提交；若把版本混在本字段里\n（如 `Windows 11`、`ubuntu 24.04`），服务端会拆开，平台与版本分别入库。\n建议 SDK 显式声明本请求头：服务端调用的 User-Agent 往往不可靠。\n",
        example: "windows",
        schema: {
          $ref: "#/components/schemas/Platform",
        },
      },
      ClientPlatformVersionHeader: {
        name: "x-verhub-platform-version",
        in: "header",
        required: false,
        description:
          "客户端系统版本明细，仅用于请求统计，不影响接口返回内容。\n自由文本，如 `11`、`ubuntu 24.04`、`26`；超过 32 字符视为无效直接丢弃。\n识别优先级：本请求头 > query 参数 `platform_version` > 请求体 `platform_version`\n字段 > 从 `platform` 中拆出的版本 > User-Agent 推断。\n",
        example: "11",
        schema: {
          type: "string",
          maxLength: 32,
        },
      },
      ClientTimeHeader: {
        name: "x-verhub-client-time",
        in: "header",
        required: false,
        description:
          "客户端发出请求时的本地时间，ISO 8601 并带显式 UTC 偏移，官方 SDK 默认附带。\n仅用于统计，不影响接口返回内容：偏移让请求与事件热力图按用户当地时间折叠\n（没带时按来源国家的代表时区近似）；与服务端接收时间的差值用于校正同一批\n事件的 `occurred_at`（偏差不足 60 秒视为网络延迟，不校正）。\n缺偏移、偏移超出 UTC-12:00 至 UTC+14:00 或不是 15 分钟整数倍的取值按未上报处理，不会报错。\n",
        example: "2026-09-24T10:00:00.123+08:00",
        schema: {
          type: "string",
          maxLength: 40,
        },
      },
      DoNotTrackHeader: {
        name: "x-verhub-do-not-track",
        in: "header",
        required: false,
        description:
          "最终用户的退出信号。取 `1` / `true` / `yes` 之一即视为退出，此时事件采集端点\n照常返回 202，但不入库、不计数、也不解析地理位置（解析本身就是一次对外的\n数据传输，而用户已经表示不希望被采集）。\n\n其余取值、空值与缺失都视为未退出：把无法解析的值当成退出，会让一个写错的\n代理头静默关掉整个实例的采集。\n\n快速调查同样遵守本头：可用调查返回空清单，提交的答卷不收下。\n\n本头是给**直接对接 HTTP 的接入方**用的。用 SDK 的场景不需要它：SDK 在\n`optOut()` 之后根本不发请求，比发一个会被丢弃的请求更彻底，也不会在接口\n调用量统计里留下痕迹。\n",
        example: "1",
        schema: {
          type: "string",
        },
      },
      ClientPlatformQuery: {
        name: "platform",
        in: "query",
        required: false,
        description:
          "客户端平台声明（等价于 `x-verhub-platform` 请求头，优先级低于请求头）。\n仅用于请求统计，不影响接口返回内容。\n",
        schema: {
          $ref: "#/components/schemas/Platform",
        },
      },
      ClientPlatformVersionQuery: {
        name: "platform_version",
        in: "query",
        required: false,
        description:
          "客户端系统版本明细（等价于 `x-verhub-platform-version` 请求头，优先级低于请求头）。\n仅用于请求统计，不影响接口返回内容。\n",
        schema: {
          type: "string",
          maxLength: 32,
        },
      },
      AnnouncementClientVersion: {
        name: "version",
        in: "query",
        required: false,
        description:
          "客户端当前版本号，用来筛掉不在可见版本范围内的公告。\n\n先当可比较版本号解析，解析不了再按 `version` 去该项目的版本表精确查一次，\n取那条版本登记的可比较版本号——客户端报自己展示用的版本号即可，不必先自行换算。\n\n**不传（或两条路都解析不出）时，所有设了可见版本范围的公告都不会返回。**\n没设范围的公告不受影响，照常返回。\n",
        example: "2.1.0",
        schema: {
          type: "string",
          maxLength: 64,
        },
      },
      AnnouncementLocale: {
        name: "locale",
        in: "query",
        required: false,
        description:
          "语言偏好。命中该项目注册过的语言（匹配大小写不敏感）且该公告存有对应译文时，\n`title` / `content` 返回译文，`locale` 字段标出实际语言；\n\n以下三种情况一律返回公告的默认内容且 `locale` 为 `null`：不传本参数、\n传了项目未注册的语言、该公告没有这个语言的译文。\n\n提交格式不设限：`en-US`、`en_US`、`en(US)` 视为同一个标签（`_` 与括号等同 `-`，\n大小写不敏感）；不含分隔符的写法整串比对。没命中时不报错，返回默认内容，并在\n返回对象上附 `locale_message` 说明提交的语言未命中。\n",
        example: "en-US",
        schema: {
          type: "string",
        },
      },
      VersionLocale: {
        name: "locale",
        in: "query",
        required: false,
        description:
          "语言偏好。命中该项目注册过的语言（匹配大小写不敏感）且该版本存有对应译文时，\n`title` / `content` 返回译文，`locale` 字段标出实际语言；\n\n以下三种情况一律返回版本的默认内容且 `locale` 为 `null`：不传本参数、\n传了项目未注册的语言、该版本没有这个语言的译文。回落是逐字段的：\n只译了标题的版本，更新说明仍返回默认内容。\n\n提交格式不设限：`en-US`、`en_US`、`en(US)` 视为同一个标签（`_` 与括号等同 `-`，\n大小写不敏感）；不含分隔符的写法整串比对。没命中时不报错，返回默认内容，并在\n返回对象上附 `locale_message` 说明提交的语言未命中。\n",
        example: "en-US",
        schema: {
          type: "string",
        },
      },
      EntityId: {
        name: "id",
        in: "path",
        required: true,
        description: "记录主键 id",
        example: "ver-001",
        schema: {
          type: "string",
        },
      },
      StartTime: {
        name: "start_time",
        in: "query",
        required: false,
        schema: {
          type: "integer",
          minimum: 0,
        },
        description: "Unix 时间戳（秒）",
        example: 1760000000,
      },
      EndTime: {
        name: "end_time",
        in: "query",
        required: false,
        schema: {
          type: "integer",
          minimum: 0,
        },
        description: "Unix 时间戳（秒）",
        example: 1762000000,
      },
      TzOffsetMinutes: {
        name: "tz_offset_minutes",
        in: "query",
        required: false,
        schema: {
          type: "integer",
          minimum: -840,
          maximum: 900,
          default: 0,
        },
        description:
          "相对 UTC 的分钟偏移，即浏览器的 `-new Date().getTimezoneOffset()`。\n统计桶按 UTC 小时存储，但「几点最忙」问的是受众的墙上时间，因此\n「星期 × 小时」与「按天」的折叠都以该偏移为准。省略时为 0（等同 UTC）。\n",
        example: 480,
      },
      LogLevel: {
        name: "level",
        in: "query",
        required: false,
        schema: {
          type: "integer",
          minimum: 0,
          maximum: 3,
        },
        description: "0=debug, 1=info, 2=warn, 3=error",
      },
      Search: {
        name: "search",
        in: "query",
        required: false,
        schema: {
          type: "string",
          maxLength: 128,
        },
        description:
          "关键字，不区分大小写的子串匹配。命中字段由各接口说明给出；\n空串等同于不传。\n",
        example: "timeout",
      },
      SurveyFilterPlatform: {
        name: "platform",
        in: "query",
        required: false,
        schema: {
          $ref: "#/components/schemas/Platform",
        },
        description: "只统计该平台提交的答卷。",
      },
      SurveyFilterAppVersion: {
        name: "app_version",
        in: "query",
        required: false,
        schema: {
          type: "string",
          maxLength: 64,
        },
        description: "只统计该应用版本提交的答卷，精确匹配。",
        example: "1.2.0",
      },
      SurveyFilterCountry: {
        name: "country_code",
        in: "query",
        required: false,
        schema: {
          type: "string",
          maxLength: 16,
        },
        description: "只统计来自该国家的答卷，取值见结果的 dimensions.countries。",
        example: "CN",
      },
      ListPlatform: {
        name: "platform",
        in: "query",
        required: false,
        schema: {
          $ref: "#/components/schemas/Platform",
        },
        description:
          "按平台筛选列表内容（不是客户端平台声明，与请求统计无关）。\n对版本与公告这类有发布范围的资源，未限定平台的记录对任何平台都可见。\n",
      },
    },
    responses: {
      Unauthorized: {
        description: "未认证或令牌非法",
        content: {
          "application/json": {
            schema: {
              $ref: "#/components/schemas/ErrorResponse",
            },
          },
        },
      },
      NotFound: {
        description: "资源不存在",
        content: {
          "application/json": {
            schema: {
              $ref: "#/components/schemas/ErrorResponse",
            },
          },
        },
      },
      BadRequest: {
        description: "请求参数错误",
        content: {
          "application/json": {
            schema: {
              $ref: "#/components/schemas/ErrorResponse",
            },
          },
        },
      },
    },
    schemas: {
      ModuleStatusResponse: {
        type: "object",
        required: ["module", "implemented"],
        properties: {
          module: {
            type: "string",
          },
          implemented: {
            type: "boolean",
          },
        },
        example: {
          module: "versions",
          implemented: true,
        },
      },
      DeleteSuccessResponse: {
        type: "object",
        required: ["success"],
        properties: {
          success: {
            type: "boolean",
          },
        },
        example: {
          success: true,
        },
      },
      HealthResponse: {
        type: "object",
        required: ["status", "timestamp"],
        properties: {
          status: {
            type: "string",
            example: "ok",
          },
          timestamp: {
            type: "integer",
            format: "int64",
          },
        },
        example: {
          status: "ok",
          timestamp: 1760000000,
        },
      },
      ErrorResponse: {
        type: "object",
        properties: {
          statusCode: {
            type: "integer",
          },
          message: {
            oneOf: [
              {
                type: "string",
              },
              {
                type: "array",
                items: {
                  type: "string",
                },
              },
            ],
          },
          error: {
            type: "string",
          },
        },
      },
      LoginDto: {
        type: "object",
        required: ["username", "password"],
        properties: {
          username: {
            type: "string",
            maxLength: 64,
          },
          password: {
            type: "string",
            minLength: 6,
            maxLength: 128,
          },
        },
      },
      LoginResponse: {
        type: "object",
        required: ["access_token", "expires_in", "user"],
        properties: {
          access_token: {
            type: "string",
          },
          expires_in: {
            type: "integer",
            description: "JWT 剩余秒数",
          },
          user: {
            $ref: "#/components/schemas/AuthUser",
          },
        },
      },
      AuthUser: {
        type: "object",
        required: ["id", "username", "role", "must_change_password"],
        properties: {
          id: {
            type: "string",
          },
          username: {
            type: "string",
            maxLength: 64,
          },
          role: {
            type: "string",
            enum: ["ADMIN"],
          },
          must_change_password: {
            type: "boolean",
          },
        },
      },
      AdminProfileResponse: {
        $ref: "#/components/schemas/AuthUser",
      },
      UpdateAdminProfileDto: {
        type: "object",
        required: ["current_password"],
        properties: {
          current_password: {
            type: "string",
            minLength: 6,
            maxLength: 128,
          },
          username: {
            type: "string",
            maxLength: 64,
          },
          new_password: {
            type: "string",
            minLength: 8,
            maxLength: 128,
          },
        },
      },
      ChangePasswordDto: {
        type: "object",
        required: ["current_password", "new_password"],
        properties: {
          current_password: {
            type: "string",
            minLength: 6,
            maxLength: 128,
          },
          new_password: {
            type: "string",
            minLength: 8,
            maxLength: 128,
          },
        },
      },
      UpdateAdminAccountDto: {
        type: "object",
        required: ["current_password", "username"],
        properties: {
          current_password: {
            type: "string",
            minLength: 6,
            maxLength: 128,
          },
          username: {
            type: "string",
            maxLength: 64,
          },
        },
      },
      CreateApiTokenDto: {
        type: "object",
        required: ["name"],
        properties: {
          name: {
            type: "string",
            maxLength: 64,
          },
          scopes: {
            type: "array",
            items: {
              type: "string",
              maxLength: 64,
            },
          },
          expires_in_days: {
            type: "integer",
            minimum: 1,
            maximum: 365,
          },
          never_expires: {
            type: "boolean",
            default: false,
          },
          all_projects: {
            type: "boolean",
            default: true,
          },
          project_ids: {
            type: "array",
            items: {
              type: "string",
            },
          },
        },
      },
      ApiTokenListResponse: {
        type: "object",
        required: ["data"],
        properties: {
          data: {
            type: "array",
            items: {
              $ref: "#/components/schemas/ApiTokenItem",
            },
          },
        },
      },
      ApiTokenItem: {
        type: "object",
        required: [
          "id",
          "name",
          "scopes",
          "all_projects",
          "project_ids",
          "is_active",
          "created_at",
          "expires_at",
          "revoked_at",
          "last_used_at",
        ],
        properties: {
          id: {
            type: "string",
          },
          name: {
            type: "string",
          },
          scopes: {
            type: "array",
            items: {
              type: "string",
            },
          },
          all_projects: {
            type: "boolean",
          },
          project_ids: {
            type: "array",
            items: {
              type: "string",
            },
          },
          is_active: {
            type: "boolean",
          },
          created_at: {
            type: "integer",
            format: "int64",
          },
          expires_at: {
            type: ["integer", "null"],
            format: "int64",
          },
          revoked_at: {
            type: ["integer", "null"],
            format: "int64",
          },
          last_used_at: {
            type: ["integer", "null"],
            format: "int64",
          },
          previous_key_expires_at: {
            type: ["integer", "null"],
            format: "int64",
          },
        },
      },
      CreateApiTokenResponse: {
        type: "object",
        required: [
          "id",
          "name",
          "token",
          "scopes",
          "all_projects",
          "project_ids",
          "expires_at",
          "created_at",
        ],
        properties: {
          id: {
            type: "string",
          },
          name: {
            type: "string",
          },
          token: {
            type: "string",
          },
          scopes: {
            type: "array",
            items: {
              type: "string",
            },
          },
          all_projects: {
            type: "boolean",
          },
          project_ids: {
            type: "array",
            items: {
              type: "string",
            },
          },
          expires_at: {
            type: ["integer", "null"],
            format: "int64",
          },
          created_at: {
            type: "integer",
            format: "int64",
          },
        },
      },
      UpdateApiTokenDto: {
        type: "object",
        properties: {
          name: {
            type: "string",
            maxLength: 64,
          },
          scopes: {
            type: "array",
            items: {
              type: "string",
              maxLength: 64,
            },
          },
          expires_in_days: {
            type: "integer",
            minimum: 1,
            maximum: 365,
          },
          never_expires: {
            type: "boolean",
          },
          all_projects: {
            type: "boolean",
          },
          project_ids: {
            type: "array",
            items: {
              type: "string",
            },
          },
        },
      },
      UpdateApiTokenResponse: {
        type: "object",
        required: [
          "id",
          "name",
          "scopes",
          "all_projects",
          "project_ids",
          "expires_at",
          "created_at",
        ],
        properties: {
          id: {
            type: "string",
          },
          name: {
            type: "string",
          },
          scopes: {
            type: "array",
            items: {
              type: "string",
            },
          },
          all_projects: {
            type: "boolean",
          },
          project_ids: {
            type: "array",
            items: {
              type: "string",
            },
          },
          expires_at: {
            type: ["integer", "null"],
            format: "int64",
          },
          created_at: {
            type: "integer",
            format: "int64",
          },
        },
      },
      RotateApiTokenDto: {
        type: "object",
        properties: {
          grace_period_minutes: {
            type: "integer",
            minimum: 0,
            maximum: 10080,
          },
        },
      },
      RotateApiTokenResponse: {
        type: "object",
        required: ["id", "token", "grace_period_minutes", "previous_key_expires_at"],
        properties: {
          id: {
            type: "string",
          },
          token: {
            type: "string",
          },
          grace_period_minutes: {
            type: "integer",
          },
          previous_key_expires_at: {
            type: ["integer", "null"],
            format: "int64",
          },
        },
      },
      ListApiScopesResponse: {
        type: "object",
        required: ["data", "default"],
        properties: {
          data: {
            type: "array",
            items: {
              type: "string",
            },
            description: "所有可用的 API 作用域列表",
          },
          default: {
            type: "array",
            items: {
              type: "string",
            },
            description: "创建 Token 时的默认作用域",
          },
        },
      },
      CreateProjectDto: {
        type: "object",
        required: ["project_key", "name"],
        properties: {
          project_key: {
            type: "string",
            maxLength: 64,
          },
          name: {
            type: "string",
            maxLength: 128,
          },
          repo_url: {
            type: "string",
            maxLength: 512,
          },
          description: {
            type: "string",
            maxLength: 2048,
          },
          author: {
            type: "string",
            maxLength: 128,
          },
          author_homepage_url: {
            type: "string",
            format: "uri",
            maxLength: 512,
          },
          icon_url: {
            type: "string",
            format: "uri",
            maxLength: 1024,
          },
          website_url: {
            type: "string",
            format: "uri",
            maxLength: 512,
          },
          docs_url: {
            type: "string",
            format: "uri",
            maxLength: 512,
          },
          published_at: {
            type: "integer",
            format: "int64",
          },
          optional_update_min_comparable_version: {
            type: "string",
            maxLength: 64,
            description: "项目级可选更新范围下限（可比较版本号）",
          },
          optional_update_max_comparable_version: {
            type: "string",
            maxLength: 64,
            description: "项目级可选更新范围上限（可比较版本号）",
          },
          stats_retention_days: {
            type: "integer",
            minimum: 1,
            maximum: 365,
            default: 365,
            description: "接口请求统计保留时长（天），超出部分每日自动清理",
          },
          event_collection_enabled: {
            type: "boolean",
            default: true,
            description:
              "事件采集总开关。关掉后采集端点照常返回 202 但不入库、不计数，既有数据保留。 给运营者一个立即止血的手段：收到监管问询时不必改配置重启。",
          },
          event_retention_days: {
            type: "integer",
            minimum: 1,
            maximum: 365,
            default: 90,
            description:
              "事件明细与日活跃记录的保留时长（天），独立于 stats_retention_days 且默认更短。 明细带匿名标识，是可关联到个人的高频数据，不该与纯计数用同一窗口。",
          },
          event_allowlist_enabled: {
            type: "boolean",
            default: false,
            description:
              "事件名白名单。开启后只接受已登记的事件名，未登记的跳过且不再自动登记。 上报端点是公开的，不开的话任何人都能往事件清单里塞名字。",
          },
          event_new_ids_per_ip_daily: {
            type: "integer",
            minimum: 0,
            maximum: 100000,
            default: 200,
            description:
              "单个来源地址（IPv6 按 /64）每天能带进来的新匿名标识数，0 表示不限。 超出后该来源带着新标识的整批上报被跳过；已经出现过的标识不受影响。",
          },
          survey_cooldown_days: {
            type: "integer",
            minimum: 0,
            maximum: 365,
            default: 7,
            description:
              "同一使用者两次自动弹出快速调查的最短间隔（天），0 表示不限。 应用主动取用的调查不受限制。",
          },
          translations: {
            type: "array",
            maxItems: 32,
            items: {
              $ref: "#/components/schemas/ProjectTranslationDto",
            },
            description:
              "项目名称与描述的译文。传了就整体替换全部译文，空数组即清空；不传则不动。 语言必须先在项目里注册（同义标签同样算命中），否则整个请求 400。",
          },
          storage_backend_id: {
            type: ["string", "null"],
            maxLength: 64,
            description: "本项目新文件写入的存储后端；null 表示使用实例默认存储",
          },
          mirror_github_assets: {
            type: "boolean",
            default: false,
            description:
              "开启后 GitHub Release webhook 同步的附件会镜像到文件存储，并把下载链接替换为分发直链。 需要配置 VERHUB_DIST_BASE_URL。",
          },
        },
        example: {
          project_key: "verhub",
          name: "Verhub",
          repo_url: "https://github.com/example/verhub",
          description: "版本与公告管理",
          author: "octocat",
          author_homepage_url: "https://github.com/octocat",
          icon_url: "https://avatars.githubusercontent.com/u/1?v=4",
          website_url: "https://verhub.dev",
          docs_url: "https://docs.verhub.dev",
          published_at: 1760000000,
        },
      },
      UpdateProjectDto: {
        type: "object",
        properties: {
          project_key: {
            type: "string",
            maxLength: 64,
          },
          name: {
            type: "string",
            maxLength: 128,
          },
          repo_url: {
            type: "string",
            maxLength: 512,
          },
          description: {
            type: "string",
            maxLength: 2048,
          },
          author: {
            type: "string",
            maxLength: 128,
          },
          author_homepage_url: {
            type: "string",
            format: "uri",
            maxLength: 512,
          },
          icon_url: {
            type: "string",
            format: "uri",
            maxLength: 1024,
          },
          website_url: {
            type: "string",
            format: "uri",
            maxLength: 512,
          },
          docs_url: {
            type: "string",
            format: "uri",
            maxLength: 512,
          },
          published_at: {
            type: "integer",
            format: "int64",
          },
          optional_update_min_comparable_version: {
            type: "string",
            maxLength: 64,
          },
          optional_update_max_comparable_version: {
            type: "string",
            maxLength: 64,
          },
          stats_retention_days: {
            type: "integer",
            minimum: 1,
            maximum: 365,
            default: 365,
            description: "接口请求统计保留时长（天），超出部分每日自动清理",
          },
          event_collection_enabled: {
            type: "boolean",
            default: true,
            description:
              "事件采集总开关。关掉后采集端点照常返回 202 但不入库、不计数，既有数据保留。 给运营者一个立即止血的手段：收到监管问询时不必改配置重启。",
          },
          event_retention_days: {
            type: "integer",
            minimum: 1,
            maximum: 365,
            default: 90,
            description:
              "事件明细与日活跃记录的保留时长（天），独立于 stats_retention_days 且默认更短。 明细带匿名标识，是可关联到个人的高频数据，不该与纯计数用同一窗口。",
          },
          event_allowlist_enabled: {
            type: "boolean",
            default: false,
            description:
              "事件名白名单。开启后只接受已登记的事件名，未登记的跳过且不再自动登记。 上报端点是公开的，不开的话任何人都能往事件清单里塞名字。",
          },
          event_new_ids_per_ip_daily: {
            type: "integer",
            minimum: 0,
            maximum: 100000,
            default: 200,
            description:
              "单个来源地址（IPv6 按 /64）每天能带进来的新匿名标识数，0 表示不限。 超出后该来源带着新标识的整批上报被跳过；已经出现过的标识不受影响。",
          },
          survey_cooldown_days: {
            type: "integer",
            minimum: 0,
            maximum: 365,
            default: 7,
            description:
              "同一使用者两次自动弹出快速调查的最短间隔（天），0 表示不限。 应用主动取用的调查不受限制。",
          },
          translations: {
            type: "array",
            maxItems: 32,
            items: {
              $ref: "#/components/schemas/ProjectTranslationDto",
            },
            description:
              "项目名称与描述的译文。传了就整体替换全部译文，空数组即清空；不传则不动。 语言必须先在项目里注册（同义标签同样算命中），否则整个请求 400。",
          },
          storage_backend_id: {
            type: ["string", "null"],
            maxLength: 64,
            description: "本项目新文件写入的存储后端；null 表示使用实例默认存储",
          },
          mirror_github_assets: {
            type: "boolean",
            default: false,
            description:
              "开启后 GitHub Release webhook 同步的附件会镜像到文件存储，并把下载链接替换为分发直链。 需要配置 VERHUB_DIST_BASE_URL。",
          },
        },
        example: {
          name: "Verhub",
          description: "版本与公告管理",
          optional_update_min_comparable_version: "1.0.0",
          optional_update_max_comparable_version: "1.9.9",
          stats_retention_days: 180,
        },
      },
      StorageKind: {
        type: "string",
        enum: ["local", "webdav"],
      },
      CdnOriginHint: {
        type: "object",
        required: ["scheme", "host", "path_prefix"],
        description:
          "CDN 直接回源 WebDAV（零带宽模式）所需的回源配置参考；设置了分片大小时为 null。",
        properties: {
          scheme: {
            type: "string",
            enum: ["http", "https"],
            description: "回源协议",
          },
          host: {
            type: "string",
            description: "回源地址（含非默认端口）",
          },
          path_prefix: {
            type: "string",
            description:
              "回源路径前缀，CDN 需把 `/f/...` 改写为 `{path_prefix}/f/...`；为空表示无需改写",
          },
        },
        example: {
          scheme: "https",
          host: "dav.example.com",
          path_prefix: "/remote.php/dav/files/verhub/dist",
        },
      },
      StorageBackendView: {
        type: "object",
        required: [
          "id",
          "name",
          "kind",
          "is_builtin",
          "is_default",
          "base_url",
          "username",
          "has_password",
          "password_fingerprint",
          "part_size_kb",
          "file_count",
          "cdn_origin",
          "created_at",
          "updated_at",
        ],
        properties: {
          id: {
            type: "string",
          },
          name: {
            type: "string",
          },
          kind: {
            $ref: "#/components/schemas/StorageKind",
          },
          is_builtin: {
            type: "boolean",
            description: "内置本机存储，不可删除",
          },
          is_default: {
            type: "boolean",
            description: "实例默认存储，未指定存储的项目写入这里",
          },
          base_url: {
            type: ["string", "null"],
            description: "WebDAV 根地址",
          },
          username: {
            type: ["string", "null"],
          },
          has_password: {
            type: "boolean",
          },
          password_fingerprint: {
            type: ["string", "null"],
            description: "已存密码的 SHA-256 前 16 位",
          },
          part_size_kb: {
            type: ["integer", "null"],
            description: "分片大小（KB），null 表示整文件写入",
          },
          file_count: {
            type: "integer",
          },
          cdn_origin: {
            oneOf: [
              {
                $ref: "#/components/schemas/CdnOriginHint",
              },
              {
                type: "null",
              },
            ],
          },
          created_at: {
            type: "integer",
            format: "int64",
          },
          updated_at: {
            type: "integer",
            format: "int64",
          },
        },
        example: {
          id: "cm8webdav0000000001",
          name: "坚果云",
          kind: "webdav",
          is_builtin: false,
          is_default: true,
          base_url: "https://dav.jianguoyun.com/dav/verhub",
          username: "ops@example.com",
          has_password: true,
          password_fingerprint: "3f2a9c1d0b7e4a55",
          part_size_kb: null,
          file_count: 12,
          cdn_origin: {
            scheme: "https",
            host: "dav.jianguoyun.com",
            path_prefix: "/dav/verhub",
          },
          created_at: 1760000000,
          updated_at: 1760000000,
        },
      },
      StorageOverview: {
        type: "object",
        required: ["dist_base_url", "upload_max_bytes", "chunk_size", "backends"],
        properties: {
          dist_base_url: {
            type: ["string", "null"],
            description: "分发域名 origin，来自环境变量 VERHUB_DIST_BASE_URL；未配置时为 null",
          },
          upload_max_bytes: {
            type: "integer",
            format: "int64",
            description: "单个文件大小上限（字节），来自 VERHUB_UPLOAD_MAX_MB",
          },
          chunk_size: {
            type: "integer",
            description: "上传分片大小（字节）",
          },
          backends: {
            type: "array",
            items: {
              $ref: "#/components/schemas/StorageBackendView",
            },
          },
        },
        example: {
          dist_base_url: "https://cdn.verhub.example.com",
          upload_max_bytes: 4294967296,
          chunk_size: 8388608,
          backends: [
            {
              id: "local",
              name: "本机存储",
              kind: "local",
              is_builtin: true,
              is_default: false,
              base_url: null,
              username: null,
              has_password: false,
              password_fingerprint: null,
              part_size_kb: null,
              file_count: 3,
              cdn_origin: null,
              created_at: 1760000000,
              updated_at: 1760000000,
            },
          ],
        },
      },
      CreateStorageBackendDto: {
        type: "object",
        required: ["name", "kind", "base_url"],
        properties: {
          name: {
            type: "string",
            minLength: 1,
            maxLength: 64,
          },
          kind: {
            type: "string",
            enum: ["webdav"],
          },
          base_url: {
            type: "string",
            format: "uri",
            maxLength: 512,
            description: "WebDAV 根地址，文件存放在 `{base_url}/f/...`",
          },
          username: {
            type: "string",
            maxLength: 256,
          },
          password: {
            type: "string",
            maxLength: 512,
            description: "只写不读",
          },
          part_size_kb: {
            type: ["integer", "null"],
            minimum: 64,
            maximum: 1048576,
            description:
              "分片大小（KB）。大于该值的文件拆成分片写入，单次请求体不超过它，读取时由服务端拼接， 直链不变；设置后不能使用零带宽模式。null 表示整文件写入，修改只影响之后的文件",
          },
          is_default: {
            type: "boolean",
            description: "设为实例默认存储",
          },
        },
        example: {
          name: "坚果云",
          kind: "webdav",
          base_url: "https://dav.jianguoyun.com/dav/verhub",
          username: "ops@example.com",
          password: "app-password",
          is_default: true,
        },
      },
      UpdateStorageBackendDto: {
        type: "object",
        properties: {
          name: {
            type: "string",
            minLength: 1,
            maxLength: 64,
          },
          base_url: {
            type: "string",
            format: "uri",
            maxLength: 512,
          },
          username: {
            type: "string",
            maxLength: 256,
          },
          password: {
            type: "string",
            maxLength: 512,
            description: "空字符串表示清除",
          },
          part_size_kb: {
            type: ["integer", "null"],
            minimum: 64,
            maximum: 1048576,
            description:
              "分片大小（KB）。大于该值的文件拆成分片写入，单次请求体不超过它，读取时由服务端拼接， 直链不变；设置后不能使用零带宽模式。null 表示整文件写入，修改只影响之后的文件",
          },
          is_default: {
            type: "boolean",
            enum: [true],
            description: "只接受 true；设为默认后其余后端自动取消默认",
          },
        },
        example: {
          is_default: true,
        },
      },
      StorageProbeResult: {
        type: "object",
        required: ["ok", "range_supported", "large_write_ok", "latency_ms", "error"],
        properties: {
          ok: {
            type: "boolean",
          },
          range_supported: {
            type: ["boolean", "null"],
            description: "读取是否支持 Range；未能测到时为 null",
          },
          large_write_ok: {
            type: ["boolean", "null"],
            description:
              "单次写入 2MB（设置了分片时为分片大小）并读回长度是否成功。为 false 时 ok 仍为 true， error 给出原因，通常需要设置或调小分片大小",
          },
          latency_ms: {
            type: "integer",
          },
          error: {
            type: ["string", "null"],
          },
        },
        example: {
          ok: true,
          range_supported: true,
          large_write_ok: true,
          latency_ms: 412,
          error: null,
        },
      },
      StoredFileStatus: {
        type: "string",
        enum: ["pending", "ready", "failed"],
        description: "pending 写入存储中；ready 可分发；failed 写入失败，原因见 error",
      },
      StoredFileView: {
        type: "object",
        required: [
          "id",
          "project_key",
          "filename",
          "size",
          "sha256",
          "part_size",
          "content_type",
          "status",
          "source",
          "source_url",
          "error",
          "storage_backend_id",
          "storage_backend_name",
          "path",
          "url",
          "referenced_by",
          "created_at",
          "updated_at",
        ],
        properties: {
          id: {
            type: "string",
            description: "12 位文件 id，出现在直链路径里",
          },
          project_key: {
            type: "string",
          },
          filename: {
            type: "string",
          },
          size: {
            type: "integer",
            format: "int64",
          },
          sha256: {
            type: ["string", "null"],
            description: "内容 SHA-256（hex），同时作为直链的 ETag",
          },
          part_size: {
            type: ["integer", "null"],
            description: "在存储中按分片存放时的分片大小（字节），整文件存放为 null",
          },
          content_type: {
            type: "string",
          },
          status: {
            $ref: "#/components/schemas/StoredFileStatus",
          },
          source: {
            type: "string",
            enum: ["upload", "github_release"],
          },
          source_url: {
            type: ["string", "null"],
            description: "镜像来源（GitHub Release 附件地址）",
          },
          error: {
            type: ["string", "null"],
          },
          storage_backend_id: {
            type: "string",
          },
          storage_backend_name: {
            type: "string",
          },
          path: {
            type: "string",
            description: "直链路径（已编码），以 `/f/` 开头，写入后永不改变",
          },
          url: {
            type: ["string", "null"],
            description: "完整直链；未配置 VERHUB_DIST_BASE_URL 时为 null",
          },
          referenced_by: {
            type: "array",
            items: {
              type: "string",
            },
            description: "下载链接引用了本文件的版本号",
          },
          created_at: {
            type: "integer",
            format: "int64",
          },
          updated_at: {
            type: "integer",
            format: "int64",
          },
        },
        example: {
          id: "k3v9q2m7x1ab",
          project_key: "verhub",
          filename: "Verhub-Setup-1.2.0.msi",
          size: 52428800,
          sha256: "9f86d081884c7d659a2feaa0c55ad015a3bf4f1b2b0b822cd15d6c15b0f00a08",
          part_size: null,
          content_type: "application/x-msi",
          status: "ready",
          source: "upload",
          source_url: null,
          error: null,
          storage_backend_id: "local",
          storage_backend_name: "本机存储",
          path: "/f/verhub/k3v9q2m7x1ab/Verhub-Setup-1.2.0.msi",
          url: "https://cdn.verhub.example.com/f/verhub/k3v9q2m7x1ab/Verhub-Setup-1.2.0.msi",
          referenced_by: ["1.2.0"],
          created_at: 1760000000,
          updated_at: 1760000000,
        },
      },
      StoredFileListResponse: {
        type: "object",
        required: ["total", "data"],
        properties: {
          total: {
            type: "integer",
          },
          data: {
            type: "array",
            items: {
              $ref: "#/components/schemas/StoredFileView",
            },
          },
        },
      },
      CreateUploadDto: {
        type: "object",
        required: ["filename", "size"],
        properties: {
          filename: {
            type: "string",
            minLength: 1,
            maxLength: 255,
          },
          size: {
            type: "integer",
            format: "int64",
            minimum: 1,
            description: "文件总字节数",
          },
          storage_backend_id: {
            type: "string",
            maxLength: 64,
            description: "写入的存储后端；不传则使用项目指定的存储，再否则为实例默认存储",
          },
        },
        example: {
          filename: "Verhub-Setup-1.2.0.msi",
          size: 52428800,
        },
      },
      UploadSessionView: {
        type: "object",
        required: [
          "upload_id",
          "filename",
          "size",
          "chunk_size",
          "total_chunks",
          "received_chunks",
          "storage_backend_id",
          "expires_at",
        ],
        properties: {
          upload_id: {
            type: "string",
          },
          filename: {
            type: "string",
            description: "收敛后的安全文件名，即最终直链里的文件名",
          },
          size: {
            type: "integer",
            format: "int64",
          },
          chunk_size: {
            type: "integer",
          },
          total_chunks: {
            type: "integer",
          },
          received_chunks: {
            type: "array",
            items: {
              type: "integer",
            },
            description: "已接收的分片序号",
          },
          storage_backend_id: {
            type: "string",
          },
          expires_at: {
            type: "integer",
            format: "int64",
            description: "会话过期时间（Unix 秒），过期后分片被清理",
          },
        },
        example: {
          upload_id: "4f3c2b1a0e9d8c7b6a5f4e3d2c1b0a99",
          filename: "Verhub-Setup-1.2.0.msi",
          size: 52428800,
          chunk_size: 8388608,
          total_chunks: 7,
          received_chunks: [0, 1, 2],
          storage_backend_id: "local",
          expires_at: 1760086400,
        },
      },
      UploadChunkResult: {
        type: "object",
        required: ["index", "bytes"],
        properties: {
          index: {
            type: "integer",
          },
          bytes: {
            type: "integer",
          },
        },
        example: {
          index: 0,
          bytes: 8388608,
        },
      },
      CdnConfigView: {
        type: "object",
        required: [
          "provider",
          "enabled",
          "configured",
          "access_key_id",
          "has_access_key_secret",
          "access_key_secret_fingerprint",
          "dist_base_url",
          "updated_at",
        ],
        properties: {
          provider: {
            type: "string",
            enum: ["aliyun"],
          },
          enabled: {
            type: "boolean",
            description: "总闸。关闭时删除文件不刷新 CDN，手动刷新返回 400",
          },
          configured: {
            type: "boolean",
            description: "AccessKey ID 与 Secret 齐全",
          },
          access_key_id: {
            type: ["string", "null"],
          },
          has_access_key_secret: {
            type: "boolean",
          },
          access_key_secret_fingerprint: {
            type: ["string", "null"],
            description: "已存 Secret 的 SHA-256 前 16 位",
          },
          dist_base_url: {
            type: ["string", "null"],
            description: "刷新的直链基于该分发域名；未配置时不会发起刷新",
          },
          updated_at: {
            type: ["integer", "null"],
          },
        },
        example: {
          provider: "aliyun",
          enabled: true,
          configured: true,
          access_key_id: "LTAI5tExampleKeyId",
          has_access_key_secret: true,
          access_key_secret_fingerprint: "3f2a9c1d0b7e4a55",
          dist_base_url: "https://cdn.verhub.example.com",
          updated_at: 1760000000,
        },
      },
      UpdateCdnConfigDto: {
        type: "object",
        properties: {
          enabled: {
            type: "boolean",
          },
          access_key_id: {
            type: "string",
            maxLength: 128,
          },
          access_key_secret: {
            type: "string",
            maxLength: 256,
            description: "只写不读；空字符串表示清除",
          },
        },
        example: {
          enabled: true,
          access_key_id: "LTAI5tExampleKeyId",
          access_key_secret: "example-secret",
        },
      },
      CdnTestResult: {
        type: "object",
        required: ["ok", "url_remain", "url_quota", "latency_ms", "error"],
        properties: {
          ok: {
            type: "boolean",
          },
          url_remain: {
            type: ["integer", "null"],
            description: "当日剩余的 URL 刷新次数",
          },
          url_quota: {
            type: ["integer", "null"],
            description: "每日 URL 刷新配额",
          },
          latency_ms: {
            type: "integer",
          },
          error: {
            type: ["string", "null"],
          },
        },
        example: {
          ok: true,
          url_remain: 9998,
          url_quota: 10000,
          latency_ms: 230,
          error: null,
        },
      },
      CdnRefreshResult: {
        type: "object",
        required: ["ok", "urls", "task_ids", "error"],
        properties: {
          ok: {
            type: "boolean",
          },
          urls: {
            type: "array",
            items: {
              type: "string",
            },
            description: "提交刷新的直链",
          },
          task_ids: {
            type: "array",
            items: {
              type: "string",
            },
            description: "阿里云刷新任务 ID",
          },
          error: {
            type: ["string", "null"],
          },
        },
        example: {
          ok: true,
          urls: ["https://cdn.verhub.example.com/f/verhub/k3v9q2m7x1ab/Verhub-Setup-1.2.0.msi"],
          task_ids: ["17312345678"],
          error: null,
        },
      },
      DeleteFileResult: {
        type: "object",
        required: ["success", "cdn_refresh"],
        properties: {
          success: {
            type: "boolean",
          },
          cdn_refresh: {
            oneOf: [
              {
                $ref: "#/components/schemas/CdnRefreshResult",
              },
              {
                type: "null",
              },
            ],
            description: "未启用 CDN 刷新、未配置分发域名或文件未就绪时为 null",
          },
        },
        example: {
          success: true,
          cdn_refresh: null,
        },
      },
      MirrorAssetsResult: {
        type: "object",
        required: ["queued", "reused", "skipped"],
        properties: {
          queued: {
            type: "integer",
            description: "新加入镜像队列的附件数",
          },
          reused: {
            type: "integer",
            description: "已镜像完成、直接替换为直链的附件数",
          },
          skipped: {
            type: "integer",
            description: "不是 GitHub Release 附件、未处理的链接数",
          },
        },
        example: {
          queued: 2,
          reused: 1,
          skipped: 1,
        },
      },
      ProjectItem: {
        type: "object",
        required: [
          "id",
          "project_key",
          "name",
          "repo_url",
          "description",
          "author",
          "author_homepage_url",
          "icon_url",
          "website_url",
          "docs_url",
          "published_at",
          "optional_update_min_comparable_version",
          "optional_update_max_comparable_version",
          "stats_retention_days",
          "event_collection_enabled",
          "event_retention_days",
          "event_allowlist_enabled",
          "event_new_ids_per_ip_daily",
          "storage_backend_id",
          "mirror_github_assets",
          "aliases",
          "locale",
          "created_at",
          "updated_at",
        ],
        properties: {
          id: {
            type: "string",
          },
          project_key: {
            type: "string",
          },
          name: {
            type: "string",
          },
          repo_url: {
            type: ["string", "null"],
          },
          description: {
            type: ["string", "null"],
          },
          author: {
            type: ["string", "null"],
          },
          author_homepage_url: {
            type: ["string", "null"],
          },
          icon_url: {
            type: ["string", "null"],
          },
          website_url: {
            type: ["string", "null"],
          },
          docs_url: {
            type: ["string", "null"],
          },
          published_at: {
            type: ["integer", "null"],
            format: "int64",
          },
          optional_update_min_comparable_version: {
            type: ["string", "null"],
          },
          optional_update_max_comparable_version: {
            type: ["string", "null"],
          },
          stats_retention_days: {
            type: "integer",
            description: "接口请求统计保留时长（天）",
          },
          event_collection_enabled: {
            type: "boolean",
            description: "事件采集总开关",
          },
          event_retention_days: {
            type: "integer",
            description: "事件明细的保留时长（天），独立于 stats_retention_days",
          },
          event_allowlist_enabled: {
            type: "boolean",
            description: "是否只接受已登记的事件名",
          },
          event_new_ids_per_ip_daily: {
            type: "integer",
            description: "单个来源地址每天能带进来的新匿名标识数，0 表示不限",
          },
          survey_cooldown_days: {
            type: "integer",
            description: "两次自动弹出快速调查的最短间隔（天），0 表示不限。仅管理接口返回。",
          },
          storage_backend_id: {
            type: ["string", "null"],
            description: "新文件写入的存储后端；null 表示使用实例默认存储",
          },
          mirror_github_assets: {
            type: "boolean",
            description: "GitHub Release 附件镜像开关",
          },
          aliases: {
            type: "array",
            items: {
              type: "string",
            },
            description:
              "项目改名后保留的旧 Project Key（别名），按新到旧排序。以其中任一别名访问 项目的公共与管理接口，都会透明命中当前项目。",
          },
          locale: {
            type: ["string", "null"],
            description:
              "本次返回的 name / description 实际来自哪个语言的译文；null 表示项目自身的值 （没提语言偏好、语言未注册，或该语言的译文两个字段都留空）。",
          },
          locale_message: {
            type: "string",
            description:
              "提交了语言偏好却没命中项目注册的语言时的提示，此时内容已回落默认值； 命中或没提交语言偏好时不返回此字段。",
          },
          translations: {
            type: "array",
            items: {
              $ref: "#/components/schemas/ProjectTranslationDto",
            },
            description: "项目的全部译文，仅管理接口返回。",
          },
          created_at: {
            type: "integer",
            format: "int64",
          },
          updated_at: {
            type: "integer",
            format: "int64",
          },
        },
        example: {
          id: "verhub",
          project_key: "verhub",
          name: "Verhub",
          description: "版本管理平台",
          repo_url: "https://github.com/example/verhub",
          author: "octocat",
          author_homepage_url: "https://github.com/octocat",
          icon_url: "https://avatars.githubusercontent.com/u/1?v=4",
          website_url: "https://verhub.dev",
          docs_url: "https://docs.verhub.dev",
          published_at: 1760000000,
          optional_update_min_comparable_version: "1.0.0",
          optional_update_max_comparable_version: "1.9.9",
          stats_retention_days: 365,
          aliases: ["verhub-old"],
          created_at: 1760000000,
          updated_at: 1760000000,
        },
      },
      ProjectAliasItem: {
        type: "object",
        required: ["alias", "created_at"],
        properties: {
          alias: {
            type: "string",
            description: "旧 Project Key。",
          },
          created_at: {
            type: "integer",
            format: "int64",
            description: "该别名登记时间（改名发生时），Unix 秒。",
          },
        },
        example: {
          alias: "verhub-old",
          created_at: 1760000000,
        },
      },
      ProjectAliasListResponse: {
        type: "object",
        required: ["data"],
        properties: {
          data: {
            type: "array",
            items: {
              $ref: "#/components/schemas/ProjectAliasItem",
            },
          },
        },
        example: {
          data: [
            {
              alias: "verhub-old",
              created_at: 1760000000,
            },
          ],
        },
      },
      CreateProjectLocaleDto: {
        type: "object",
        required: ["locale"],
        properties: {
          locale: {
            type: "string",
            maxLength: 35,
            pattern: "^[^\\x00-\\x1f\\x7f/\\\\]+$",
            description:
              "语言标签，如 zh-CN / en-US。原样保存录入时的写法，服务端不做 BCP 47 规范化——语言由项目自己定。匹配（含重复注册判定）大小写不敏感，且 `_`、 括号与 `-` 等价，所以 `en_US` 会认作已注册的 `en-US`。不能含控制字符与 `/`、`\\`。",
          },
          aliases: {
            type: "array",
            maxItems: 16,
            items: {
              type: "string",
              maxLength: 35,
              pattern: "^[^\\x00-\\x1f\\x7f/\\\\]+$",
            },
            description:
              "同义标签：客户端提交其中任何一个都等价于命中主标签（多对一）。例如主标签 `en` 列出 `en-US` / `en-GB`，三种写法取到同一份译文，返回体里的 locale 始终是主标签 `en`。只认显式列出的，不做 `en-*` 前缀自动回退。 与本项目其它语言的主标签或同义标签相撞会 400；重复项与主标签自身会被忽略。",
          },
          label: {
            type: "string",
            maxLength: 64,
            description: "后台展示名，如「简体中文」。留空则界面直接显示 locale。",
          },
        },
        example: {
          locale: "en",
          aliases: ["en-US", "en-GB"],
          label: "English",
        },
      },
      UpdateProjectLocaleDto: {
        type: "object",
        properties: {
          locale: {
            type: "string",
            maxLength: 35,
            pattern: "^[^\\x00-\\x1f\\x7f/\\\\]+$",
            description: "新的主标签。缺省即不改名。",
          },
          aliases: {
            type: "array",
            maxItems: 16,
            items: {
              type: "string",
              maxLength: 35,
              pattern: "^[^\\x00-\\x1f\\x7f/\\\\]+$",
            },
            description: "整体替换同义标签列表，传空数组即清空；缺省保持原值。",
          },
          label: {
            type: ["string", "null"],
            maxLength: 64,
            description: "展示名，传 null 或空串即清空；缺省保持原值。",
          },
        },
        example: {
          locale: "en-US",
          aliases: ["en", "en-GB"],
          label: "English",
        },
      },
      ProjectLocaleItem: {
        type: "object",
        required: ["locale", "aliases", "label", "created_at"],
        properties: {
          locale: {
            type: "string",
          },
          aliases: {
            type: "array",
            items: {
              type: "string",
            },
          },
          label: {
            type: ["string", "null"],
          },
          created_at: {
            type: "integer",
            format: "int64",
          },
        },
        example: {
          locale: "en",
          aliases: ["en-US", "en-GB"],
          label: "English",
          created_at: 1760000000,
        },
      },
      ProjectLocaleListResponse: {
        type: "object",
        required: ["data"],
        properties: {
          data: {
            type: "array",
            items: {
              $ref: "#/components/schemas/ProjectLocaleItem",
            },
          },
        },
        example: {
          data: [
            {
              locale: "zh-CN",
              aliases: [],
              label: "简体中文",
              created_at: 1760000000,
            },
            {
              locale: "en",
              aliases: ["en-US", "en-GB"],
              label: "English",
              created_at: 1760000100,
            },
          ],
        },
      },
      ProjectTranslationDto: {
        type: "object",
        required: ["locale"],
        description:
          "某个语言下项目名称与描述的覆盖设置，两个字段各自留空即回落项目自身的值。 两者全空的译文会被拒。读取时（ProjectItem.translations）两个字段一定存在， 未设置的为 null。",
        properties: {
          locale: {
            type: "string",
            maxLength: 35,
            pattern: "^[^\\x00-\\x1f\\x7f/\\\\]+$",
            description: "必须是该项目已注册的语言（主标签或同义标签均可）。",
          },
          name: {
            type: ["string", "null"],
            maxLength: 128,
          },
          description: {
            type: ["string", "null"],
            maxLength: 1024,
          },
        },
        example: {
          locale: "en",
          name: "Verhub",
          description: "Version and release management platform.",
        },
      },
      GithubWebhookSettings: {
        type: "object",
        required: [
          "enabled",
          "payload_path",
          "content_type",
          "secret_hint",
          "secret_length",
          "secret_updated_at",
        ],
        properties: {
          enabled: {
            type: "boolean",
            description: "是否已配置 secret；为 false 时接收端点拒绝所有推送",
          },
          payload_path: {
            type: "string",
            description: "需要填入 GitHub Webhook 的 Payload URL 路径（相对于部署域名）",
          },
          content_type: {
            type: "string",
            enum: ["application/json"],
            description: "GitHub Webhook 必须选择的 Content type",
          },
          secret_hint: {
            type: ["string", "null"],
            description: "secret 末 6 位，用于区分不同 secret，未配置时为 null",
          },
          secret_length: {
            type: ["integer", "null"],
            description: "已存 secret 的字符数，供管理端渲染与真实长度一致的星号掩码",
          },
          secret_updated_at: {
            type: ["integer", "null"],
            format: "int64",
            description: "secret 最近一次设置时间（Unix 秒）",
          },
        },
        example: {
          enabled: true,
          payload_path: "/api/v1/webhooks/github/verhub",
          content_type: "application/json",
          secret_hint: "7ba3f9",
          secret_length: 54,
          secret_updated_at: 1760000000,
        },
      },
      GithubWebhookSecretRevealed: {
        allOf: [
          {
            $ref: "#/components/schemas/GithubWebhookSettings",
          },
          {
            type: "object",
            required: ["secret"],
            properties: {
              secret: {
                type: "string",
                description: "完整 secret，仅在设置或重新生成时返回一次，请立即填入 GitHub",
              },
            },
            example: {
              secret: "whsec_5b1c9e0f8d2a47b6c3e18f04a7d95c2be6134af80d5e7cb9",
            },
          },
        ],
      },
      SetGithubWebhookSecretDto: {
        type: "object",
        required: ["secret"],
        properties: {
          secret: {
            type: "string",
            minLength: 16,
            maxLength: 256,
            description: "GitHub Webhook 表单里填写的 secret 原文，前后空白会被去除",
          },
        },
        example: {
          secret: "whsec_5b1c9e0f8d2a47b6c3e18f04a7d95c2be6134af80d5e7cb9",
        },
      },
      GithubReleaseEventPayload: {
        type: "object",
        description:
          "GitHub `release` 事件负载，字段与 GitHub REST Release 资源一致。\n此处只列出会被读取的字段，其余字段原样忽略。\n",
        properties: {
          action: {
            type: "string",
            description: "事件动作",
            enum: [
              "published",
              "released",
              "prereleased",
              "created",
              "edited",
              "deleted",
              "unpublished",
            ],
          },
          release: {
            type: "object",
            properties: {
              tag_name: {
                type: "string",
                description: "Git tag，前缀 `v` 会被去除后作为版本号",
              },
              name: {
                type: "string",
                description: "Release 标题，超过 128 字符会被截断",
              },
              body: {
                type: "string",
                description: "Release 说明，原样入库，不做长度截断",
              },
              draft: {
                type: "boolean",
                description: "草稿 release 会被跳过",
              },
              prerelease: {
                type: "boolean",
                description: "为 true 时写入 is_preview 且不会占用 is_latest",
              },
              published_at: {
                type: "string",
                format: "date-time",
              },
              html_url: {
                type: "string",
                format: "uri",
              },
              zipball_url: {
                type: "string",
                format: "uri",
              },
              assets: {
                type: "array",
                description: "附件列表，最多取前 32 个作为 download_links",
                items: {
                  type: "object",
                  properties: {
                    name: {
                      type: "string",
                    },
                    browser_download_url: {
                      type: "string",
                      format: "uri",
                    },
                  },
                },
              },
            },
          },
          repository: {
            type: "object",
            properties: {
              full_name: {
                type: "string",
              },
            },
          },
        },
        example: {
          action: "published",
          release: {
            tag_name: "v1.4.0",
            name: "Verhub 1.4.0",
            body: "新增 GitHub Release Webhook 同步",
            draft: false,
            prerelease: false,
            published_at: "2026-07-21T10:00:00Z",
            html_url: "https://github.com/example/verhub/releases/tag/v1.4.0",
            assets: [
              {
                name: "verhub-1.4.0-win-x64.zip",
                browser_download_url:
                  "https://github.com/example/verhub/releases/download/v1.4.0/verhub-1.4.0-win-x64.zip",
              },
            ],
          },
          repository: {
            full_name: "example/verhub",
          },
        },
      },
      GithubWebhookDeliveryResult: {
        type: "object",
        required: ["status"],
        properties: {
          status: {
            type: "string",
            enum: ["synced", "ignored", "pong"],
            description: "synced 表示已写入版本，ignored 表示按规则跳过，pong 为 ping 事件应答",
          },
          reason: {
            type: "string",
            enum: [
              "unsupported_event",
              "unsupported_action",
              "missing_release",
              "draft_release",
              "missing_tag",
              "unparsable_version",
            ],
            description: "仅在 status 为 ignored 时返回",
          },
          event: {
            type: "string",
          },
          action: {
            type: "string",
          },
          version: {
            type: "string",
          },
          created: {
            type: "boolean",
            description: "true 表示新建版本，false 表示覆盖了已有版本",
          },
          mirror_queued: {
            type: "integer",
            description: "本次加入文件镜像队列的附件数，仅在项目开启附件镜像且配置了分发域名时返回",
          },
        },
        example: {
          status: "synced",
          event: "release",
          action: "published",
          version: "1.4.0",
          created: true,
        },
      },
      GithubAppFeature: {
        type: "string",
        description: "可启用的 GitHub App 功能标识",
        enum: ["feedback_issue", "comment_commands"],
      },
      GithubAppConfigView: {
        type: "object",
        required: [
          "configured",
          "app_id",
          "has_private_key",
          "private_key_fingerprint",
          "private_key_updated_at",
          "has_webhook_secret",
          "webhook_secret_hint",
          "webhook_secret_length",
          "webhook_secret_updated_at",
          "webhook_payload_path",
          "enabled_features",
          "feedback_issue_custom_template",
          "feedback_issue_title_template",
          "feedback_issue_body_template",
          "builtin_feedback_issue_title_template",
          "builtin_feedback_issue_body_template",
          "feedback_issue_template_variables",
          "updated_at",
        ],
        properties: {
          configured: {
            type: "boolean",
            description: "App ID 与私钥均已配置。false 时任何功能都不会实际生效。",
          },
          app_id: {
            type: ["string", "null"],
          },
          has_private_key: {
            type: "boolean",
          },
          private_key_fingerprint: {
            type: ["string", "null"],
            description: "私钥的 SHA-256 指纹前 16 位，用于区分是否换过钥匙；私钥本身永不回读。",
          },
          private_key_updated_at: {
            type: ["integer", "null"],
          },
          has_webhook_secret: {
            type: "boolean",
          },
          webhook_secret_hint: {
            type: ["string", "null"],
            description: "webhook secret 末 6 位",
          },
          webhook_secret_length: {
            type: ["integer", "null"],
            description: "已存 secret 的字符数，供管理端渲染与真实长度一致的星号掩码",
          },
          webhook_secret_updated_at: {
            type: ["integer", "null"],
          },
          webhook_payload_path: {
            type: "string",
            description: "配置到 GitHub App 设置里的 Webhook URL 路径（相对部署公网源）",
          },
          enabled_features: {
            type: "array",
            items: {
              $ref: "#/components/schemas/GithubAppFeature",
            },
          },
          feedback_issue_custom_template: {
            type: "boolean",
            description: "关闭时忽略下面两个模板字段，实例缺省即内置模板",
          },
          feedback_issue_title_template: {
            type: ["string", "null"],
            description: "反馈转发 Issue 的实例级标题模板；项目级模板优先",
          },
          feedback_issue_body_template: {
            type: ["string", "null"],
          },
          builtin_feedback_issue_title_template: {
            type: "string",
            description: "内置标题模板原文，供管理端作为「自定义模板」输入框的初值",
          },
          builtin_feedback_issue_body_template: {
            type: "string",
            description: "内置正文模板原文。内置正文不含评分。",
          },
          feedback_issue_template_variables: {
            type: "array",
            description: "模板可用变量名清单",
            items: {
              type: "string",
            },
          },
          updated_at: {
            type: ["integer", "null"],
          },
        },
        example: {
          configured: true,
          app_id: "123456",
          has_private_key: true,
          private_key_fingerprint: "8f4e2a1b9c0d7e6f",
          private_key_updated_at: 1760000000,
          has_webhook_secret: true,
          webhook_secret_hint: "4mx9k2",
          webhook_secret_length: 32,
          webhook_secret_updated_at: 1760000000,
          webhook_payload_path: "/api/v1/webhooks/github-app",
          enabled_features: ["feedback_issue"],
          feedback_issue_custom_template: false,
          feedback_issue_title_template: null,
          feedback_issue_body_template: null,
          builtin_feedback_issue_title_template: "[用户反馈] {{content_head}}",
          builtin_feedback_issue_body_template: "## 反馈内容\n\n{{content}}\n",
          feedback_issue_template_variables: ["project_key", "content", "contact"],
          updated_at: 1760000000,
        },
      },
      UpdateGithubAppConfigDto: {
        type: "object",
        description:
          "部分更新：只修改出现的字段。`private_key` / `webhook_secret` 传空字符串表示清除。",
        properties: {
          app_id: {
            type: "string",
            maxLength: 32,
          },
          private_key: {
            type: "string",
            maxLength: 16384,
            description: "GitHub App 私钥（PEM 原文），只写不读，加密落库",
          },
          webhook_secret: {
            type: "string",
            maxLength: 256,
            description: "App 级 webhook secret，用于 /webhooks/github-app 验签",
          },
          enabled_features: {
            type: "array",
            items: {
              $ref: "#/components/schemas/GithubAppFeature",
            },
          },
          feedback_issue_custom_template: {
            type: "boolean",
            description: "关闭时下面两个模板字段被忽略，实例缺省回到内置模板",
          },
          feedback_issue_title_template: {
            type: "string",
            maxLength: 256,
          },
          feedback_issue_body_template: {
            type: "string",
            maxLength: 8192,
          },
        },
        example: {
          app_id: "123456",
          private_key: "-----BEGIN RSA PRIVATE KEY-----\n...\n-----END RSA PRIVATE KEY-----",
          enabled_features: ["feedback_issue", "comment_commands"],
        },
      },
      TermsDocumentSlug: {
        type: "string",
        enum: ["privacy-policy", "sdk-compliance"],
        description:
          "条款文档标识。\n- `privacy-policy`：隐私政策\n- `sdk-compliance`：SDK 合规性文档\n",
      },
      TermsDocumentSummary: {
        type: "object",
        required: ["slug", "title", "summary", "source", "updated_at"],
        properties: {
          slug: {
            $ref: "#/components/schemas/TermsDocumentSlug",
          },
          title: {
            type: "string",
          },
          summary: {
            type: "string",
            description: "一句话说明，用于文档间导航",
          },
          source: {
            type: "string",
            enum: ["builtin", "custom"],
            description: "builtin 表示实例未自定义，返回的是内置正文",
          },
          updated_at: {
            type: "integer",
            description: "正文最后修订时间（Unix 秒）；内置正文取内置版本的修订时间",
          },
        },
      },
      TermsDocumentView: {
        allOf: [
          {
            $ref: "#/components/schemas/TermsDocumentSummary",
          },
          {
            type: "object",
            required: ["content"],
            properties: {
              content: {
                type: "string",
                description: "生效的正文（Markdown）",
              },
            },
          },
        ],
      },
      TermsDocumentListResponse: {
        type: "object",
        required: ["data"],
        properties: {
          data: {
            type: "array",
            items: {
              $ref: "#/components/schemas/TermsDocumentSummary",
            },
          },
        },
      },
      TermsDocumentConfigView: {
        type: "object",
        required: [
          "slug",
          "title",
          "summary",
          "custom",
          "content",
          "custom_content",
          "custom_updated_at",
          "builtin_content",
          "builtin_updated_at",
          "updated_at",
          "placeholders",
        ],
        properties: {
          slug: {
            $ref: "#/components/schemas/TermsDocumentSlug",
          },
          title: {
            type: "string",
          },
          summary: {
            type: "string",
          },
          custom: {
            type: "boolean",
            description: "关闭时前台展示内置正文，草稿仍留在库里",
          },
          content: {
            type: "string",
            description: "当前对外生效的正文",
          },
          custom_content: {
            type: ["string", "null"],
            description: "库里保存的自定义草稿，从未编辑过为 null",
          },
          custom_updated_at: {
            type: ["integer", "null"],
          },
          builtin_content: {
            type: "string",
            description: "内置正文原文，用作「恢复内置正文」的初值",
          },
          builtin_updated_at: {
            type: "integer",
          },
          updated_at: {
            type: ["integer", "null"],
          },
          placeholders: {
            type: "array",
            description:
              "内置正文里待填的占位符，按出现顺序。替换在管理端完成，库里只存替换后的成品",
            items: {
              $ref: "#/components/schemas/TermsPlaceholder",
            },
          },
        },
      },
      TermsPlaceholder: {
        type: "object",
        required: ["key", "label", "hint", "example", "required"],
        properties: {
          key: {
            type: "string",
            description: "正文中的写法为 {{key}}",
            example: "operator_name",
          },
          label: {
            type: "string",
            description: "填空表单的字段名",
          },
          hint: {
            type: "string",
            description: "填写要求",
          },
          example: {
            type: "string",
            description: "预填值",
          },
          required: {
            type: "boolean",
            description: "false 表示留空也允许发布",
          },
        },
      },
      TermsDocumentConfigListResponse: {
        type: "object",
        required: ["data"],
        properties: {
          data: {
            type: "array",
            items: {
              $ref: "#/components/schemas/TermsDocumentConfigView",
            },
          },
        },
      },
      UpdateTermsDocumentDto: {
        type: "object",
        description: "部分更新：只修改出现的字段。`content` 传空字符串表示清除草稿。",
        properties: {
          custom: {
            type: "boolean",
          },
          content: {
            type: "string",
            maxLength: 65536,
            description: "自定义正文（Markdown）",
          },
        },
        example: {
          custom: true,
          content: "# 隐私政策\n\n...\n",
        },
      },
      TranslationProvider: {
        type: "string",
        enum: ["openai", "anthropic"],
        description:
          "上游协议，决定请求体形状、鉴权头与 `base_url` 之后拼接的路径。\n- `openai`：`POST {base_url}/chat/completions`，`Authorization: Bearer`。\n  各类中转、Ollama、vLLM 都是这个格式\n- `anthropic`：`POST {base_url}/v1/messages`，`x-api-key` + `anthropic-version`\n",
      },
      TranslationKind: {
        type: "string",
        enum: ["announcement", "project", "version"],
        description:
          "待译内容的类型，决定允许的字段以及提示词里对内容形态的说明。\n- `announcement`：title（短标题）、content（Markdown 正文）\n- `project`：name（简短名称）、description（一句简介）\n- `version`：title（版本标题）、content（Markdown 更新说明）\n",
      },
      TranslationConfigView: {
        type: "object",
        required: [
          "configured",
          "enabled",
          "provider",
          "base_url",
          "model",
          "has_api_key",
          "api_key_fingerprint",
          "api_key_updated_at",
          "custom_prompt",
          "system_prompt",
          "builtin_system_prompt",
          "prompt_variables",
          "auto_translate_versions",
          "request_url",
          "updated_at",
        ],
        properties: {
          configured: {
            type: "boolean",
            description:
              "`base_url` 与 `model` 齐全即为 true。API Key 不是必需 ——\n自建推理服务常常无鉴权，缺它不算配置不全。\n",
          },
          enabled: {
            type: "boolean",
            description: "总闸。关闭时翻译端点一律返回 400，后台也不显示翻译按钮。",
          },
          provider: {
            $ref: "#/components/schemas/TranslationProvider",
          },
          base_url: {
            type: ["string", "null"],
            description: "路径前缀，如 `https://api.openai.com/v1`",
          },
          model: {
            type: ["string", "null"],
          },
          has_api_key: {
            type: "boolean",
          },
          api_key_fingerprint: {
            type: ["string", "null"],
            description: "已存 Key 的 SHA-256 前 16 位，用于区分是否换过 Key 而不暴露内容",
          },
          api_key_updated_at: {
            type: ["integer", "null"],
          },
          custom_prompt: {
            type: "boolean",
            description: "关闭时忽略 `system_prompt`，一律使用内置提示词",
          },
          system_prompt: {
            type: ["string", "null"],
          },
          builtin_system_prompt: {
            type: "string",
            description: "内置提示词原文，供管理端做「自定义提示词」输入框的初值与对照",
          },
          prompt_variables: {
            type: "array",
            items: {
              type: "string",
            },
            description: "提示词可用变量（`{{target_locale}}` 等），UI 直接渲染这份清单",
          },
          auto_translate_versions: {
            type: "boolean",
            description:
              "GitHub Webhook 新建版本后，在后台把标题与更新说明译成项目注册的各语言并直接入库。\n默认关闭；`enabled` 为 false 时不起作用。\n",
          },
          request_url: {
            type: ["string", "null"],
            description: "按当前协议与 `base_url` 拼出的完整请求地址，供管理员核对填法",
          },
          updated_at: {
            type: ["integer", "null"],
          },
        },
      },
      UpdateTranslationConfigDto: {
        type: "object",
        description: "部分更新：只修改出现的字段。`api_key` 传空字符串表示清除。",
        properties: {
          enabled: {
            type: "boolean",
          },
          provider: {
            $ref: "#/components/schemas/TranslationProvider",
          },
          base_url: {
            type: "string",
            maxLength: 512,
          },
          api_key: {
            type: "string",
            maxLength: 512,
            description: "只写不读，回读只给指纹。留空即请求不带鉴权头。",
          },
          model: {
            type: "string",
            maxLength: 128,
          },
          custom_prompt: {
            type: "boolean",
          },
          system_prompt: {
            type: "string",
            maxLength: 8192,
          },
          auto_translate_versions: {
            type: "boolean",
            description: "GitHub Webhook 新建版本后是否自动翻译更新说明并入库",
          },
        },
        example: {
          enabled: true,
          provider: "openai",
          base_url: "https://api.openai.com/v1",
          api_key: "sk-...",
          model: "gpt-4o-mini",
        },
      },
      TranslationTestResult: {
        type: "object",
        required: ["ok", "provider", "model", "request_url", "sample", "latency_ms", "error"],
        properties: {
          ok: {
            type: "boolean",
          },
          provider: {
            $ref: "#/components/schemas/TranslationProvider",
          },
          model: {
            type: ["string", "null"],
          },
          request_url: {
            type: ["string", "null"],
          },
          sample: {
            type: ["string", "null"],
            description: "成功时为样例句子的译文，失败时为 null",
          },
          latency_ms: {
            type: "integer",
          },
          error: {
            type: ["string", "null"],
            description: "失败原因，含上游返回的片段，便于判断是地址填错还是模型不听话",
          },
        },
      },
      TranslateDto: {
        type: "object",
        required: ["kind", "target_locale", "fields"],
        properties: {
          kind: {
            $ref: "#/components/schemas/TranslationKind",
          },
          target_locale: {
            type: "string",
            maxLength: 35,
            description: "必须是该项目已注册的语言，同义标签同样算命中，大小写不敏感",
          },
          source_locale: {
            type: ["string", "null"],
            maxLength: 35,
            description: "原文语言，只作为提示词里的一句说明；留空即让模型自行判断",
          },
          fields: {
            type: "object",
            additionalProperties: {
              type: "string",
            },
            description:
              "待译字段，键取自 `kind` 的字段清单，值为原文。\n出现清单外的键返回 400；值为空的字段会被丢弃，全空同样返回 400。\n所有值加起来超过 32000 字符返回 400 —— 这是往外发的付费请求的护栏，\n与公告正文本身不限长度是两回事。\n",
          },
        },
        example: {
          kind: "announcement",
          target_locale: "en",
          source_locale: "zh-CN",
          fields: {
            title: "新版本发布",
            content: "本次更新修复了若干问题。",
          },
        },
      },
      TranslationResult: {
        type: "object",
        required: ["locale", "provider", "model", "fields"],
        properties: {
          locale: {
            type: "string",
            description: "命中的注册语言主标签，未必等于请求里的写法",
          },
          provider: {
            $ref: "#/components/schemas/TranslationProvider",
          },
          model: {
            type: "string",
          },
          fields: {
            type: "object",
            additionalProperties: {
              type: "string",
            },
            description:
              "译文，键与请求中非空的字段一一对应。超出可保存长度的部分会截断并以「…」结尾：\ntitle / name 为 128 字符，description 为 1024 字符，content 不限。\n",
          },
        },
      },
      FeedbackIssueTemplateSource: {
        type: "string",
        enum: ["inherit", "custom", "repo"],
        description:
          "反馈转发 Issue 的模板来源。\n- `inherit`：跟随实例级模板（实例未自定义时即内置模板）\n- `custom`：使用本项目 `feedback_issue_*_template` 字段\n- `repo`：读目标仓库里的模板文件，内容带缓存定期重取\n",
      },
      FeedbackIssueRepoTemplatePreview: {
        type: "object",
        required: [
          "path",
          "ref",
          "fetched_at",
          "title_template",
          "body_template",
          "labels",
          "error",
        ],
        properties: {
          path: {
            type: "string",
          },
          ref: {
            type: ["string", "null"],
          },
          fetched_at: {
            type: ["integer", "null"],
          },
          title_template: {
            type: ["string", "null"],
          },
          body_template: {
            type: ["string", "null"],
          },
          labels: {
            type: "array",
            description: "模板文件 front matter 里声明的标签，优先于项目上单独配置的标签",
            items: {
              type: "string",
            },
          },
          error: {
            type: ["string", "null"],
            description: "拉取失败的原因，成功时为 null",
          },
        },
        example: {
          path: ".github/verhub-feedback-issue.md",
          ref: "main",
          fetched_at: 1760000000,
          title_template: "[用户反馈] {{content_head}}",
          body_template: "## 反馈内容\n\n{{content}}\n",
          labels: ["feedback"],
          error: null,
        },
      },
      PublicFeedbackOptions: {
        type: "object",
        required: ["project_key", "github_forward_available", "contact_required_for_forward"],
        properties: {
          project_key: {
            type: "string",
          },
          github_forward_available: {
            type: "boolean",
            description: "本项目当前是否接受把反馈转发成 GitHub Issue",
          },
          contact_required_for_forward: {
            type: "boolean",
            description: "选择转发时联系方式是否必填；转发不可用时恒为 false",
          },
        },
        example: {
          project_key: "verhub",
          github_forward_available: true,
          contact_required_for_forward: true,
        },
      },
      GithubCommandDefinition: {
        type: "object",
        required: ["name", "workflow", "ref"],
        properties: {
          name: {
            type: "string",
            pattern: "^[a-z0-9][a-z0-9-]{0,31}$",
            description: "命令名，不含 /verhub- 前缀",
          },
          workflow: {
            type: "string",
            maxLength: 128,
            description: "workflow 文件名（如 release.yml）或数字 ID",
          },
          ref: {
            type: "string",
            maxLength: 128,
            description: "workflow_dispatch 的目标分支/标签",
          },
          input: {
            type: "string",
            description: "参数写入 workflow inputs 的键名，缺省 args",
          },
        },
        example: {
          name: "release",
          workflow: "release.yml",
          ref: "main",
          input: "version",
        },
      },
      ProjectGithubIntegrationView: {
        type: "object",
        required: [
          "project_key",
          "repo_full_name",
          "feedback_issue_enabled",
          "feedback_issue_active",
          "feedback_issue_template_source",
          "feedback_issue_template_repo_path",
          "feedback_issue_template_repo_ref",
          "feedback_issue_title_template",
          "feedback_issue_body_template",
          "feedback_issue_labels",
          "comment_commands_enabled",
          "comment_commands_active",
          "command_allowed_associations",
          "command_allowed_users",
          "commands",
          "updated_at",
        ],
        properties: {
          project_key: {
            type: "string",
          },
          repo_full_name: {
            type: ["string", "null"],
          },
          feedback_issue_enabled: {
            type: "boolean",
            description: "只表示「允许转发」；是否转发由提交者逐条选择",
          },
          feedback_issue_active: {
            type: "boolean",
            description: "综合实例配置后的实际生效状态",
          },
          feedback_issue_template_source: {
            $ref: "#/components/schemas/FeedbackIssueTemplateSource",
          },
          feedback_issue_template_repo_path: {
            type: ["string", "null"],
            description: "source=repo 时模板文件在目标仓库中的路径",
          },
          feedback_issue_template_repo_ref: {
            type: ["string", "null"],
            description: "读取模板文件使用的分支/标签，留空取仓库默认分支",
          },
          feedback_issue_title_template: {
            type: ["string", "null"],
          },
          feedback_issue_body_template: {
            type: ["string", "null"],
          },
          feedback_issue_labels: {
            type: "array",
            items: {
              type: "string",
            },
          },
          comment_commands_enabled: {
            type: "boolean",
          },
          comment_commands_active: {
            type: "boolean",
          },
          command_allowed_associations: {
            type: "array",
            items: {
              type: "string",
            },
          },
          command_allowed_users: {
            type: "array",
            items: {
              type: "string",
            },
          },
          commands: {
            type: "array",
            items: {
              $ref: "#/components/schemas/GithubCommandDefinition",
            },
          },
          updated_at: {
            type: ["integer", "null"],
          },
        },
        example: {
          project_key: "verhub",
          repo_full_name: "acme/app",
          feedback_issue_enabled: true,
          feedback_issue_active: true,
          feedback_issue_template_source: "inherit",
          feedback_issue_template_repo_path: null,
          feedback_issue_template_repo_ref: null,
          feedback_issue_title_template: null,
          feedback_issue_body_template: null,
          feedback_issue_labels: ["feedback"],
          comment_commands_enabled: true,
          comment_commands_active: true,
          command_allowed_associations: ["OWNER", "MEMBER", "COLLABORATOR"],
          command_allowed_users: [],
          commands: [
            {
              name: "release",
              workflow: "release.yml",
              ref: "main",
              input: "version",
            },
          ],
          updated_at: 1760000000,
        },
      },
      UpdateProjectGithubIntegrationDto: {
        type: "object",
        description:
          "部分更新：只修改出现的字段。`repo_full_name` 传空字符串表示清除并连带关闭依赖开关。",
        properties: {
          repo_full_name: {
            type: "string",
            maxLength: 140,
            pattern: "^$|^[A-Za-z0-9_.-]+/[A-Za-z0-9_.-]+$",
          },
          feedback_issue_enabled: {
            type: "boolean",
          },
          feedback_issue_template_source: {
            $ref: "#/components/schemas/FeedbackIssueTemplateSource",
          },
          feedback_issue_template_repo_path: {
            type: "string",
            maxLength: 256,
            pattern: "^$|^(?!/)(?!.*\\.\\.)[\\w./-]+$",
            description: "source=repo 时必填，仓库内的相对路径",
          },
          feedback_issue_template_repo_ref: {
            type: "string",
            maxLength: 128,
          },
          feedback_issue_title_template: {
            type: "string",
            maxLength: 256,
          },
          feedback_issue_body_template: {
            type: "string",
            maxLength: 8192,
          },
          feedback_issue_labels: {
            type: "array",
            maxItems: 8,
            items: {
              type: "string",
              maxLength: 64,
            },
          },
          comment_commands_enabled: {
            type: "boolean",
          },
          command_allowed_associations: {
            type: "array",
            items: {
              type: "string",
              enum: [
                "OWNER",
                "MEMBER",
                "COLLABORATOR",
                "CONTRIBUTOR",
                "FIRST_TIME_CONTRIBUTOR",
                "FIRST_TIMER",
                "MANNEQUIN",
                "NONE",
              ],
            },
          },
          command_allowed_users: {
            type: "array",
            maxItems: 32,
            items: {
              type: "string",
              maxLength: 64,
            },
          },
          commands: {
            type: "array",
            maxItems: 16,
            items: {
              $ref: "#/components/schemas/GithubCommandDefinition",
            },
          },
        },
        example: {
          repo_full_name: "acme/app",
          feedback_issue_enabled: true,
          feedback_issue_labels: ["feedback"],
        },
      },
      GithubAppWebhookResult: {
        type: "object",
        required: ["status"],
        properties: {
          status: {
            type: "string",
            enum: ["dispatched", "ignored", "pong"],
            description:
              "dispatched 表示已触发 workflow，ignored 表示按规则跳过，pong 为 ping 应答",
          },
          reason: {
            type: "string",
            enum: [
              "unsupported_event",
              "unsupported_action",
              "feature_disabled",
              "missing_repository",
              "no_command",
              "repo_not_configured",
              "author_not_allowed",
              "unknown_command",
            ],
            description: "仅在 status 为 ignored 时返回",
          },
          event: {
            type: "string",
          },
          command: {
            type: "string",
          },
          project_key: {
            type: "string",
          },
          workflow: {
            type: "string",
          },
        },
        example: {
          status: "dispatched",
          event: "issue_comment",
          command: "release",
          project_key: "verhub",
          workflow: "release.yml",
        },
      },
      PublicEndpoint: {
        type: "string",
        description: "被统计的公开接口标识",
        enum: [
          "PROJECT_DETAIL",
          "VERSION_LIST",
          "VERSION_LATEST",
          "VERSION_LATEST_PREVIEW",
          "VERSION_BY_VERSION",
          "VERSION_CHECK_UPDATE",
          "ANNOUNCEMENT_LIST",
          "ANNOUNCEMENT_LATEST",
          "FEEDBACK_SUBMIT",
          "LOG_UPLOAD",
          "EVENT_INGEST",
          "SURVEY_LIST",
          "SURVEY_SUBMIT",
        ],
      },
      StatPlatform: {
        type: "string",
        description:
          "统计维度上的来源平台，取值同 `Platform` 但为大写形式。\n优先取 SDK 显式声明（`x-verhub-platform` 请求头、query 或 body 的\nplatform 字段），否则由 User-Agent 推断，无法识别时为 OTHERS。\n`WEB` 只在客户端显式声明时出现：浏览器 User-Agent 本身带真实系统，\n推断结果永远是具体系统而非 WEB。\n",
        enum: ["WINDOWS", "LINUX", "MACOS", "IOS", "ANDROID", "WEB", "OTHERS"],
      },
      RequestStatsOverview: {
        type: "object",
        required: [
          "start_time",
          "end_time",
          "total",
          "by_endpoint",
          "by_platform",
          "by_region",
          "by_province",
        ],
        properties: {
          start_time: {
            type: "integer",
            format: "int64",
          },
          end_time: {
            type: "integer",
            format: "int64",
          },
          total: {
            type: "integer",
            description: "时间范围内的请求总数",
          },
          by_endpoint: {
            type: "array",
            description: "按接口汇总，按请求数降序",
            items: {
              type: "object",
              required: ["endpoint", "count"],
              properties: {
                endpoint: {
                  $ref: "#/components/schemas/PublicEndpoint",
                },
                count: {
                  type: "integer",
                },
              },
            },
          },
          by_platform: {
            type: "array",
            description: "按平台汇总，按请求数降序",
            items: {
              type: "object",
              required: ["platform", "count"],
              properties: {
                platform: {
                  $ref: "#/components/schemas/StatPlatform",
                },
                count: {
                  type: "integer",
                },
              },
            },
          },
          by_region: {
            type: "array",
            description:
              "按地区汇总，按请求数降序。取值为调用方 IP 解析出的 ISO-3166 alpha-2\n国家代码，另有两个哨兵值：`UNKNOWN`（无 IP，或所有解析服务均失败）、\n`LOCAL`（私有网段/回环地址，不会送去外部解析）。\n",
            items: {
              type: "object",
              required: ["region", "count"],
              properties: {
                region: {
                  type: "string",
                },
                count: {
                  type: "integer",
                },
              },
            },
          },
          by_province: {
            type: "array",
            description:
              "国内省份分布，按请求数降序。取值为省级行政区划码（GB/T 2260，如\n`210000`）+ 标准中文省名。仅有中国大陆流量时非空；按行政区划码聚合以\n规避不同解析服务省市命名不一致导致的分桶碎片。境外流量只体现在\n`by_region` 的国家分布中。\n",
            items: {
              type: "object",
              required: ["code", "name", "count"],
              properties: {
                code: {
                  type: "string",
                  description: "省级行政区划码（GB/T 2260）",
                },
                name: {
                  type: "string",
                  description: "标准中文省名",
                },
                count: {
                  type: "integer",
                },
              },
            },
          },
        },
        example: {
          start_time: 1760000000,
          end_time: 1762000000,
          total: 12840,
          by_endpoint: [
            {
              endpoint: "VERSION_CHECK_UPDATE",
              count: 8210,
            },
            {
              endpoint: "VERSION_LATEST",
              count: 3120,
            },
          ],
          by_platform: [
            {
              platform: "WINDOWS",
              count: 9020,
            },
            {
              platform: "MAC",
              count: 2400,
            },
          ],
          by_region: [
            {
              region: "CN",
              count: 9600,
            },
            {
              region: "US",
              count: 2100,
            },
            {
              region: "UNKNOWN",
              count: 1140,
            },
          ],
          by_province: [
            {
              code: "440000",
              name: "广东省",
              count: 4200,
            },
            {
              code: "310000",
              name: "上海市",
              count: 2600,
            },
            {
              code: "210000",
              name: "辽宁省",
              count: 1800,
            },
          ],
        },
      },
      RequestStatsTimeseries: {
        type: "object",
        required: [
          "start_time",
          "end_time",
          "granularity",
          "tz_offset_minutes",
          "endpoint",
          "group_by",
          "data",
          "series",
        ],
        properties: {
          start_time: {
            type: "integer",
            format: "int64",
          },
          end_time: {
            type: "integer",
            format: "int64",
          },
          granularity: {
            type: "string",
            enum: ["hour", "day"],
          },
          tz_offset_minutes: {
            type: "integer",
            description: "回显本次折叠所用的时区偏移",
          },
          endpoint: {
            oneOf: [
              {
                $ref: "#/components/schemas/PublicEndpoint",
              },
              {
                type: "null",
              },
            ],
            description: "若查询时指定了接口则回显，否则为 null",
          },
          group_by: {
            oneOf: [
              {
                type: "string",
                enum: ["endpoint", "platform"],
              },
              {
                type: "null",
              },
            ],
            description: "若查询时指定了拆分维度则回显，否则为 null",
          },
          series: {
            oneOf: [
              {
                type: "array",
                items: {
                  type: "object",
                  required: ["key", "data"],
                  properties: {
                    key: {
                      type: "string",
                      description: "该序列的维度取值（端点名或平台名），按区间内总量降序",
                    },
                    data: {
                      $ref: "#/components/schemas/TimeseriesPoints",
                    },
                  },
                },
              },
              {
                type: "null",
              },
            ],
            description:
              "仅在指定 group_by 时非空。各序列的时间桶与 `data` 逐一对齐（含 0 值桶），\n可直接用作堆叠图。序列之和小于总量的差额应归入「其他」。\n",
          },
          data: {
            type: "array",
            items: {
              type: "object",
              required: ["bucket", "count"],
              properties: {
                bucket: {
                  type: "integer",
                  format: "int64",
                  description:
                    "时间桶起点（Unix 秒）。granularity=hour 时对齐到 UTC 整点；\ngranularity=day 时为 tz_offset_minutes 所指时区当天零点对应的时刻，\n直接用本地时间格式化即可得到正确日期。\n",
                },
                count: {
                  type: "integer",
                },
              },
            },
          },
        },
        example: {
          start_time: 1760000000,
          end_time: 1760086400,
          granularity: "hour",
          tz_offset_minutes: 480,
          endpoint: "VERSION_CHECK_UPDATE",
          data: [
            {
              bucket: 1760000000,
              count: 320,
            },
            {
              bucket: 1760003600,
              count: 287,
            },
          ],
        },
      },
      TimeseriesPoints: {
        type: "array",
        description: "按时间桶升序，范围内无数据的桶以 0 返回，便于直接绘制曲线。",
        items: {
          type: "object",
          required: ["bucket", "count"],
          properties: {
            bucket: {
              type: "integer",
              format: "int64",
              description: "时间桶起点（Unix 秒），口径同 RequestStatsTimeseries.data",
            },
            count: {
              type: "integer",
            },
          },
        },
      },
      VersionAdoptionStats: {
        type: "object",
        required: ["start_time", "end_time", "granularity", "tz_offset_minutes", "series"],
        properties: {
          start_time: {
            type: "integer",
            format: "int64",
          },
          end_time: {
            type: "integer",
            format: "int64",
          },
          granularity: {
            type: "string",
            enum: ["hour", "day"],
          },
          tz_offset_minutes: {
            type: "integer",
          },
          series: {
            type: "array",
            description: "按区间内总上报量降序，最多 limit 条",
            items: {
              type: "object",
              required: ["version", "data"],
              properties: {
                version: {
                  type: "string",
                  description: "客户端自报的版本号原文",
                },
                data: {
                  $ref: "#/components/schemas/TimeseriesPoints",
                },
              },
            },
          },
        },
        example: {
          start_time: 1760000000,
          end_time: 1762000000,
          granularity: "day",
          tz_offset_minutes: 480,
          series: [
            {
              version: "2.3.0",
              data: [
                {
                  bucket: 1760000000,
                  count: 120,
                },
                {
                  bucket: 1760086400,
                  count: 340,
                },
              ],
            },
            {
              version: "2.2.1",
              data: [
                {
                  bucket: 1760000000,
                  count: 480,
                },
                {
                  bucket: 1760086400,
                  count: 260,
                },
              ],
            },
          ],
        },
      },
      LogLevelStats: {
        type: "object",
        required: ["start_time", "end_time", "total", "by_level"],
        properties: {
          start_time: {
            type: "integer",
            format: "int64",
          },
          end_time: {
            type: "integer",
            format: "int64",
          },
          total: {
            type: "integer",
          },
          by_level: {
            type: "array",
            description: "恒定四项，按等级升序；该等级没有日志时 count 为 0",
            items: {
              type: "object",
              required: ["level", "count"],
              properties: {
                level: {
                  type: "integer",
                  enum: [0, 1, 2, 3],
                  description: "0=DEBUG，1=INFO，2=WARN，3=ERROR，与日志上报接口取值一致",
                },
                count: {
                  type: "integer",
                },
              },
            },
          },
        },
        example: {
          start_time: 1760000000,
          end_time: 1762000000,
          total: 1840,
          by_level: [
            {
              level: 0,
              count: 120,
            },
            {
              level: 1,
              count: 1500,
            },
            {
              level: 2,
              count: 180,
            },
            {
              level: 3,
              count: 40,
            },
          ],
        },
      },
      FeedbackRatingStats: {
        type: "object",
        required: ["start_time", "end_time", "total", "unrated", "average_rating", "by_rating"],
        properties: {
          start_time: {
            type: "integer",
            format: "int64",
          },
          end_time: {
            type: "integer",
            format: "int64",
          },
          total: {
            type: "integer",
            description: "范围内反馈总条数，含未打分的",
          },
          unrated: {
            type: "integer",
            description: "未打分的条数，不并入任何档位",
          },
          average_rating: {
            type: ["number", "null"],
            description: "仅按已打分的条数计算；无人打分时为 null",
          },
          by_rating: {
            type: "array",
            description: "恒定五项（1..5 星），缺档也返回 0",
            items: {
              type: "object",
              required: ["rating", "count"],
              properties: {
                rating: {
                  type: "integer",
                  minimum: 1,
                  maximum: 5,
                },
                count: {
                  type: "integer",
                },
              },
            },
          },
        },
        example: {
          start_time: 1760000000,
          end_time: 1762000000,
          total: 96,
          unrated: 12,
          average_rating: 4.3,
          by_rating: [
            {
              rating: 1,
              count: 3,
            },
            {
              rating: 2,
              count: 5,
            },
            {
              rating: 3,
              count: 9,
            },
            {
              rating: 4,
              count: 22,
            },
            {
              rating: 5,
              count: 45,
            },
          ],
        },
      },
      ClientVersionStats: {
        type: "object",
        required: ["start_time", "end_time", "total", "data"],
        properties: {
          start_time: {
            type: "integer",
            format: "int64",
          },
          end_time: {
            type: "integer",
            format: "int64",
          },
          total: {
            type: "integer",
            description: "范围内全部版本的上报总数（不受 limit 截断影响），用于计算占比",
          },
          data: {
            type: "array",
            description: "按上报数降序，最多返回 limit 条",
            items: {
              type: "object",
              required: ["version", "count"],
              properties: {
                version: {
                  type: "string",
                  description: "客户端自报的版本号原文",
                },
                count: {
                  type: "integer",
                },
              },
            },
          },
        },
        example: {
          start_time: 1760000000,
          end_time: 1762000000,
          total: 8210,
          data: [
            {
              version: "2.3.0",
              count: 5120,
            },
            {
              version: "2.2.1",
              count: 2380,
            },
          ],
        },
      },
      PlatformVersionStats: {
        type: "object",
        required: ["start_time", "end_time", "total", "data"],
        properties: {
          start_time: {
            type: "integer",
            format: "int64",
          },
          end_time: {
            type: "integer",
            format: "int64",
          },
          total: {
            type: "integer",
            description: "范围内全部系统版本桶的请求总数（不受 limit 截断影响），用于计算占比",
          },
          data: {
            type: "array",
            description: "按请求数降序，最多返回 limit 条",
            items: {
              type: "object",
              required: ["platform", "platform_version", "count"],
              properties: {
                platform: {
                  $ref: "#/components/schemas/StatPlatform",
                },
                platform_version: {
                  type: "string",
                  description: "系统版本明细，已归一为小写；空串表示该平台下未上报明细的那部分流量",
                },
                count: {
                  type: "integer",
                },
              },
            },
          },
        },
        example: {
          start_time: 1760000000,
          end_time: 1762000000,
          total: 9600,
          data: [
            {
              platform: "WINDOWS",
              platform_version: "11",
              count: 5120,
            },
            {
              platform: "WINDOWS",
              platform_version: "10",
              count: 2380,
            },
            {
              platform: "LINUX",
              platform_version: "ubuntu 24.04",
              count: 1400,
            },
            {
              platform: "MACOS",
              platform_version: "",
              count: 700,
            },
          ],
        },
      },
      RequestStatsHeatmap: {
        type: "object",
        required: ["start_time", "end_time", "tz_offset_minutes", "data"],
        properties: {
          start_time: {
            type: "integer",
            format: "int64",
          },
          end_time: {
            type: "integer",
            format: "int64",
          },
          tz_offset_minutes: {
            type: "integer",
            description: "回显无法定位来源时的兜底时区偏移",
          },
          data: {
            type: "array",
            description: "固定 168 个格子（7 天 × 24 小时），无流量的格子以 0 返回",
            items: {
              type: "object",
              required: ["weekday", "hour", "count"],
              properties: {
                weekday: {
                  type: "integer",
                  minimum: 0,
                  maximum: 6,
                  description:
                    "0=周日 … 6=周六，按来源当地时区（无法定位则按 tz_offset_minutes 兜底）",
                },
                hour: {
                  type: "integer",
                  minimum: 0,
                  maximum: 23,
                  description: "小时，按来源当地时区（无法定位则按 tz_offset_minutes 兜底）",
                },
                count: {
                  type: "integer",
                },
              },
            },
          },
        },
        example: {
          start_time: 1760000000,
          end_time: 1762000000,
          tz_offset_minutes: 480,
          data: [
            {
              weekday: 1,
              hour: 9,
              count: 412,
            },
            {
              weekday: 1,
              hour: 10,
              count: 508,
            },
          ],
        },
      },
      ProjectListResponse: {
        type: "object",
        required: ["total", "data"],
        properties: {
          total: {
            type: "integer",
            example: 1,
          },
          data: {
            type: "array",
            items: {
              $ref: "#/components/schemas/ProjectItem",
            },
          },
        },
      },
      Platform: {
        type: "string",
        description:
          "平台取值，发布目标（版本 / 公告）与来源统计共用一套。提交时大小写不敏感，\n返回时统一为小写。具体系统版本不进本字段，走 `platform_version`。\n`others` 是兜底：识别不出、未声明，或不属于上述分类的平台。\n",
        enum: ["windows", "linux", "macos", "ios", "android", "web", "others"],
      },
      VersionDownloadLink: {
        type: "object",
        required: ["url"],
        properties: {
          url: {
            type: "string",
            maxLength: 2048,
            format: "uri",
          },
          name: {
            type: "string",
            maxLength: 128,
          },
          platform: {
            type: "string",
            maxLength: 64,
          },
          kind: {
            type: "string",
            enum: ["file", "page"],
            description:
              "file 表示地址就是安装包本身；page 表示地址是下载页或第三方分发渠道（应用商店、 网盘、官网下载页），客户端只能交给浏览器打开，不能带校验信息。不写表示发布方没有声明。",
          },
          sha256: {
            type: "string",
            pattern: "^[0-9a-fA-F]{64}$",
            description:
              "文件的 SHA-256。指向本项目文件库的链接由服务端自动填写，GitHub Release 附件 在 GitHub 给出摘要时自动带上；其余链接由发布方选填。",
          },
          size: {
            type: "integer",
            minimum: 0,
            description: "文件字节数，来源同 sha256。",
          },
          signature: {
            type: "string",
            maxLength: 4096,
            description:
              "发布方用离线私钥对文件做的签名，服务端只存储并原样下发，由客户端内置的公钥校验 （例如 Tauri updater 的 .sig 文件内容）。",
          },
        },
        example: {
          url: "https://example.com/download/verhub-1.0.0.zip",
          name: "Windows 包",
          platform: "windows",
          kind: "file",
          sha256: "9f86d081884c7d659a2feaa0c55ad015a3bf4f1b2b0b822cd15d6c15b0f00a08",
          size: 48211968,
        },
      },
      CreateVersionDto: {
        type: "object",
        required: ["version", "comparable_version"],
        properties: {
          version: {
            type: "string",
            maxLength: 64,
          },
          comparable_version: {
            type: "string",
            maxLength: 64,
            description: "可比较版本号，格式如 1.2.3、1.2.3-alpha 或 1.2.3-rc.2",
          },
          title: {
            type: "string",
            maxLength: 128,
          },
          content: {
            type: "string",
          },
          download_url: {
            type: ["string", "null"],
            maxLength: 2048,
          },
          download_links: {
            type: "array",
            items: {
              $ref: "#/components/schemas/VersionDownloadLink",
            },
          },
          is_latest: {
            type: "boolean",
          },
          is_preview: {
            type: "boolean",
          },
          is_milestone: {
            type: "boolean",
          },
          is_deprecated: {
            type: "boolean",
          },
          published_at: {
            type: "integer",
            format: "int64",
          },
          platform: {
            $ref: "#/components/schemas/Platform",
          },
          platforms: {
            type: "array",
            items: {
              $ref: "#/components/schemas/Platform",
            },
          },
          custom_data: {
            type: "object",
            additionalProperties: true,
          },
          translations: {
            type: "array",
            maxItems: 32,
            items: {
              $ref: "#/components/schemas/VersionTranslationDto",
            },
            description:
              "版本标题与更新说明的译文。传了即整体替换全部译文，空数组即清空； 语言必须先在项目里注册，否则整个请求 400。",
          },
        },
        example: {
          version: "1.2.0",
          comparable_version: "1.2.0",
          title: "稳定版",
          content: "修复若干问题并优化更新检查。",
          download_links: [
            {
              url: "https://example.com/download/verhub-1.2.0.zip",
              name: "Windows 包",
              platform: "windows",
            },
          ],
          is_latest: true,
          is_preview: false,
          is_milestone: false,
          is_deprecated: false,
          published_at: 1760000000,
          platforms: ["windows", "mac"],
        },
      },
      CreateProjectVersionDto: {
        allOf: [
          {
            $ref: "#/components/schemas/CreateVersionDto",
          },
          {
            type: "object",
            required: ["project_key"],
            properties: {
              project_key: {
                type: "string",
                maxLength: 64,
              },
            },
          },
        ],
      },
      UpdateVersionDto: {
        type: "object",
        properties: {
          version: {
            type: "string",
            maxLength: 64,
          },
          comparable_version: {
            type: "string",
            maxLength: 64,
          },
          title: {
            type: "string",
            maxLength: 128,
          },
          content: {
            type: "string",
          },
          download_url: {
            type: ["string", "null"],
            maxLength: 2048,
            description: "传 null 清空下载地址；省略该字段则保持原值",
          },
          download_links: {
            type: "array",
            items: {
              $ref: "#/components/schemas/VersionDownloadLink",
            },
          },
          is_latest: {
            type: "boolean",
          },
          is_preview: {
            type: "boolean",
          },
          is_milestone: {
            type: "boolean",
          },
          is_deprecated: {
            type: "boolean",
          },
          published_at: {
            type: "integer",
            format: "int64",
          },
          platform: {
            $ref: "#/components/schemas/Platform",
          },
          platforms: {
            type: "array",
            items: {
              $ref: "#/components/schemas/Platform",
            },
          },
          custom_data: {
            type: "object",
            additionalProperties: true,
          },
          translations: {
            type: "array",
            maxItems: 32,
            items: {
              $ref: "#/components/schemas/VersionTranslationDto",
            },
            description:
              "传了就整体替换该版本的全部译文，空数组即清空；不传则保持原样。 语言必须先在项目里注册，否则整个请求 400。",
          },
        },
        example: {
          title: "稳定版-修订",
          content: "补充发布说明。",
          is_latest: true,
          is_deprecated: false,
        },
      },
      UpsertVersionDto: {
        allOf: [
          {
            $ref: "#/components/schemas/UpdateVersionDto",
          },
        ],
        description:
          "全部字段可选。目标版本号取自路径，`version` 可以省略；若提交则必须与路径一致。 更新已有版本时，省略的字段保持原值，显式提交 null 的字段被置空。 新建时 `comparable_version` 省略则由版本号推导（去掉前导 v）。\n",
      },
      VersionTranslationDto: {
        type: "object",
        required: ["locale"],
        description:
          "某个语言下的覆盖设置：title 留空即用版本自身的标题、content 留空即用版本自身的 更新说明。两者至少要有一项，全空的译文会被拒。读取时（VersionItem.translations） 两个字段一定存在，未设置的为 null。\n与公告译文的区别是没有 is_hidden：版本是分发对象，「对某个语言藏掉某个版本」 会让那批用户收不到更新提示却仍能下到包。要停发用 is_deprecated，它对所有人生效。",
        properties: {
          locale: {
            type: "string",
            maxLength: 35,
            pattern: "^[^\\x00-\\x1f\\x7f/\\\\]+$",
            description:
              "语言标签，必须是该项目已注册的语言（主标签或同义标签均可，见 /admin/projects/{projectKey}/locales），未注册则整个请求 400。 匹配大小写不敏感，存储时归一到注册的主标签。",
          },
          title: {
            type: ["string", "null"],
            maxLength: 128,
            description: "留空即该语言沿用版本自身的标题。",
          },
          content: {
            type: ["string", "null"],
            description: "留空即该语言沿用版本自身的更新说明。",
          },
        },
        example: {
          locale: "en-US",
          title: "Bug fixes and performance improvements",
          content: "- Fixed a crash on startup\n- Reduced memory usage",
        },
      },
      VersionItem: {
        type: "object",
        required: [
          "id",
          "version",
          "comparable_version",
          "title",
          "content",
          "locale",
          "download_url",
          "download_links",
          "forced",
          "is_latest",
          "is_preview",
          "is_milestone",
          "is_deprecated",
          "platform",
          "platforms",
          "custom_data",
          "published_at",
          "created_at",
        ],
        properties: {
          id: {
            type: "string",
          },
          version: {
            type: "string",
          },
          comparable_version: {
            type: "string",
          },
          title: {
            type: ["string", "null"],
          },
          content: {
            type: ["string", "null"],
          },
          locale: {
            type: ["string", "null"],
            description:
              "本次返回的 title / content 实际是哪个语言的译文；null 表示返回的是默认内容 （没提语言偏好、语言未注册，或该版本没有这个语言的译文）。",
          },
          locale_message: {
            type: "string",
            description:
              "提交了语言偏好却没命中项目注册的语言时的提示，此时内容已回落默认值； 命中或没提交语言偏好时不返回此字段。",
          },
          translations: {
            type: "array",
            items: {
              $ref: "#/components/schemas/VersionTranslationDto",
            },
            description:
              "该版本的全部译文，仅管理接口返回。公开接口不带这个字段， 以免把客户端没请求的语言一并推下去。",
          },
          download_url: {
            type: ["string", "null"],
          },
          download_links: {
            type: "array",
            items: {
              $ref: "#/components/schemas/VersionDownloadLink",
            },
          },
          forced: {
            type: "boolean",
          },
          is_latest: {
            type: "boolean",
          },
          is_preview: {
            type: "boolean",
          },
          is_milestone: {
            type: "boolean",
          },
          is_deprecated: {
            type: "boolean",
          },
          platform: {
            oneOf: [
              {
                $ref: "#/components/schemas/Platform",
              },
              {
                type: "null",
              },
            ],
          },
          platforms: {
            type: "array",
            items: {
              $ref: "#/components/schemas/Platform",
            },
          },
          custom_data: {
            oneOf: [
              {
                type: "object",
                additionalProperties: true,
              },
              {
                type: "null",
              },
            ],
          },
          created_at: {
            type: "integer",
            format: "int64",
          },
          published_at: {
            type: "integer",
            format: "int64",
          },
        },
        example: {
          id: "ver-001",
          version: "1.0.0",
          comparable_version: "1.0.0",
          title: "首发版本",
          content: "首个正式版本，支持版本发布与公告推送。",
          download_url: "https://example.com/download/verhub-1.0.0.zip",
          download_links: [
            {
              url: "https://example.com/download/verhub-1.0.0.zip",
              name: "Windows 包",
              platform: "windows",
            },
          ],
          forced: false,
          is_latest: true,
          is_preview: false,
          is_milestone: true,
          is_deprecated: false,
          platform: "windows",
          platforms: ["windows", "mac"],
          custom_data: {
            channel: "stable",
          },
          created_at: 1760000000,
          published_at: 1760000000,
        },
      },
      GithubReleaseVersionPreview: {
        type: "object",
        required: [
          "version",
          "comparable_version",
          "forced",
          "is_latest",
          "is_preview",
          "is_deprecated",
          "published_at",
          "platforms",
          "custom_data",
        ],
        properties: {
          version: {
            type: "string",
          },
          comparable_version: {
            type: "string",
          },
          title: {
            type: "string",
          },
          content: {
            type: "string",
          },
          download_url: {
            type: "string",
          },
          download_links: {
            type: "array",
            items: {
              $ref: "#/components/schemas/VersionDownloadLink",
            },
          },
          forced: {
            type: "boolean",
          },
          is_latest: {
            type: "boolean",
          },
          is_preview: {
            type: "boolean",
          },
          is_milestone: {
            type: "boolean",
          },
          is_deprecated: {
            type: "boolean",
          },
          platform: {
            oneOf: [
              {
                $ref: "#/components/schemas/Platform",
              },
              {
                type: "null",
              },
            ],
          },
          platforms: {
            type: "array",
            items: {
              $ref: "#/components/schemas/Platform",
            },
          },
          published_at: {
            type: "integer",
            format: "int64",
          },
          custom_data: {
            type: "object",
            additionalProperties: true,
          },
        },
      },
      GithubRepoProjectPreview: {
        type: "object",
        required: [
          "project_key",
          "name",
          "repo_url",
          "description",
          "author",
          "author_homepage_url",
          "icon_url",
          "website_url",
          "docs_url",
          "published_at",
        ],
        properties: {
          project_key: {
            type: "string",
          },
          name: {
            type: "string",
          },
          repo_url: {
            type: "string",
            format: "uri",
          },
          description: {
            type: ["string", "null"],
          },
          author: {
            type: ["string", "null"],
          },
          author_homepage_url: {
            type: ["string", "null"],
            format: "uri",
          },
          icon_url: {
            type: ["string", "null"],
            format: "uri",
          },
          website_url: {
            type: ["string", "null"],
            format: "uri",
          },
          docs_url: {
            type: ["string", "null"],
            format: "uri",
          },
          published_at: {
            type: ["integer", "null"],
            format: "int64",
          },
        },
      },
      VersionImportResult: {
        type: "object",
        required: ["imported", "skipped", "scanned"],
        properties: {
          imported: {
            type: "integer",
          },
          skipped: {
            type: "integer",
          },
          scanned: {
            type: "integer",
          },
        },
      },
      VersionListResponse: {
        type: "object",
        required: ["total", "data"],
        properties: {
          total: {
            type: "integer",
            example: 1,
          },
          data: {
            type: "array",
            items: {
              $ref: "#/components/schemas/VersionItem",
            },
          },
        },
      },
      CheckVersionUpdateDto: {
        type: "object",
        description:
          "current_version 与 current_comparable_version 至少提交一个，否则返回 400。 二者的取舍见字段说明；最终服务端必须能拿到一个可比较版本号用于判定。",
        properties: {
          current_version: {
            type: "string",
            maxLength: 64,
            description:
              "当前语义化版本号。仅提交该字段时，服务端会按此版本查库并取其登记的 comparable_version 进行比较；若该版本未登记或未配置 comparable_version，则返回 400。",
          },
          current_comparable_version: {
            type: "string",
            maxLength: 64,
            description:
              "当前可比较版本号，须符合可比较版本规范（如 1.20.326、2.0.0-rc.1）。 提交后直接用于比较，无需依赖服务端已登记该版本；两者同时提交时以此字段为准。",
          },
          include_preview: {
            type: "boolean",
            description: "是否将 preview 版本纳入“是否有更新”的比较候选",
          },
          locale: {
            type: "string",
            description:
              "语言偏好，格式不设限（`en-US` / `en_US` / `en(US)` 等价）。没命中时各版本对象带 `locale_message`。命中该项目注册过的语言时，响应里 latest_version / latest_preview_version / target_version 三个版本对象的 title 与 content 都返回对应译文（逐字段回落），各自的 locale 字段标出实际语言。 没命中或该版本没有译文时返回默认内容，locale 为 null。",
          },
        },
        example: {
          current_version: "v1.20.326",
          current_comparable_version: "1.20.326",
          include_preview: false,
          locale: "en-US",
        },
      },
      CheckVersionUpdateResponse: {
        type: "object",
        required: [
          "should_update",
          "required",
          "reason_codes",
          "current_version",
          "current_comparable_version",
          "latest_version",
          "latest_preview_version",
          "target_version",
          "milestone",
        ],
        properties: {
          should_update: {
            type: "boolean",
          },
          required: {
            type: "boolean",
          },
          reason_codes: {
            type: "array",
            items: {
              type: "string",
            },
          },
          current_version: {
            type: ["string", "null"],
          },
          current_comparable_version: {
            type: "string",
          },
          latest_version: {
            $ref: "#/components/schemas/VersionItem",
          },
          latest_preview_version: {
            oneOf: [
              {
                $ref: "#/components/schemas/VersionItem",
              },
              {
                type: "null",
              },
            ],
          },
          target_version: {
            oneOf: [
              {
                $ref: "#/components/schemas/VersionItem",
              },
              {
                type: "null",
              },
            ],
            description: "建议升级到的目标版本；无可升级目标时为 null",
          },
          milestone: {
            type: "object",
            required: ["current", "latest", "target_is_milestone"],
            properties: {
              current: {
                type: "boolean",
                description: "当前版本是否为里程碑版本",
              },
              latest: {
                type: "boolean",
                description: "最新版本是否为里程碑版本",
              },
              target_is_milestone: {
                type: "boolean",
                description:
                  "目标版本是否因里程碑拦截而被下调（命中时 reason_codes 含 milestone_guard）",
              },
            },
          },
        },
      },
      AnnouncementTranslationDto: {
        type: "object",
        required: ["locale"],
        description:
          "某个语言下的覆盖设置，三个维度彼此独立：title 留空即用默认标题、content 留空即用 默认正文、is_hidden 为真则该语言下整条公告不返回。三者至少要有一项有意义， 全空的译文会被拒。读取时（AnnouncementItem.translations）三个字段一定存在， 未设置的为 null / false。",
        properties: {
          locale: {
            type: "string",
            maxLength: 35,
            pattern: "^[^\\x00-\\x1f\\x7f/\\\\]+$",
            description:
              "语言标签，必须是该项目已注册的语言（主标签或同义标签均可，见 /admin/projects/{projectKey}/locales），未注册则整个请求 400。 匹配大小写不敏感，存储时归一到注册的主标签。",
          },
          title: {
            type: ["string", "null"],
            maxLength: 128,
            description: "留空即该语言沿用公告的默认标题。",
          },
          content: {
            type: ["string", "null"],
            description: "留空即该语言沿用公告的默认正文。",
          },
          is_hidden: {
            type: "boolean",
            description:
              "该语言下不返回这条公告。与公告自身的 is_hidden 是两层：那个对所有人生效， 这个只对这个语言生效。",
          },
        },
        example: {
          locale: "en-US",
          title: "Scheduled maintenance",
          content: "The platform will be down this Saturday 02:00-04:00.",
          is_hidden: false,
        },
      },
      CreateAnnouncementDto: {
        type: "object",
        required: ["title", "content"],
        properties: {
          title: {
            type: "string",
            maxLength: 128,
          },
          content: {
            type: "string",
          },
          is_pinned: {
            type: "boolean",
          },
          is_hidden: {
            type: "boolean",
          },
          platforms: {
            type: "array",
            maxItems: 8,
            items: {
              $ref: "#/components/schemas/Platform",
            },
          },
          author: {
            type: "string",
            maxLength: 64,
          },
          min_comparable_version: {
            type: ["string", "null"],
            maxLength: 64,
            description:
              "可见版本范围下界（含）。留空即该端不限。客户端上报的版本号落在范围内才看得到 这条公告；客户端没上报版本号时，带范围的公告一律不返回。",
          },
          max_comparable_version: {
            type: ["string", "null"],
            maxLength: 64,
            description: "可见版本范围上界（含）。留空即该端不限。",
          },
          translations: {
            type: "array",
            maxItems: 32,
            items: {
              $ref: "#/components/schemas/AnnouncementTranslationDto",
            },
            description:
              "译文集合。传了就整体替换该公告的全部译文，空数组即清空；不传则不动。 默认内容仍是 title / content，译文只是覆盖层。",
          },
          published_at: {
            type: "integer",
            format: "int64",
          },
        },
        example: {
          title: "系统维护通知",
          content: "平台将于本周六 02:00-04:00 停机维护。",
          is_pinned: true,
          is_hidden: false,
          platforms: ["windows", "web"],
          author: "运维团队",
          min_comparable_version: "2.0.0",
          translations: [
            {
              locale: "en-US",
              title: "Scheduled maintenance",
              content: "The platform will be down this Saturday 02:00-04:00.",
            },
          ],
          published_at: 1760000000,
        },
      },
      CreateProjectAnnouncementDto: {
        allOf: [
          {
            $ref: "#/components/schemas/CreateAnnouncementDto",
          },
          {
            type: "object",
            required: ["project_key"],
            properties: {
              project_key: {
                type: "string",
                maxLength: 64,
              },
            },
          },
        ],
      },
      UpdateAnnouncementDto: {
        type: "object",
        properties: {
          title: {
            type: "string",
            maxLength: 128,
          },
          content: {
            type: "string",
          },
          is_pinned: {
            type: "boolean",
          },
          is_hidden: {
            type: "boolean",
          },
          platforms: {
            type: "array",
            maxItems: 8,
            items: {
              $ref: "#/components/schemas/Platform",
            },
          },
          author: {
            type: "string",
            maxLength: 64,
          },
          min_comparable_version: {
            type: ["string", "null"],
            maxLength: 64,
          },
          max_comparable_version: {
            type: ["string", "null"],
            maxLength: 64,
          },
          translations: {
            type: "array",
            maxItems: 32,
            items: {
              $ref: "#/components/schemas/AnnouncementTranslationDto",
            },
            description: "传了即整体替换全部译文，空数组即清空；不传则保持原样。",
          },
          published_at: {
            type: "integer",
            format: "int64",
          },
        },
        example: {
          title: "系统维护通知（延期）",
          content: "维护时间调整为下周六 02:00-04:00。",
          is_pinned: false,
        },
      },
      AnnouncementItem: {
        type: "object",
        required: [
          "id",
          "title",
          "content",
          "is_pinned",
          "is_hidden",
          "platforms",
          "min_comparable_version",
          "max_comparable_version",
          "locale",
          "published_at",
          "created_at",
          "updated_at",
        ],
        properties: {
          id: {
            type: "string",
          },
          title: {
            type: "string",
            description: "命中译文时是译文标题，否则是默认标题。看 locale 可知是哪种。",
          },
          content: {
            type: "string",
            description: "命中译文时是译文正文，否则是默认正文。",
          },
          is_pinned: {
            type: "boolean",
          },
          is_hidden: {
            type: "boolean",
          },
          platforms: {
            type: "array",
            items: {
              $ref: "#/components/schemas/Platform",
            },
          },
          author: {
            type: ["string", "null"],
          },
          min_comparable_version: {
            type: ["string", "null"],
            description: "可见版本范围下界（含），null 表示该端不限。",
          },
          max_comparable_version: {
            type: ["string", "null"],
            description: "可见版本范围上界（含），null 表示该端不限。",
          },
          locale: {
            type: ["string", "null"],
            description:
              "本次返回的 title / content 实际是哪个语言的译文；null 表示返回的是默认内容 （没提语言偏好、语言未注册，或该公告没有这个语言的译文）。",
          },
          locale_message: {
            type: "string",
            description:
              "提交了语言偏好却没命中项目注册的语言时的提示，此时内容已回落默认值； 命中或没提交语言偏好时不返回此字段。",
          },
          translations: {
            type: "array",
            items: {
              $ref: "#/components/schemas/AnnouncementTranslationDto",
            },
            description:
              "该公告的全部译文，仅管理接口返回。公开接口不带这个字段， 以免把客户端没请求的语言一并推下去。",
          },
          published_at: {
            type: "integer",
            format: "int64",
          },
          created_at: {
            type: "integer",
            format: "int64",
          },
          updated_at: {
            type: "integer",
            format: "int64",
          },
        },
        example: {
          id: "ann-001",
          title: "系统维护通知",
          content: "平台将于本周六 02:00-04:00 停机维护。",
          is_pinned: true,
          is_hidden: false,
          platforms: ["windows", "web"],
          author: "运维团队",
          min_comparable_version: "2.0.0",
          max_comparable_version: null,
          locale: null,
          published_at: 1760000000,
          created_at: 1760000000,
          updated_at: 1760000000,
        },
      },
      AnnouncementListResponse: {
        type: "object",
        required: ["total", "data"],
        properties: {
          total: {
            type: "integer",
            example: 1,
          },
          data: {
            type: "array",
            items: {
              $ref: "#/components/schemas/AnnouncementItem",
            },
          },
        },
      },
      CreateFeedbackDto: {
        type: "object",
        required: ["content"],
        properties: {
          user_id: {
            type: "string",
            maxLength: 64,
          },
          rating: {
            type: "integer",
            minimum: 1,
            maximum: 5,
          },
          content: {
            type: "string",
            maxLength: 4096,
          },
          contact: {
            type: "string",
            maxLength: 128,
            description: "联系方式，邮箱 / 手机号 / IM 账号皆可，不做格式校验。",
          },
          forward_to_github: {
            type: "boolean",
            default: false,
            description:
              "由提交者选择是否把这条反馈转发成 GitHub Issue。项目开放转发只是「允许」，\n并不代表每条反馈都转发。传 true 时 `contact` 必填、受单 IP 转发限流约束，\n且只有 Issue 建成功这条反馈才会被记录。\n仅公开提交接口生效，管理端补录忽略该字段。\n",
          },
          is_hidden: {
            type: "boolean",
            default: false,
            description:
              "隐藏后后台列表默认不返回（需 `include_hidden=true`），评分仍计入统计。仅管理端补录生效，公开提交接口忽略该字段。",
          },
          platform: {
            $ref: "#/components/schemas/Platform",
          },
          platform_version: {
            type: "string",
            maxLength: 32,
            description: "具体系统版本，如 `11`、`ubuntu 24.04`、`26`；与 platform 分开提交。",
          },
          custom_data: {
            type: "object",
            additionalProperties: true,
          },
        },
        example: {
          user_id: "user-001",
          rating: 5,
          content: "更新检查很好用。",
          contact: "user@example.com",
          forward_to_github: false,
          platform: "windows",
          platform_version: "11",
          custom_data: {
            app_version: "1.2.0",
          },
        },
      },
      UpdateFeedbackDto: {
        type: "object",
        properties: {
          user_id: {
            type: "string",
            maxLength: 64,
          },
          rating: {
            type: "integer",
            minimum: 1,
            maximum: 5,
          },
          content: {
            type: "string",
            maxLength: 4096,
          },
          contact: {
            type: "string",
            maxLength: 128,
            description: "联系方式，邮箱 / 手机号 / IM 账号皆可，不做格式校验。",
          },
          is_hidden: {
            type: "boolean",
            description: "隐藏后后台列表默认不返回（需 `include_hidden=true`），评分仍计入统计。",
          },
          platform: {
            $ref: "#/components/schemas/Platform",
          },
          platform_version: {
            type: "string",
            maxLength: 32,
            description: "具体系统版本，如 `11`、`ubuntu 24.04`、`26`；与 platform 分开提交。",
          },
          custom_data: {
            type: "object",
            additionalProperties: true,
          },
        },
        example: {
          rating: 4,
          content: "补充说明：偶发网络超时。",
          is_hidden: true,
        },
      },
      FeedbackItem: {
        type: "object",
        required: [
          "id",
          "user_id",
          "rating",
          "content",
          "contact",
          "is_hidden",
          "platform",
          "platform_version",
          "custom_data",
          "forwarded_to_github",
          "github_issue_number",
          "github_issue_url",
          "ip",
          "user_agent",
          "country_code",
          "country_name",
          "region_name",
          "city",
          "created_at",
        ],
        properties: {
          id: {
            type: "string",
          },
          user_id: {
            type: ["string", "null"],
          },
          rating: {
            type: ["integer", "null"],
          },
          content: {
            type: "string",
          },
          contact: {
            type: ["string", "null"],
            description: "提交者留下的联系方式；未填写为 null。",
          },
          is_hidden: {
            type: "boolean",
            description: "隐藏的反馈默认不出现在后台列表里，但记录与评分统计都保留。",
          },
          platform: {
            oneOf: [
              {
                $ref: "#/components/schemas/Platform",
              },
              {
                type: "null",
              },
            ],
            description: "客户端提交时声明的平台；未声明则由 User-Agent 推断。",
          },
          platform_version: {
            type: ["string", "null"],
            description:
              "具体系统版本，如 `11`、`ubuntu 24.04`；客户端未提交且无法从 User-Agent 解析时为 null。",
          },
          custom_data: {
            oneOf: [
              {
                type: "object",
                additionalProperties: true,
              },
              {
                type: "null",
              },
            ],
          },
          forwarded_to_github: {
            type: "boolean",
            description:
              "该反馈是否已转成 GitHub Issue。转发失败的提交不会被记录，\n所以能查到的记录里为 true 的都是真的建成了 Issue。\n",
          },
          github_issue_number: {
            type: ["integer", "null"],
            description: "生成的 Issue 编号；未转发或 GitHub 未返回编号时为 null。",
          },
          github_issue_url: {
            type: ["string", "null"],
            description: "生成的 Issue 链接；未转发时为 null。",
          },
          ip: {
            type: ["string", "null"],
            description: "服务端观测到的调用方地址；提交时采集，历史数据为 null。",
          },
          user_agent: {
            type: ["string", "null"],
          },
          country_code: {
            type: ["string", "null"],
            description: "ISO-3166 alpha-2；私有网段为 LOCAL，无法定位时为 null。",
          },
          country_name: {
            type: ["string", "null"],
          },
          region_name: {
            type: ["string", "null"],
            description: "省/州级区域，取决于解析服务返回的粒度。",
          },
          city: {
            type: ["string", "null"],
          },
          created_at: {
            type: "integer",
            format: "int64",
          },
        },
        example: {
          id: "fb-001",
          user_id: "user-001",
          rating: 5,
          content: "更新检查很好用。",
          contact: "user@example.com",
          is_hidden: false,
          platform: "windows",
          platform_version: "11",
          custom_data: {
            app_version: "1.2.0",
          },
          ip: "203.0.113.9",
          user_agent: "verhub-sdk/1.0",
          country_code: "CN",
          country_name: "中国",
          region_name: "广东省",
          city: "深圳",
          created_at: 1760000000,
        },
      },
      FeedbackListResponse: {
        type: "object",
        required: ["total", "data"],
        properties: {
          total: {
            type: "integer",
            example: 1,
          },
          data: {
            type: "array",
            items: {
              $ref: "#/components/schemas/FeedbackItem",
            },
          },
        },
      },
      UploadLogDto: {
        type: "object",
        required: ["level", "content"],
        properties: {
          level: {
            type: "integer",
            minimum: 0,
            maximum: 3,
          },
          content: {
            type: "string",
            maxLength: 4096,
          },
          device_info: {
            type: "object",
            additionalProperties: true,
            description: "序列化后不超过 16 KiB。",
          },
          custom_data: {
            type: "object",
            additionalProperties: true,
            description: "序列化后不超过 16 KiB。",
          },
        },
        example: {
          level: 2,
          content: "更新检查请求超时，已重试。",
          device_info: {
            os: "Windows 11",
            arch: "x64",
          },
          custom_data: {
            app_version: "1.2.0",
          },
        },
      },
      CreateLogDto: {
        allOf: [
          {
            $ref: "#/components/schemas/UploadLogDto",
          },
          {
            type: "object",
            description:
              "后台手动补录时使用。多出的 platform / platform_version 在客户端上报路径上 由 User-Agent 推断，手动补录没有客户端可推断，只能显式指定。",
            properties: {
              platform: {
                $ref: "#/components/schemas/Platform",
              },
              platform_version: {
                type: "string",
                maxLength: 32,
              },
              is_hidden: {
                type: "boolean",
                default: false,
                description: "补录时即隐藏。客户端上报的日志一律可见。",
              },
            },
          },
        ],
        example: {
          level: 2,
          content: "定时任务执行失败，已人工恢复。",
          platform: "windows",
          platform_version: "11",
        },
      },
      UpdateLogDto: {
        type: "object",
        description: "只开放可见性；日志的内容与来源写入后不可修改。",
        properties: {
          is_hidden: {
            type: "boolean",
            description: "隐藏后不在后台列表默认返回（需 `include_hidden=true`），等级统计仍计入。",
          },
        },
        example: {
          is_hidden: true,
        },
      },
      LogItem: {
        type: "object",
        required: [
          "id",
          "level",
          "content",
          "device_info",
          "custom_data",
          "is_hidden",
          "ip",
          "user_agent",
          "country_code",
          "country_name",
          "region_name",
          "city",
          "platform",
          "platform_version",
          "created_at",
        ],
        properties: {
          id: {
            type: "string",
          },
          level: {
            type: "integer",
            minimum: 0,
            maximum: 3,
          },
          content: {
            type: "string",
          },
          device_info: {
            oneOf: [
              {
                type: "object",
                additionalProperties: true,
              },
              {
                type: "null",
              },
            ],
            description: "客户端自报，内容不可信；服务端观测到的信息见下方独立字段。",
          },
          custom_data: {
            oneOf: [
              {
                type: "object",
                additionalProperties: true,
              },
              {
                type: "null",
              },
            ],
          },
          is_hidden: {
            type: "boolean",
            description: "隐藏后后台列表默认不返回（需 `include_hidden=true`），等级统计仍计入。",
          },
          ip: {
            type: ["string", "null"],
            description: "服务端观测到的调用方地址；上报时采集，历史数据为 null。",
          },
          user_agent: {
            type: ["string", "null"],
          },
          country_code: {
            type: ["string", "null"],
            description: "ISO-3166 alpha-2；私有网段为 LOCAL，无法定位时为 null。",
          },
          country_name: {
            type: ["string", "null"],
          },
          region_name: {
            type: ["string", "null"],
            description: "省/州级区域，取决于解析服务返回的粒度。",
          },
          city: {
            type: ["string", "null"],
          },
          platform: {
            oneOf: [
              {
                $ref: "#/components/schemas/Platform",
              },
              {
                type: "null",
              },
            ],
            description: "由 User-Agent 推断，日志上报接口本身没有平台字段。",
          },
          platform_version: {
            type: ["string", "null"],
            description:
              "具体系统版本，如 `11`、`ubuntu 24.04`；客户端未提交且无法从 User-Agent 解析时为 null。",
          },
          created_at: {
            type: "integer",
            format: "int64",
          },
        },
        example: {
          id: "log-001",
          level: 2,
          content: "更新检查请求超时，已重试。",
          device_info: {
            os: "Windows 11",
            arch: "x64",
          },
          custom_data: {
            app_version: "1.2.0",
          },
          is_hidden: false,
          ip: "203.0.113.9",
          user_agent: "verhub-sdk/1.0",
          country_code: "CN",
          country_name: "中国",
          region_name: "广东省",
          city: "深圳",
          platform: "windows",
          created_at: 1760000000,
        },
      },
      LogListResponse: {
        type: "object",
        required: ["total", "data"],
        properties: {
          total: {
            type: "integer",
            example: 1,
          },
          data: {
            type: "array",
            items: {
              $ref: "#/components/schemas/LogItem",
            },
          },
        },
      },
      EventFilter: {
        type: "object",
        required: ["property", "op"],
        description:
          "属性筛选条件。`op` 是闭集，属性名与比较值一律以参数进入查询，不参与字符串拼接。\n\n比较一律按文本进行：properties 是 JSONB，同一个键在不同上报里可能是数字也可能是 字符串，按文本比较才不会漏掉一半数据。`gt` / `gte` / `lt` / `lte` 会在取出后转数值， 转不动的行自然落选。\n",
        properties: {
          property: {
            type: "string",
            maxLength: 128,
            description: "属性名。只支持 properties 的第一层键。",
            example: "plan",
          },
          op: {
            type: "string",
            enum: [
              "eq",
              "neq",
              "in",
              "not_in",
              "contains",
              "gt",
              "gte",
              "lt",
              "lte",
              "exists",
              "not_exists",
            ],
          },
          value: {
            description:
              "比较值。exists / not_exists 不需要；in / not_in 接受数组或逗号分隔的字符串。",
            oneOf: [
              {
                type: "string",
              },
              {
                type: "number",
              },
              {
                type: "boolean",
              },
              {
                type: "array",
                maxItems: 50,
                items: {
                  oneOf: [
                    {
                      type: "string",
                    },
                    {
                      type: "number",
                    },
                    {
                      type: "boolean",
                    },
                  ],
                },
              },
            ],
          },
        },
        example: {
          property: "plan",
          op: "eq",
          value: "pro",
        },
      },
      EventTimeseriesPoint: {
        type: "object",
        required: ["bucket", "count"],
        properties: {
          bucket: {
            type: "integer",
            description:
              "时间桶起点（Unix 秒）。granularity=hour 时对齐到 UTC 整点； granularity=day 时为 tz_offset_minutes 所指时区当天零点对应的时刻。\n",
          },
          count: {
            type: "number",
          },
        },
        example: {
          bucket: 1760000000,
          count: 42,
        },
      },
      EventSeries: {
        type: "object",
        required: ["key", "data"],
        properties: {
          key: {
            type: "string",
            description: "序列名。按 group_by 取事件名 / 平台 / 地区码，DSL 下取事件别名。",
          },
          data: {
            type: "array",
            items: {
              $ref: "#/components/schemas/EventTimeseriesPoint",
            },
          },
        },
      },
      IngestEventItemDto: {
        type: "object",
        required: ["event_id", "name"],
        properties: {
          event_id: {
            type: "string",
            maxLength: 128,
            description:
              "客户端生成的幂等键（建议 UUIDv4）。离线队列重试补发时服务端靠它去重， 同一个 event_id 在同一项目下只会入库一次。\n",
            example: "3f7a1c9e-2d84-4f60-b1a2-7c5e9d0b4a63",
          },
          name: {
            type: "string",
            maxLength: 64,
            description:
              "事件名。无需预先登记。服务端归一化为小写并去除首尾空白，只接受 字母、数字、下划线、点、连字符与冒号；不合法的条目会被跳过， 不影响同一批次里的其余事件。\n",
            example: "checkout_clicked",
          },
          occurred_at: {
            type: "integer",
            minimum: 0,
            description:
              "客户端声明的发生时间（Unix 秒）。落在可信窗口 （默认往前 7 天、往后 5 分钟）之外时回退到服务端接收时间。\n",
            example: 1760000000,
          },
          properties: {
            type: "object",
            additionalProperties: true,
            description: "接入方自定义的扁平属性。按属性统计只看第一层。",
            example: {
              plan: "pro",
              amount: 199,
            },
          },
        },
      },
      IngestEventsDto: {
        type: "object",
        required: ["distinct_id", "events"],
        properties: {
          distinct_id: {
            type: "string",
            maxLength: 128,
            description: "客户端生成的匿名标识（随机 UUID，非设备指纹）。",
            example: "9f1c2a7e-5b40-4a1d-9d3f-2c8e6b4a1f07",
          },
          session_id: {
            type: "string",
            maxLength: 128,
            description: "会话标识，SDK 默认 30 分钟无事件即换新。",
          },
          events: {
            type: "array",
            minItems: 1,
            maxItems: 50,
            description: "单批上限由 VERHUB_EVENT_BATCH_MAX 控制，默认 50。",
            items: {
              $ref: "#/components/schemas/IngestEventItemDto",
            },
          },
          platform: {
            type: "string",
            description: "也可通过 x-verhub-platform 请求头声明，优先级见平台判定规则。",
          },
          platform_version: {
            type: "string",
          },
          app_version: {
            type: "string",
            maxLength: 64,
            description:
              "应用自身的版本，供「按版本对比」。省略时从 SDK 的 User-Agent 里取应用标识 （如 `verhub-sdk-rust/0.2.9 MyApp/1.2` 得到 1.2），兼容不带本字段的旧版 SDK。新版 SDK 会自动带上应用标识里的版本。\n",
          },
        },
      },
      IngestEventsResponse: {
        type: "object",
        required: ["accepted", "skipped", "suppressed"],
        properties: {
          accepted: {
            type: "integer",
            description: "实际入库的条数。",
          },
          skipped: {
            type: "integer",
            description:
              "未入库的条数，含事件名不合法与幂等键撞上的重复。两者对客户端是同一件事——不必再发了。",
          },
          suppressed: {
            type: "boolean",
            description:
              "true 表示本次采集被关闭：命中了 x-verhub-do-not-track 退出信号， 或者该项目的事件采集总开关处于关闭状态。此时 accepted 恒为 0， 且服务端不入库、不计数、不解析地理位置。\n",
          },
        },
        example: {
          accepted: 3,
          skipped: 0,
          suppressed: false,
        },
      },
      EventSubjectRecord: {
        type: "object",
        required: ["event_name", "event_id", "occurred_at", "received_at"],
        properties: {
          event_name: {
            type: "string",
          },
          event_id: {
            type: "string",
          },
          session_id: {
            oneOf: [
              {
                type: "string",
              },
              {
                type: "null",
              },
            ],
          },
          occurred_at: {
            type: "integer",
          },
          received_at: {
            type: "integer",
          },
          properties: {
            oneOf: [
              {
                type: "object",
                additionalProperties: true,
              },
              {
                type: "null",
              },
            ],
          },
          ip: {
            oneOf: [
              {
                type: "string",
              },
              {
                type: "null",
              },
            ],
            description: "默认为匿名化后的地址（IPv4 截末段、IPv6 截末 80 位）。",
          },
          user_agent: {
            oneOf: [
              {
                type: "string",
              },
              {
                type: "null",
              },
            ],
          },
          country_code: {
            oneOf: [
              {
                type: "string",
              },
              {
                type: "null",
              },
            ],
          },
          country_name: {
            oneOf: [
              {
                type: "string",
              },
              {
                type: "null",
              },
            ],
          },
          region_name: {
            oneOf: [
              {
                type: "string",
              },
              {
                type: "null",
              },
            ],
          },
          city: {
            oneOf: [
              {
                type: "string",
              },
              {
                type: "null",
              },
            ],
          },
          platform: {
            oneOf: [
              {
                type: "string",
              },
              {
                type: "null",
              },
            ],
          },
          platform_version: {
            oneOf: [
              {
                type: "string",
              },
              {
                type: "null",
              },
            ],
          },
        },
      },
      EventSubjectExport: {
        type: "object",
        required: ["distinct_id", "total", "data", "survey_responses"],
        properties: {
          distinct_id: {
            type: "string",
          },
          total: {
            type: "integer",
            description: "事件明细条数，不含调查答卷。",
          },
          data: {
            type: "array",
            items: {
              $ref: "#/components/schemas/EventSubjectRecord",
            },
          },
          survey_responses: {
            type: "array",
            items: {
              $ref: "#/components/schemas/EventSubjectSurveyResponse",
            },
            description: "该标识提交过的快速调查答卷，按提交时间升序。",
          },
        },
      },
      EventSubjectDeleteResponse: {
        type: "object",
        required: ["success", "deleted", "deleted_survey_responses"],
        properties: {
          success: {
            type: "boolean",
          },
          deleted: {
            type: "integer",
            description: "删除的事件明细条数。日活去重记录一并删除但不计入此数。",
          },
          deleted_survey_responses: {
            type: "integer",
            description: "删除的快速调查答卷数。",
          },
        },
        example: {
          success: true,
          deleted: 128,
          deleted_survey_responses: 1,
        },
      },
      EventSubjectSurveyResponse: {
        type: "object",
        description: "该匿名标识提交过的一份调查答卷。",
        required: [
          "survey_id",
          "survey_key",
          "answers",
          "locale",
          "app_version",
          "platform",
          "platform_version",
          "country_code",
          "country_name",
          "region_name",
          "created_at",
        ],
        properties: {
          survey_id: {
            type: "string",
          },
          survey_key: {
            type: "string",
          },
          answers: {
            $ref: "#/components/schemas/SurveyAnswers",
          },
          locale: {
            type: ["string", "null"],
          },
          app_version: {
            type: ["string", "null"],
          },
          platform: {
            type: ["string", "null"],
            description: "小写，取值同 Platform。",
          },
          platform_version: {
            type: ["string", "null"],
          },
          country_code: {
            type: ["string", "null"],
          },
          country_name: {
            type: ["string", "null"],
          },
          region_name: {
            type: ["string", "null"],
          },
          created_at: {
            type: "integer",
            format: "int64",
          },
        },
      },
      SurveyStatus: {
        type: "string",
        description: "draft 草稿；active 投放中；paused 已暂停；ended 已结束。",
        enum: ["draft", "active", "paused", "ended"],
      },
      SurveyQuestionType: {
        type: "string",
        description:
          "boolean 是否；rating 评分；single_choice 单选；multiple_choice 多选；text 文本。",
        enum: ["boolean", "rating", "single_choice", "multiple_choice", "text"],
      },
      SurveyQuestionOption: {
        type: "object",
        required: ["key", "label"],
        properties: {
          key: {
            type: "string",
            pattern: "^[a-z0-9][a-z0-9_-]{0,31}$",
            description: "选项标识，题内唯一，也是答案里提交的值。",
          },
          label: {
            type: "string",
            maxLength: 100,
          },
        },
      },
      SurveyQuestion: {
        type: "object",
        description:
          "一道题。type 决定可用的字段，提交不属于该类型的字段返回 400； 读取时该类型的字段总是齐全，没设置的为 null 或默认值。",
        required: ["key", "type", "title"],
        properties: {
          key: {
            type: "string",
            pattern: "^[a-z0-9][a-z0-9_-]{0,31}$",
            description: "题目标识，调查内唯一，也是答卷里 answers 的键。",
          },
          type: {
            $ref: "#/components/schemas/SurveyQuestionType",
          },
          title: {
            type: "string",
            maxLength: 200,
          },
          description: {
            type: ["string", "null"],
            maxLength: 500,
          },
          required: {
            type: "boolean",
            description: "是否必答。text 默认 false，其余类型默认 true。",
          },
          true_label: {
            type: ["string", "null"],
            maxLength: 50,
            description: "仅 boolean。「是」的按钮文案。",
          },
          false_label: {
            type: ["string", "null"],
            maxLength: 50,
            description: "仅 boolean。「否」的按钮文案。",
          },
          min: {
            type: "integer",
            enum: [0, 1],
            default: 1,
            description: "仅 rating。最低分。",
          },
          max: {
            type: "integer",
            minimum: 2,
            maximum: 10,
            default: 5,
            description: "仅 rating。最高分。min 为 0 且 max 为 10 时结果里会算出 NPS。",
          },
          min_label: {
            type: ["string", "null"],
            maxLength: 50,
            description: "仅 rating。最低分旁的文案。",
          },
          max_label: {
            type: ["string", "null"],
            maxLength: 50,
            description: "仅 rating。最高分旁的文案。",
          },
          options: {
            type: "array",
            minItems: 2,
            maxItems: 10,
            items: {
              $ref: "#/components/schemas/SurveyQuestionOption",
            },
            description: "仅 single_choice 与 multiple_choice，必填。",
          },
          shuffle: {
            type: "boolean",
            default: false,
            description:
              "仅 single_choice 与 multiple_choice。打乱选项顺序，同一使用者看到的顺序固定。 公开接口直接返回打乱后的选项，不含本字段。",
          },
          max_selections: {
            type: ["integer", "null"],
            minimum: 1,
            description: "仅 multiple_choice。最多选几项，不超过选项数；null 表示不限。",
          },
          max_length: {
            type: "integer",
            minimum: 1,
            maximum: 1000,
            default: 500,
            description: "仅 text。最多多少个字符。",
          },
          placeholder: {
            type: ["string", "null"],
            maxLength: 100,
            description: "仅 text。输入框的占位文案。",
          },
        },
        example: {
          key: "score",
          type: "rating",
          title: "你有多大可能把我们推荐给朋友？",
          required: true,
          min: 0,
          max: 10,
          min_label: "完全不可能",
          max_label: "非常可能",
        },
      },
      SurveyQuestionTranslation: {
        type: "object",
        description: "一道题的译文，没给的字段沿用默认文案。只能给该题类型具有的字段。",
        properties: {
          title: {
            type: "string",
            maxLength: 200,
          },
          description: {
            type: "string",
            maxLength: 500,
          },
          true_label: {
            type: "string",
            maxLength: 50,
          },
          false_label: {
            type: "string",
            maxLength: 50,
          },
          min_label: {
            type: "string",
            maxLength: 50,
          },
          max_label: {
            type: "string",
            maxLength: 50,
          },
          placeholder: {
            type: "string",
            maxLength: 100,
          },
          options: {
            type: "object",
            additionalProperties: {
              type: "string",
              maxLength: 100,
            },
            description: "以选项 key 为键的选项文案。",
          },
        },
      },
      SurveyTranslationDto: {
        type: "object",
        required: ["locale"],
        description:
          "某个语言下的文案，逐字段覆盖，没给的沿用默认；至少要有一项文案，全空返回 400。 读取时四个字段一定存在，未设置的为 null。",
        properties: {
          locale: {
            type: "string",
            maxLength: 35,
            description: "必须是该项目已注册的语言（主标签或同义标签均可），存储时归一到主标签。",
          },
          title: {
            type: ["string", "null"],
            maxLength: 128,
          },
          description: {
            type: ["string", "null"],
            maxLength: 1000,
          },
          questions: {
            type: ["object", "null"],
            additionalProperties: {
              $ref: "#/components/schemas/SurveyQuestionTranslation",
            },
            description: "以题目 key 为键的题目译文；出现未知的题目或选项 key 返回 400。",
          },
        },
        example: {
          locale: "en-US",
          title: "Quick question",
          questions: {
            score: {
              title: "How likely are you to recommend us to a friend?",
            },
          },
        },
      },
      SurveyTriggerDto: {
        type: "object",
        required: ["type"],
        description: "客户端何时弹出调查。与所选类型无关的字段会被忽略并归一成默认值。",
        properties: {
          type: {
            type: "string",
            enum: ["manual", "startup", "event"],
            description:
              "manual 不自动弹出，由应用按 key 主动取用；startup 应用启动后弹出； event 上报指定事件时弹出。",
          },
          event: {
            type: ["string", "null"],
            maxLength: 64,
            description:
              "事件名，type 为 event 时必填，规则同事件上报。不能是调查自身的 survey_shown、 survey_dismissed、survey_submitted。",
          },
          count: {
            type: "integer",
            minimum: 1,
            maximum: 100,
            default: 1,
            description: "仅 event。同一使用者第几次命中起弹出。",
          },
          properties: {
            type: ["object", "null"],
            maxProperties: 5,
            additionalProperties: {
              type: ["string", "number", "boolean"],
            },
            description: "仅 event。事件属性的等值条件，全部满足才算命中；null 表示不限。",
          },
          delay_seconds: {
            type: "integer",
            minimum: 0,
            maximum: 600,
            default: 0,
            description: "仅 startup 与 event。命中后等待多少秒再弹出。",
          },
        },
        example: {
          type: "event",
          event: "export_done",
          count: 3,
          properties: {
            plan: "pro",
          },
          delay_seconds: 2,
        },
      },
      SurveyTrigger: {
        type: "object",
        required: ["type", "event", "count", "properties", "delay_seconds"],
        properties: {
          type: {
            type: "string",
            enum: ["manual", "startup", "event"],
          },
          event: {
            type: ["string", "null"],
            description: "仅 type 为 event 时非空。",
          },
          count: {
            type: "integer",
            description: "第几次命中起弹出。",
          },
          properties: {
            type: ["object", "null"],
            additionalProperties: {
              type: ["string", "number", "boolean"],
            },
            description: "事件属性的等值条件，全部满足才算命中；null 表示不限。",
          },
          delay_seconds: {
            type: "integer",
            description: "命中后等待多少秒再弹出。",
          },
        },
      },
      CreateSurveyDto: {
        type: "object",
        required: ["key", "title", "questions"],
        properties: {
          key: {
            type: "string",
            pattern: "^[a-z0-9][a-z0-9_-]{0,63}$",
            description: "调查标识，项目内唯一，供应用主动取用。提交时去首尾空白并转小写。",
          },
          title: {
            type: "string",
            maxLength: 128,
          },
          description: {
            type: ["string", "null"],
            maxLength: 1000,
          },
          status: {
            type: "string",
            enum: ["draft", "active"],
            default: "draft",
            description: "给 active 即创建并发布。",
          },
          questions: {
            type: "array",
            minItems: 1,
            maxItems: 3,
            items: {
              $ref: "#/components/schemas/SurveyQuestion",
            },
          },
          trigger: {
            $ref: "#/components/schemas/SurveyTriggerDto",
          },
          platforms: {
            type: "array",
            maxItems: 8,
            items: {
              $ref: "#/components/schemas/Platform",
            },
            description: "平台定向，空数组即不限。",
          },
          min_comparable_version: {
            type: ["string", "null"],
            maxLength: 64,
            description: "版本范围下界（含），留空即该端不限。",
          },
          max_comparable_version: {
            type: ["string", "null"],
            maxLength: 64,
            description: "版本范围上界（含），留空即该端不限。",
          },
          locales: {
            type: "array",
            maxItems: 32,
            items: {
              type: "string",
            },
            description: "语言定向，必须是项目已注册的语言，空数组即不限。",
          },
          countries: {
            type: "array",
            maxItems: 250,
            items: {
              type: "string",
              pattern: "^[A-Z]{2}$",
            },
            description: "国家定向，ISO 3166-1 alpha-2 国家码，空数组即不限。",
          },
          sample_percent: {
            type: "integer",
            minimum: 1,
            maximum: 100,
            default: 100,
            description: "采样比例（百分比）。同一使用者是否命中是固定的。",
          },
          max_responses: {
            type: ["integer", "null"],
            minimum: 1,
            description: "答卷数上限，收满后自动结束；null 表示不限。",
          },
          starts_at: {
            type: ["integer", "null"],
            format: "int64",
            description: "开始时间（Unix 秒，含），须早于 ends_at；null 表示不限。",
          },
          ends_at: {
            type: ["integer", "null"],
            format: "int64",
            description: "结束时间（Unix 秒，不含）；null 表示不限。",
          },
          translations: {
            type: "array",
            maxItems: 32,
            items: {
              $ref: "#/components/schemas/SurveyTranslationDto",
            },
          },
        },
        example: {
          key: "nps-2026",
          title: "帮我们做得更好",
          status: "active",
          questions: [
            {
              key: "score",
              type: "rating",
              title: "你有多大可能把我们推荐给朋友？",
              min: 0,
              max: 10,
            },
            {
              key: "reason",
              type: "text",
              title: "能说说原因吗？",
            },
          ],
          trigger: {
            type: "startup",
            delay_seconds: 5,
          },
          sample_percent: 20,
        },
      },
      UpdateSurveyDto: {
        type: "object",
        description: "字段含义同 CreateSurveyDto，没传的不动。",
        properties: {
          key: {
            type: "string",
            pattern: "^[a-z0-9][a-z0-9_-]{0,63}$",
          },
          title: {
            type: "string",
            maxLength: 128,
          },
          description: {
            type: ["string", "null"],
            maxLength: 1000,
          },
          status: {
            $ref: "#/components/schemas/SurveyStatus",
          },
          questions: {
            type: "array",
            minItems: 1,
            maxItems: 3,
            items: {
              $ref: "#/components/schemas/SurveyQuestion",
            },
            description: "传了即整体替换全部题目；发布过之后只能改文案。",
          },
          trigger: {
            $ref: "#/components/schemas/SurveyTriggerDto",
          },
          platforms: {
            type: "array",
            maxItems: 8,
            items: {
              $ref: "#/components/schemas/Platform",
            },
          },
          min_comparable_version: {
            type: ["string", "null"],
            maxLength: 64,
          },
          max_comparable_version: {
            type: ["string", "null"],
            maxLength: 64,
          },
          locales: {
            type: "array",
            maxItems: 32,
            items: {
              type: "string",
            },
          },
          countries: {
            type: "array",
            maxItems: 250,
            items: {
              type: "string",
              pattern: "^[A-Z]{2}$",
            },
          },
          sample_percent: {
            type: "integer",
            minimum: 1,
            maximum: 100,
          },
          max_responses: {
            type: ["integer", "null"],
            minimum: 1,
          },
          starts_at: {
            type: ["integer", "null"],
            format: "int64",
          },
          ends_at: {
            type: ["integer", "null"],
            format: "int64",
          },
          translations: {
            type: "array",
            maxItems: 32,
            items: {
              $ref: "#/components/schemas/SurveyTranslationDto",
            },
            description: "传了即整体替换全部译文，空数组即清空；不传则保持原样。",
          },
        },
        example: {
          status: "paused",
        },
      },
      SurveyItem: {
        type: "object",
        required: [
          "id",
          "key",
          "title",
          "description",
          "status",
          "questions",
          "trigger",
          "platforms",
          "min_comparable_version",
          "max_comparable_version",
          "locales",
          "countries",
          "sample_percent",
          "max_responses",
          "starts_at",
          "ends_at",
          "response_count",
          "questions_locked",
          "translations",
          "published_at",
          "created_at",
          "updated_at",
        ],
        properties: {
          id: {
            type: "string",
          },
          key: {
            type: "string",
          },
          title: {
            type: "string",
          },
          description: {
            type: ["string", "null"],
          },
          status: {
            $ref: "#/components/schemas/SurveyStatus",
          },
          questions: {
            type: "array",
            items: {
              $ref: "#/components/schemas/SurveyQuestion",
            },
          },
          trigger: {
            $ref: "#/components/schemas/SurveyTrigger",
          },
          platforms: {
            type: "array",
            items: {
              $ref: "#/components/schemas/Platform",
            },
          },
          min_comparable_version: {
            type: ["string", "null"],
          },
          max_comparable_version: {
            type: ["string", "null"],
          },
          locales: {
            type: "array",
            items: {
              type: "string",
            },
          },
          countries: {
            type: "array",
            items: {
              type: "string",
            },
          },
          sample_percent: {
            type: "integer",
          },
          max_responses: {
            type: ["integer", "null"],
          },
          starts_at: {
            type: ["integer", "null"],
            format: "int64",
          },
          ends_at: {
            type: ["integer", "null"],
            format: "int64",
          },
          response_count: {
            type: "integer",
            description: "已收到的答卷数。",
          },
          questions_locked: {
            type: "boolean",
            description: "是否发布过。发布过之后题目只能改文案。",
          },
          translations: {
            type: "array",
            items: {
              $ref: "#/components/schemas/SurveyTranslationDto",
            },
          },
          published_at: {
            type: ["integer", "null"],
            format: "int64",
            description: "首次发布的时间，之后不变；null 表示还没发布过。",
          },
          created_at: {
            type: "integer",
            format: "int64",
          },
          updated_at: {
            type: "integer",
            format: "int64",
          },
        },
        example: {
          id: "cmsurvey0001",
          key: "nps-2026",
          title: "帮我们做得更好",
          description: null,
          status: "active",
          questions: [
            {
              key: "score",
              type: "rating",
              title: "你有多大可能把我们推荐给朋友？",
              description: null,
              required: true,
              min: 0,
              max: 10,
              min_label: null,
              max_label: null,
            },
          ],
          trigger: {
            type: "startup",
            event: null,
            count: 1,
            properties: null,
            delay_seconds: 5,
          },
          platforms: [],
          min_comparable_version: null,
          max_comparable_version: null,
          locales: [],
          countries: [],
          sample_percent: 20,
          max_responses: null,
          starts_at: null,
          ends_at: null,
          response_count: 42,
          questions_locked: true,
          translations: [],
          published_at: 1760000000,
          created_at: 1760000000,
          updated_at: 1760000000,
        },
      },
      SurveyListResponse: {
        type: "object",
        required: ["total", "data"],
        properties: {
          total: {
            type: "integer",
            example: 1,
          },
          data: {
            type: "array",
            items: {
              $ref: "#/components/schemas/SurveyItem",
            },
          },
        },
      },
      SurveyDistributionItem: {
        type: "object",
        required: ["value", "label", "count"],
        properties: {
          value: {
            type: ["boolean", "integer", "string"],
            description: "boolean 题为布尔值，rating 题为分数，选择题为选项 key。",
          },
          label: {
            type: "string",
          },
          count: {
            type: "integer",
          },
        },
      },
      SurveyQuestionResult: {
        type: "object",
        required: ["key", "type", "title", "answered", "average", "nps", "distribution"],
        properties: {
          key: {
            type: "string",
          },
          type: {
            $ref: "#/components/schemas/SurveyQuestionType",
          },
          title: {
            type: "string",
          },
          answered: {
            type: "integer",
            description: "回答了本题的答卷数。",
          },
          average: {
            type: ["number", "null"],
            description: "平均分，保留两位小数；非 rating 题或没人回答时为 null。",
          },
          nps: {
            type: ["number", "null"],
            description:
              "净推荐值（-100 到 100），9 分及以上的占比减去 6 分及以下的占比。 仅 0 到 10 分的 rating 题且有人回答时非空。",
          },
          distribution: {
            type: "array",
            items: {
              $ref: "#/components/schemas/SurveyDistributionItem",
            },
            description:
              "按定义顺序列出全部取值，没人选的计 0；text 题为空数组。 多选题各项计数之和可能大于 answered。",
          },
        },
      },
      SurveyResults: {
        type: "object",
        required: ["survey_id", "total_responses", "shown", "dismissed", "questions", "dimensions"],
        properties: {
          survey_id: {
            type: "string",
          },
          total_responses: {
            type: "integer",
          },
          shown: {
            type: "integer",
            description: "看到过调查的人数。",
          },
          dismissed: {
            type: "integer",
            description: "关闭过调查的人数。",
          },
          questions: {
            type: "array",
            items: {
              $ref: "#/components/schemas/SurveyQuestionResult",
            },
          },
          dimensions: {
            type: "object",
            description: "全部答卷里出现过的筛选项及计数，从多到少，不受当前筛选影响。",
            required: ["platforms", "app_versions", "countries"],
            properties: {
              platforms: {
                type: "array",
                items: {
                  type: "object",
                  required: ["value", "count"],
                  properties: {
                    value: {
                      $ref: "#/components/schemas/Platform",
                    },
                    count: {
                      type: "integer",
                    },
                  },
                },
              },
              app_versions: {
                type: "array",
                description: "最多列出 100 个版本。",
                items: {
                  type: "object",
                  required: ["value", "count"],
                  properties: {
                    value: {
                      type: "string",
                    },
                    count: {
                      type: "integer",
                    },
                  },
                },
              },
              countries: {
                type: "array",
                items: {
                  type: "object",
                  required: ["value", "label", "count"],
                  properties: {
                    value: {
                      type: "string",
                      description: "国家码；LOCAL 为内网地址。无法解析归属地的答卷不在其中。",
                    },
                    label: {
                      type: "string",
                    },
                    count: {
                      type: "integer",
                    },
                  },
                },
              },
            },
          },
        },
        example: {
          survey_id: "cmsurvey0001",
          total_responses: 2,
          shown: 5,
          dismissed: 1,
          questions: [
            {
              key: "useful",
              type: "boolean",
              title: "这个功能有用吗？",
              answered: 2,
              average: null,
              nps: null,
              distribution: [
                {
                  value: true,
                  label: "是",
                  count: 2,
                },
                {
                  value: false,
                  label: "否",
                  count: 0,
                },
              ],
            },
          ],
          dimensions: {
            platforms: [
              {
                value: "windows",
                count: 2,
              },
            ],
            app_versions: [
              {
                value: "1.2.0",
                count: 2,
              },
            ],
            countries: [
              {
                value: "CN",
                label: "中国",
                count: 2,
              },
            ],
          },
        },
      },
      SurveyAnswers: {
        type: "object",
        description:
          "以题目 key 为键的答案：boolean 为布尔值，rating 为整数，single_choice 为选项 key， multiple_choice 为选项 key 数组，text 为字符串。没答的题目不出现。",
        additionalProperties: {
          oneOf: [
            {
              type: "boolean",
            },
            {
              type: "integer",
            },
            {
              type: "string",
            },
            {
              type: "array",
              items: {
                type: "string",
              },
            },
          ],
        },
        example: {
          score: 9,
          reason: "启动很快",
        },
      },
      SurveyResponseItem: {
        type: "object",
        required: [
          "id",
          "distinct_id",
          "answers",
          "locale",
          "app_version",
          "platform",
          "platform_version",
          "country_code",
          "country_name",
          "region_name",
          "created_at",
        ],
        properties: {
          id: {
            type: "string",
          },
          distinct_id: {
            type: "string",
            description: "提交者的匿名标识。",
          },
          answers: {
            $ref: "#/components/schemas/SurveyAnswers",
          },
          locale: {
            type: ["string", "null"],
            description: "提交时的语言（项目注册的主标签）；未提供或未注册为 null。",
          },
          app_version: {
            type: ["string", "null"],
          },
          platform: {
            type: ["string", "null"],
            description: "小写，取值同 Platform。",
          },
          platform_version: {
            type: ["string", "null"],
          },
          country_code: {
            type: ["string", "null"],
          },
          country_name: {
            type: ["string", "null"],
          },
          region_name: {
            type: ["string", "null"],
          },
          created_at: {
            type: "integer",
            format: "int64",
            description: "提交时间。",
          },
        },
      },
      SurveyResponseListResponse: {
        type: "object",
        required: ["total", "data"],
        properties: {
          total: {
            type: "integer",
            example: 1,
          },
          data: {
            type: "array",
            items: {
              $ref: "#/components/schemas/SurveyResponseItem",
            },
          },
        },
      },
      PublicSurveyItem: {
        type: "object",
        required: ["id", "key", "title", "description", "locale", "trigger", "questions"],
        properties: {
          id: {
            type: "string",
          },
          key: {
            type: "string",
          },
          title: {
            type: "string",
          },
          description: {
            type: ["string", "null"],
          },
          locale: {
            type: ["string", "null"],
            description: "返回的是哪个语言的译文；null 表示默认文案。",
          },
          trigger: {
            $ref: "#/components/schemas/SurveyTrigger",
          },
          questions: {
            type: "array",
            items: {
              $ref: "#/components/schemas/SurveyQuestion",
            },
          },
        },
      },
      PublicSurveyListResponse: {
        type: "object",
        required: ["ttl_seconds", "cooldown_seconds", "data"],
        properties: {
          ttl_seconds: {
            type: "integer",
            description: "客户端可以缓存清单的时长（秒）。",
            example: 3600,
          },
          cooldown_seconds: {
            type: "integer",
            description: "两次自动弹出之间的最短间隔（秒），0 表示不限。",
            example: 604800,
          },
          data: {
            type: "array",
            items: {
              $ref: "#/components/schemas/PublicSurveyItem",
            },
          },
        },
      },
      SubmitSurveyResponseDto: {
        type: "object",
        required: ["distinct_id", "answers"],
        properties: {
          distinct_id: {
            type: "string",
            maxLength: 128,
            description: "客户端持有的匿名标识，与上报事件时用的是同一个。",
          },
          answers: {
            $ref: "#/components/schemas/SurveyAnswers",
          },
          locale: {
            type: "string",
            description: "展示调查时的语言。",
          },
          app_version: {
            type: "string",
            maxLength: 64,
            description: "应用自身的版本。省略时从 SDK 的 User-Agent 里取应用标识中的版本。",
          },
          platform: {
            type: "string",
            description: "也可通过 x-verhub-platform 请求头声明，优先级见平台判定规则。",
          },
          platform_version: {
            type: "string",
          },
        },
        example: {
          distinct_id: "9f1c2a7e-5b40-4a1d-9d3f-2c8e6b4a1f07",
          answers: {
            score: 9,
            reason: "启动很快",
          },
          locale: "zh-CN",
          app_version: "1.2.0",
        },
      },
      SubmitSurveyResponseResult: {
        type: "object",
        required: ["accepted"],
        properties: {
          accepted: {
            type: "boolean",
            description: "是否收下。为 false 时不入库，客户端不必重试。",
          },
        },
        example: {
          accepted: true,
        },
      },
      EventRecordItem: {
        type: "object",
        required: [
          "event_name",
          "event_id",
          "distinct_id",
          "session_id",
          "occurred_at",
          "received_at",
          "properties",
          "ip",
          "user_agent",
          "country_code",
          "country_name",
          "region_name",
          "city",
          "platform",
          "platform_version",
          "app_version",
        ],
        properties: {
          event_name: {
            type: "string",
          },
          event_id: {
            type: "string",
            description: "客户端生成的幂等键，项目内唯一，可用于去重。",
          },
          distinct_id: {
            type: "string",
            description: "匿名标识。",
          },
          session_id: {
            type: ["string", "null"],
          },
          occurred_at: {
            type: "integer",
            description: "发生时间（Unix 秒），已按设备时钟偏差校正。",
          },
          received_at: {
            type: "integer",
            description: "服务端接收时间（Unix 秒）。",
          },
          properties: {
            type: ["object", "null"],
            additionalProperties: true,
            description: "接入方自定义的扁平属性。",
          },
          ip: {
            type: ["string", "null"],
            description: "来源地址，默认已匿名化，取决于 VERHUB_EVENT_IP_STORAGE。",
          },
          user_agent: {
            type: ["string", "null"],
          },
          country_code: {
            type: ["string", "null"],
          },
          country_name: {
            type: ["string", "null"],
          },
          region_name: {
            type: ["string", "null"],
          },
          city: {
            type: ["string", "null"],
          },
          platform: {
            type: ["string", "null"],
            enum: ["WINDOWS", "LINUX", "MACOS", "IOS", "ANDROID", "WEB", "OTHERS", null],
          },
          platform_version: {
            type: ["string", "null"],
          },
          app_version: {
            type: ["string", "null"],
          },
        },
      },
      EventRecordListResponse: {
        type: "object",
        required: ["start_time", "end_time", "data", "next_cursor"],
        properties: {
          start_time: {
            type: "integer",
          },
          end_time: {
            type: "integer",
          },
          data: {
            type: "array",
            items: {
              $ref: "#/components/schemas/EventRecordItem",
            },
          },
          next_cursor: {
            type: ["string", "null"],
            description: "下一页的游标；没有更多数据时为 null。",
          },
        },
        example: {
          start_time: 1760000000,
          end_time: 1762000000,
          data: [
            {
              event_name: "checkout_clicked",
              event_id: "0b8d7c52-6a1e-4c1b-8a57-3f1f0d9b2e44",
              distinct_id: "9f1c2a7e-5b40-4a1d-9d3f-2c8e6b4a1f07",
              session_id: null,
              occurred_at: 1760000100,
              received_at: 1760000102,
              properties: {
                plan: "pro",
              },
              ip: "203.0.113.0",
              user_agent: "verhub-sdk-rust/0.2.9 MyApp/3.2.0",
              country_code: "CN",
              country_name: "中国",
              region_name: "广东省",
              city: "深圳",
              platform: "WINDOWS",
              platform_version: "11",
              app_version: "3.2.0",
            },
          ],
          next_cursor: "1760000100_cmg0a1b2c0000abcd1234efgh",
        },
      },
      EventDefinitionItem: {
        type: "object",
        required: [
          "event_definition_id",
          "project_key",
          "name",
          "archived",
          "first_seen_time",
          "last_seen_time",
          "range_count",
        ],
        properties: {
          event_definition_id: {
            type: "string",
          },
          project_key: {
            type: "string",
          },
          name: {
            type: "string",
            description: "客户端上报时使用的键，归一化后的小写形式。不可修改。",
          },
          display_name: {
            oneOf: [
              {
                type: "string",
              },
              {
                type: "null",
              },
            ],
            description: "给管理端看的名字；为空时界面回退到 name。",
          },
          description: {
            oneOf: [
              {
                type: "string",
              },
              {
                type: "null",
              },
            ],
          },
          archived: {
            type: "boolean",
          },
          first_seen_time: {
            type: "integer",
          },
          last_seen_time: {
            type: "integer",
          },
          range_count: {
            type: "integer",
            description: "查询区间内的上报量。",
          },
        },
        example: {
          event_definition_id: "clx7f2k9v0000abcd",
          project_key: "demo",
          name: "checkout_clicked",
          display_name: "点击结算",
          description: "用户在购物车页点击结算按钮",
          archived: false,
          first_seen_time: 1759000000,
          last_seen_time: 1760000000,
          range_count: 1284,
        },
      },
      EventDefinitionListResponse: {
        type: "object",
        required: ["total", "data"],
        properties: {
          total: {
            type: "integer",
          },
          data: {
            type: "array",
            items: {
              $ref: "#/components/schemas/EventDefinitionItem",
            },
          },
        },
      },
      CreateEventDefinitionDto: {
        type: "object",
        required: ["name"],
        properties: {
          name: {
            type: "string",
            minLength: 1,
            maxLength: 64,
            description:
              "事件名，只允许小写字母、数字、下划线、点、冒号与连字符；大写会被转成小写。",
          },
          display_name: {
            type: "string",
            maxLength: 128,
          },
          description: {
            type: "string",
            maxLength: 512,
          },
        },
        example: {
          name: "checkout_clicked",
          display_name: "点击结算",
        },
      },
      PurgeEventsDto: {
        type: "object",
        required: ["start_time", "end_time"],
        description:
          "除时间段外，distinct_ids、ip_prefix、event_name 至少提供一项，多项之间取交集。",
        properties: {
          start_time: {
            type: "integer",
            minimum: 0,
            description: "接收时间下界（Unix 秒，含）。",
          },
          end_time: {
            type: "integer",
            minimum: 0,
            description: "接收时间上界（Unix 秒，含）。",
          },
          distinct_ids: {
            type: "array",
            maxItems: 500,
            items: {
              type: "string",
              maxLength: 128,
            },
          },
          ip_prefix: {
            type: "string",
            maxLength: 64,
            description:
              "来源地址前缀，与落库的地址做前缀匹配。明细里的地址默认是截断过的 （IPv4 末段清零），所以通常给到网段。",
          },
          event_name: {
            type: "string",
            maxLength: 64,
          },
          dry_run: {
            type: "boolean",
            default: true,
            description: "为 true 时只统计命中数量，不删除。",
          },
        },
        example: {
          start_time: 1760000000,
          end_time: 1760003600,
          ip_prefix: "203.0.113.",
          dry_run: true,
        },
      },
      PurgeEventsResponse: {
        type: "object",
        required: ["dry_run", "matched", "distinct_ids", "deleted"],
        properties: {
          dry_run: {
            type: "boolean",
          },
          matched: {
            type: "integer",
            description: "命中的事件明细条数。",
          },
          distinct_ids: {
            type: "integer",
            description: "命中的明细涉及的匿名标识数。",
          },
          deleted: {
            type: "integer",
            description: "实际删除的明细条数；预览时恒为 0。",
          },
        },
        example: {
          dry_run: true,
          matched: 1280,
          distinct_ids: 640,
          deleted: 0,
        },
      },
      UpdateEventDefinitionDto: {
        type: "object",
        description: "事件名不在可改字段里——它是客户端上报时使用的键。",
        properties: {
          display_name: {
            type: "string",
            maxLength: 128,
          },
          description: {
            type: "string",
            maxLength: 512,
          },
          archived: {
            type: "boolean",
          },
        },
      },
      EventOverviewResponse: {
        type: "object",
        required: [
          "start_time",
          "end_time",
          "total",
          "unique_users",
          "unique_sessions",
          "event_types",
        ],
        properties: {
          start_time: {
            type: "integer",
          },
          end_time: {
            type: "integer",
          },
          total: {
            type: "integer",
            description: "事件总量，来自小时汇总。",
          },
          unique_users: {
            type: "integer",
            description: "独立标识数，来自明细——汇总表按设计不含这一维。",
          },
          unique_sessions: {
            type: "integer",
          },
          event_types: {
            type: "integer",
            description: "区间内有过上报的事件种类数。",
          },
        },
        example: {
          start_time: 1759000000,
          end_time: 1760000000,
          total: 48213,
          unique_users: 1904,
          unique_sessions: 3311,
          event_types: 17,
        },
      },
      EventTimeseriesResponse: {
        type: "object",
        required: ["start_time", "end_time", "granularity", "tz_offset_minutes", "data", "series"],
        properties: {
          start_time: {
            type: "integer",
          },
          end_time: {
            type: "integer",
          },
          granularity: {
            type: "string",
            enum: ["hour", "day"],
          },
          tz_offset_minutes: {
            type: "integer",
          },
          event_name: {
            oneOf: [
              {
                type: "string",
              },
              {
                type: "null",
              },
            ],
          },
          group_by: {
            oneOf: [
              {
                type: "string",
                enum: ["event", "platform", "region", null],
              },
              {
                type: "null",
              },
            ],
          },
          data: {
            type: "array",
            description: "总量序列，空桶补零。",
            items: {
              $ref: "#/components/schemas/EventTimeseriesPoint",
            },
          },
          series: {
            oneOf: [
              {
                type: "array",
                items: {
                  $ref: "#/components/schemas/EventSeries",
                },
              },
              {
                type: "null",
              },
            ],
            description: "按 group_by 拆开的序列；未指定 group_by 时为 null。",
          },
        },
      },
      EventCountBucket: {
        type: "object",
        required: ["key", "label", "count"],
        properties: {
          key: {
            type: "string",
            description: "原始值。属性分布中空串表示该上报里没有这个属性。",
          },
          label: {
            type: "string",
            description: "展示用文案。地区码会换成中文省名，缺失的属性显示为「（未上报）」。",
          },
          count: {
            type: "integer",
          },
        },
      },
      EventBreakdownResponse: {
        type: "object",
        required: ["start_time", "end_time", "dimension", "total", "data"],
        properties: {
          start_time: {
            type: "integer",
          },
          end_time: {
            type: "integer",
          },
          dimension: {
            type: "string",
            enum: ["event", "platform", "region", "property"],
          },
          property_key: {
            oneOf: [
              {
                type: "string",
              },
              {
                type: "null",
              },
            ],
          },
          total: {
            type: "integer",
            description: "全量总数而非本页之和，据此算出的占比在 limit 截尾后仍然真实。",
          },
          data: {
            type: "array",
            items: {
              $ref: "#/components/schemas/EventCountBucket",
            },
          },
        },
      },
      EventHeatmapCell: {
        type: "object",
        required: ["weekday", "hour", "count"],
        properties: {
          weekday: {
            type: "integer",
            minimum: 0,
            maximum: 6,
            description: "0 是周日。",
          },
          hour: {
            type: "integer",
            minimum: 0,
            maximum: 23,
          },
          count: {
            type: "integer",
          },
        },
      },
      EventHeatmapResponse: {
        type: "object",
        required: ["start_time", "end_time", "tz_offset_minutes", "data"],
        properties: {
          start_time: {
            type: "integer",
          },
          end_time: {
            type: "integer",
          },
          tz_offset_minutes: {
            type: "integer",
          },
          data: {
            type: "array",
            minItems: 168,
            maxItems: 168,
            items: {
              $ref: "#/components/schemas/EventHeatmapCell",
            },
          },
        },
      },
      FunnelStepDto: {
        type: "object",
        required: ["event_name"],
        properties: {
          event_name: {
            type: "string",
            maxLength: 64,
          },
          filters: {
            type: "array",
            maxItems: 10,
            description: "该步骤额外的属性条件，例如「plan = pro 的下单」。",
            items: {
              $ref: "#/components/schemas/EventFilter",
            },
          },
        },
      },
      QueryFunnelDto: {
        type: "object",
        required: ["steps"],
        properties: {
          start_time: {
            type: "integer",
            minimum: 0,
          },
          end_time: {
            type: "integer",
            minimum: 0,
          },
          tz_offset_minutes: {
            type: "integer",
            minimum: -840,
            maximum: 900,
            default: 0,
          },
          steps: {
            type: "array",
            minItems: 2,
            maxItems: 8,
            description: "步数上限 8——每一步多一次连接，放开会让查询规模失控。",
            items: {
              $ref: "#/components/schemas/FunnelStepDto",
            },
          },
          window_seconds: {
            type: "integer",
            minimum: 60,
            maximum: 2592000,
            default: 604800,
            description: "从**第一步**算起的转化窗口，不是相邻两步之间。",
          },
          app_version: {
            type: "string",
            maxLength: 64,
            description: "只把这个应用版本的用户纳入漏斗；之后的步骤不限版本，升级了也算。",
          },
        },
        example: {
          steps: [
            {
              event_name: "app_opened",
            },
            {
              event_name: "cart_viewed",
            },
            {
              event_name: "checkout_clicked",
              filters: [
                {
                  property: "plan",
                  op: "eq",
                  value: "pro",
                },
              ],
            },
          ],
          window_seconds: 604800,
        },
      },
      FunnelStepResult: {
        type: "object",
        required: [
          "step",
          "event_name",
          "users",
          "conversion_rate",
          "total_conversion_rate",
          "dropped",
        ],
        properties: {
          step: {
            type: "integer",
            description: "从 1 开始。",
          },
          event_name: {
            type: "string",
          },
          users: {
            type: "integer",
            description: "走到这一步的独立标识数。",
          },
          conversion_rate: {
            type: "number",
            description: "相对上一步的转化率，0 到 1；第一步恒为 1。",
          },
          total_conversion_rate: {
            type: "number",
            description: "相对第一步的累计转化率。",
          },
          dropped: {
            type: "integer",
          },
        },
      },
      FunnelResponse: {
        type: "object",
        required: ["start_time", "end_time", "window_seconds", "data"],
        properties: {
          start_time: {
            type: "integer",
          },
          end_time: {
            type: "integer",
          },
          window_seconds: {
            type: "integer",
          },
          data: {
            type: "array",
            items: {
              $ref: "#/components/schemas/FunnelStepResult",
            },
          },
        },
      },
      QueryRetentionDto: {
        type: "object",
        required: ["start_event"],
        properties: {
          start_time: {
            type: "integer",
            minimum: 0,
          },
          end_time: {
            type: "integer",
            minimum: 0,
          },
          tz_offset_minutes: {
            type: "integer",
            minimum: -840,
            maximum: 900,
            default: 0,
          },
          start_event: {
            type: "string",
            maxLength: 64,
            description: "把人纳入队列的起始事件，例如首次启动。",
          },
          return_event: {
            type: "string",
            maxLength: 64,
            description: "判定「回来了」的事件；不传则任意事件都算回访。",
          },
          period: {
            type: "string",
            enum: ["day", "week"],
            default: "day",
          },
          periods: {
            type: "integer",
            minimum: 2,
            maximum: 30,
            default: 14,
          },
          app_version: {
            type: "string",
            maxLength: 64,
            description: "只把这个应用版本的用户纳入队列；之后的回访不限版本，升级了也算。",
          },
          date_property: {
            type: "string",
            maxLength: 128,
            description:
              "以这个属性里的日期（YYYY-MM-DD）为准，而不是上报时间；起始与回访事件 同一口径，没有该属性的事件不计入。\n",
          },
        },
        example: {
          start_event: "app_installed",
          return_event: "app_opened",
          period: "day",
          periods: 14,
        },
      },
      RetentionCell: {
        type: "object",
        required: ["period", "users", "rate"],
        properties: {
          period: {
            type: "integer",
            description: "距离起始周期的周期数，0 是当期。",
          },
          users: {
            type: "integer",
          },
          rate: {
            type: "number",
            description: "0 到 1。",
          },
        },
      },
      RetentionCohort: {
        type: "object",
        required: ["cohort", "size", "cells"],
        properties: {
          cohort: {
            type: "integer",
            description: "队列起始时刻（Unix 秒），已按 tz_offset_minutes 折算到当地周期起点。",
          },
          size: {
            type: "integer",
          },
          cells: {
            type: "array",
            description:
              "每个周期一格。**尚未走完的周期为 null**，不是 0——把还没发生的时间 显示成 0% 留存是不诚实的。\n",
            items: {
              oneOf: [
                {
                  $ref: "#/components/schemas/RetentionCell",
                },
                {
                  type: "null",
                },
              ],
            },
          },
        },
      },
      RetentionResponse: {
        type: "object",
        required: ["start_time", "end_time", "period", "periods", "cohorts"],
        properties: {
          start_time: {
            type: "integer",
          },
          end_time: {
            type: "integer",
          },
          period: {
            type: "string",
            enum: ["day", "week"],
          },
          periods: {
            type: "integer",
          },
          cohorts: {
            type: "array",
            items: {
              $ref: "#/components/schemas/RetentionCohort",
            },
          },
        },
      },
      QueryPathsDto: {
        type: "object",
        properties: {
          start_time: {
            type: "integer",
            minimum: 0,
          },
          end_time: {
            type: "integer",
            minimum: 0,
          },
          tz_offset_minutes: {
            type: "integer",
            minimum: -840,
            maximum: 900,
            default: 0,
          },
          start_event: {
            type: "string",
            maxLength: 64,
            description: "路径起点；不传则从每条序列的第一个事件开始。",
          },
          depth: {
            type: "integer",
            minimum: 2,
            maximum: 6,
            default: 4,
          },
          branch_limit: {
            type: "integer",
            minimum: 1,
            maximum: 20,
            default: 5,
            description: "每一层保留的分支数，其余并入「（其他）」。",
          },
          scope: {
            type: "string",
            enum: ["session", "user"],
            default: "session",
            description:
              "按会话还是按人串联。默认按会话——跨会话会把「昨天看了详情页、今天下了单」 连成一条边，显示出用户从来没有连续做过的动作序列。没有会话标识的上报 回退到按人串联。\n",
          },
        },
        example: {
          start_event: "app_opened",
          depth: 4,
          scope: "session",
        },
      },
      PathEdge: {
        type: "object",
        required: ["step", "from_event", "to_event", "count"],
        properties: {
          step: {
            type: "integer",
            description: "从 1 开始的层号。",
          },
          from_event: {
            type: "string",
          },
          to_event: {
            type: "string",
          },
          count: {
            type: "integer",
          },
        },
      },
      PathsResponse: {
        type: "object",
        required: ["start_time", "end_time", "scope", "depth", "truncated", "data"],
        properties: {
          start_time: {
            type: "integer",
          },
          end_time: {
            type: "integer",
          },
          scope: {
            type: "string",
            enum: ["session", "user"],
          },
          depth: {
            type: "integer",
          },
          truncated: {
            type: "boolean",
            description: "有分支被并入「（其他）」时为 true，提醒看图的人这不是全部路径。",
          },
          data: {
            type: "array",
            items: {
              $ref: "#/components/schemas/PathEdge",
            },
          },
        },
      },
      DslEventDto: {
        type: "object",
        required: ["name", "alias"],
        properties: {
          name: {
            type: "string",
            maxLength: 64,
          },
          alias: {
            type: "string",
            pattern: "^[A-Z]$",
            description: "单个大写字母，公式里靠它引用。",
          },
          measure: {
            type: "string",
            enum: [
              "count",
              "unique_users",
              "count_per_user",
              "sum",
              "avg",
              "min",
              "max",
              "median",
              "p90",
              "p95",
            ],
            default: "count",
            description:
              "sum 及之后的几种对数值属性聚合，须同时给 property；缺失与非数字的取值跳过 而不是当成 0，一个可用取值都没有时结果为 0。\n\ncount_per_user 的分母是整个区间的独立标识数而不是每个时间桶的—— 按桶取分母会让「人均次数」在冷清的时段被放大成失真的尖峰。\n",
          },
          property: {
            type: "string",
            maxLength: 128,
            description: "数值聚合的对象，measure 为 sum / avg / p95 等时必填，其余忽略。",
          },
          filters: {
            type: "array",
            maxItems: 10,
            items: {
              $ref: "#/components/schemas/EventFilter",
            },
          },
        },
      },
      DslGroupByDto: {
        type: "object",
        required: ["kind"],
        properties: {
          kind: {
            type: "string",
            enum: ["property", "platform", "region", "event", "app_version"],
          },
          key: {
            type: "string",
            maxLength: 128,
            description: "kind 为 property 时必填。",
          },
        },
      },
      EventQueryDto: {
        type: "object",
        required: ["type", "events"],
        description:
          "指标 DSL：查询构建器产出的结构，也是看板卡片保存下来的内容。\n\n只覆盖 timeseries / breakdown / value 三种类型。漏斗、留存、路径各有自己的 参数形状与专用端点，硬塞进同一个 DSL 会让每个字段都变成「只在某一种 type 下 有意义」，前端也没法给出像样的表单。\n",
        properties: {
          type: {
            type: "string",
            enum: ["timeseries", "breakdown", "value"],
          },
          start_time: {
            type: "integer",
            minimum: 0,
          },
          end_time: {
            type: "integer",
            minimum: 0,
          },
          tz_offset_minutes: {
            type: "integer",
            minimum: -840,
            maximum: 900,
            default: 0,
          },
          events: {
            type: "array",
            minItems: 1,
            maxItems: 6,
            items: {
              $ref: "#/components/schemas/DslEventDto",
            },
          },
          filters: {
            type: "array",
            maxItems: 10,
            description: "作用于全部事件的公共条件，与各事件自己的 filters 取交集。",
            items: {
              $ref: "#/components/schemas/EventFilter",
            },
          },
          formula: {
            type: "string",
            maxLength: 256,
            description:
              '跨事件运算，例如 "A / B * 100"。只认别名、数字与 + - * / ( )， 由服务端的递归下降解析器求值，不使用 eval，也不下推到 SQL。\n\n给了公式就只返回一条合成序列，各事件的原始序列不再单独返回—— 两者同时出现只会让图例难以解释。除零结果为 0，因为转化率类公式的分母 天然会在没有数据的时间桶上为零。\n',
            example: "A / B * 100",
          },
          group_by: {
            $ref: "#/components/schemas/DslGroupByDto",
          },
          app_version: {
            type: "string",
            maxLength: 64,
            description: "只看这个应用版本上报的事件。",
          },
          date_property: {
            type: "string",
            maxLength: 128,
            description:
              "以这个属性里的日期（YYYY-MM-DD）为准，而不是上报时间，用于补发的日汇总。 没有该属性或写法不对的事件不计入；timeseries 只支持 granularity 为 day。\n",
          },
          granularity: {
            type: "string",
            enum: ["hour", "day"],
            default: "day",
          },
          limit: {
            type: "integer",
            minimum: 1,
            maximum: 50,
            default: 20,
          },
        },
        example: {
          type: "value",
          events: [
            {
              name: "checkout_completed",
              alias: "A",
              measure: "unique_users",
            },
            {
              name: "cart_viewed",
              alias: "B",
              measure: "unique_users",
            },
          ],
          formula: "A / B * 100",
        },
      },
      EventQueryResponse: {
        type: "object",
        required: ["start_time", "end_time", "type"],
        description:
          "形状随 type 变化：timeseries 返回 series，breakdown 返回 total 与 buckets，value 返回 values 与 result。\n\nbreakdown 没有公式时只算第一个事件，按它的 measure 与 filters（叠加公共 filters）分组；给了公式则在每个桶内对各事件分别求值再代入（按 event 分组时 公式不生效）。total 是不分组时的整体值，不一定等于各桶之和：同一个标识可以 落进多个桶，平均值与分位数也不可相加。\n\ntimeseries 给了 group_by 时把第一个事件拆成多条序列，序列的 key 是该维度的 取值，此时不支持公式。\n",
        properties: {
          start_time: {
            type: "integer",
          },
          end_time: {
            type: "integer",
          },
          type: {
            type: "string",
            enum: ["timeseries", "breakdown", "value"],
          },
          series: {
            type: "array",
            items: {
              $ref: "#/components/schemas/EventSeries",
            },
          },
          total: {
            type: "number",
          },
          buckets: {
            type: "array",
            items: {
              $ref: "#/components/schemas/EventCountBucket",
            },
          },
          values: {
            type: "object",
            additionalProperties: {
              type: "number",
            },
            description: "各别名的度量值。",
          },
          result: {
            type: "number",
            description: "公式求值结果；没有公式时取第一个事件的度量值。",
          },
        },
      },
      CreateDashboardCardDto: {
        type: "object",
        required: ["title", "query"],
        properties: {
          title: {
            type: "string",
            maxLength: 128,
          },
          description: {
            type: "string",
            maxLength: 512,
          },
          query: {
            $ref: "#/components/schemas/EventQueryDto",
          },
          layout: {
            type: "object",
            additionalProperties: true,
            description: "前端网格布局，服务端只存不解析。",
          },
          sort_order: {
            type: "integer",
            minimum: 0,
            default: 0,
          },
        },
      },
      UpdateDashboardCardDto: {
        type: "object",
        properties: {
          title: {
            type: "string",
            maxLength: 128,
          },
          description: {
            type: "string",
            maxLength: 512,
          },
          query: {
            $ref: "#/components/schemas/EventQueryDto",
          },
          layout: {
            type: "object",
            additionalProperties: true,
          },
          sort_order: {
            type: "integer",
            minimum: 0,
          },
        },
      },
      DashboardCardItem: {
        type: "object",
        required: [
          "card_id",
          "project_key",
          "title",
          "query",
          "sort_order",
          "created_time",
          "updated_time",
        ],
        properties: {
          card_id: {
            type: "string",
          },
          project_key: {
            type: "string",
          },
          title: {
            type: "string",
          },
          description: {
            oneOf: [
              {
                type: "string",
              },
              {
                type: "null",
              },
            ],
          },
          query: {
            $ref: "#/components/schemas/EventQueryDto",
          },
          layout: {
            oneOf: [
              {
                type: "object",
                additionalProperties: true,
              },
              {
                type: "null",
              },
            ],
          },
          sort_order: {
            type: "integer",
          },
          created_time: {
            type: "integer",
          },
          updated_time: {
            type: "integer",
          },
        },
      },
      DashboardCardListResponse: {
        type: "object",
        required: ["total", "data"],
        properties: {
          total: {
            type: "integer",
          },
          data: {
            type: "array",
            items: {
              $ref: "#/components/schemas/DashboardCardItem",
            },
          },
        },
      },
    },
  },
}
