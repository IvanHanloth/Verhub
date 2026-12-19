"use client"

import * as React from "react"
import { Languages, Loader2 } from "lucide-react"
import { toast } from "sonner"

import { Button } from "@workspace/ui/components/button"

import { getErrorMessage } from "@/lib/error-utils"
import { useConfirm } from "@/components/common/confirm-dialog"
import { getSessionToken } from "@/lib/auth-session"
import {
  getTranslationConfig,
  translateContent,
  type TranslationKind,
  type TranslationResult,
} from "@/lib/translation-api"

/**
 * AI 翻译：把默认内容整条译进各语言页签的**草稿**，不落库 —— 机器译文要由人过一眼，
 * 保存仍走各自表单原有的提交路径。翻译状态按语言各自独立，多个语言可同时进行。
 *
 * 未配置或未启用时按钮不渲染：点了才被告知没配是最烦人的一种反馈。
 */

/**
 * 实例是否开着 AI 翻译。挂了翻译按钮的页面拉一次，下发给各个按钮 ——
 * 每个按钮各拉一遍会在打开弹窗时打出一串重复请求。
 */
export function useTranslationEnabled(token: string): boolean {
  const [enabled, setEnabled] = React.useState(false)

  React.useEffect(() => {
    if (!token) {
      setEnabled(false)
      return
    }

    const controller = new AbortController()
    getTranslationConfig(token, controller.signal)
      .then((view) => setEnabled(view.enabled && view.configured))
      // 拉不到只是不显示翻译按钮，不该打扰正在编辑内容的人——静默退化。
      .catch(() => {
        if (!controller.signal.aborted) {
          setEnabled(false)
        }
      })

    return () => {
      controller.abort()
    }
  }, [token])

  return enabled
}

/** 「翻译全部语言」同时发出的请求数。再多容易撞上游的并发限制。 */
const TRANSLATE_ALL_CONCURRENCY = 5

export type ContentTranslation = {
  /** 功能未启用或没有项目时为 false，按钮不渲染。 */
  available: boolean
  /** 任一语言正在翻译。此时不该允许保存，否则在途的译文会丢。 */
  busy: boolean
  isBusy: (locale: string) => boolean
  translate: (locale: string) => Promise<void>
  translateAll: (locales: string[]) => Promise<void>
}

/**
 * 一份表单的翻译任务。挂在整个表单的生命周期上而不是单个语言页签上，
 * 切换页签不影响在途的翻译。
 *
 * projectKey 变化或组件卸载时放弃在途请求，避免译文写进下一次打开的表单。
 */
export function useContentTranslation({
  enabled,
  projectKey,
  kind,
  source,
  hasDraft,
  onTranslated,
  onBusyChange,
}: {
  /** 来自 useTranslationEnabled。 */
  enabled: boolean
  projectKey: string | null
  kind: TranslationKind
  /** 待译的默认内容，值为空的字段会被后端丢弃。 */
  source: Record<string, string>
  /** 该语言下已有草稿。 */
  hasDraft: (locale: string) => boolean
  /** 译文回填。只有模型真的给出的字段会出现在参数里；须用函数式 setState 合并。 */
  onTranslated: (locale: string, fields: Record<string, string>) => void
  onBusyChange?: (busy: boolean) => void
}): ContentTranslation {
  const confirm = useConfirm()
  const [busyLocales, setBusyLocales] = React.useState<ReadonlySet<string>>(new Set())
  const controllerRef = React.useRef<AbortController | null>(null)
  const busy = busyLocales.size > 0

  React.useEffect(() => {
    const controller = new AbortController()
    controllerRef.current = controller
    return () => {
      controller.abort()
      setBusyLocales(new Set())
    }
  }, [projectKey])

  React.useEffect(() => {
    onBusyChange?.(busy)
    return () => onBusyChange?.(false)
  }, [busy, onBusyChange])

  /** 翻译若干语言，逐个回填。返回各语言的结果；中途被放弃时返回 null。 */
  async function run(locales: string[], token: string) {
    const signal = controllerRef.current?.signal
    if (!signal || signal.aborted) {
      return null
    }

    setBusyLocales((prev) => new Set([...prev, ...locales]))
    const queue = [...locales]
    const done: TranslationResult[] = []
    const failed: Array<{ locale: string; message: string }> = []

    async function worker() {
      for (let locale = queue.shift(); locale !== undefined; locale = queue.shift()) {
        const target = locale
        try {
          const result = await translateContent(
            token,
            projectKey!,
            { kind, target_locale: target, fields: source },
            signal,
          )
          if (signal!.aborted) {
            return
          }
          onTranslated(target, result.fields)
          done.push(result)
        } catch (error) {
          if (signal!.aborted) {
            return
          }
          failed.push({ locale: target, message: getErrorMessage(error) })
        }
        setBusyLocales((prev) => new Set([...prev].filter((item) => item !== target)))
      }
    }

    await Promise.all(
      Array.from({ length: Math.min(TRANSLATE_ALL_CONCURRENCY, locales.length) }, worker),
    )
    return signal.aborted ? null : { done, failed }
  }

  /** 前置检查，通过则返回登录凭据。 */
  function prepare(): string | null {
    if (!Object.values(source).some((value) => value.trim())) {
      toast.error("默认内容是空的，没有可翻译的文字。")
      return null
    }
    const token = getSessionToken().trim()
    if (!token) {
      toast.error("请先登录后再操作。")
      return null
    }
    return token
  }

  async function translate(locale: string) {
    const token = prepare()
    if (!token) {
      return
    }

    if (hasDraft(locale)) {
      const confirmed = await confirm({
        title: "覆盖当前译文",
        description: `${locale} 下已经填了内容，AI 翻译会覆盖掉。确认继续？`,
        confirmLabel: "翻译并覆盖",
      })
      if (!confirmed) {
        return
      }
    }

    const outcome = await run([locale], token)
    for (const result of outcome?.done ?? []) {
      toast.success(`已用 ${result.model} 译成 ${result.locale}，请检查后再保存。`)
    }
    for (const item of outcome?.failed ?? []) {
      toast.error(`${item.locale} 翻译失败：${item.message}`)
    }
  }

  /** 只译还没填内容的语言；全都填过时，确认后整体覆盖。 */
  async function translateAll(locales: string[]) {
    const token = prepare()
    if (!token) {
      return
    }

    const idle = locales.filter((locale) => !busyLocales.has(locale))
    let targets = idle.filter((locale) => !hasDraft(locale))
    if (targets.length === 0) {
      if (idle.length === 0) {
        return
      }
      const confirmed = await confirm({
        title: "覆盖全部译文",
        description: `${idle.join("、")} 都已经填了内容，AI 翻译会全部覆盖掉。确认继续？`,
        confirmLabel: "翻译并覆盖",
      })
      if (!confirmed) {
        return
      }
      targets = idle
    }

    const skipped = idle.filter((locale) => !targets.includes(locale))
    const outcome = await run(targets, token)
    if (!outcome) {
      return
    }
    if (outcome.done.length > 0) {
      const names = outcome.done.map((item) => item.locale).join("、")
      const note = skipped.length > 0 ? `已有内容的 ${skipped.join("、")} 未改动。` : ""
      toast.success(`已译成 ${names}，请检查后统一保存。${note}`)
    }
    for (const item of outcome.failed) {
      toast.error(`${item.locale} 翻译失败：${item.message}`)
    }
  }

  return {
    available: enabled && Boolean(projectKey),
    busy,
    isBusy: (locale) => busyLocales.has(locale),
    translate,
    translateAll,
  }
}

/** 当前语言页签上的「AI 翻译」按钮，只反映这一个语言的状态。 */
export function TranslateButton({
  translation,
  locale,
}: {
  translation: ContentTranslation
  /** 目标语言，必须是项目已注册的。 */
  locale: string
}) {
  if (!translation.available || !locale) {
    return null
  }

  const busy = translation.isBusy(locale)
  return (
    <Button
      type="button"
      variant="outline"
      size="sm"
      disabled={busy}
      onClick={() => void translation.translate(locale)}
      title="用 AI 把默认内容译成当前语言，填进下面的输入框"
    >
      {busy ? <Loader2 className="size-4 animate-spin" /> : <Languages className="size-4" />}
      {busy ? "翻译中..." : "AI 翻译"}
    </Button>
  )
}

/** 一次翻译全部注册语言。只有一个语言时不渲染，页签上的按钮已经够用。 */
export function TranslateAllButton({
  translation,
  locales,
}: {
  translation: ContentTranslation
  locales: Array<{ locale: string }>
}) {
  if (!translation.available || locales.length < 2) {
    return null
  }

  const codes = locales.map((item) => item.locale)
  const remaining = codes.filter((locale) => translation.isBusy(locale)).length
  return (
    <div className="flex flex-wrap items-center justify-end gap-2">
      {remaining > 0 ? (
        <span className="text-xs text-slate-500 dark:text-slate-400" role="status">
          还有 {remaining} 个语言正在翻译，全部完成后即可保存
        </span>
      ) : null}
      <Button
        type="button"
        variant="outline"
        size="sm"
        disabled={remaining === codes.length}
        onClick={() => void translation.translateAll(codes)}
        title="同时把默认内容译成所有还没填内容的语言，填进各自的输入框"
      >
        <Languages className="size-4" />
        翻译全部语言
      </Button>
    </div>
  )
}

/** 语言页签上的翻译中标记。 */
export function translatingIcon(translation: ContentTranslation, locale: string): React.ReactNode {
  return translation.isBusy(locale) ? (
    <Loader2 className="size-3.5 animate-spin" aria-hidden="true" />
  ) : undefined
}
