import { BadRequestException } from "@nestjs/common"

import {
  hasSameStructure,
  localizeQuestions,
  normalizeQuestions,
  normalizeQuestionTranslations,
  pruneQuestionTranslations,
} from "./survey-questions"

const OPTIONS = [
  { key: "a", label: "甲" },
  { key: "b", label: "乙" },
  { key: "c", label: "丙" },
]

const CHOICE = { key: "pick", type: "multiple_choice", title: "选哪些", options: OPTIONS }

describe("normalizeQuestions", () => {
  it("fills every field of a type with its default", () => {
    expect(
      normalizeQuestions([
        { key: "score", type: "rating", title: " 打分 " },
        { key: "why", type: "text", title: "原因" },
        { key: "ok", type: "boolean", title: "满意吗", description: "  " },
      ]),
    ).toEqual([
      {
        key: "score",
        type: "rating",
        title: "打分",
        description: null,
        required: true,
        min: 1,
        max: 5,
        min_label: null,
        max_label: null,
      },
      {
        key: "why",
        type: "text",
        title: "原因",
        description: null,
        required: false,
        max_length: 500,
        placeholder: null,
      },
      {
        key: "ok",
        type: "boolean",
        title: "满意吗",
        description: null,
        required: true,
        true_label: null,
        false_label: null,
      },
    ])
    expect(normalizeQuestions([CHOICE])).toEqual([
      { ...CHOICE, description: null, required: true, shuffle: false, max_selections: null },
    ])
  })

  it("accepts its own output unchanged", () => {
    const questions = normalizeQuestions([CHOICE, { key: "t", type: "text", title: "T" }])
    expect(normalizeQuestions(questions)).toEqual(questions)
  })

  it.each([
    ["not an array", {}],
    ["no questions", []],
    ["too many questions", ["a", "b", "c", "d"].map((key) => ({ key, type: "text", title: "T" }))],
    ["a non-object", [null]],
    ["an unknown type", [{ key: "a", type: "date", title: "T" }]],
    ["an invalid key", [{ key: "A b", type: "text", title: "T" }]],
    ["the key constructor", [{ key: "constructor", type: "text", title: "T" }]],
    ["a blank title", [{ key: "a", type: "text", title: "  " }]],
    ["an overlong title", [{ key: "a", type: "text", title: "x".repeat(201) }]],
    ["a non-boolean required", [{ key: "a", type: "text", title: "T", required: "yes" }]],
    ["duplicate question keys", ["a", "a"].map((key) => ({ key, type: "text", title: "T" }))],
    ["a field of another type", [{ key: "a", type: "text", title: "T", options: OPTIONS }]],
    ["max_selections on single choice", [{ ...CHOICE, type: "single_choice", max_selections: 1 }]],
    ["a rating minimum of 2", [{ key: "a", type: "rating", title: "T", min: 2 }]],
    ["a rating maximum of 11", [{ key: "a", type: "rating", title: "T", max: 11 }]],
    ["a fractional rating bound", [{ key: "a", type: "rating", title: "T", max: 4.5 }]],
    ["a single option", [{ ...CHOICE, options: OPTIONS.slice(0, 1) }]],
    ["duplicate option keys", [{ ...CHOICE, options: [OPTIONS[0], OPTIONS[0]] }]],
    ["an unknown option field", [{ ...CHOICE, options: [{ ...OPTIONS[0], x: 1 }, OPTIONS[1]] }]],
    ["more selections than options", [{ ...CHOICE, max_selections: 4 }]],
    ["zero selections", [{ ...CHOICE, max_selections: 0 }]],
    ["a text limit over 1000", [{ key: "a", type: "text", title: "T", max_length: 1001 }]],
  ])("rejects %s", (_name, raw) => {
    expect(() => normalizeQuestions(raw)).toThrow(BadRequestException)
  })
})

describe("hasSameStructure", () => {
  const base = normalizeQuestions([
    { ...CHOICE, max_selections: 2 },
    { key: "score", type: "rating", title: "打分" },
    { key: "why", type: "text", title: "原因" },
  ])
  const change = (index: number, patch: object) =>
    normalizeQuestions(base.map((item, i) => (i === index ? { ...item, ...patch } : item)))

  it("treats every wording change as the same structure", () => {
    expect(
      hasSameStructure(base, [
        ...change(0, {
          title: "新标题",
          description: "说明",
          options: OPTIONS.map((option) => ({ ...option, label: `${option.label}!` })),
        }).slice(0, 1),
        ...change(1, { min_label: "差", max_label: "好" }).slice(1, 2),
        ...change(2, { placeholder: "写点什么" }).slice(2),
      ]),
    ).toBe(true)
  })

  it.each([
    ["key", change(1, { key: "other" })],
    ["type", change(1, { ...{ min: undefined, max: undefined }, key: "score", max: 10 })],
    ["required", change(2, { required: true })],
    ["rating minimum", change(1, { min: 0 })],
    ["option order", change(0, { options: [...OPTIONS].reverse() })],
    ["option set", change(0, { options: OPTIONS.slice(0, 2) })],
    ["shuffle", change(0, { shuffle: true })],
    ["selection limit", change(0, { max_selections: null })],
    ["text limit", change(2, { max_length: 10 })],
    ["question order", [...base].reverse()],
    ["question count", base.slice(0, 2)],
  ])("notices a changed %s", (_name, next) => {
    expect(hasSameStructure(base, next)).toBe(false)
  })
})

describe("question translations", () => {
  const questions = normalizeQuestions([
    { ...CHOICE, description: "说明" },
    { key: "ok", type: "boolean", title: "满意吗", true_label: "是的" },
  ])

  it("drops blank entries and returns null when nothing is left", () => {
    expect(normalizeQuestionTranslations(undefined, questions)).toBeNull()
    expect(
      normalizeQuestionTranslations({ pick: { title: " ", options: { a: "" } } }, questions),
    ).toBeNull()
    expect(
      normalizeQuestionTranslations(
        { pick: { title: " Pick ", description: null, options: { a: "A", b: null } } },
        questions,
      ),
    ).toEqual({ pick: { title: "Pick", options: { a: "A" } } })
  })

  it.each([
    ["an unknown question", { nope: { title: "x" } }],
    ["a key inherited from Object", { constructor: { title: "x" } }],
    ["an unknown option", { pick: { options: { z: "x" } } }],
    ["a field of another type", { ok: { placeholder: "x" } }],
    ["options on a question without any", { ok: { options: { a: "x" } } }],
    ["an overlong text", { pick: { title: "x".repeat(201) } }],
    ["a non-object", []],
  ])("rejects %s", (_name, raw) => {
    expect(() => normalizeQuestionTranslations(raw, questions)).toThrow(BadRequestException)
  })

  it("overlays field by field and leaves the original untouched", () => {
    const before = structuredClone(questions)
    const [pick, ok] = localizeQuestions(questions, {
      pick: { title: "Pick", options: { b: "B" } },
    })

    expect(pick).toMatchObject({
      title: "Pick",
      description: "说明",
      options: [OPTIONS[0], { key: "b", label: "B" }, OPTIONS[2]],
    })
    expect(ok).toEqual(questions[1])
    expect(questions).toEqual(before)
  })

  it("prunes whatever no longer matches the questions", () => {
    const next = normalizeQuestions([
      { ...CHOICE, options: OPTIONS.slice(0, 2) },
      { key: "ok", type: "text", title: "满意吗" },
    ])

    expect(
      pruneQuestionTranslations(
        {
          pick: { title: "Pick", options: { a: "A", c: "C" } },
          ok: { true_label: "Yes" },
          gone: { title: "Gone" },
        },
        next,
      ),
    ).toEqual({ pick: { title: "Pick", options: { a: "A" } } })
    expect(pruneQuestionTranslations({ gone: { title: "x" } }, next)).toBeNull()
    expect(pruneQuestionTranslations(null, next)).toBeNull()
  })
})
