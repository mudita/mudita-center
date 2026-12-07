/**
 * Copyright (c) Mudita sp. z o.o. All rights reserved.
 * For licensing, see https://github.com/mudita/mudita-center/blob/master/LICENSE.md
 */

// Errors of the OS update flow that the UI can describe; every device maps its own
// errors to one of them.
export enum OsUpdateError {
  Unknown = "unknown",
  AvailabilityCheckFailed = "availability-check-failed",
  DownloadFailed = "download-failed",
  UpdateFailed = "update-failed",
  UpdateAborted = "update-aborted",
  NotEnoughSpace = "not-enough-space",
  BatteryFlat = "battery-flat",
}

export enum OsUpdateInstallStatus {
  Idle = "idle",
  Installing = "installing",
  Restarting = "restarting",
}

export interface OsUpdateAvailability<Release> {
  latestVersion: string
  forced: boolean
  // Releases to install, in order (mandatory intermediate versions first).
  releases: Release[]
  // Releases that are not in the local cache yet.
  releasesToDownload: Release[]
}

export const isOsUpdateError = (error: unknown): error is OsUpdateError =>
  Object.values(OsUpdateError).includes(error as OsUpdateError)
