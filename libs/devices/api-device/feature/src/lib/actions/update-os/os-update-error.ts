/**
 * Copyright (c) Mudita sp. z o.o. All rights reserved.
 * For licensing, see https://github.com/mudita/mudita-center/blob/master/LICENSE.md
 */

import { OsUpdateError } from "devices/common/models"
import { PreUpdateOsValidation } from "devices/api-device/models"
import { UpdateOsError, UpdateOsErrorName } from "./update-os"

export interface OsUpdateErrorInfo {
  error: OsUpdateError
  // In bytes, for OsUpdateError.NotEnoughSpace.
  requiredSpace?: number
  // In percent, for OsUpdateError.BatteryFlat.
  minBatteryLevel?: number
}

const isValidationResult = (
  details: unknown
): details is PreUpdateOsValidation =>
  typeof details === "object" &&
  details !== null &&
  "battery" in details &&
  "storage" in details

// Maps an error of the update flow to an error the UI describes. Detailed codes go to logs;
// a rollback or an unknown result is shown as a failed update.
export const getOsUpdateErrorInfo = (error: unknown): OsUpdateErrorInfo => {
  if (!(error instanceof UpdateOsError)) {
    return { error: OsUpdateError.UpdateFailed }
  }
  switch (error.errorName) {
    case UpdateOsErrorName.Aborted:
      return { error: OsUpdateError.UpdateAborted }
    case UpdateOsErrorName.ValidationFailed: {
      if (!isValidationResult(error.details)) {
        return { error: OsUpdateError.UpdateFailed }
      }
      const { battery, storage } = error.details
      if (!battery.validated) {
        return {
          error: OsUpdateError.BatteryFlat,
          minBatteryLevel: battery.minPercentage,
        }
      }
      if (!storage.validated) {
        return {
          error: OsUpdateError.NotEnoughSpace,
          requiredSpace: storage.minSpace,
        }
      }
      return { error: OsUpdateError.UpdateFailed }
    }
    default:
      return { error: OsUpdateError.UpdateFailed }
  }
}
