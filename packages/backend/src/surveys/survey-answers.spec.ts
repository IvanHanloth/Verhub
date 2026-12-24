import { BadRequestException } from "@nestjs/common"

import { normalizeAnswers } from "./survey-answers"
import { normalizeQuestions } from "./survey-questions"

const options = ["a", "b", "c"].map((key) => ({ key, label: key }))

/** 单题调查；题目 key 固定为 q。 */
function single(question: object) {
  return normalizeQuestions([{ key: "q", title: "Q", required: false, ...question }])
}

describe("normalizeAnswers", () => {
  it("normalizes each question type", () => {
    const questions = normalizeQuestions([
      { key: "many", type: "multiple_choice", title: "M", options, max_selections: 2 },
      { key: "one", type: "single_choice", title: "O", options },
      { key: "note", type: "text", title: "N" },
    ])

    expect(
      normalizeAnswers(questions, { many: ["c", "a", "c"], one: "b", note: "  好用  " }),
    ).toEqual({ many: ["a", "c"], one: "b", note: "好用" })
    expect(normalizeAnswers(single({ type: "boolean" }), { q: false })).toEqual({ q: false })
    expect(normalizeAnswers(single({ type: "rating", min: 0, max: 10 }), { q: 0 })).toEqual({
      q: 0,
    })
  })

  it("leaves unanswered optional questions out", () => {
    const questions = normalizeQuestions([
      { key: "ok", type: "boolean", title: "B" },
      { key: "note", type: "text", title: "N" },
      { key: "many", type: "multiple_choice", title: "M", options, required: false },
    ])

    expect(normalizeAnswers(questions, { ok: true, note: "  ", many: [] })).toEqual({ ok: true })
    expect(normalizeAnswers(questions, { ok: true, note: null })).toEqual({ ok: true })
  })

  it.each([
    ["a missing required answer", single({ type: "boolean", required: true }), {}],
    ["a null required answer", single({ type: "rating", required: true }), { q: null }],
    ["a blank required text", single({ type: "text", required: true }), { q: " " }],
    [
      "an empty required selection",
      single({ type: "multiple_choice", options, required: true }),
      { q: [] },
    ],
    ["an entirely empty submission", single({ type: "text" }), { q: "" }],
    ["an unknown question", single({ type: "boolean" }), { q: true, other: 1 }],
    ["a string for a boolean", single({ type: "boolean" }), { q: "true" }],
    ["a rating below the range", single({ type: "rating" }), { q: 0 }],
    ["a rating above the range", single({ type: "rating" }), { q: 6 }],
    ["a fractional rating", single({ type: "rating" }), { q: 3.5 }],
    ["a string rating", single({ type: "rating" }), { q: "3" }],
    ["an unknown option", single({ type: "single_choice", options }), { q: "z" }],
    [
      "an unknown option among several",
      single({ type: "multiple_choice", options }),
      { q: ["a", "z"] },
    ],
    ["a bare key for multiple choice", single({ type: "multiple_choice", options }), { q: "a" }],
    [
      "too many selections",
      single({ type: "multiple_choice", options, max_selections: 1 }),
      { q: ["a", "b"] },
    ],
    ["an overlong text", single({ type: "text", max_length: 3 }), { q: "abcd" }],
    ["a non-string text", single({ type: "text" }), { q: 1 }],
  ])("rejects %s", (_name, questions, answers) => {
    expect(() => normalizeAnswers(questions, answers)).toThrow(BadRequestException)
  })

  it("counts an emoji as one character", () => {
    expect(normalizeAnswers(single({ type: "text", max_length: 2 }), { q: "👍👍" })).toEqual({
      q: "👍👍",
    })
  })

  it("strips what Postgres jsonb cannot store", () => {
    expect(normalizeAnswers(single({ type: "text" }), { q: "a\0b\uD800" })).toEqual({
      q: "ab\uFFFD",
    })
  })
})
