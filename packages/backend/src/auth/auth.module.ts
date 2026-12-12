import { Module } from "@nestjs/common"
import { ConfigModule, ConfigService } from "@nestjs/config"
import { JwtModule } from "@nestjs/jwt"

import { AdminBootstrapService } from "./admin-bootstrap.service"
import { ApiKeyManagementService } from "./api-key-management.service"
import { AuthController } from "./auth.controller"
import { AuthService } from "./auth.service"
import { AdminOrApiKeyGuard } from "./guards/admin-or-api-key.guard"
import { ApiKeyGuard } from "./guards/api-key.guard"
import { JwtAdminGuard } from "./guards/jwt-admin.guard"
import { LoginAttemptLimiter } from "./login-attempt-limiter"
import { parseExpiresInToSeconds } from "./utils/jwt-expiration"

@Module({
  imports: [
    ConfigModule,
    JwtModule.registerAsync({
      imports: [ConfigModule],
      inject: [ConfigService],
      useFactory: (configService: ConfigService) => ({
        // 不给后备值：没配 JWT_SECRET 时签发与校验都应当失败，而不是落到一个
        // 写在源码里、人人都知道的密钥上。
        secret: configService.get<string>("JWT_SECRET"),
        signOptions: {
          expiresIn: parseExpiresInToSeconds(configService.get<string>("JWT_EXPIRES_IN")),
        },
      }),
    }),
  ],
  controllers: [AuthController],
  providers: [
    AuthService,
    ApiKeyManagementService,
    AdminBootstrapService,
    LoginAttemptLimiter,
    JwtAdminGuard,
    ApiKeyGuard,
    AdminOrApiKeyGuard,
  ],
  exports: [
    JwtModule,
    AuthService,
    ApiKeyManagementService,
    AdminBootstrapService,
    JwtAdminGuard,
    ApiKeyGuard,
    AdminOrApiKeyGuard,
  ],
})
export class AuthModule {}
