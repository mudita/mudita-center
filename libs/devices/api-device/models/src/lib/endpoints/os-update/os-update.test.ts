/**
 * Copyright (c) Mudita sp. z o.o. All rights reserved.
 * For licensing, see https://github.com/mudita/mudita-center/blob/master/LICENSE.md
 */

import {
  getOsUpdateResultGroup,
  OsInfoGetResponseValidator,
  OsUpdateResultGroup,
} from "./os-info"
import { PreUpdateOsValidationPostResponseValidator } from "./pre-update-os-validation"
import {
  buildOsUpdatePostRequest,
  OsUpdatePostRequestValidator,
} from "./os-update"

// Response captured from a Device N prototype (firmware 0.2.0).
const deviceOsInfo = {
  updatesPath: "/os/update",
  osVersion: "0.2.0",
  updateStrategy: "restart",
  updateStatus: {
    state: "install_confirmed",
    errorCode: 0,
    stagedSize: 269744,
    stagedCrc32: "70750300",
    stagedVersion: "0.2.0",
    attemptCount: 1,
  },
  bootloaderVersion: "0.2.0",
  backupVersion: "0.1.0",
}

describe("OsInfoGetResponseValidator", () => {
  it("accepts the device response and drops diagnostic fields", () => {
    const result = OsInfoGetResponseValidator.safeParse(deviceOsInfo)
    expect(result.success).toBeTruthy()
    expect(result.data?.updateStatus).toEqual({
      state: "install_confirmed",
      errorCode: 0,
      stagedVersion: "0.2.0",
    })
  })

  it("accepts null optional fields", () => {
    const result = OsInfoGetResponseValidator.safeParse({
      ...deviceOsInfo,
      updateStatus: { state: "idle", errorCode: 0, stagedVersion: null },
      bootloaderVersion: null,
      backupVersion: null,
    })
    expect(result.success).toBeTruthy()
  })

  it.each(["updatesPath", "osVersion", "updateStrategy", "updateStatus"])(
    "fails when %s is missing",
    (field) => {
      const body: Record<string, unknown> = { ...deviceOsInfo }
      delete body[field]
      expect(OsInfoGetResponseValidator.safeParse(body).success).toBeFalsy()
    }
  )
})

describe("getOsUpdateResultGroup", () => {
  it.each([
    ["install_confirmed", OsUpdateResultGroup.Success],
    ["rollback", OsUpdateResultGroup.Failed],
    ["install_failure", OsUpdateResultGroup.Failed],
    ["download_failed", OsUpdateResultGroup.Failed],
    ["idle", OsUpdateResultGroup.NoResult],
    ["trial_boot", OsUpdateResultGroup.InProgress],
    ["some_future_state", OsUpdateResultGroup.InProgress],
  ])("maps %s to %s", (state, group) => {
    expect(getOsUpdateResultGroup(state)).toBe(group)
  })
})

describe("PreUpdateOsValidationPostResponseValidator", () => {
  it("accepts a failed storage validation with a message", () => {
    const result = PreUpdateOsValidationPostResponseValidator.safeParse({
      battery: { validated: true, minPercentage: 30 },
      storage: {
        validated: false,
        minSpace: 99999999,
        message: "Not enough free storage space for update.",
      },
    })
    expect(result.success).toBeTruthy()
  })
})

describe("buildOsUpdatePostRequest", () => {
  it("sends the size as imageSize, as the current firmware expects", () => {
    const request = buildOsUpdatePostRequest({
      path: "/os/update/os-0.2.0.img",
      updateFileSize: 269744,
      crc32: "70750300",
    })
    expect(request.body).toEqual({
      path: "/os/update/os-0.2.0.img",
      imageSize: 269744,
      crc32: "70750300",
    })
    expect(OsUpdatePostRequestValidator.safeParse(request.body).success).toBe(
      true
    )
  })
})
