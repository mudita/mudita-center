/**
 * Copyright (c) Mudita sp. z o.o. All rights reserved.
 * For licensing, see https://github.com/mudita/mudita-center/blob/master/LICENSE.md
 */

import { Messages } from "app-localize/utils"

// Texts of the OS update flow. Every device provides its own set; texts can use the values
// passed to the section (e.g. a device or OS name) and the values of a given step
// (e.g. `version`, `requiredSpace`).
export interface OsUpdateMessages {
  versionLabel: Messages
  versionText: Messages
  checkButton: Messages
  downloadButton: Messages
  updateButton: Messages
  badgeAvailable: Messages
  badgeUpToDate: Messages
  checkingTitle: Messages
  checkingDescription: Messages
  notAvailableTitle: Messages
  notAvailableDescription: Messages
  availableTitle: Messages
  availableDescription: Messages
  forcedAvailableTitle: Messages
  downloadingTitle: Messages
  downloadingDescription: Messages
  downloadedTitle: Messages
  downloadedDescription: Messages
  forcedDownloadedTitle: Messages
  installingTitle: Messages
  installingDescription: Messages
  installingDescriptionSequential: Messages
  installingProgressIdle: Messages
  installingProgressInstalling: Messages
  installingProgressRestarting: Messages
  // Shown when a device the user left during its restart comes back still finishing the update.
  finishingTitle: Messages
  finishingDescription: Messages
  // Shown after the update is left before the device has restarted.
  leavingDescription: Messages
  completeTitle: Messages
  completeDescription: Messages
  errorTitle: Messages
  errorDescription: Messages
  errorHelpButton: Messages
  errorTryAgainButton: Messages
  errorCloseButton: Messages
  errorContactSupportButton: Messages
  errorBatteryFlatTitle: Messages
  errorBatteryFlatDescription: Messages
  errorCheckingFailedTitle: Messages
  errorCheckingFailedDescription: Messages
  errorDownloadFailedTitle: Messages
  errorDownloadFailedDescription: Messages
  errorAbortedTitle: Messages
  errorAbortedDescription: Messages
  errorFailedTitle: Messages
  errorFailedDescription: Messages
  errorNotEnoughSpaceTitle: Messages
  errorNotEnoughSpaceDescription: Messages
}

export type OsUpdateMessageValues = Record<string, string | number>
