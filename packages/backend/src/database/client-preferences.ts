import { BadRequestException } from "@nestjs/common"

import { matchRegisteredLocale, type RegisteredLocale } from "../common/locale"
import { toComparableVersionSortKey } from "../versions/version-comparator"
import type { PrismaService } from "./prisma.service"

/** 项目注册的全部语言，供 common/locale 的比对函数使用。 */
export function findRegisteredLocales(
  prisma: Pick<PrismaService, "projectLocale">,
  projectKey: string,
): Promise<RegisteredLocale[]> {
  return prisma.projectLocale.findMany({
    where: { projectKey },
    select: { locale: true, aliases: true },
  })
}

/**
 * 客户端上报的版本号 → 定长排序键。
 *
 * 先直接当可比较版本号换算；换算不了再去版本表按 version 精确查一次，取那条已经
 * 算好的排序键——客户端报的通常是展示用的版本号（可能带自家的命名习惯），
 * 不该要求它先自行换算成可比较版本号。两条路都不通就返回 null，等同没报版本号。
 */
export async function findClientVersionSortKey(
  prisma: Pick<PrismaService, "version">,
  projectKey: string,
  version: string | undefined,
): Promise<string | null> {
  const trimmed = version?.trim()
  if (!trimmed) {
    return null
  }

  const direct = toComparableVersionSortKey(trimmed)
  if (direct) {
    return direct
  }

  const record = await prisma.version.findFirst({
    where: { projectKey, version: trimmed },
    select: { comparableVersionSort: true },
  })

  return record?.comparableVersionSort ?? null
}

/**
 * 把提交的一组译文的语言归一到注册的主标签，并逐条交给 map 转换。
 * 未注册的语言与重复的语言直接 400，静默丢弃会让人以为存上了。
 */
export function mapTranslations<T extends { locale: string }, R>(
  registered: RegisteredLocale[],
  translations: T[],
  map: (item: T, locale: string) => R,
): R[] {
  const seen = new Set<string>()
  return translations.map((item) => {
    const locale = requireRegisteredLocale(registered, item.locale)
    if (seen.has(locale)) {
      throw new BadRequestException(`Duplicate translation for locale "${item.locale}"`)
    }
    seen.add(locale)
    return map(item, locale)
  })
}

/** 语言标签归一到注册的主标签；未注册抛 400。 */
export function requireRegisteredLocale(registered: RegisteredLocale[], locale: string): string {
  const canonical = matchRegisteredLocale(registered, locale)
  if (!canonical) {
    throw new BadRequestException(
      `Locale "${locale}" is not registered for this project. Register it first.`,
    )
  }
  return canonical
}
