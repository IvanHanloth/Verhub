"use client"

import * as React from "react"
import { Plus, X } from "lucide-react"

import { Button } from "@workspace/ui/components/button"

import { SegmentedButton, SegmentedGroup } from "@/components/common/settings-fields"
import {
  definitionLabel,
  fieldClass,
  useEventDefinitions,
} from "@/components/events/event-controls"
import type { EventRange } from "@/lib/events-api"
import {
  SURVEY_TRIGGER_LABELS,
  SURVEY_TRIGGER_TYPES,
  type SurveyTriggerType,
} from "@/lib/surveys-api"

import { FormSection, NumberInput, TextInput, type SetForm } from "./survey-form-controls"
import {
  MAX_TRIGGER_PROPERTIES,
  RESERVED_EVENT_NAMES,
  nextUid,
  type PropertyDraft,
  type SurveyFormState,
} from "./survey-form-utils"

const TRIGGER_HINTS: Record<SurveyTriggerType, string> = {
  startup: "应用启动后自动弹出。",
  event: "用户触发指定事件时自动弹出。",
  manual: "不自动弹出，由应用用 getSurvey(key) 主动取，适合放在「意见反馈」一类的入口。",
}

/** 事件清单的查询区间，空对象即用后端默认值。引用须稳定，否则会反复请求。 */
const DEFAULT_RANGE: EventRange = {}

function PropertyEditor({
  properties,
  onChange,
}: {
  properties: PropertyDraft[]
  onChange: (properties: PropertyDraft[]) => void
}) {
  function update(uid: string, patch: Partial<PropertyDraft>) {
    onChange(properties.map((item) => (item.uid === uid ? { ...item, ...patch } : item)))
  }

  return (
    <div role="group" aria-label="属性条件" className="space-y-2">
      <div className="flex items-center justify-between gap-2">
        <p className="text-sm text-slate-700 dark:text-slate-300">属性条件（全部满足才算）</p>
        <Button
          type="button"
          variant="ghost"
          size="sm"
          disabled={properties.length >= MAX_TRIGGER_PROPERTIES}
          onClick={() =>
            onChange([...properties, { uid: nextUid(), name: "", type: "string", value: "" }])
          }
        >
          <Plus className="size-3.5" />
          添加条件
        </Button>
      </div>
      {properties.length === 0 ? (
        <p className="text-xs text-slate-500 dark:text-slate-400">没有条件，事件每次上报都算。</p>
      ) : null}
      {properties.map((item) => (
        <div key={item.uid} className="flex flex-wrap items-center gap-2">
          <input
            type="text"
            aria-label="属性名"
            placeholder="属性名，如 plan"
            value={item.name}
            onChange={(event) => update(item.uid, { name: event.target.value })}
            className={`${fieldClass} w-40`}
          />
          <select
            aria-label="值类型"
            value={item.type}
            onChange={(event) => {
              const type = event.target.value as PropertyDraft["type"]
              update(item.uid, { type, value: type === "boolean" ? "true" : "" })
            }}
            className={fieldClass}
          >
            <option value="string">文本</option>
            <option value="number">数字</option>
            <option value="boolean">布尔</option>
          </select>
          {item.type === "boolean" ? (
            <select
              aria-label="属性值"
              value={item.value}
              onChange={(event) => update(item.uid, { value: event.target.value })}
              className={fieldClass}
            >
              <option value="true">true</option>
              <option value="false">false</option>
            </select>
          ) : (
            <input
              type="text"
              aria-label="属性值"
              placeholder="等于"
              value={item.value}
              onChange={(event) => update(item.uid, { value: event.target.value })}
              className={`${fieldClass} w-44`}
            />
          )}
          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            aria-label="删除该条件"
            onClick={() => onChange(properties.filter((other) => other.uid !== item.uid))}
          >
            <X className="size-3.5" />
          </Button>
        </div>
      ))}
    </div>
  )
}

/** 事件名输入框，下拉建议来自已登记的事件，也可以填还没上报过的名字。 */
function EventNameInput({
  projectKey,
  value,
  onChange,
}: {
  projectKey: string
  value: string
  onChange: (value: string) => void
}) {
  const listId = React.useId()
  const { definitions, error } = useEventDefinitions(projectKey, DEFAULT_RANGE)

  return (
    <div>
      <TextInput
        label="事件名"
        placeholder="例如：export_finished"
        hint={error ? "事件清单没拉到，可以直接填写。" : "可从已上报的事件里选，也可以直接填写。"}
        maxLength={64}
        autoComplete="off"
        list={listId}
        value={value}
        onChange={onChange}
      />
      <datalist id={listId}>
        {definitions
          .filter((item) => !RESERVED_EVENT_NAMES.includes(item.name))
          .map((item) => (
            <option key={item.event_definition_id} value={item.name}>
              {definitionLabel(item)}
            </option>
          ))}
      </datalist>
    </div>
  )
}

/** 触发分区：何时把调查弹给用户。 */
export function SurveyTriggerFields({
  form,
  setForm,
  projectKey,
}: {
  form: SurveyFormState
  setForm: SetForm<SurveyFormState>
  projectKey: string
}) {
  function patch(next: Partial<SurveyFormState>) {
    setForm((prev) => ({ ...prev, ...next }))
  }

  return (
    <FormSection title="什么时候弹出" description={TRIGGER_HINTS[form.trigger_type]}>
      <SegmentedGroup className="flex w-full flex-wrap text-sm">
        {SURVEY_TRIGGER_TYPES.map((type) => (
          <SegmentedButton
            key={type}
            grow
            active={form.trigger_type === type}
            onClick={() => patch({ trigger_type: type })}
            label={SURVEY_TRIGGER_LABELS[type]}
          />
        ))}
      </SegmentedGroup>

      {form.trigger_type === "event" ? (
        <>
          <div className="grid gap-3 sm:grid-cols-2">
            <EventNameInput
              projectKey={projectKey}
              value={form.trigger_event}
              onChange={(trigger_event) => patch({ trigger_event })}
            />
            <NumberInput
              label="第几次发生时弹出"
              hint="1 到 100，按每个用户累计。"
              value={form.trigger_count}
              onChange={(trigger_count) => patch({ trigger_count })}
            />
          </div>
          <PropertyEditor
            properties={form.trigger_properties}
            onChange={(trigger_properties) => patch({ trigger_properties })}
          />
        </>
      ) : null}

      {form.trigger_type !== "manual" ? (
        <NumberInput
          label="延迟（秒）"
          hint="满足条件后等多久再弹出，0 到 600。"
          value={form.delay_seconds}
          onChange={(delay_seconds) => patch({ delay_seconds })}
        />
      ) : null}
    </FormSection>
  )
}
