"use client"

import * as React from "react"
import { ArrowDown, ArrowUp, Plus, Trash2 } from "lucide-react"

import { Button } from "@workspace/ui/components/button"

import { FIELD_CLASS, LabeledField } from "@/components/common/settings-fields"
import {
  SURVEY_QUESTION_TYPES,
  SURVEY_QUESTION_TYPE_LABELS,
  type SurveyQuestionType,
} from "@/lib/surveys-api"

import {
  CheckboxInput,
  FormSection,
  NumberInput,
  TextInput,
  type SetForm,
} from "./survey-form-controls"
import {
  MAX_OPTIONS,
  MAX_QUESTIONS,
  MIN_OPTIONS,
  createOption,
  createQuestion,
  moveItem,
  type OptionDraft,
  type QuestionDraft,
  type SurveyFormState,
} from "./survey-form-utils"

/** 上移、下移、删除三个图标按钮，题目与选项共用。 */
function ItemActions({
  name,
  index,
  total,
  canRemove,
  disabled,
  onMove,
  onRemove,
}: {
  /** 读屏用的名字，如「第 1 题」。 */
  name: string
  index: number
  total: number
  canRemove: boolean
  disabled: boolean
  onMove: (step: -1 | 1) => void
  onRemove: () => void
}) {
  return (
    <div className="flex shrink-0 gap-1">
      <Button
        type="button"
        size="icon-sm"
        variant="ghost"
        aria-label={`上移${name}`}
        title="上移"
        disabled={disabled || index === 0}
        onClick={() => onMove(-1)}
      >
        <ArrowUp className="size-4" />
      </Button>
      <Button
        type="button"
        size="icon-sm"
        variant="ghost"
        aria-label={`下移${name}`}
        title="下移"
        disabled={disabled || index === total - 1}
        onClick={() => onMove(1)}
      >
        <ArrowDown className="size-4" />
      </Button>
      <Button
        type="button"
        size="icon-sm"
        variant="ghost"
        aria-label={`删除${name}`}
        title="删除"
        disabled={disabled || !canRemove}
        onClick={onRemove}
      >
        <Trash2 className="size-4" />
      </Button>
    </div>
  )
}

function OptionsEditor({
  options,
  locked,
  onChange,
}: {
  options: OptionDraft[]
  locked: boolean
  onChange: (options: OptionDraft[]) => void
}) {
  function update(index: number, patch: Partial<OptionDraft>) {
    onChange(options.map((option, i) => (i === index ? { ...option, ...patch } : option)))
  }

  return (
    <div role="group" aria-label="选项" className="space-y-2">
      <p className="text-sm text-slate-700 dark:text-slate-300">选项（右侧为答案里记录的 key）</p>
      {options.map((option, index) => (
        <div key={option.uid} className="flex items-center gap-2">
          <input
            type="text"
            aria-label={`选项 ${index + 1} 文字`}
            placeholder={`选项 ${index + 1}`}
            value={option.label}
            maxLength={100}
            onChange={(event) => update(index, { label: event.target.value })}
            className={FIELD_CLASS}
          />
          <div className="w-24 shrink-0 sm:w-36">
            <input
              type="text"
              aria-label={`选项 ${index + 1} key`}
              value={option.key}
              maxLength={32}
              disabled={locked}
              onChange={(event) => update(index, { key: event.target.value })}
              className={`${FIELD_CLASS} font-mono`}
            />
          </div>
          <ItemActions
            name={`选项 ${index + 1}`}
            index={index}
            total={options.length}
            canRemove={options.length > MIN_OPTIONS}
            disabled={locked}
            onMove={(step) => onChange(moveItem(options, index, step))}
            onRemove={() => onChange(options.filter((_, i) => i !== index))}
          />
        </div>
      ))}
      <Button
        type="button"
        variant="outline"
        size="sm"
        disabled={locked || options.length >= MAX_OPTIONS}
        onClick={() => onChange([...options, createOption(options.map((option) => option.key))])}
      >
        <Plus className="size-4" />
        添加选项
      </Button>
    </div>
  )
}

/** 随题型变化的那部分字段。 */
function TypeFields({
  question,
  locked,
  onChange,
}: {
  question: QuestionDraft
  locked: boolean
  onChange: (patch: Partial<QuestionDraft>) => void
}) {
  if (question.type === "boolean") {
    return (
      <div className="grid gap-3 sm:grid-cols-2">
        <TextInput
          label="「是」的文字"
          placeholder="是"
          maxLength={50}
          value={question.true_label}
          onChange={(true_label) => onChange({ true_label })}
        />
        <TextInput
          label="「否」的文字"
          placeholder="否"
          maxLength={50}
          value={question.false_label}
          onChange={(false_label) => onChange({ false_label })}
        />
      </div>
    )
  }

  if (question.type === "rating") {
    return (
      <div className="grid gap-3 sm:grid-cols-2">
        <LabeledField label="最低分">
          <select
            value={question.min}
            disabled={locked}
            onChange={(event) => onChange({ min: event.target.value })}
            className={FIELD_CLASS}
          >
            <option value="0">0</option>
            <option value="1">1</option>
          </select>
        </LabeledField>
        <LabeledField label="最高分" hint="0 到 10 分时，结果里会给出 NPS。">
          <select
            value={question.max}
            disabled={locked}
            onChange={(event) => onChange({ max: event.target.value })}
            className={FIELD_CLASS}
          >
            {Array.from({ length: 9 }, (_, index) => String(index + 2)).map((value) => (
              <option key={value} value={value}>
                {value}
              </option>
            ))}
          </select>
        </LabeledField>
        <TextInput
          label="最低分说明"
          placeholder="例如：非常不满意"
          maxLength={50}
          value={question.min_label}
          onChange={(min_label) => onChange({ min_label })}
        />
        <TextInput
          label="最高分说明"
          placeholder="例如：非常满意"
          maxLength={50}
          value={question.max_label}
          onChange={(max_label) => onChange({ max_label })}
        />
      </div>
    )
  }

  if (question.type === "text") {
    return (
      <div className="grid gap-3 sm:grid-cols-2">
        <NumberInput
          label="字数上限"
          hint="1 到 1000。"
          disabled={locked}
          value={question.max_length}
          onChange={(max_length) => onChange({ max_length })}
        />
        <TextInput
          label="输入框提示"
          maxLength={100}
          value={question.placeholder}
          onChange={(placeholder) => onChange({ placeholder })}
        />
      </div>
    )
  }

  return (
    <div className="space-y-3">
      <OptionsEditor
        options={question.options}
        locked={locked}
        onChange={(options) => onChange({ options })}
      />
      {question.type === "multiple_choice" ? (
        <NumberInput
          label="最多可选"
          hint="留空表示不限。"
          placeholder="不限"
          disabled={locked}
          value={question.max_selections}
          onChange={(max_selections) => onChange({ max_selections })}
        />
      ) : null}
      <CheckboxInput
        label="随机排列选项（同一个人每次看到的顺序不变）"
        disabled={locked}
        checked={question.shuffle}
        onChange={(shuffle) => onChange({ shuffle })}
      />
    </div>
  )
}

function QuestionEditor({
  question,
  index,
  total,
  locked,
  onChange,
  onMove,
  onRemove,
}: {
  question: QuestionDraft
  index: number
  total: number
  locked: boolean
  onChange: (patch: Partial<QuestionDraft>) => void
  onMove: (step: -1 | 1) => void
  onRemove: () => void
}) {
  const name = `第 ${index + 1} 题`

  /** 在文本题与其他题型之间切换时，必答回到目标题型的默认值：文本题选答，其余必答。 */
  function changeType(type: SurveyQuestionType) {
    const isText = type === "text"
    onChange((question.type === "text") === isText ? { type } : { type, required: !isText })
  }

  return (
    <div
      role="group"
      aria-label={name}
      className="space-y-3 rounded-lg border border-slate-900/10 p-3 dark:border-white/10"
    >
      <div className="flex items-center justify-between gap-2">
        <p className="text-sm font-medium">{name}</p>
        <ItemActions
          name={name}
          index={index}
          total={total}
          canRemove={total > 1}
          disabled={locked}
          onMove={onMove}
          onRemove={onRemove}
        />
      </div>

      <TextInput
        label="题目"
        maxLength={200}
        value={question.title}
        onChange={(title) => onChange({ title })}
      />
      <TextInput
        label="补充说明"
        hint="选填，显示在题目下方。"
        maxLength={500}
        value={question.description}
        onChange={(description) => onChange({ description })}
      />

      <div className="grid gap-3 sm:grid-cols-2">
        <LabeledField label="题型">
          <select
            value={question.type}
            disabled={locked}
            onChange={(event) => changeType(event.target.value as SurveyQuestionType)}
            className={FIELD_CLASS}
          >
            {SURVEY_QUESTION_TYPES.map((type) => (
              <option key={type} value={type}>
                {SURVEY_QUESTION_TYPE_LABELS[type]}
              </option>
            ))}
          </select>
        </LabeledField>
        <TextInput
          label="题目 key"
          hint="提交答案时用它标识这一题。"
          maxLength={32}
          disabled={locked}
          value={question.key}
          onChange={(key) => onChange({ key })}
        />
      </div>

      <TypeFields question={question} locked={locked} onChange={onChange} />

      <CheckboxInput
        label="必答"
        disabled={locked}
        checked={question.required}
        onChange={(required) => onChange({ required })}
      />
    </div>
  )
}

/** 题目分区。locked 时只能改文字，增删、排序与取值范围全部禁用。 */
export function SurveyQuestionFields({
  form,
  setForm,
  locked,
  onDuplicate,
}: {
  form: SurveyFormState
  setForm: SetForm<SurveyFormState>
  locked: boolean
  /** 锁定提示里的「复制成新调查」。 */
  onDuplicate?: () => void
}) {
  function setQuestions(update: (questions: QuestionDraft[]) => QuestionDraft[]) {
    setForm((prev) => ({ ...prev, questions: update(prev.questions) }))
  }

  return (
    <FormSection title="题目" description={`1 到 ${MAX_QUESTIONS} 道。发布之后只能改文字。`}>
      {locked ? (
        <div
          role="note"
          className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-amber-500/40 bg-amber-500/10 px-3 py-2 text-xs text-amber-700 dark:text-amber-300"
        >
          <span>
            这份调查已经发布过，题型、选项和顺序不能再改，文字仍可修改。需要换题请复制成新调查。
          </span>
          {onDuplicate ? (
            <Button type="button" size="sm" variant="outline" onClick={onDuplicate}>
              复制成新调查
            </Button>
          ) : null}
        </div>
      ) : null}

      {form.questions.map((question, index) => (
        <QuestionEditor
          key={question.uid}
          question={question}
          index={index}
          total={form.questions.length}
          locked={locked}
          onChange={(patch) =>
            setQuestions((questions) =>
              questions.map((item) => (item.uid === question.uid ? { ...item, ...patch } : item)),
            )
          }
          onMove={(step) => setQuestions((questions) => moveItem(questions, index, step))}
          onRemove={() =>
            setQuestions((questions) => questions.filter((item) => item.uid !== question.uid))
          }
        />
      ))}

      <Button
        type="button"
        variant="outline"
        size="sm"
        disabled={locked || form.questions.length >= MAX_QUESTIONS}
        onClick={() => {
          const question = createQuestion(form.questions.map((item) => item.key))
          setQuestions((questions) => [...questions, question])
        }}
      >
        <Plus className="size-4" />
        添加题目
      </Button>
    </FormSection>
  )
}
