/**
 * Copyright (c) Mudita sp. z o.o. All rights reserved.
 * For licensing, see https://github.com/mudita/mudita-center/blob/master/LICENSE.md
 */

import { HarmonyOSUpdateError } from "devices/harmony/models"
import { isOsUpdateError } from "./os-update"

describe("isOsUpdateError", () => {
  // The Harmony flow passes its own errors to the common OS update UI as they are.
  it.each(Object.values(HarmonyOSUpdateError))(
    "recognises the Harmony error %s",
    (error) => {
      expect(isOsUpdateError(error)).toBe(true)
    }
  )

  it("does not recognise other values", () => {
    expect(isOsUpdateError("other")).toBe(false)
  })
})
