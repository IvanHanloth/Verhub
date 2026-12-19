import { Global, Module } from "@nestjs/common"
import { APP_INTERCEPTOR } from "@nestjs/core"

import { PrismaService } from "./prisma.service"
import { ProjectResolverService } from "./project-resolver.service"
import { PublicCacheInvalidationInterceptor } from "./public-cache-invalidation.interceptor"
import { PublicCacheService } from "./public-cache.service"

@Global()
@Module({
  providers: [
    PrismaService,
    ProjectResolverService,
    PublicCacheService,
    { provide: APP_INTERCEPTOR, useClass: PublicCacheInvalidationInterceptor },
  ],
  exports: [PrismaService, ProjectResolverService, PublicCacheService],
})
export class DatabaseModule {}
