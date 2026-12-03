/**
 * Copyright (c) Mudita sp. z o.o. All rights reserved.
 * For licensing, see https://github.com/mudita/mudita-center/blob/master/LICENSE.md
 */

import { ApiDevice, buildOsInfoGetRequest } from "devices/api-device/models"
import { ApiDeviceSerialPort } from "devices/api-device/adapters"

export const getOsInfo = (device: ApiDevice) => {
  return ApiDeviceSerialPort.request(device, {
    ...buildOsInfoGetRequest(),
    options: {
      timeout: 5_000,
      retries: 2,
    },
  })
}
