/**
 * Copyright (c) Mudita sp. z o.o. All rights reserved.
 * For licensing, see https://github.com/mudita/mudita-center/blob/master/LICENSE.md
 */

import { OsUpdateError } from "devices/common/models"
import { getOsUpdateErrorInfo } from "./os-update-error"
import { UpdateOsError, UpdateOsErrorName } from "./update-os"

jest.mock("app-utils/renderer", () => ({ AppFileSystem: {} }))
jest.mock("app-utils/common", () => ({ delay: jest.fn() }))
jest.mock("../../api/get-os-info", () => ({ getOsInfo: jest.fn() }))
jest.mock("../../api/post-pre-update-os-validation", () => ({
  postPreUpdateOsValidation: jest.fn(),
}))
jest.mock("../../api/post-os-update", () => ({ postOsUpdate: jest.fn() }))
jest.mock("../serial-upload-files/serial-upload-files-from-path", () => ({
  serialUploadFilesFromPath: jest.fn(),
}))

const validation = (battery: boolean, storage: boolean) => ({
  battery: { validated: battery, minPercentage: 15 },
  storage: { validated: storage, minSpace: 269744 },
})

describe("getOsUpdateErrorInfo", () => {
  it("maps a cancelled update to UpdateAborted", () => {
    expect(
      getOsUpdateErrorInfo(new UpdateOsError(UpdateOsErrorName.Aborted))
    ).toEqual({ error: OsUpdateError.UpdateAborted })
  })

  it("maps a low battery to BatteryFlat with the level required by the device", () => {
    expect(
      getOsUpdateErrorInfo(
        new UpdateOsError(
          UpdateOsErrorName.ValidationFailed,
          validation(false, true)
        )
      )
    ).toEqual({ error: OsUpdateError.BatteryFlat, minBatteryLevel: 15 })
  })

  it("maps missing storage to NotEnoughSpace with the space required by the device", () => {
    expect(
      getOsUpdateErrorInfo(
        new UpdateOsError(
          UpdateOsErrorName.ValidationFailed,
          validation(true, false)
        )
      )
    ).toEqual({ error: OsUpdateError.NotEnoughSpace, requiredSpace: 269744 })
  })

  it("maps a failed validation request to UpdateFailed", () => {
    expect(
      getOsUpdateErrorInfo(
        new UpdateOsError(UpdateOsErrorName.ValidationFailed, { ok: false })
      )
    ).toEqual({ error: OsUpdateError.UpdateFailed })
  })

  it.each([
    UpdateOsErrorName.DeviceInfoFailed,
    UpdateOsErrorName.UpdateInProgress,
    UpdateOsErrorName.PackageReadFailed,
    UpdateOsErrorName.UploadFailed,
    UpdateOsErrorName.InstallRejected,
    UpdateOsErrorName.ReconnectTimeout,
    UpdateOsErrorName.ResultTimeout,
    UpdateOsErrorName.UpdateFailed,
  ])("maps %s to UpdateFailed", (errorName) => {
    expect(getOsUpdateErrorInfo(new UpdateOsError(errorName))).toEqual({
      error: OsUpdateError.UpdateFailed,
    })
  })

  it("maps an unexpected error to UpdateFailed", () => {
    expect(getOsUpdateErrorInfo(new Error("boom"))).toEqual({
      error: OsUpdateError.UpdateFailed,
    })
  })
})
