/**
 * Copyright (c) Mudita sp. z o.o. All rights reserved.
 * For licensing, see https://github.com/mudita/mudita-center/blob/master/LICENSE.md
 */

import { LOCK_RENEW_MS, LOCK_TTL_MS, withLock } from "./lock"
import { MemoryStorage } from "./storage/memory-storage"
import { getJson, putJson } from "./storage/storage"

const KEY = "v3/dev-ota/MuditaDeviceN/.lock"

const setup = () => {
  jest.useFakeTimers({ now: Date.parse("2026-12-04T10:00:00Z") })
  const storage = new MemoryStorage()
  let finishOperation: () => void = () => undefined
  const running = withLock(
    storage,
    KEY,
    { owner: "cli:1", operation: "publish" },
    () =>
      new Promise<string>((resolve) => {
        finishOperation = () => resolve("done")
      })
  )
  return { storage, running, finish: () => finishOperation() }
}

afterEach(() => {
  jest.useRealTimers()
})

describe("withLock", () => {
  it("renews the lock, so a long operation is not taken over after the TTL", async () => {
    const { storage, running, finish } = setup()
    await jest.advanceTimersByTimeAsync(LOCK_TTL_MS + LOCK_RENEW_MS)

    await expect(
      withLock(storage, KEY, { owner: "cli:2", operation: "publish" }, () =>
        Promise.resolve()
      )
    ).rejects.toThrow("Another operation is in progress")
    const renewed = await getJson<{ renewed_at?: string }>(storage, KEY)
    expect(renewed?.renewed_at).toBe(new Date().toISOString())

    finish()
    await expect(running).resolves.toBe("done")
    const released = await getJson<{ released_at?: string }>(storage, KEY)
    expect(released?.released_at).toBeDefined()
  })

  it("fails an operation whose lock was taken over while it ran", async () => {
    const { storage, running, finish } = setup()
    await jest.advanceTimersByTimeAsync(0)
    await putJson(storage, KEY, {
      owner: "cli:2",
      operation: "publish",
      created_at: new Date().toISOString(),
    })
    await jest.advanceTimersByTimeAsync(LOCK_RENEW_MS)

    finish()
    await expect(running).rejects.toThrow("was taken over")
    const lock = await getJson<{ owner: string }>(storage, KEY)
    expect(lock?.owner).toBe("cli:2")
  })
})
