/**
 * Copyright (c) Mudita sp. z o.o. All rights reserved.
 * For licensing, see https://github.com/mudita/mudita-center/blob/master/LICENSE.md
 */

export enum DeviceErrorType {
  RequestParsingFailed = 900,
  ResponseParsingFailed = 901,
  /**
   * The request was addressed to a device of a different type than the adapter
   * handles, e.g. a Harmony query still mounted while the active device has
   * switched to an API device. Nothing is written to the serial port.
   */
  IncompatibleDevice = 902,
  Critical = 999,
}
