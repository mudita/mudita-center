/**
 * Copyright (c) Mudita sp. z o.o. All rights reserved.
 * For licensing, see https://github.com/mudita/mudita-center/blob/master/LICENSE.md
 */

import {
  ApiDevice,
  buildOsUpdatePostRequest,
  OsUpdatePostRequest,
} from "devices/api-device/models"
import { ApiDeviceSerialPort } from "devices/api-device/adapters"

// OS_UPDATE must not be sent twice: after the device restarts, a repeated request is
// rejected and replaces the update result kept by the device. `retries: -1` is the only
// value that disables every retry in the serial layer (`retries: 0` still retries once).
export const postOsUpdate = (device: ApiDevice, req: OsUpdatePostRequest) => {
  return ApiDeviceSerialPort.request(device, {
    ...buildOsUpdatePostRequest(req),
    options: {
      timeout: 10_000,
      retries: -1,
    },
  })
}
