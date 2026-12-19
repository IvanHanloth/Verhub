import { Injectable, Logger } from "@nestjs/common"

import { PrismaService } from "../database/prisma.service"
import { TranslationConfigService } from "./translation-config.service"
import { TranslationService } from "./translation.service"

/** 同一版本同时翻译的语言数。再多容易撞上游的并发限制。 */
const CONCURRENCY = 3

/**
 * 新版本更新说明的后台自动翻译，译文直接入库。
 *
 * 在进程内执行、不重试：失败或中途重启的语言没有译文行，公开接口照常回落默认内容，
 * 管理员可在后台手动补译。
 */
@Injectable()
export class VersionAutoTranslateService {
  private readonly logger = new Logger(VersionAutoTranslateService.name)

  constructor(
    private readonly prisma: PrismaService,
    private readonly configService: TranslationConfigService,
    private readonly translationService: TranslationService,
  ) {}

  /** 立即返回，不让调用方等上游模型（GitHub 的投递超时只有 10 秒）。 */
  enqueue(projectKey: string, versionId: string): void {
    void this.run(projectKey, versionId).catch((error: unknown) => {
      this.logger.warn(
        `[auto-translate] project=${projectKey} version=${versionId} failed: ${describe(error)}`,
      )
    })
  }

  async run(projectKey: string, versionId: string): Promise<void> {
    if (!(await this.configService.isVersionAutoTranslateActive())) {
      return
    }

    const version = await this.prisma.version.findUnique({
      where: { id: versionId },
      select: {
        version: true,
        title: true,
        content: true,
        translations: { select: { locale: true } },
      },
    })
    // 没有更新说明时只剩一个标题，多半就是版本号，不值得一次付费调用。
    if (!version?.content?.trim()) {
      return
    }

    const registered = await this.prisma.projectLocale.findMany({
      where: { projectKey },
      select: { locale: true },
    })
    const translated = new Set(version.translations.map((item) => item.locale))
    const pending = registered.map((item) => item.locale).filter((item) => !translated.has(item))
    const fields = { title: version.title ?? "", content: version.content }

    const worker = async () => {
      for (let locale = pending.shift(); locale !== undefined; locale = pending.shift()) {
        const target = `project=${projectKey} version=${version.version} locale=${locale}`
        try {
          await this.translateInto(projectKey, versionId, locale, fields)
          this.logger.log(`[auto-translate] done ${target}`)
        } catch (error) {
          this.logger.warn(`[auto-translate] failed ${target}: ${describe(error)}`)
        }
      }
    }
    await Promise.all(Array.from({ length: CONCURRENCY }, worker))
  }

  private async translateInto(
    projectKey: string,
    versionId: string,
    locale: string,
    fields: { title: string; content: string },
  ): Promise<void> {
    const result = await this.translationService.translate(projectKey, {
      kind: "version",
      target_locale: locale,
      fields,
    })
    const title = result.fields.title?.trim() || null
    const content = result.fields.content?.trim() || null
    if (!title && !content) {
      throw new Error("model returned an empty translation")
    }

    // 翻译期间管理员可能已手动存过这个语言，skipDuplicates 保证人写的译文不被覆盖。
    await this.prisma.versionTranslation.createMany({
      data: [{ versionId, locale: result.locale, title, content }],
      skipDuplicates: true,
    })
  }
}

function describe(error: unknown): string {
  return error instanceof Error ? error.message : String(error)
}
