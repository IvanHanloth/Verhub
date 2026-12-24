import { BadRequestException } from "@nestjs/common"
import { Prisma } from "@prisma/client"

import { toTriggerColumns, toTriggerItem } from "./survey-trigger"

describe("toTriggerColumns", () => {
  it("normalizes the event name and keeps the conditions", () => {
    expect(
      toTriggerColumns({
        type: "event",
        event: " Export_Done ",
        count: 3,
        properties: { plan: "pro", size: 2, beta: true },
        delay_seconds: 5,
      }),
    ).toEqual({
      trigger: "EVENT",
      triggerEvent: "export_done",
      triggerCount: 3,
      triggerProperties: { plan: "pro", size: 2, beta: true },
      delaySeconds: 5,
    })
  })

  it("resets whatever the type does not use", () => {
    const extra = { event: "x", count: 9, properties: { a: 1 }, delay_seconds: 8 }
    expect(toTriggerColumns({ type: "startup", ...extra })).toEqual({
      trigger: "STARTUP",
      triggerEvent: null,
      triggerCount: 1,
      triggerProperties: Prisma.DbNull,
      delaySeconds: 8,
    })
    expect(toTriggerColumns({ type: "manual", ...extra })).toMatchObject({
      triggerEvent: null,
      delaySeconds: 0,
    })
  })

  it("stores empty conditions as null", () => {
    expect(toTriggerColumns({ type: "event", event: "a", properties: {} })).toMatchObject({
      triggerCount: 1,
      triggerProperties: Prisma.DbNull,
    })
  })

  it.each([
    ["a missing event", { event: undefined }],
    ["an invalid event", { event: "has space" }],
    ["the survey's own events", { event: "SURVEY_SHOWN" }],
    ["a nested condition", { event: "a", properties: { x: { y: 1 } } }],
    ["a null condition", { event: "a", properties: { x: null } }],
    ["too many conditions", { event: "a", properties: { a: 1, b: 1, c: 1, d: 1, e: 1, f: 1 } }],
    ["an empty condition name", { event: "a", properties: { "": 1 } }],
  ])("rejects %s", (_name, input) => {
    expect(() => toTriggerColumns({ type: "event", ...input })).toThrow(BadRequestException)
  })
})

describe("toTriggerItem", () => {
  it("maps the columns back", () => {
    expect(
      toTriggerItem({
        trigger: "EVENT",
        triggerEvent: "a",
        triggerCount: 2,
        triggerProperties: { x: 1 },
        delaySeconds: 3,
      }),
    ).toEqual({ type: "event", event: "a", count: 2, properties: { x: 1 }, delay_seconds: 3 })
  })
})
