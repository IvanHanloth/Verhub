"use client"

import * as React from "react"
import { ChevronDown, ChevronRight } from "lucide-react"

import { FIELD_CLASS, LabeledField } from "@/components/common/settings-fields"

/** 调查编辑器各分区共用的表单零件。 */

export type SetForm<T> = React.Dispatch<React.SetStateAction<T>>

/** 带标题的单行输入。 */
export function TextInput({
  label,
  hint,
  value,
  onChange,
  type = "text",
  ...rest
}: {
  label: React.ReactNode
  hint?: React.ReactNode
  value: string
  onChange: (value: string) => void
} & Omit<React.ComponentProps<"input">, "value" | "onChange" | "className">) {
  return (
    <LabeledField label={label} hint={hint}>
      <input
        {...rest}
        type={type}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        className={FIELD_CLASS}
      />
    </LabeledField>
  )
}

/** 整数输入，移动端弹数字键盘；合法性由表单校验统一提示。 */
export function NumberInput(
  props: Omit<React.ComponentProps<typeof TextInput>, "type" | "inputMode">,
) {
  return <TextInput {...props} inputMode="numeric" autoComplete="off" />
}

export function CheckboxInput({
  label,
  checked,
  onChange,
  disabled,
}: {
  label: React.ReactNode
  checked: boolean
  onChange: (checked: boolean) => void
  disabled?: boolean
}) {
  return (
    <label className="inline-flex items-center gap-2 text-sm text-slate-700 dark:text-slate-300">
      <input
        type="checkbox"
        checked={checked}
        disabled={disabled}
        onChange={(event) => onChange(event.target.checked)}
        className="size-4"
      />
      {label}
    </label>
  )
}

/** 一组复选框，选中项以数组存放。 */
export function CheckboxGroup<T extends string>({
  label,
  hint,
  options,
  value,
  onChange,
}: {
  label: string
  hint?: React.ReactNode
  options: Array<{ value: T; label: string }>
  value: T[]
  onChange: (value: T[]) => void
}) {
  return (
    <div role="group" aria-label={label} className="space-y-1.5">
      <p className="text-sm text-slate-700 dark:text-slate-300">{label}</p>
      <div className="flex flex-wrap gap-3">
        {options.map((option) => (
          <CheckboxInput
            key={option.value}
            label={option.label}
            checked={value.includes(option.value)}
            onChange={(checked) =>
              onChange(
                checked ? [...value, option.value] : value.filter((item) => item !== option.value),
              )
            }
          />
        ))}
      </div>
      {hint ? <p className="text-xs text-slate-500 dark:text-slate-400">{hint}</p> : null}
    </div>
  )
}

/** 编辑器里的一个分区。传 collapsible 时可折叠，折叠后内容不渲染。 */
export function FormSection({
  title,
  description,
  collapsible = false,
  defaultOpen = true,
  children,
}: {
  title: string
  description?: React.ReactNode
  collapsible?: boolean
  defaultOpen?: boolean
  children: React.ReactNode
}) {
  const [open, setOpen] = React.useState(defaultOpen)
  const expanded = !collapsible || open
  const Icon = open ? ChevronDown : ChevronRight

  return (
    <div className="space-y-3 rounded-xl border border-slate-900/15 p-4 dark:border-white/15">
      <div className="space-y-1">
        <h3 className="text-sm font-semibold">
          {collapsible ? (
            <button
              type="button"
              aria-expanded={open}
              onClick={() => setOpen((current) => !current)}
              className="inline-flex items-center gap-1"
            >
              <Icon className="size-4" aria-hidden />
              {title}
            </button>
          ) : (
            title
          )}
        </h3>
        {description ? (
          <p className="text-xs text-slate-500 dark:text-slate-400">{description}</p>
        ) : null}
      </div>
      {expanded ? children : null}
    </div>
  )
}
