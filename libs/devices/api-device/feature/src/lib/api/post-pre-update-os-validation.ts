/**
 * Copyright (c) Mudita sp. z o.o. All rights reserved.
 * For licensing, see https://github.com/mudita/mudita-center/blob/master/LICENSE.md
 */

import {
  ApiDevice,
  buildPreUpdateOsValidationPostRequest,
  PreUpdateOsValidationPostRequest,
} from "devices/api-device/models"
import { ApiDeviceSerialPort } from "devices/api-device/adapters"

export const postPreUpdateOsValidation = (
  device: ApiDevice,
  req: PreUpdateOsValidationPostRequest
) => {
  return ApiDeviceSerialPort.request(device, {
    ...buildPreUpdateOsValidationPostRequest(req),
    options: {
      timeout: 5_000,
      retries: 2,
    },
  })
}
