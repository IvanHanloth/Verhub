// 应用版本随事件上报的行为约定，与 sdk/vanilla-js/verhub-sdk.test.mjs 是同一份断言。
//
// 跑在构建产物 dist 上（`npm run build` 之后）。

import assert from "node:assert/strict"
import test from "node:test"

import { VerhubClient } from "../dist/index.js"

const BASE_URL = "https://example.com/api/v1"

test("应用标识里的版本随事件上报，beacon 兜底也带上", async () => {
  const bodies = []
  const client = new VerhubClient({
    baseUrl: BASE_URL,
    projectKey: "demo",
    appIdentifier: "MyApp/v4.0.0-beta.1",
    fetch: async (_url, init) => {
      bodies.push(JSON.parse(init.body))
      return new Response("{}", { status: 200 })
    },
  })
  client.public.track("app_opened")
  await client.public.flush()
  await client.public.ingestEvents({ distinct_id: "d", app_version: "3.2.0", events: [] })
  assert.deepEqual(
    bodies.map((body) => body.app_version),
    ["4.0.0-beta.1", "3.2.0"],
  )

  const sent = []
  const saved = Object.getOwnPropertyDescriptor(globalThis, "navigator")
  Object.defineProperty(globalThis, "navigator", {
    configurable: true,
    value: { sendBeacon: (_url, blob) => sent.push(blob) > 0 },
  })
  try {
    client.public.beaconEvents({ distinct_id: "d", events: [] }, "demo")
  } finally {
    if (saved) Object.defineProperty(globalThis, "navigator", saved)
    else delete globalThis.navigator
  }
  assert.equal(JSON.parse(await sent[0].text()).app_version, "4.0.0-beta.1")
})

test("应用标识不带版本时不上报 app_version", async () => {
  for (const appIdentifier of [undefined, "MyApp", "MyApp/"]) {
    let body
    const client = new VerhubClient({
      baseUrl: BASE_URL,
      projectKey: "demo",
      appIdentifier,
      fetch: async (_url, init) => {
        body = JSON.parse(init.body)
        return new Response("{}", { status: 200 })
      },
    })
    await client.public.ingestEvents({ distinct_id: "d", events: [] })
    assert.ok(!("app_version" in body), String(appIdentifier))
  }
})
