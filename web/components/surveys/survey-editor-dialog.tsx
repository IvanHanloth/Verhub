"use client"

import * as React from "react"
import { Plus, Save } from "lucide-react"

import { AdminFormDialog } from "@/components/admin/admin-form-dialog"
import { useConfirm } from "@/components/common/confirm-dialog"
import { SegmentedButton, SegmentedGroup } from "@/components/common/settings-fields"
import type { ProjectLocaleItem } from "@/lib/projects-api"
import type { SurveyItem, SurveyMutationInput } from "@/lib/surveys-api"

import { CheckboxInput, FormSection, TextInput } from "./survey-form-controls"
import {
  MAX_DESCRIPTION_LENGTH,
  MAX_TITLE_LENGTH,
  createEmptyForm,
  toFormState,
  toMutationInput,
  toUpdateInput,
  validateSurveyForm,
} from "./survey-form-utils"
import { SurveyQuestionFields } from "./survey-question-fields"
import { SurveyTargetingFields } from "./survey-targeting-fields"
import { SurveyTranslationFields } from "./survey-translation-fields"
import { SurveyTriggerFields } from "./survey-trigger-fields"

/**
 * 新建 / 编辑调查的弹窗。survey 为 null 时是新建。
 *
 * 表单在挂载时按 survey 初始化，换一条编辑须换 key 重新挂载。
 */
export function SurveyEditorDialog({
  survey,
  projectKey,
  locales,
  submitting,
  onCreate,
  onUpdate,
  onDuplicate,
  onClose,
  onInvalid,
}: {
  survey: SurveyItem | null
  projectKey: string
  /** 项目注册的语言；null 表示还没拉到或拉取失败。 */
  locales: ProjectLocaleItem[] | null
  submitting: boolean
  onCreate: (input: SurveyMutationInput) => void
  onUpdate: (survey: SurveyItem, input: Partial<SurveyMutationInput>) => void
  onDuplicate: (survey: SurveyItem) => void
  onClose: () => void
  /** 校验没通过，参数是给用户看的原因。 */
  onInvalid: (message: string) => void
}) {
  const confirm = useConfirm()
  const [initial] = React.useState(() => (survey ? toFormState(survey) : createEmptyForm()))
  const [form, setForm] = React.useState(initial)
  const [publishNow, setPublishNow] = React.useState(false)
  // 默认内容页用空串标识，与任何真实 locale 都不会撞。
  const [activeLocale, setActiveLocale] = React.useState("")

  const registered = locales ?? []
  const currentLocale = registered.some((item) => item.locale === activeLocale) ? activeLocale : ""
  // 已注销语言的译文：仍存着，但不再生效，也没有页签可编辑。
  const orphanLocales =
    locales === null
      ? []
      : Object.keys(initial.translations).filter(
          (locale) => !locales.some((item) => item.locale === locale),
        )

  function handleSubmit() {
    const error = validateSurveyForm(form)
    if (error) {
      onInvalid(error)
      return
    }
    if (survey) {
      const registeredTags = locales ? locales.map((item) => item.locale) : null
      onUpdate(survey, toUpdateInput(form, initial, registeredTags))
      return
    }
    onCreate({ ...toMutationInput(form), status: publishNow ? "active" : "draft" })
  }

  /** 复制的是已保存的内容，有未保存的改动时先确认。 */
  async function handleDuplicate(source: SurveyItem) {
    if (JSON.stringify(form) !== JSON.stringify(initial)) {
      const confirmed = await confirm({
        title: "放弃未保存的修改？",
        description: "新调查会按已保存的内容复制，这里还没保存的改动会丢失。",
        confirmLabel: "放弃并复制",
        cancelLabel: "继续编辑",
        destructive: true,
      })
      if (!confirmed) {
        return
      }
    }
    onDuplicate(source)
  }

  return (
    <AdminFormDialog
      open
      onOpenChange={(open) => {
        if (!open) {
          onClose()
        }
      }}
      title={survey ? "编辑调查" : "新建调查"}
      description={
        survey
          ? "进行中的调查保存后即生效，已缓存清单的客户端要等下次刷新才会看到。"
          : "默认就是一份可用的评分调查，改好题目即可提交。"
      }
      submitLabel={survey ? "保存修改" : publishNow ? "创建并发布" : "创建草稿"}
      submitIcon={survey ? <Save className="size-4" /> : <Plus className="size-4" />}
      submitting={submitting}
      onSubmit={handleSubmit}
      formValue={form}
      footerExtra={
        survey ? null : (
          <CheckboxInput label="创建后立即发布" checked={publishNow} onChange={setPublishNow} />
        )
      }
    >
      {registered.length > 0 ? (
        <SegmentedGroup role="tablist" className="flex w-full flex-wrap text-sm">
          <SegmentedButton
            role="tab"
            grow
            active={currentLocale === ""}
            onClick={() => setActiveLocale("")}
            label="默认内容"
          />
          {registered.map((item) => (
            <SegmentedButton
              key={item.locale}
              role="tab"
              grow
              active={currentLocale === item.locale}
              onClick={() => setActiveLocale(item.locale)}
              label={item.label ? `${item.label}（${item.locale}）` : item.locale}
            />
          ))}
        </SegmentedGroup>
      ) : null}

      {orphanLocales.length > 0 ? (
        <p className="text-xs text-amber-700 dark:text-amber-300">
          {orphanLocales.join("、")} 已不在项目的语言清单里，译文暂不生效。这次若改动了译文或题目
          key，保存后这些译文会被移除。
        </p>
      ) : null}

      {currentLocale ? (
        <SurveyTranslationFields form={form} setForm={setForm} locale={currentLocale} />
      ) : (
        <>
          <FormSection title="基本信息">
            <TextInput
              label="调查标题"
              maxLength={MAX_TITLE_LENGTH}
              value={form.title}
              onChange={(title) => setForm((prev) => ({ ...prev, title }))}
            />
            <TextInput
              label="调查说明"
              hint="选填，显示在标题下方。"
              maxLength={MAX_DESCRIPTION_LENGTH}
              value={form.description}
              onChange={(description) => setForm((prev) => ({ ...prev, description }))}
            />
            <TextInput
              label="调查 key"
              hint="已自动生成，可以改成好记的名字。代码里用它取「主动入口」的调查，接入后不要再改。"
              maxLength={64}
              value={form.key}
              onChange={(key) => setForm((prev) => ({ ...prev, key }))}
            />
          </FormSection>

          <SurveyQuestionFields
            form={form}
            setForm={setForm}
            locked={survey?.questions_locked ?? false}
            onDuplicate={survey ? () => void handleDuplicate(survey) : undefined}
          />
          <SurveyTriggerFields form={form} setForm={setForm} projectKey={projectKey} />
          <SurveyTargetingFields form={form} setForm={setForm} locales={registered} />
        </>
      )}
    </AdminFormDialog>
  )
}
