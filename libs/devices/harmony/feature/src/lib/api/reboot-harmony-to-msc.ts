/**
 * Copyright (c) Mudita sp. z o.o. All rights reserved.
 * For licensing, see https://github.com/mudita/mudita-center/blob/master/LICENSE.md
 */

import {
  Harmony,
  HarmonyEndpointNamed,
  HarmonyMethodNamed,
} from "devices/harmony/models"
import { HarmonySerialPort } from "devices/harmony/adapters"

/**
 * Restarts the Harmony in mass storage (MSC) mode; it then connects as a Harmony MSC device,
 * which is flashed with the MSC flashing flow.
 */
export const rebootHarmonyToMsc = (device: Harmony) => {
  return HarmonySerialPort.request(device, {
    endpoint: HarmonyEndpointNamed.Reboot,
    method: HarmonyMethodNamed.Post,
    body: { rebootType: "msc" },
  })
}
