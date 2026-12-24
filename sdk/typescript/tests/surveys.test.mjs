// 快速调查的行为约定：触发、展示判定、提交与补发、本地状态。
//
// 与 sdk/vanilla-js/surveys.test.mjs 除导入路径外是同一份。
// 跑在构建产物 dist 上（`npm run build` 之后），只用 Node 内建的 node:test。

import assert from "node:assert/strict"
import { spawnSync } from "node:child_process"
import test from "node:test"

import { analyticsNamespace, memoryStorage, VerhubApiError, VerhubClient } from "../dist/index.js"

const SDK_URL = new URL("../dist/index.js", import.meta.url).href
const BASE_URL = "https://example.com/api/v1"
const START = 1_800_000_000
const DAY = 86_400

/** 让已就绪的异步步骤全部跑完，不推进时钟。 */
async function settle() {
  for (let i = 0; i < 10; i += 1) {
    await new Promise((resolve) => setImmediate(resolve))
  }
}

/** 一条清单里的调查，默认启动触发。 */
function survey(key, trigger = {}) {
  return {
    id: `id-${key}`,
    key,
    title: key,
    description: null,
    locale: null,
    trigger: {
      type: "startup",
      event: null,
      count: 1,
      properties: null,
      delay_seconds: 0,
      ...trigger,
    },
    questions: [
      {
        key: "q",
        type: "rating",
        title: "评分",
        description: null,
        required: true,
        min: 1,
        max: 5,
        min_label: null,
        max_label: null,
      },
    ],
  }
}

const onEvent = (event, more = {}) => ({ type: "event", event, ...more })

/**
 * 假服务端。`surveys` 是当前清单；`onList` / `onSubmit` 可换成自定义响应，
 * 抛错即网络失败。
 */
function server(...surveys) {
  const json = (body, status = 200) => new Response(JSON.stringify(body), { status })
  const state = {
    surveys,
    ttl: 3600,
    cooldown: 0,
    lists: [],
    submits: [],
    events: [],
    onList: null,
    onSubmit: null,
    json,
    fetch: async (input, init) => {
      const url = new URL(input)
      if (init.method === "GET" && url.pathname.endsWith("/surveys")) {
        state.lists.push({ path: url.pathname, query: Object.fromEntries(url.searchParams) })
        return state.onList
          ? state.onList()
          : json({
              ttl_seconds: state.ttl,
              cooldown_seconds: state.cooldown,
              data: state.surveys,
            })
      }
      if (url.pathname.endsWith("/responses")) {
        const call = { path: url.pathname, body: JSON.parse(init.body) }
        state.submits.push(call)
        return state.onSubmit ? state.onSubmit(call) : json({ accepted: true })
      }
      if (url.pathname.endsWith("/events")) {
        state.events.push(...JSON.parse(init.body).events)
        return json({ accepted: 1, skipped: 0, suppressed: false }, 202)
      }
      throw new Error(`未预期的请求 ${init.method} ${url}`)
    },
    /** 已上报的调查事件名。 */
    reported: () => state.events.map((event) => event.name).filter((n) => n.startsWith("survey_")),
  }
  return state
}

function clientOf(api, { storage = memoryStorage(), analytics = {}, ...options } = {}) {
  const client = new VerhubClient({
    baseUrl: BASE_URL,
    projectKey: "demo",
    platform: "web",
    retries: 0,
    timeoutMs: 0,
    fetch: api.fetch,
    analytics: { storage, ...analytics },
    ...options,
  })
  return { client, storage }
}

const keyOf = (name, projectKey = "demo") =>
  `verhub.analytics.${analyticsNamespace(BASE_URL, projectKey)}.${name}`
const stored = (storage, name, projectKey) =>
  JSON.parse(storage.read(keyOf(name, projectKey)) ?? "null")

/** 固定时钟，定时器与 Date 一起由 t.mock.timers.tick 推进。 */
function freeze(t) {
  t.mock.timers.enable({ apis: ["setTimeout", "Date"], now: START * 1000 })
}

/** 登记回调并记下每次展示的调查。 */
function collect(client, options) {
  const shown = []
  client.public.onSurvey((item) => void shown.push(item), options)
  return shown
}

const keys = (shown) => shown.map((item) => item.key)

// ---- 1. 不用就没有痕迹 ----

test("规则 1：没用过调查时不发调查请求、不写调查数据", async () => {
  const api = server(survey("a"))
  const storage = memoryStorage()
  // 上次运行留下的待发答卷也不动。
  const outbox = JSON.stringify([{ project_key: "demo", survey_id: "x", body: {} }])
  storage.write(keyOf("survey_outbox"), outbox)
  const { client } = clientOf(api, { storage })

  client.public.onSurvey(null)
  client.public.track("a")
  await client.public.flush()
  await settle()

  assert.equal(api.lists.length, 0)
  assert.equal(api.submits.length, 0)
  assert.equal(storage.read(keyOf("survey_cache")), null)
  assert.equal(storage.read(keyOf("survey_state")), null)
  assert.equal(storage.read(keyOf("survey_outbox")), outbox)
})

// ---- 2. 采集未激活 ----

test("规则 2：未同意时不请求不展示，同意后自动补上启动触发", async () => {
  const api = server(survey("a"))
  const { client, storage } = clientOf(api, { analytics: { requireConsent: true } })
  const shown = collect(client)

  client.public.track("x")
  assert.equal(await client.public.getSurvey("a"), null)
  await settle()
  assert.equal(api.lists.length, 0)
  assert.equal(shown.length, 0)
  assert.equal(storage.read(keyOf("distinct_id")), null)

  client.public.grantConsent()
  await settle()
  assert.deepEqual(keys(shown), ["a"])
})

test("规则 2：enabled 为 false 时不请求，optIn 后自动开始", async () => {
  const api = server(survey("a"))
  const off = clientOf(api, { analytics: { enabled: false } }).client
  const none = collect(off)
  assert.equal(await off.public.getSurvey("a"), null)
  await settle()
  assert.equal(api.lists.length, 0)
  assert.equal(none.length, 0)

  const { client } = clientOf(api)
  client.public.optOut()
  const shown = collect(client)
  await settle()
  assert.equal(api.lists.length, 0)
  client.public.optIn()
  await settle()
  assert.deepEqual(keys(shown), ["a"])
})

test("规则 2：退出后手上的调查 submit 与 dismiss 是空操作", async () => {
  const api = server(survey("a"))
  const { client, storage } = clientOf(api)
  const item = await client.public.getSurvey("a")
  client.public.optOut()

  await item.submit({ q: 5 })
  item.dismiss()
  assert.equal(api.submits.length, 0)
  assert.equal(storage.read(keyOf("survey_state")), null)
  assert.equal(storage.read(keyOf("survey_outbox")), null)
})

// ---- 3 / 4. 清单缓存与拉取时机 ----

test("规则 3：请求带上匿名标识、版本、语言与平台；省略的选项沿用上次", async () => {
  const api = server()
  const { client } = clientOf(api, { appIdentifier: "MyApp/1.2.0" })

  await client.public.getSurvey("a", { locale: "zh-CN" })
  assert.equal(api.lists[0].path, "/api/v1/public/demo/surveys")
  assert.deepEqual(api.lists[0].query, {
    distinct_id: client.public.distinctId,
    version: "1.2.0",
    locale: "zh-CN",
    platform: "web",
  })

  await client.public.getSurvey("a")
  assert.equal(api.lists.length, 1, "省略 locale 沿用上次，缓存仍有效")

  await client.public.getSurvey("a", { version: "2.0.0" })
  assert.deepEqual([api.lists[1].query.version, api.lists[1].query.locale], ["2.0.0", "zh-CN"])
})

test("规则 3：标识、版本、语言、平台任一变化都重新拉取", async () => {
  const api = server()
  const { client } = clientOf(api)
  const changes = [
    () => {},
    () => client.public.getSurvey("a", { locale: "en" }),
    () => client.public.getSurvey("a", { version: "1.0.0" }),
    () => client.setPlatform("linux"),
    () => client.public.resetIdentity(),
  ]
  for (const [index, change] of changes.entries()) {
    await change()
    await client.public.getSurvey("a")
    await client.public.getSurvey("a")
    assert.equal(api.lists.length, index + 1)
  }
})

test("规则 3：缓存落盘供下次启动复用，ttl 钳到 60 到 86400 秒", async (t) => {
  freeze(t)
  const cases = [
    [1, 60],
    [0, 60],
    [600, 600],
    [10 * DAY, DAY],
  ]
  for (const [ttl, effective] of cases) {
    const api = server()
    api.ttl = ttl
    const { client, storage } = clientOf(api)
    await client.public.getSurvey("a")

    t.mock.timers.tick((effective - 1) * 1000)
    await clientOf(api, { storage }).client.public.getSurvey("a")
    assert.equal(api.lists.length, 1, `ttl=${ttl} 未过期`)

    t.mock.timers.tick(1000)
    await client.public.getSurvey("a")
    assert.equal(api.lists.length, 2, `ttl=${ttl} 已过期`)
  }
})

test("规则 4：并发共用同一个请求，缓存有效时 track 不再请求", async () => {
  const api = server(survey("a", { type: "manual" }))
  const { client } = clientOf(api)
  collect(client)
  client.public.track("x")
  const found = await Promise.all([client.public.getSurvey("a"), client.public.getSurvey("a")])
  assert.ok(found[0] && found[1])
  client.public.track("x")
  await settle()
  assert.equal(api.lists.length, 1)
})

test("规则 4：只用 getSurvey 时 track 不触发拉取", async (t) => {
  freeze(t)
  const api = server()
  const { client } = clientOf(api)
  await client.public.getSurvey("a")
  t.mock.timers.tick(2 * DAY * 1000)
  client.public.track("x")
  await settle()
  assert.equal(api.lists.length, 1)
})

test("规则 4：拉取失败不抛错，60 秒内不重试，之后由 track 再次拉取", async (t) => {
  freeze(t)
  const api = server(survey("a"))
  api.onList = () => {
    throw new Error("offline")
  }
  const { client } = clientOf(api)
  const shown = collect(client)
  assert.equal(await client.public.getSurvey("a"), null)
  t.mock.timers.tick(59_000)
  client.public.track("x")
  await settle()
  assert.equal(api.lists.length, 1)

  api.onList = null
  t.mock.timers.tick(1000)
  await settle()
  assert.equal(api.lists.length, 1, "没有定时轮询")
  assert.equal(shown.length, 0)
  client.public.track("x")
  await settle()
  assert.equal(api.lists.length, 2)
})

test("规则 4：拉取失败时沿用过期的旧缓存", async (t) => {
  freeze(t)
  const api = server(survey("a"))
  const { client } = clientOf(api)
  await client.public.getSurvey("a")
  t.mock.timers.tick(2 * 3600 * 1000)
  api.onList = () => api.json({ message: "oops" }, 500)
  assert.equal((await client.public.getSurvey("a")).key, "a")
  assert.equal(api.lists.length, 2)
})

// ---- 5 / 6. 触发 ----

test("规则 5：启动触发每个进程只匹配一次", async () => {
  const api = server(survey("a"), survey("b"))
  const { client } = clientOf(api)
  const shown = collect(client)
  await settle()
  client.public.onSurvey((item) => void shown.push(item))
  client.public.track("x")
  await settle()
  assert.deepEqual(keys(shown), ["a"])
})

test("规则 6：事件名去空白转小写后比对，达到次数才展示，计数跨重启累计", async () => {
  const api = server(survey("a", onEvent("export_done", { count: 3 })))
  const { client, storage } = clientOf(api)
  const shown = collect(client)
  client.public.track("  Export_Done ")
  client.public.track("export_done")
  client.public.track("other")
  await settle()
  assert.equal(shown.length, 0)
  assert.equal(stored(storage, "survey_state").counts["id-a"], 2)

  const restarted = clientOf(api, { storage }).client
  const later = collect(restarted)
  restarted.public.track("export_done")
  await settle()
  assert.deepEqual(keys(later), ["a"])
})

test("规则 6：属性条件全部满足才计数", async () => {
  const properties = { plan: "pro", seats: 2, trial: false }
  const api = server(survey("a", onEvent("buy", { properties })))
  const { client } = clientOf(api)
  const shown = collect(client)
  const mismatched = [
    undefined,
    { plan: "pro", seats: 2 },
    { plan: "pro", seats: "2", trial: false },
    { plan: "free", seats: 2, trial: false },
    { plan: "pro", seats: 2, trial: 0 },
  ]
  for (const bad of mismatched) {
    client.public.track("buy", bad)
  }
  await settle()
  assert.equal(shown.length, 0)
  client.public.track("buy", { ...properties, extra: 1 })
  await settle()
  assert.deepEqual(keys(shown), ["a"])
})

test("规则 6：清单加载途中发生的事件在加载后补匹配，属性按当时的值", async () => {
  const api = server(survey("a", onEvent("buy", { count: 2, properties: { plan: "pro" } })))
  let release
  api.onList = () =>
    new Promise((resolve) => {
      release = () =>
        resolve(api.json({ ttl_seconds: 600, cooldown_seconds: 0, data: api.surveys }))
    })
  const { client } = clientOf(api)
  const shown = collect(client)
  const properties = { plan: "pro" }
  client.public.track("buy", properties)
  client.public.track("buy", properties)
  properties.plan = "free"
  await settle()
  assert.equal(shown.length, 0)
  release()
  await settle()
  assert.deepEqual(keys(shown), ["a"])
  assert.equal(api.lists.length, 1)
})

// ---- 7 / 8. 展示判定 ----

test("规则 7：同时命中多条只展示清单里的第一条", async () => {
  const api = server(survey("a", onEvent("x")), survey("b", onEvent("x")))
  api.cooldown = DAY
  const { client, storage } = clientOf(api)
  const shown = collect(client)
  client.public.track("x")
  await settle()
  assert.deepEqual(keys(shown), ["a"])
  assert.equal(stored(storage, "survey_state").counts["id-b"], 1)
})

test("规则 7：冷却中命中只计数，冷却结束后下次命中再展示", async (t) => {
  freeze(t)
  const api = server(survey("a", onEvent("x")), survey("b", onEvent("y", { count: 2 })))
  api.cooldown = DAY
  const { client, storage } = clientOf(api)
  const shown = collect(client)
  client.public.track("x")
  await settle()
  t.mock.timers.tick(1000)
  client.public.track("y")
  client.public.track("y")
  await settle()
  assert.deepEqual(keys(shown), ["a"])
  assert.equal(stored(storage, "survey_state").counts["id-b"], 2)

  t.mock.timers.tick(DAY * 1000)
  await settle()
  assert.deepEqual(keys(shown), ["a"])
  client.public.track("y")
  await settle()
  assert.deepEqual(keys(shown), ["a", "b"])
})

test("规则 7：延迟结束后才展示；等待期间其他调查不插队", async (t) => {
  freeze(t)
  const api = server(survey("a", onEvent("x", { delay_seconds: 10 })), survey("b", onEvent("y")))
  const { client, storage } = clientOf(api)
  const shown = collect(client)
  client.public.track("x")
  await settle()
  client.public.track("y")
  await settle()
  t.mock.timers.tick(9999)
  assert.equal(shown.length, 0)
  assert.deepEqual(stored(storage, "survey_state").shown, [])
  t.mock.timers.tick(1)
  assert.deepEqual(keys(shown), ["a"])
})

test("规则 7：延迟结束后重新判定，期间取消登记或已提交就不展示", async (t) => {
  freeze(t)
  const delayed = survey("a", { delay_seconds: 10 })

  const first = clientOf(server(delayed)).client
  const shownFirst = collect(first)
  await settle()
  first.public.onSurvey(null)
  t.mock.timers.tick(20_000)
  assert.equal(shownFirst.length, 0)

  const second = clientOf(server(delayed)).client
  const shownSecond = collect(second)
  await settle()
  const item = await second.public.getSurvey("a")
  await item.submit({ q: 1 })
  t.mock.timers.tick(20_000)
  assert.equal(shownSecond.length, 0)
})

test("规则 7：先落盘再上报并调用回调", async (t) => {
  freeze(t)
  const api = server(survey("a"))
  const { client, storage } = clientOf(api)
  let seen
  client.public.onSurvey(() => {
    seen = { state: stored(storage, "survey_state"), queue: stored(storage, "queue") }
  })
  await settle()
  assert.deepEqual(seen.state.shown, ["id-a"])
  assert.equal(seen.state.last_shown_at, START)
  assert.equal(seen.queue.at(-1).name, "survey_shown")
})

test("规则 8：自动展示过的不再自动展示，重启后也一样", async () => {
  const api = server(survey("a", onEvent("x")))
  const { client, storage } = clientOf(api)
  const shown = collect(client)
  client.public.track("x")
  await settle()
  client.public.track("x")
  await settle()
  assert.equal(shown.length, 1)

  const restarted = clientOf(api, { storage }).client
  const later = collect(restarted)
  restarted.public.track("x")
  await settle()
  assert.equal(later.length, 0)
})

test("规则 8：回调抛错只记日志，同步与异步都一样", async (t) => {
  const log = t.mock.method(console, "error", () => {})
  const handlers = [
    () => {
      throw new Error("boom")
    },
    async () => {
      throw new Error("boom")
    },
  ]
  for (const handler of handlers) {
    const { client } = clientOf(server(survey("a")))
    client.public.onSurvey(handler)
    await settle()
  }
  assert.equal(log.mock.callCount(), 2)
})

// ---- 9 / 10. 主动入口与事件 ----

test("规则 9：getSurvey 不看触发类型、冷却与是否展示过", async () => {
  const api = server(survey("a"), survey("b", { type: "manual" }))
  api.cooldown = DAY
  const { client } = clientOf(api)
  collect(client)
  await settle()
  assert.equal((await client.public.getSurvey("a")).key, "a")
  assert.equal((await client.public.getSurvey("b")).key, "b")
  assert.equal(await client.public.getSurvey("missing"), null)
})

test("规则 9 / 10：取到不算展示，提交时补报一次展示，再次提交是空操作", async () => {
  const api = server(survey("a", { type: "manual" }))
  const { client, storage } = clientOf(api, { appIdentifier: "MyApp/1.2.0" })
  const item = await client.public.getSurvey("a", { locale: "zh-CN" })
  await client.public.flush()
  assert.deepEqual(api.reported(), [])

  const { submit, dismiss } = item
  assert.equal(await submit({ q: 5 }), undefined)
  await submit({ q: 1 })
  dismiss()
  await client.public.flush()

  assert.equal(api.submits.length, 1)
  assert.equal(api.submits[0].path, "/api/v1/public/demo/surveys/id-a/responses")
  assert.deepEqual(api.submits[0].body, {
    distinct_id: client.public.distinctId,
    answers: { q: 5 },
    locale: "zh-CN",
    app_version: "1.2.0",
  })
  assert.deepEqual(api.reported(), ["survey_shown", "survey_submitted"])
  assert.deepEqual(api.events[0].properties, { survey_id: "id-a", survey_key: "a" })
  assert.deepEqual(stored(storage, "survey_state").closed, ["id-a"])
  assert.equal(await client.public.getSurvey("a"), null)
})

test("规则 9 / 10：关闭只记一次，之后不再返回；自动展示过的不重复报展示", async () => {
  const api = server(survey("a"))
  const { client } = clientOf(api)
  const shown = collect(client)
  await settle()
  shown[0].dismiss()
  shown[0].dismiss()
  await client.public.flush()
  assert.deepEqual(api.reported(), ["survey_shown", "survey_dismissed"])
  assert.equal(await client.public.getSurvey("a"), null)
})

test("规则 10：调查事件不参与触发匹配", async () => {
  const api = server(survey("a"), survey("b", onEvent("survey_shown")))
  const { client } = clientOf(api)
  const shown = collect(client)
  await settle()
  assert.deepEqual(keys(shown), ["a"])
})

// ---- submit 的结果 ----

test("submit：400 抛错并可改正重试，提交途中的关闭不会误报", async () => {
  const api = server(survey("a"))
  const { client } = clientOf(api)
  const shown = collect(client)
  await settle()
  api.onSubmit = () => api.json({ message: "q 必答" }, 400)
  await assert.rejects(
    shown[0].submit({}),
    (error) => error instanceof VerhubApiError && error.status === 400,
  )
  api.onSubmit = null
  const sending = shown[0].submit({ q: 3 })
  shown[0].dismiss()
  await Promise.all([sending, shown[0].submit({ q: 3 })])
  await client.public.flush()
  assert.equal(api.submits.length, 2)
  assert.deepEqual(api.reported(), ["survey_shown", "survey_submitted"])
})

test("submit：被拒的提交途中关掉了调查，按关闭记录", async () => {
  const api = server(survey("a"))
  const { client } = clientOf(api)
  const shown = collect(client)
  await settle()
  api.onSubmit = () => api.json({}, 400)
  const sending = shown[0].submit({})
  shown[0].dismiss()
  await assert.rejects(sending, VerhubApiError)
  await client.public.flush()
  assert.deepEqual(api.reported(), ["survey_shown", "survey_dismissed"])
})

test("submit：未被接收与 404 都正常返回", async () => {
  const responses = [
    (api) => api.json({ accepted: false }),
    (api) => api.json({ message: "not found" }, 404),
  ]
  for (const respond of responses) {
    const api = server(survey("a"))
    const { client, storage } = clientOf(api)
    api.onSubmit = () => respond(api)
    await (await client.public.getSurvey("a")).submit({ q: 1 })
    assert.equal(storage.read(keyOf("survey_outbox")), null)
    assert.equal(await client.public.getSurvey("a"), null)
  }
})

// ---- 11. 待补发答卷与本地状态 ----

test("规则 11：断网、408、429、5xx 转为待发，flush 时用当时的内容补发", async () => {
  for (const status of [0, 408, 429, 503]) {
    const api = server(survey("a"))
    const { client, storage } = clientOf(api)
    api.onSubmit = () => {
      if (!status) throw new Error("offline")
      return api.json({}, status)
    }
    const item = await client.public.getSurvey("a")
    const answers = { q: 5 }
    await item.submit(answers)
    answers.q = 1
    await item.submit(answers)
    await client.public.flush()
    assert.equal(stored(storage, "survey_outbox").length, 1, `status=${status}`)
    assert.deepEqual(api.reported(), ["survey_shown", "survey_submitted"])

    api.onSubmit = null
    await client.public.flush()
    assert.equal(api.submits.at(-1).body.answers.q, 5)
    assert.equal(api.submits.at(-1).body.distinct_id, client.public.distinctId)
    assert.equal(storage.read(keyOf("survey_outbox")), null)
  }
})

test("规则 11：登记回调与拉到清单后都会补发，4xx 丢弃", async (t) => {
  freeze(t)
  const entry = { project_key: "demo", survey_id: "old", body: { distinct_id: "d", answers: {} } }
  const api = server()
  const { client, storage } = clientOf(api)
  await client.public.getSurvey("a")

  storage.write(keyOf("survey_outbox"), JSON.stringify([entry]))
  api.onSubmit = () => api.json({}, 400)
  collect(client)
  await settle()
  assert.equal(api.submits.length, 1)
  assert.equal(storage.read(keyOf("survey_outbox")), null)

  storage.write(keyOf("survey_outbox"), JSON.stringify([entry]))
  t.mock.timers.tick(2 * 3600 * 1000)
  await client.public.getSurvey("a")
  await settle()
  assert.equal(api.submits.length, 2)
  assert.equal(storage.read(keyOf("survey_outbox")), null)
})

test("规则 11：待发上限 20，展示与关闭记录上限 200，都丢最旧的", async () => {
  const api = server(survey("a"))
  const { client, storage } = clientOf(api)
  const body = { distinct_id: "d", answers: {} }
  const outbox = Array.from({ length: 20 }, (_, i) => ({
    project_key: "demo",
    survey_id: `s${i}`,
    body,
  }))
  const ids = Array.from({ length: 200 }, (_, i) => `s${i}`)
  api.onSubmit = () => api.json({}, 503)
  storage.write(keyOf("survey_outbox"), JSON.stringify(outbox))
  storage.write(
    keyOf("survey_state"),
    JSON.stringify({ shown: ids, closed: ids, counts: { gone: 2 }, last_shown_at: null }),
  )
  await (await client.public.getSurvey("a")).submit({ q: 1 })

  const pending = stored(storage, "survey_outbox").map((item) => item.survey_id)
  assert.deepEqual([pending.length, pending[0], pending.at(-1)], [20, "s1", "id-a"])
  const state = stored(storage, "survey_state")
  for (const list of [state.shown, state.closed]) {
    assert.deepEqual([list.length, list[0], list.at(-1)], [200, "s1", "id-a"])
  }
  assert.deepEqual(state.counts, {}, "清单里没有的调查不留计数")
})

test("规则 11：本地内容损坏时按空处理", async () => {
  const api = server(survey("a"))
  const storage = memoryStorage()
  storage.write(keyOf("survey_cache"), "{broken")
  storage.write(keyOf("survey_outbox"), "{broken")
  storage.write(keyOf("survey_state"), "[1]")
  const shown = collect(clientOf(api, { storage }).client)
  await settle()
  assert.deepEqual(keys(shown), ["a"])
})

// ---- 12. 退出与重置 ----

test("规则 12：退出与撤回同意删除三个键并取消等待中的展示", async (t) => {
  freeze(t)
  for (const method of ["optOut", "revokeConsent"]) {
    const api = server(survey("a", { type: "manual" }), survey("b", { delay_seconds: 10 }))
    api.onSubmit = () => api.json({}, 503)
    const { client, storage } = clientOf(api)
    const shown = collect(client)
    await (await client.public.getSurvey("a")).submit({ q: 1 })
    await settle()
    const names = ["survey_cache", "survey_state", "survey_outbox"]
    for (const name of names) assert.ok(storage.read(keyOf(name)), name)

    client.public[method]()
    for (const name of names) assert.equal(storage.read(keyOf(name)), null, name)
    t.mock.timers.tick(20_000)
    await settle()
    assert.equal(shown.length, 0)
    for (const name of names) assert.equal(storage.read(keyOf(name)), null, name)
  }
})

test("规则 12：提交途中退出，失败的答卷不再留存", async () => {
  const api = server(survey("a"))
  const { client, storage } = clientOf(api)
  const item = await client.public.getSurvey("a")
  api.onSubmit = () => {
    client.public.optOut()
    throw new Error("offline")
  }
  await item.submit({ q: 1 })
  assert.equal(storage.read(keyOf("survey_outbox")), null)
  assert.equal(storage.read(keyOf("survey_state")), null)
})

test("规则 12：resetIdentity 只清清单与待发，已展示的不再打扰", async () => {
  const api = server(survey("a", onEvent("x")))
  const { client, storage } = clientOf(api)
  const shown = collect(client)
  client.public.track("x")
  await settle()
  api.onSubmit = () => api.json({}, 503)
  await shown[0].submit({ q: 1 })

  client.public.resetIdentity()
  assert.equal(storage.read(keyOf("survey_cache")), null)
  assert.equal(storage.read(keyOf("survey_outbox")), null)
  assert.deepEqual(stored(storage, "survey_state").closed, ["id-a"])
  client.public.track("x")
  await settle()
  assert.equal(shown.length, 1)
})

// ---- 13. 不落盘与多标签页 ----

test("规则 13：persistence 为 session / none 时照常工作，状态只在内存", async () => {
  for (const persistence of ["session", "none"]) {
    const api = server(survey("a", onEvent("x", { count: 2 })))
    const { client, storage } = clientOf(api, { analytics: { persistence } })
    const shown = collect(client)
    for (let i = 0; i < 3; i += 1) client.public.track("x")
    await settle()
    assert.deepEqual(keys(shown), ["a"])
    api.onSubmit = () => api.json({}, 503)
    await shown[0].submit({ q: 1 })
    api.onSubmit = null
    await client.public.flush()
    assert.equal(api.submits.length, 2)
    for (const name of ["survey_cache", "survey_state", "survey_outbox"]) {
      assert.equal(storage.read(keyOf(name)), null)
    }
  }
})

test("规则 13：另一个标签页展示过就不再展示", async (t) => {
  freeze(t)
  const api = server(survey("a", { delay_seconds: 5 }))
  const storage = memoryStorage()
  const one = clientOf(api, { storage }).client
  const two = clientOf(api, { storage }).client
  const shown = [collect(one), collect(two)]
  await settle()
  t.mock.timers.tick(5000)
  assert.equal(shown[0].length + shown[1].length, 1)
})

test("规则 13：存储写不进去时同一进程内仍不会重复展示", async () => {
  const api = server(survey("a", onEvent("x")))
  const broken = { read: () => null, write: () => {}, remove: () => {} }
  const { client } = clientOf(api, { storage: broken })
  const shown = collect(client)
  for (let i = 0; i < 2; i += 1) {
    client.public.track("x")
    await settle()
  }
  assert.equal(shown.length, 1)
  assert.equal(api.lists.length, 1)
})

// ---- 14. 换绑项目 ----

test("规则 14：换绑后保留回调与选项，按新项目重新拉取，状态互不影响", async () => {
  const api = server(survey("a"))
  const { client, storage } = clientOf(api)
  const shown = collect(client, { locale: "en" })
  await settle()
  client.setProjectKey("other")
  await settle()
  assert.equal(api.lists[1].path, "/api/v1/public/other/surveys")
  assert.equal(api.lists[1].query.locale, "en")
  assert.deepEqual(keys(shown), ["a", "a"])
  assert.deepEqual(stored(storage, "survey_state", "other").shown, ["id-a"])

  await shown[0].submit({ q: 1 })
  assert.equal(api.submits[0].path, "/api/v1/public/demo/surveys/id-a/responses")
  assert.deepEqual(stored(storage, "survey_state").closed, ["id-a"])
  assert.deepEqual(stored(storage, "survey_state", "other").closed, [])
})

test("规则 14：没绑定项目时先登记，绑定后自动开始", async () => {
  const api = server(survey("a"))
  const { client } = clientOf(api, { projectKey: undefined })
  const shown = collect(client)
  assert.equal(await client.public.getSurvey("a"), null)
  await settle()
  assert.equal(api.lists.length, 0)
  client.setProjectKey("demo")
  await settle()
  assert.deepEqual(keys(shown), ["a"])
})

test("规则 14：换绑取消旧项目等待中的展示，同一命名空间也不串用缓存", async (t) => {
  freeze(t)
  const api = server(survey("a", { delay_seconds: 10 }))
  const { client } = clientOf(api, { analytics: { namespace: "shared" } })
  const shown = collect(client)
  await settle()
  api.surveys = []
  client.setProjectKey("other")
  await settle()
  t.mock.timers.tick(20_000)
  assert.equal(api.lists.length, 2)
  assert.equal(shown.length, 0)
})

// ---- 15 / 16. 进程退出与兼容 ----

test("规则 15：等待中的延迟展示不吊住进程退出", () => {
  const list = {
    ttl_seconds: 600,
    cooldown_seconds: 0,
    data: [survey("a", { delay_seconds: 600 })],
  }
  const script = `
    import { memoryStorage, VerhubClient } from ${JSON.stringify(SDK_URL)}
    const client = new VerhubClient({
      baseUrl: ${JSON.stringify(BASE_URL)},
      projectKey: "demo",
      analytics: { storage: memoryStorage() },
      fetch: async () => new Response(${JSON.stringify(JSON.stringify(list))}),
    })
    client.public.onSurvey(() => {})
    await client.public.getSurvey("a")
    console.log("ready")
  `
  const result = spawnSync(process.execPath, ["--input-type=module", "-e", script], {
    encoding: "utf8",
    timeout: 20_000,
  })
  assert.equal(result.status, 0, result.stderr)
  assert.match(result.stdout, /ready/)
})

test("规则 16：track 立即返回，回调不在 track 的调用栈里执行", async () => {
  const api = server(survey("a", onEvent("x")))
  const { client } = clientOf(api)
  const shown = collect(client)
  await settle()
  assert.equal(client.public.track("x"), undefined)
  assert.equal(shown.length, 0)
  await settle()
  assert.equal(shown.length, 1)
})

// ---- 启动匹配、异常响应与边界 ----

test("规则 5：首次拉取失败，之后由 track 恢复时补上启动触发，仍只匹配一次", async (t) => {
  freeze(t)
  const api = server(survey("a"), survey("b"))
  api.onList = () => {
    throw new Error("offline")
  }
  const { client } = clientOf(api)
  const shown = collect(client)
  await settle()
  assert.equal(shown.length, 0)

  api.onList = null
  t.mock.timers.tick(60_000)
  client.public.track("x")
  await settle()
  assert.deepEqual(keys(shown), ["a"])
  client.public.track("x")
  await settle()
  assert.deepEqual(keys(shown), ["a"])
})

test("规则 5：没登记回调时取过清单，登记后仍会匹配启动触发", async () => {
  const api = server(survey("a"))
  const { client } = clientOf(api)
  await client.public.getSurvey("a")
  const shown = collect(client)
  await settle()
  assert.deepEqual(keys(shown), ["a"])
  assert.equal(api.lists.length, 1)
})

test("规则 4：清单响应缺少 data 数组按失败处理，保留旧缓存与计数，60 秒后重试", async (t) => {
  freeze(t)
  const bad = ["<html>login</html>", "", "null", "[]", "{}", '{"data":{}}']
  for (const body of bad) {
    const api = server(survey("a", onEvent("x", { count: 5 })))
    const { client, storage } = clientOf(api)
    collect(client)
    client.public.track("x")
    await settle()
    const cached = storage.read(keyOf("survey_cache"))

    t.mock.timers.tick(2 * 3600 * 1000)
    api.onList = () => new Response(body)
    assert.equal((await client.public.getSurvey("a"))?.key, "a", body)
    assert.equal(storage.read(keyOf("survey_cache")), cached, body)
    assert.equal(stored(storage, "survey_state").counts["id-a"], 1, body)

    t.mock.timers.tick(59_000)
    await client.public.getSurvey("a")
    assert.equal(api.lists.length, 2, body)
    t.mock.timers.tick(1000)
    await client.public.getSurvey("a")
    assert.equal(api.lists.length, 3, body)
  }
})

test("submit：成功状态但响应体不是对象时转为待发", async () => {
  for (const body of ["<html>login</html>", "null", "[]"]) {
    const api = server(survey("a"))
    const { client, storage } = clientOf(api)
    api.onSubmit = () => new Response(body)
    await (await client.public.getSurvey("a")).submit({ q: 5 })
    await client.public.flush()
    assert.equal(stored(storage, "survey_outbox").length, 1, body)
    assert.deepEqual(api.reported(), ["survey_shown", "survey_submitted"])

    api.onSubmit = null
    await client.public.flush()
    assert.equal(storage.read(keyOf("survey_outbox")), null, body)
  }
})

test("submit：关闭之后仍会发送答案并上报提交，之后再提交是空操作", async () => {
  const api = server(survey("a"))
  const { client } = clientOf(api)
  const item = await client.public.getSurvey("a")
  item.dismiss()
  await item.submit({ q: 5 })
  await item.submit({ q: 1 })
  await client.public.flush()
  assert.deepEqual(
    api.submits.map((call) => call.body.answers),
    [{ q: 5 }],
  )
  assert.deepEqual(api.reported(), ["survey_shown", "survey_dismissed", "survey_submitted"])
})

test("submit：403 等其他不可重试的 4xx 抛错，不留存", async () => {
  const api = server(survey("a"))
  const { client, storage } = clientOf(api)
  api.onSubmit = () => api.json({ message: "forbidden" }, 403)
  const item = await client.public.getSurvey("a")
  await assert.rejects(
    item.submit({ q: 5 }),
    (error) => error instanceof VerhubApiError && error.status === 403,
  )
  assert.equal(storage.read(keyOf("survey_outbox")), null)
})

test("submit：app_version 与事件一致，没有应用标识时取 version 选项", async () => {
  const cases = [
    [{ appIdentifier: "MyApp/1.2.0" }, { version: "9.9.9" }, "1.2.0"],
    [{}, { version: "9.9.9" }, "9.9.9"],
    [{ appIdentifier: "MyApp" }, { version: "9.9.9" }, "9.9.9"],
    [{}, {}, undefined],
  ]
  for (const [options, surveyOptions, expected] of cases) {
    const api = server(survey("a"))
    const { client } = clientOf(api, options)
    await (await client.public.getSurvey("a", surveyOptions)).submit({ q: 5 })
    assert.equal(api.submits[0].body.app_version, expected)
  }
})

test("规则 9：getSurvey 的标识去空白转小写后比对", async () => {
  const { client } = clientOf(server(survey("feature-vote")))
  assert.equal((await client.public.getSurvey("  Feature-Vote "))?.key, "feature-vote")
})

test("规则 7：时钟回拨后视为冷却已过", async () => {
  const api = server(survey("a"))
  api.cooldown = DAY
  const storage = memoryStorage()
  const future = Math.floor(Date.now() / 1000) + 10 * DAY
  storage.write(
    keyOf("survey_state"),
    JSON.stringify({ shown: ["old"], closed: [], counts: {}, last_shown_at: future }),
  )
  const shown = collect(clientOf(api, { storage }).client)
  await settle()
  assert.deepEqual(keys(shown), ["a"])
})

test("deleteMyData：删除本机标识成功后清掉待发答卷，失败或删别人的不动", async () => {
  for (const persistence of ["device", "session"]) {
    const api = server(survey("a"))
    let status = 200
    const fetch = async (input, init) =>
      init.method === "DELETE" ? api.json({ deleted: 0 }, status) : api.fetch(input, init)
    const { client, storage } = clientOf({ fetch }, { analytics: { persistence } })
    api.onSubmit = () => api.json({}, 503)
    const submit = async () => (await client.public.getSurvey("a")).submit({ q: 5 })
    /** 再补发一次，返回这次发出的答卷数；0 表示待发为空。 */
    const resent = async () => {
      const before = api.submits.length
      await client.public.flush()
      return api.submits.length - before
    }

    await submit()
    await client.public.deleteMyData("someone-else")
    assert.equal(await resent(), 1)
    status = 500
    await assert.rejects(client.public.deleteMyData(), VerhubApiError)
    assert.equal(await resent(), 1)

    status = 200
    await client.public.deleteMyData(client.public.distinctId)
    assert.equal(await resent(), 0)
    assert.equal(storage.read(keyOf("survey_outbox")), null)
  }
})

test("deleteMyData：本次运行没用过调查也会清掉上次留下的待发答卷", async () => {
  for (const explicit of [false, true]) {
    const storage = memoryStorage()
    storage.write(keyOf("distinct_id"), "me")
    storage.write(keyOf("survey_outbox"), "[]")
    const api = { fetch: async () => new Response('{"deleted":0}') }
    const { client } = clientOf(api, { storage })
    await client.public.deleteMyData(explicit ? "me" : undefined)
    assert.equal(storage.read(keyOf("survey_outbox")), null)
  }
  const { client, storage } = clientOf({ fetch: async () => new Response('{"deleted":0}') })
  await client.public.deleteMyData("someone-else")
  assert.equal(storage.read(keyOf("distinct_id")), null, "显式传标识时不生成本机标识")
})

test("deleteMyData：等正在补发的那份结束再删，期间不补发", async () => {
  const api = server(survey("a"), survey("b"))
  const log = []
  let release
  const fetch = async (input, init) => {
    if (init.method !== "DELETE") {
      return api.fetch(input, init)
    }
    log.push("delete")
    await new Promise((resolve) => (release = resolve))
    return api.json({ deleted: 0 })
  }
  const { client, storage } = clientOf({ fetch })
  api.onSubmit = () => api.json({}, 503)
  for (const key of ["a", "b"]) {
    await (await client.public.getSurvey(key)).submit({ q: 5 })
  }

  let finish
  api.onSubmit = async () => {
    log.push("submit")
    await new Promise((resolve) => (finish = resolve))
    return api.json({ accepted: true })
  }
  const resending = client.public.flush()
  await settle()
  const deleting = client.public.deleteMyData()
  await settle()
  assert.deepEqual(log, ["submit"])
  finish()
  await resending
  await settle()
  await client.public.flush()
  assert.deepEqual(log, ["submit", "delete"])
  release()
  await deleting
  assert.equal(storage.read(keyOf("survey_outbox")), null)
})

test("提交的 2xx 响应没有 accepted 时转为待发", async () => {
  for (const body of ["", "{}"]) {
    const api = server(survey("a"))
    const { client } = clientOf(api)
    api.onSubmit = () => new Response(body)
    await (await client.public.getSurvey("a")).submit({ q: 5 })
    api.onSubmit = null
    await client.public.flush()
    await client.public.flush()
    assert.equal(api.submits.length, 2)
  }
})

// ---- 管理接口 ----

test("管理接口打到各自的路径", async () => {
  const calls = []
  const { admin } = new VerhubClient({
    baseUrl: BASE_URL,
    projectKey: "demo",
    token: "tok",
    fetch: async (url, init) => {
      const call = [init.method, String(url).slice(BASE_URL.length)]
      calls.push(init.body ? [...call, JSON.parse(init.body)] : call)
      return new Response("{}")
    },
  })
  await admin.listSurveys({ status: "active", search: "nps", limit: 5 })
  await admin.getSurvey("s/1")
  await admin.createSurvey({ key: "nps", title: "T", questions: [], description: undefined })
  await admin.updateSurvey("s1", { status: "paused", ends_at: null })
  await admin.deleteSurvey("s1")
  await admin.duplicateSurvey("s1")
  await admin.getSurveyResults("s1", { platform: "web", app_version: "1.0", country_code: "CN" })
  await admin.listSurveyResponses("s1", { offset: 20, start_time: 1, end_time: 2 })

  const root = "/admin/projects/demo/surveys"
  assert.deepEqual(calls, [
    ["GET", `${root}?limit=5&status=active&search=nps`],
    ["GET", `${root}/s%2F1`],
    ["POST", root, { key: "nps", title: "T", questions: [] }],
    ["PATCH", `${root}/s1`, { status: "paused", ends_at: null }],
    ["DELETE", `${root}/s1`],
    ["POST", `${root}/s1/duplicate`],
    ["GET", `${root}/s1/results?platform=web&app_version=1.0&country_code=CN`],
    ["GET", `${root}/s1/responses?offset=20&start_time=1&end_time=2`],
  ])
})
