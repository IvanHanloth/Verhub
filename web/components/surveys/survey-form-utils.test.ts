import { describe, expect, it } from "vitest"

import {
  createEmptyForm,
  createQuestion,
  hasTargeting,
  moveItem,
  nextKey,
  toFormState,
  toMutationInput,
  toUpdateInput,
  validateSurveyForm,
  type SurveyFormState,
} from "./survey-form-utils"
import { buildSurvey } from "./survey-test-fixtures"

describe("表单与载荷互转", () => {
  it("新建的默认表单直接通过校验，且没有定向", () => {
    const form = createEmptyForm()

    expect(validateSurveyForm(form)).toBeNull()
    expect(hasTargeting(form)).toBe(false)
    expect(toMutationInput(form)).toMatchObject({
      questions: [{ key: "q1", type: "rating", required: true, min: 1, max: 5 }],
      trigger: { type: "startup", event: null, count: 1, properties: null, delay_seconds: 0 },
      platforms: [],
      countries: [],
      sample_percent: 100,
      max_responses: null,
      starts_at: null,
      ends_at: null,
      translations: [],
    })
  })

  it("读入再写出与接口返回的内容一致", () => {
    const survey = buildSurvey({
      trigger: {
        type: "event",
        event: "export_finished",
        count: 3,
        properties: { plan: "pro", size: 2.5, first: false },
        delay_seconds: 10,
      },
      platforms: ["windows"],
      min_comparable_version: "2.0.0",
      locales: ["en-US"],
      countries: ["CN", "JP"],
      sample_percent: 50,
      max_responses: 500,
      starts_at: 1774076400,
      ends_at: 1774162800,
      translations: [
        {
          locale: "en-US",
          title: "Satisfaction",
          description: null,
          questions: {
            score: { title: "Score?", min_label: "Bad" },
            features: { options: { sync: "Sync" } },
          },
        },
      ],
    })

    const payload = toMutationInput(toFormState(survey))

    expect(payload.questions).toEqual(survey.questions)
    expect(payload.trigger).toEqual(survey.trigger)
    expect(payload.translations).toEqual(survey.translations)
    expect(payload).toMatchObject({
      key: survey.key,
      platforms: survey.platforms,
      min_comparable_version: "2.0.0",
      max_comparable_version: null,
      locales: survey.locales,
      countries: survey.countries,
      sample_percent: 50,
      max_responses: 500,
      starts_at: survey.starts_at,
      ends_at: survey.ends_at,
    })
  })

  it("题目只带当前题型的字段，其他题型填过的内容不带出去", () => {
    const form = createEmptyForm()
    form.questions = [
      {
        ...createQuestion([], "boolean"),
        title: "喜欢吗？",
        true_label: " 喜欢 ",
        placeholder: "x",
      },
    ]

    expect(toMutationInput(form).questions).toEqual([
      {
        key: "q1",
        type: "boolean",
        title: "喜欢吗？",
        description: null,
        required: true,
        true_label: "喜欢",
        false_label: null,
      },
    ])
  })

  it("换成别的触发方式时清掉用不到的条件", () => {
    const form: SurveyFormState = {
      ...createEmptyForm(),
      trigger_event: "export",
      trigger_count: "3",
      trigger_properties: [{ uid: "p", name: "plan", type: "string", value: "pro" }],
      delay_seconds: "30",
    }

    expect(toMutationInput({ ...form, trigger_type: "manual" }).trigger).toEqual({
      type: "manual",
      event: null,
      count: 1,
      properties: null,
      delay_seconds: 0,
    })
    expect(toMutationInput({ ...form, trigger_type: "startup" }).trigger).toMatchObject({
      event: null,
      count: 1,
      properties: null,
      delay_seconds: 30,
    })
  })

  it("改题目 key 与调换顺序后，译文仍跟着原来的题目和选项", () => {
    const form = toFormState(
      buildSurvey({
        translations: [
          {
            locale: "en-US",
            title: null,
            description: null,
            questions: { features: { title: "Features?", options: { export: "Export" } } },
          },
        ],
      }),
    )
    form.questions = moveItem(
      form.questions.map((question) =>
        question.key === "features" ? { ...question, key: "usage" } : question,
      ),
      1,
      -1,
    )

    const payload = toMutationInput(form)

    expect(payload.questions.map((question) => question.key)).toEqual(["usage", "score", "comment"])
    expect(payload.translations).toEqual([
      {
        locale: "en-US",
        title: null,
        description: null,
        questions: { usage: { title: "Features?", options: { export: "Export" } } },
      },
    ])
  })

  it("什么都没填的语言不产生译文", () => {
    const form = createEmptyForm()
    form.translations = {
      "en-US": {
        title: " ",
        description: "",
        questions: { [form.questions[0]!.uid]: { title: "  " } },
      },
    }

    expect(toMutationInput(form).translations).toEqual([])
  })
})

describe("编辑载荷", () => {
  const survey = buildSurvey({
    starts_at: 1774076437,
    translations: [
      { locale: "en-US", title: "A", description: null, questions: null },
      { locale: "ja-JP", title: "B", description: null, questions: null },
    ],
  })

  it("译文和起止时间没动就不带", () => {
    const initial = toFormState(survey)
    const input = toUpdateInput({ ...initial, title: "新标题" }, initial, ["en-US"])

    expect(input.title).toBe("新标题")
    expect(input).not.toHaveProperty("translations")
    expect(input).not.toHaveProperty("starts_at")
    expect(input).not.toHaveProperty("ends_at")
  })

  it("清空时间发 null", () => {
    const initial = toFormState(survey)
    expect(toUpdateInput({ ...initial, starts_at: "" }, initial, null).starts_at).toBeNull()
  })

  it("译文有改动时去掉已注销的语言；语言清单没拉到则全部保留", () => {
    const initial = toFormState(survey)
    const form = {
      ...initial,
      translations: {
        ...initial.translations,
        "en-US": { ...initial.translations["en-US"]!, title: "A2" },
      },
    }

    expect(toUpdateInput(form, initial, ["en-US"]).translations).toEqual([
      { locale: "en-US", title: "A2", description: null, questions: null },
    ])
    expect(toUpdateInput(form, initial, null).translations).toHaveLength(2)
  })
})

describe("表单校验", () => {
  function check(patch: Partial<SurveyFormState>) {
    return validateSurveyForm({ ...createEmptyForm(), ...patch })
  }
  function checkQuestion(patch: Partial<SurveyFormState["questions"][number]>) {
    return check({ questions: [{ ...createQuestion([]), title: "题目", ...patch }] })
  }

  it.each([
    ["标题为空", { title: " " }, /标题/],
    ["key 含空格", { key: "my survey" }, /调查 key/],
    ["没有题目", { questions: [] }, /1-3 道/],
    ["延迟超限", { delay_seconds: "601" }, /延迟/],
    ["版本号不合法", { min_comparable_version: "abc" }, /最低版本/],
    ["抽样比例为 0", { sample_percent: "0" }, /抽样/],
    ["答卷上限不是整数", { max_responses: "1.5" }, /答卷上限/],
    ["开始不早于结束", { starts_at: "2026-01-02T00:00", ends_at: "2026-01-02T00:00" }, /开始时间/],
    ["事件名为空", { trigger_type: "event" }, /事件名/],
    ["事件名含空格", { trigger_type: "event", trigger_event: "a b" }, /事件名/],
    ["用调查自身的事件", { trigger_type: "event", trigger_event: "Survey_Shown" }, /自身/],
    [
      "数字条件不是数字",
      {
        trigger_type: "event",
        trigger_event: "a",
        trigger_properties: [{ uid: "p", name: "size", type: "number", value: "x" }],
      },
      /不是数字/,
    ],
  ] as Array<[string, Partial<SurveyFormState>, RegExp]>)("%s", (_name, patch, message) => {
    expect(check(patch)).toMatch(message)
  })

  it("逐题检查并指出是第几题", () => {
    expect(checkQuestion({ title: "" })).toMatch(/^第 1 题/)
    expect(checkQuestion({ type: "text", max_length: "1001" })).toMatch(/字数上限/)
    expect(checkQuestion({ type: "single_choice" })).toMatch(/选项没填/)
    expect(
      checkQuestion({
        type: "multiple_choice",
        options: [
          { uid: "a", key: "a", label: "A" },
          { uid: "b", key: "a", label: "B" },
        ],
      }),
    ).toMatch(/重复/)
    expect(
      checkQuestion({
        type: "multiple_choice",
        max_selections: "3",
        options: [
          { uid: "a", key: "a", label: "A" },
          { uid: "b", key: "b", label: "B" },
        ],
      }),
    ).toMatch(/最多可选/)
  })

  it("题目 key 不能重复", () => {
    const question = { ...createQuestion([]), title: "题目" }
    expect(check({ questions: [question, { ...question, uid: "other" }] })).toMatch(/题目 key/)
  })
})

describe("自动 key", () => {
  it("取第一个没被占用的序号", () => {
    expect(nextKey("q", ["q1", "q3"])).toBe("q2")
    expect(createQuestion(["q1"], "text")).toMatchObject({ key: "q2", required: false })
  })
})
