import { lastValueFrom, of, throwError } from "rxjs"

import { PublicCacheInvalidationInterceptor } from "./public-cache-invalidation.interceptor"

async function run(method: string, path: string, handled = of("ok")) {
  const cache = { invalidate: jest.fn() }
  const interceptor = new PublicCacheInvalidationInterceptor(cache as never)
  const context = { switchToHttp: () => ({ getRequest: () => ({ method, path }) }) }
  await lastValueFrom(interceptor.intercept(context as never, { handle: () => handled })).catch(
    () => undefined,
  )
  return cache.invalidate.mock.calls.length
}

describe("PublicCacheInvalidationInterceptor", () => {
  it.each([
    ["PATCH", "/api/v1/admin/projects/public/versions/1", 1],
    ["POST", "/api/v1/webhooks/github/verhub", 1],
    ["GET", "/api/v1/admin/projects", 0],
    ["POST", "/api/v1/public/verhub/versions/check-update", 0],
  ])("%s %s clears the cache %d time(s)", async (method, path, times) => {
    expect(await run(method, path)).toBe(times)
  })

  it("clears after a failed write too", async () => {
    expect(
      await run(
        "POST",
        "/api/v1/admin/projects",
        throwError(() => new Error("x")),
      ),
    ).toBe(1)
  })
})
