"use client"

import * as React from "react"

import { TextInput, type SetForm } from "./survey-form-controls"
import {
  MAX_DESCRIPTION_LENGTH,
  MAX_TITLE_LENGTH,
  emptyTranslation,
  isChoice,
  translatableFields,
  type QuestionDraft,
  type QuestionTextField,
  type QuestionTranslationDraft,
  type SurveyFormState,
  type TranslationDraft,
} from "./survey-form-utils"

const FIELD_META: Record<QuestionTextField, { label: string; maxLength: number }> = {
  title: { label: "题目", maxLength: 200 },
  description: { label: "补充说明", maxLength: 500 },
  true_label: { label: "「是」的文字", maxLength: 50 },
  false_label: { label: "「否」的文字", maxLength: 50 },
  min_label: { label: "最低分说明", maxLength: 50 },
  max_label: { label: "最高分说明", maxLength: 50 },
  placeholder: { label: "输入框提示", maxLength: 100 },
}

function QuestionTranslation({
  question,
  index,
  draft,
  onChange,
}: {
  question: QuestionDraft
  index: number
  draft: QuestionTranslationDraft
  onChange: (patch: QuestionTranslationDraft) => void
}) {
  return (
    <div
      role="group"
      aria-label={`第 ${index + 1} 题译文`}
      className="space-y-3 rounded-lg border border-slate-900/10 p-3 dark:border-white/10"
    >
      <p className="text-sm font-medium">第 {index + 1} 题</p>
      {translatableFields(question.type).map((field) => (
        <TextInput
          key={field}
          label={FIELD_META[field].label}
          placeholder={question[field]}
          maxLength={FIELD_META[field].maxLength}
          value={draft[field] ?? ""}
          onChange={(value) => onChange({ [field]: value })}
        />
      ))}
      {isChoice(question.type)
        ? question.options.map((option, optionIndex) => (
            <TextInput
              key={option.uid}
              label={`选项 ${optionIndex + 1}`}
              placeholder={option.label}
              maxLength={100}
              value={draft.options?.[option.uid] ?? ""}
              onChange={(value) => onChange({ options: { ...draft.options, [option.uid]: value } })}
            />
          ))
        : null}
    </div>
  )
}

/** 某个语言页签的内容。输入框里的灰字是默认内容，留空即沿用。 */
export function SurveyTranslationFields({
  form,
  setForm,
  locale,
}: {
  form: SurveyFormState
  setForm: SetForm<SurveyFormState>
  locale: string
}) {
  const draft = form.translations[locale] ?? emptyTranslation

  function update(change: (current: TranslationDraft) => TranslationDraft) {
    setForm((prev) => ({
      ...prev,
      translations: {
        ...prev.translations,
        [locale]: change(prev.translations[locale] ?? emptyTranslation),
      },
    }))
  }

  return (
    <>
      <p className="text-xs text-slate-500 dark:text-slate-400">
        留空的字段沿用默认内容（输入框里的灰字）。触发与定向只在默认内容页设置，对所有语言生效。
      </p>
      <TextInput
        label="译文标题"
        placeholder={form.title}
        maxLength={MAX_TITLE_LENGTH}
        value={draft.title}
        onChange={(title) => update((current) => ({ ...current, title }))}
      />
      <TextInput
        label="译文说明"
        placeholder={form.description}
        maxLength={MAX_DESCRIPTION_LENGTH}
        value={draft.description}
        onChange={(description) => update((current) => ({ ...current, description }))}
      />
      {form.questions.map((question, index) => (
        <QuestionTranslation
          key={question.uid}
          question={question}
          index={index}
          draft={draft.questions[question.uid] ?? {}}
          onChange={(patch) =>
            update((current) => ({
              ...current,
              questions: {
                ...current.questions,
                [question.uid]: { ...current.questions[question.uid], ...patch },
              },
            }))
          }
        />
      ))}
    </>
  )
}
