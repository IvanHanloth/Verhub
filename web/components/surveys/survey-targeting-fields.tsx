"use client"

import * as React from "react"
import { X } from "lucide-react"

import { FIELD_CLASS, LabeledField } from "@/components/common/settings-fields"
import { regionLabel } from "@/lib/analytics-api"
import { countryOptions } from "@/lib/countries"
import { PLATFORM_OPTIONS } from "@/lib/platform"
import type { ProjectLocaleItem } from "@/lib/projects-api"

import {
  CheckboxGroup,
  FormSection,
  NumberInput,
  TextInput,
  type SetForm,
} from "./survey-form-controls"
import { hasTargeting, type SurveyFormState } from "./survey-form-utils"

/** 国家多选：下拉里选一个加一个，已选的以标签列出。 */
function CountryPicker({
  value,
  onChange,
}: {
  value: string[]
  onChange: (value: string[]) => void
}) {
  return (
    <div className="space-y-1.5">
      <LabeledField
        label="国家 / 地区"
        hint="按 IP 归属地判断，定位不到的用户不会看到。不选表示不限。"
      >
        <select
          value=""
          onChange={(event) => {
            if (event.target.value) {
              onChange([...value, event.target.value])
            }
          }}
          className={FIELD_CLASS}
        >
          <option value="">{value.length > 0 ? "继续添加…" : "不限"}</option>
          {countryOptions()
            .filter((option) => !value.includes(option.value))
            .map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}（{option.value}）
              </option>
            ))}
        </select>
      </LabeledField>
      {value.length > 0 ? (
        <ul aria-label="已选国家 / 地区" className="flex flex-wrap gap-1.5">
          {value.map((code) => (
            <li
              key={code}
              className="inline-flex items-center gap-1 rounded-md bg-slate-900/8 px-2 py-0.5 text-xs dark:bg-white/15"
            >
              {regionLabel(code)}
              <button
                type="button"
                aria-label={`移除${regionLabel(code)}`}
                onClick={() => onChange(value.filter((item) => item !== code))}
              >
                <X className="size-3" />
              </button>
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  )
}

/** 定向分区：弹给哪些用户、收多少份、什么时间段。设过条件时默认展开。 */
export function SurveyTargetingFields({
  form,
  setForm,
  locales,
}: {
  form: SurveyFormState
  setForm: SetForm<SurveyFormState>
  locales: ProjectLocaleItem[]
}) {
  function patch(next: Partial<SurveyFormState>) {
    setForm((prev) => ({ ...prev, ...next }))
  }

  // 已选但后来注销的语言也要列出来，否则没法取消。
  const localeOptions = [
    ...locales.map((item) => ({
      value: item.locale,
      label: item.label ? `${item.label}（${item.locale}）` : item.locale,
    })),
    ...form.locales
      .filter((locale) => !locales.some((item) => item.locale === locale))
      .map((locale) => ({ value: locale, label: `${locale}（未注册）` })),
  ]

  return (
    <FormSection
      title="弹给谁"
      description="默认弹给所有人。设了某项条件后，没上报该项信息的客户端不会弹出。"
      collapsible
      defaultOpen={hasTargeting(form)}
    >
      <CheckboxGroup
        label="平台"
        hint="不勾选表示全部平台。"
        options={PLATFORM_OPTIONS}
        value={form.platforms}
        onChange={(platforms) => patch({ platforms })}
      />

      <div className="grid gap-3 sm:grid-cols-2">
        <TextInput
          label="最低版本"
          hint="含这个版本，留空不限。"
          placeholder="例如：2.0.0"
          maxLength={64}
          value={form.min_comparable_version}
          onChange={(min_comparable_version) => patch({ min_comparable_version })}
        />
        <TextInput
          label="最高版本"
          hint="含这个版本，留空不限。"
          placeholder="例如：2.9.9"
          maxLength={64}
          value={form.max_comparable_version}
          onChange={(max_comparable_version) => patch({ max_comparable_version })}
        />
      </div>

      {localeOptions.length > 0 ? (
        <CheckboxGroup
          label="语言"
          hint="不勾选表示全部语言。"
          options={localeOptions}
          value={form.locales}
          onChange={(next) => patch({ locales: next })}
        />
      ) : (
        <p className="text-xs text-slate-500 dark:text-slate-400">
          在项目设置里注册语言后，可以按语言定向并填写译文。
        </p>
      )}

      <CountryPicker value={form.countries} onChange={(countries) => patch({ countries })} />

      <div className="grid gap-3 sm:grid-cols-2">
        <NumberInput
          label="抽样比例（%）"
          hint="1 到 100，同一个用户的抽样结果不变。"
          value={form.sample_percent}
          onChange={(sample_percent) => patch({ sample_percent })}
        />
        <NumberInput
          label="答卷上限"
          hint="收满后自动结束，留空不限。"
          placeholder="不限"
          value={form.max_responses}
          onChange={(max_responses) => patch({ max_responses })}
        />
        <TextInput
          label="开始时间"
          hint="留空表示发布后立即开始。"
          type="datetime-local"
          value={form.starts_at}
          onChange={(starts_at) => patch({ starts_at })}
        />
        <TextInput
          label="结束时间"
          hint="留空表示一直收集。"
          type="datetime-local"
          value={form.ends_at}
          onChange={(ends_at) => patch({ ends_at })}
        />
      </div>
    </FormSection>
  )
}
