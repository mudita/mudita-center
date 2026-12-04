/**
 * Copyright (c) Mudita sp. z o.o. All rights reserved.
 * For licensing, see https://github.com/mudita/mudita-center/blob/master/LICENSE.md
 */

import { ApiDevice } from "devices/api-device/models"
import { AppFileSystem } from "app-utils/renderer"
import { getOsInfo } from "../../api/get-os-info"
import { postPreUpdateOsValidation } from "../../api/post-pre-update-os-validation"
import { postOsUpdate } from "../../api/post-os-update"
import { serialUploadFilesFromPath } from "../serial-upload-files/serial-upload-files-from-path"
import {
  updateOs,
  UpdateOsError,
  UpdateOsErrorName,
  UpdateOsStep,
} from "./update-os"

jest.mock("app-utils/renderer", () => ({
  AppFileSystem: { fileStats: jest.fn(), calculateFileCrc32: jest.fn() },
}))
jest.mock("app-utils/common", () => ({
  delay: jest.fn(() => Promise.resolve()),
}))
jest.mock("../../api/get-os-info")
jest.mock("../../api/post-pre-update-os-validation")
jest.mock("../../api/post-os-update")
jest.mock("../serial-upload-files/serial-upload-files-from-path")

const device = { id: "device-n" } as ApiDevice

const osInfo = (state: string, osVersion = "0.1.0", errorCode = 0) => ({
  ok: true,
  body: {
    updatesPath: "/os/update",
    osVersion,
    updateStrategy: "restart",
    updateStatus: { state, errorCode },
  },
})

const validation = (validated = true) => ({
  ok: true,
  body: {
    battery: { validated: true, minPercentage: 30 },
    storage: { validated, minSpace: 269744 },
  },
})

const createFreezer = (frozenSequence: boolean[]) => {
  const sequence = [...frozenSequence]
  return {
    freeze: jest.fn(),
    isFrozen: jest.fn(async () => sequence.shift() ?? false),
    release: jest.fn(),
  }
}

const params = (freezer = createFreezer([true, false])) => ({
  device,
  packageLocation: { scopeRelativePath: ["os-updates", "os-0.2.0.img"] },
  packageFileName: "os-0.2.0.img",
  expectedVersion: "0.2.0",
  freezer,
  abortController: new AbortController(),
  timeouts: { disconnect: 50, reconnect: 50, result: 50, pollInterval: 0 },
})

const expectUpdateOsError = async (
  promise: Promise<unknown>,
  errorName: UpdateOsErrorName
) => {
  await expect(promise).rejects.toBeInstanceOf(UpdateOsError)
  await promise.catch((error: UpdateOsError) =>
    expect(error.errorName).toBe(errorName)
  )
}

describe("updateOs", () => {
  beforeEach(() => {
    jest.clearAllMocks()
    ;(AppFileSystem.fileStats as jest.Mock).mockResolvedValue({
      ok: true,
      data: { size: 269744 },
    })
    ;(AppFileSystem.calculateFileCrc32 as jest.Mock).mockResolvedValue({
      ok: true,
      data: "70750300",
    })
    ;(postPreUpdateOsValidation as jest.Mock).mockResolvedValue(validation())
    ;(serialUploadFilesFromPath as jest.Mock).mockResolvedValue({
      ok: true,
      data: { failed: [] },
    })
    ;(postOsUpdate as jest.Mock).mockResolvedValue({ ok: true, body: {} })
  })

  it("installs the package and freezes the device only after OS_UPDATE was accepted", async () => {
    const order: string[] = []
    ;(postOsUpdate as jest.Mock).mockImplementation(async () => {
      order.push("OS_UPDATE")
      return { ok: true, body: {} }
    })
    const freezer = createFreezer([true, false])
    freezer.freeze.mockImplementation(() => order.push("freeze"))
    const onStep = jest.fn((step: UpdateOsStep) => order.push(step))
    ;(getOsInfo as jest.Mock)
      .mockResolvedValueOnce(osInfo("idle"))
      .mockResolvedValueOnce(osInfo("trial_boot", "0.2.0"))
      .mockResolvedValueOnce(osInfo("install_confirmed", "0.2.0"))

    const result = await updateOs({ ...params(freezer), onStep })

    expect(result.osVersion).toBe("0.2.0")
    expect(order).toEqual([
      UpdateOsStep.Validating,
      UpdateOsStep.Uploading,
      UpdateOsStep.Installing,
      "OS_UPDATE",
      "freeze",
      UpdateOsStep.Restarting,
      UpdateOsStep.Verifying,
    ])
    expect(postOsUpdate).toHaveBeenCalledTimes(1)
    expect(postOsUpdate).toHaveBeenCalledWith(device, {
      path: "/os/update/os-0.2.0.img",
      updateFileSize: 269744,
      crc32: "70750300",
    })
    expect(postPreUpdateOsValidation).toHaveBeenCalledWith(device, {
      lang: "en-US",
      updateFileSize: 269744,
    })
  })

  it("stops when an update is already in progress", async () => {
    ;(getOsInfo as jest.Mock).mockResolvedValue(osInfo("trial_boot"))
    await expectUpdateOsError(
      updateOs(params()),
      UpdateOsErrorName.UpdateInProgress
    )
    expect(serialUploadFilesFromPath).not.toHaveBeenCalled()
  })

  it("stops when the device rejects the update conditions", async () => {
    ;(getOsInfo as jest.Mock).mockResolvedValue(osInfo("idle"))
    ;(postPreUpdateOsValidation as jest.Mock).mockResolvedValue(
      validation(false)
    )
    await expectUpdateOsError(
      updateOs(params()),
      UpdateOsErrorName.ValidationFailed
    )
    expect(serialUploadFilesFromPath).not.toHaveBeenCalled()
  })

  it("does not send OS_UPDATE when the upload reports failed files", async () => {
    ;(getOsInfo as jest.Mock).mockResolvedValue(osInfo("idle"))
    ;(serialUploadFilesFromPath as jest.Mock).mockResolvedValue({
      ok: true,
      data: { failed: [{ id: "os-0.2.0.img", errorName: "ChunkSendError" }] },
    })
    await expectUpdateOsError(
      updateOs(params()),
      UpdateOsErrorName.UploadFailed
    )
    expect(postOsUpdate).not.toHaveBeenCalled()
  })

  it("reports the device error code when OS_UPDATE is rejected", async () => {
    ;(getOsInfo as jest.Mock).mockResolvedValue(osInfo("idle"))
    ;(postOsUpdate as jest.Mock).mockResolvedValue({
      ok: false,
      status: 422,
      body: { error: "image_invalid" },
    })
    const promise = updateOs(params())
    await expectUpdateOsError(promise, UpdateOsErrorName.InstallRejected)
    await promise.catch((error: UpdateOsError) =>
      expect(error.details).toEqual({ status: 422, error: "image_invalid" })
    )
  })

  it("fails when the device rolled back to the previous version", async () => {
    ;(getOsInfo as jest.Mock)
      .mockResolvedValueOnce(osInfo("idle"))
      .mockResolvedValue(osInfo("rollback", "0.1.0", 6))
    await expectUpdateOsError(
      updateOs(params()),
      UpdateOsErrorName.UpdateFailed
    )
  })

  it("fails when the device does not reconnect in time", async () => {
    ;(getOsInfo as jest.Mock).mockResolvedValue(osInfo("idle"))
    const freezer = createFreezer([true])
    freezer.isFrozen.mockResolvedValue(true)
    await expectUpdateOsError(
      updateOs(params(freezer)),
      UpdateOsErrorName.ReconnectTimeout
    )
    // The device is still restarting: it stays frozen until it is back.
    expect(freezer.release).not.toHaveBeenCalled()
  })

  it("fails when no final result arrives in time", async () => {
    ;(getOsInfo as jest.Mock)
      .mockResolvedValueOnce(osInfo("idle"))
      .mockResolvedValue(osInfo("trial_boot", "0.2.0"))
    await expectUpdateOsError(
      updateOs(params()),
      UpdateOsErrorName.ResultTimeout
    )
  })

  it("releases the device when it does not restart after OS_UPDATE", async () => {
    ;(getOsInfo as jest.Mock).mockResolvedValue(osInfo("idle"))
    const freezer = createFreezer([])
    await expectUpdateOsError(
      updateOs(params(freezer)),
      UpdateOsErrorName.ResultTimeout
    )
    expect(freezer.release).toHaveBeenCalledWith(device)
  })

  it("accepts the expected version formatted differently by the device", async () => {
    ;(getOsInfo as jest.Mock)
      .mockResolvedValueOnce(osInfo("idle"))
      .mockResolvedValue(osInfo("install_confirmed", "v0.2.0"))
    await expect(updateOs(params())).resolves.toMatchObject({
      osVersion: "v0.2.0",
    })
  })
})
