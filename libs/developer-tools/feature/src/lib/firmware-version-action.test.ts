/**
 * Copyright (c) Mudita sp. z o.o. All rights reserved.
 * For licensing, see https://github.com/mudita/mudita-center/blob/master/LICENSE.md
 */

import {
  FirmwareVersionAction,
  getFirmwareVersionAction,
} from "./firmware-version-action"

describe("getFirmwareVersionAction", () => {
  it.each([
    ["0.3.0", "0.2.0", undefined, undefined, FirmwareVersionAction.Install],
    ["0.1.0", "0.2.0", undefined, undefined, FirmwareVersionAction.Downgrade],
    ["0.2.0", "0.2.0", undefined, undefined, FirmwareVersionAction.Reinstall],
    [
      "0.3.0-dev.ota-fix.3",
      "0.2.0",
      undefined,
      undefined,
      FirmwareVersionAction.Install,
    ],
    [
      "0.2.0-rc.1",
      "0.2.0",
      undefined,
      undefined,
      FirmwareVersionAction.Downgrade,
    ],
    ["0.3.0", "0.2.0", "0.3.0", "0.2.0", FirmwareVersionAction.Blocked],
    ["0.3.0", "0.2.0", "0.2.0", "0.2.0", FirmwareVersionAction.Install],
    ["0.3.0", undefined, undefined, undefined, FirmwareVersionAction.Install],
  ])(
    "%s over %s (bootloader %s required, %s installed) is %s",
    (version, installed, minBootloader, bootloader, action) => {
      expect(
        getFirmwareVersionAction(version, installed, minBootloader, bootloader)
      ).toBe(action)
    }
  )

  it("blocks a version below the lowest one the device can install", () => {
    expect(
      getFirmwareVersionAction("1.8.2", "2.10.0", undefined, undefined, "1.9.0")
    ).toBe(FirmwareVersionAction.Blocked)
    expect(
      getFirmwareVersionAction("1.9.0", "2.10.0", undefined, undefined, "1.9.0")
    ).toBe(FirmwareVersionAction.Downgrade)
  })
})
