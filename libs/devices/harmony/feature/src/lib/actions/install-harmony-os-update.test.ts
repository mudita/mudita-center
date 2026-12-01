/**
 * Copyright (c) Mudita sp. z o.o. All rights reserved.
 * For licensing, see https://github.com/mudita/mudita-center/blob/master/LICENSE.md
 */

import { Harmony, HarmonyOSUpdateError } from "devices/harmony/models"
import { FailedTransferErrorName } from "devices/common/models"
import { uploadFiles } from "./upload-files"
import { updateHarmony } from "../api/update-harmony"
import { removeFileFromHarmony } from "../api/remove-file-from-harmony"
import { getHarmonyInfo } from "../api/get-harmony-info"
import { installHarmonyOsUpdate } from "./install-harmony-os-update"

jest.mock("app-utils/common", () => ({
  delay: jest.fn(() => Promise.resolve()),
}))
jest.mock("./upload-files", () => ({ uploadFiles: jest.fn() }))
jest.mock("../api/update-harmony", () => ({ updateHarmony: jest.fn() }))
jest.mock("../api/remove-file-from-harmony", () => ({
  removeFileFromHarmony: jest.fn(),
}))
jest.mock("../api/get-harmony-info", () => ({ getHarmonyInfo: jest.fn() }))

const device = { id: "harmony" } as Harmony

const createFreezer = (frozenSequence: boolean[]) => {
  const sequence = [...frozenSequence]
  return {
    freeze: jest.fn(),
    isFrozen: jest.fn(async () => sequence.shift() ?? false),
    release: jest.fn(),
  }
}

const params = (freezer = createFreezer([false, true, true, false])) => ({
  device,
  fileName: "BellHybrid-2.10.0-RT1051-Update.tar",
  fileLocation: { scopeRelativePath: ["os-updates", "harmony", "update.tar"] },
  targetPath: "/sys/user/update.tar",
  expectedVersion: "2.10.0",
  freezer,
  abortController: new AbortController(),
  timeouts: { disconnect: 50, reconnect: 50, deviceInfo: 50, pollInterval: 0 },
})

describe("installHarmonyOsUpdate", () => {
  beforeEach(() => {
    jest.clearAllMocks()
    ;(uploadFiles as jest.Mock).mockResolvedValue({
      ok: true,
      data: { failed: [] },
    })
    ;(updateHarmony as jest.Mock).mockResolvedValue({ ok: true })
    ;(removeFileFromHarmony as jest.Mock).mockResolvedValue({ ok: true })
    ;(getHarmonyInfo as jest.Mock).mockResolvedValue({
      ok: true,
      body: { version: "2.10.0" },
    })
  })

  it("installs the update and returns the new version", async () => {
    const freezer = createFreezer([false, true, true, false])

    await expect(installHarmonyOsUpdate(params(freezer))).resolves.toBe(
      "2.10.0"
    )
    expect(freezer.freeze).toHaveBeenCalledWith(device, 5 * 60_000)
    expect(updateHarmony).toHaveBeenCalledTimes(1)
    expect(removeFileFromHarmony).toHaveBeenCalledWith({
      device,
      targetPath: "/sys/user/update.tar",
    })
  })

  it("does not restart the device when the upload reports failed files", async () => {
    ;(uploadFiles as jest.Mock).mockResolvedValue({
      ok: true,
      data: {
        failed: [{ id: "update.tar", errorName: "ChunkSendError" }],
      },
    })

    await expect(installHarmonyOsUpdate(params())).rejects.toBe(
      HarmonyOSUpdateError.UpdateFailed
    )
    expect(updateHarmony).not.toHaveBeenCalled()
  })

  it("reports an aborted upload as aborted", async () => {
    ;(uploadFiles as jest.Mock).mockResolvedValue({
      ok: true,
      data: {
        failed: [
          { id: "update.tar", errorName: FailedTransferErrorName.Aborted },
        ],
      },
    })

    await expect(installHarmonyOsUpdate(params())).rejects.toBe(
      HarmonyOSUpdateError.UpdateAborted
    )
    expect(updateHarmony).not.toHaveBeenCalled()
  })

  it("fails when the device does not disconnect in time", async () => {
    const freezer = createFreezer([])
    freezer.isFrozen.mockResolvedValue(false)

    await expect(installHarmonyOsUpdate(params(freezer))).rejects.toBe(
      HarmonyOSUpdateError.UpdateFailed
    )
    expect(freezer.release).toHaveBeenCalledWith(device)
  })

  it("fails when the device does not reconnect in time", async () => {
    const freezer = createFreezer([])
    freezer.isFrozen.mockResolvedValue(true)

    await expect(installHarmonyOsUpdate(params(freezer))).rejects.toBe(
      HarmonyOSUpdateError.UpdateFailed
    )
    // The device is still restarting: it stays frozen until it is back.
    expect(freezer.release).not.toHaveBeenCalled()
  })

  it("fails when the device reports an older version after the restart", async () => {
    ;(getHarmonyInfo as jest.Mock).mockResolvedValue({
      ok: true,
      body: { version: "2.9.0" },
    })

    await expect(installHarmonyOsUpdate(params())).rejects.toBe(
      HarmonyOSUpdateError.UpdateFailed
    )
    expect(removeFileFromHarmony).toHaveBeenCalled()
  })

  it("accepts a version formatted differently by the device", async () => {
    ;(getHarmonyInfo as jest.Mock).mockResolvedValue({
      ok: true,
      body: { version: "2.10.0-rc.2" },
    })

    await expect(installHarmonyOsUpdate(params())).resolves.toBe("2.10.0-rc.2")
  })

  it("stops waiting when the update is aborted", async () => {
    const abortController = new AbortController()
    const freezer = createFreezer([])
    freezer.isFrozen.mockImplementation(async () => {
      abortController.abort()
      return false
    })

    await expect(
      installHarmonyOsUpdate({ ...params(freezer), abortController })
    ).rejects.toBe(HarmonyOSUpdateError.UpdateAborted)
  })
})
