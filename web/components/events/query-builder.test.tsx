import { fireEvent, render, screen, waitFor } from "@testing-library/react"
import { beforeEach, describe, expect, it, vi } from "vitest"

import { QueryBuilder, QueryResultView } from "./query-builder"

const { runEventQuery } = vi.hoisted(() => ({ runEventQuery: vi.fn() }))

vi.mock("@/lib/events-api", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/events-api")>()),
  runEventQuery,
}))

const RANGE = { start_time: 0, end_time: 86400, tz_offset_minutes: 480 }

vi.mock("./events-shell", () => ({
  EventsShell: ({ children }: { children: (props: object) => React.ReactNode }) =>
    children({ projectKey: "demo", range: RANGE, granularity: "hour", reloadToken: 0 }),
  EmptyHint: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
  ErrorBanner: ({ message }: { message: string }) => <div>{message}</div>,
  NoEventsHint: () => null,
}))

const DEFINITIONS = [{ event_definition_id: "1", name: "usage_daily", display_name: null }]

vi.mock("./event-controls", async (importOriginal) => ({
  ...(await importOriginal<typeof import("./event-controls")>()),
  useEventDefinitions: () => ({ definitions: DEFINITIONS, loading: false, error: null }),
}))

describe("QueryBuilder", () => {
  beforeEach(() => {
    runEventQuery.mockReset()
    runEventQuery.mockResolvedValue({ type: "timeseries", series: [] })
  })

  it("sends a numeric, version-split, property-dated trend by day and without a formula", async () => {
    render(<QueryBuilder />)
    const type = (element: HTMLElement, value: string) =>
      fireEvent.change(element, { target: { value } })

    type(screen.getByLabelText("度量方式"), "sum")
    type(screen.getByLabelText("事件 A 的数值属性"), "hide")
    type(screen.getByLabelText("日期属性"), "day")
    type(screen.getByPlaceholderText("留空则各事件分别成一条序列"), "A * 2")
    fireEvent.click(screen.getByLabelText("按维度拆分（只算事件 A）"))
    type(screen.getByLabelText("分组维度"), "app_version")
    fireEvent.click(screen.getByText("执行查询"))

    await waitFor(() => expect(runEventQuery).toHaveBeenCalledTimes(1))
    expect(runEventQuery).toHaveBeenCalledWith("demo", {
      ...RANGE,
      type: "timeseries",
      granularity: "day",
      events: [{ name: "usage_daily", alias: "A", measure: "sum", property: "hide" }],
      date_property: "day",
      group_by: { kind: "app_version" },
    })
  })
})

describe("QueryResultView", () => {
  const result = {
    start_time: 0,
    end_time: 1,
    type: "breakdown" as const,
    total: 3,
    buckets: [{ key: "4.0.0", label: "4.0.0", count: 2 }],
  }
  const view = (measure: "count" | "avg") => (
    <QueryResultView
      result={result}
      query={{ type: "breakdown", events: [{ name: "e", alias: "A", measure }] }}
    />
  )

  it("shows shares only when the groups add up", () => {
    const { rerender } = render(view("count"))
    expect(screen.getByText("占比")).toBeTruthy()
    rerender(view("avg"))
    expect(screen.queryByText("占比")).toBeNull()
  })
})
