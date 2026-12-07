/**
 * Copyright (c) Mudita sp. z o.o. All rights reserved.
 * For licensing, see https://github.com/mudita/mudita-center/blob/master/LICENSE.md
 */

import semver from "semver"
import { delay } from "app-utils/common"
import {
  AppFileSystemGuardOptions,
  TransferProgressHandler,
} from "app-utils/models"
import { Harmony, HarmonyOSUpdateError } from "devices/harmony/models"
import { FailedTransferErrorName } from "devices/common/models"
import { uploadFiles } from "./upload-files"
import { updateHarmony } from "../api/update-harmony"
import { removeFileFromHarmony } from "../api/remove-file-from-harmony"
import { getHarmonyInfo } from "../api/get-harmony-info"

export interface InstallHarmonyOsUpdateFreezer {
  freeze: (device: Harmony, duration: number) => void
  isFrozen: (device: Harmony) => Promise<boolean>
  // Ends the readiness to freeze, e.g. when the device did not restart at all.
  release: (device: Harmony) => void
}

export const HARMONY_OS_UPDATE_TIMEOUTS = {
  // The device keeps the freeze for this long; after it the device counts as disconnected.
  freezeDuration: 5 * 60_000,
  disconnect: 2 * 60_000,
  reconnect: 5 * 60_000,
  deviceInfo: 30_000,
  pollInterval: 500,
}

export interface InstallHarmonyOsUpdateParams {
  device: Harmony
  fileName: string
  fileLocation: AppFileSystemGuardOptions
  targetPath: string
  expectedVersion: string
  freezer: InstallHarmonyOsUpdateFreezer
  abortController: AbortController
  onUploadProgress?: TransferProgressHandler
  onRestarting?: VoidFunction
  timeouts?: Partial<typeof HARMONY_OS_UPDATE_TIMEOUTS>
}

const throwIfAborted = (abortController: AbortController) => {
  if (abortController.signal.aborted) {
    throw HarmonyOSUpdateError.UpdateAborted
  }
}

const waitUntil = async (
  condition: () => Promise<boolean>,
  timeout: number,
  interval: number,
  abortController: AbortController
) => {
  const start = Date.now()
  while (Date.now() - start < timeout) {
    throwIfAborted(abortController)
    if (await condition()) {
      return true
    }
    await delay(interval)
  }
  return false
}

/**
 * Installs a single, already downloaded OS update file on a Harmony device:
 * upload, update request, restart and a check of the version reported afterwards.
 */
export const installHarmonyOsUpdate = async ({
  device,
  fileName,
  fileLocation,
  targetPath,
  expectedVersion,
  freezer,
  abortController,
  onUploadProgress,
  onRestarting,
  timeouts: customTimeouts,
}: InstallHarmonyOsUpdateParams) => {
  const timeouts = { ...HARMONY_OS_UPDATE_TIMEOUTS, ...customTimeouts }

  let upload: Awaited<ReturnType<typeof uploadFiles>>
  try {
    upload = await uploadFiles({
      device,
      files: [
        {
          id: fileName,
          source: { type: "fileLocation", fileLocation },
          target: { type: "path", path: targetPath },
        },
      ],
      abortController,
      onProgress: onUploadProgress,
    })
  } catch (error) {
    if (error === FailedTransferErrorName.Aborted) {
      throw HarmonyOSUpdateError.UpdateAborted
    }
    throw HarmonyOSUpdateError.UpdateFailed
  }
  throwIfAborted(abortController)

  // A failed upload must not restart the device with an incomplete update file.
  const failed = upload.ok ? upload.data.failed : undefined
  if (!upload.ok || (failed && failed.length > 0)) {
    if (
      failed?.some(
        ({ errorName }) => errorName === FailedTransferErrorName.Aborted
      )
    ) {
      throw HarmonyOSUpdateError.UpdateAborted
    }
    throw HarmonyOSUpdateError.UpdateFailed
  }

  freezer.freeze(device, timeouts.freezeDuration)
  try {
    return await restartAndVerify({
      device,
      targetPath,
      expectedVersion,
      freezer,
      abortController,
      onRestarting,
      timeouts,
    })
  } finally {
    // A device that is not restarting must not stay ready to freeze: it would be frozen
    // instead of disconnected the next time its port closes. A device still restarting
    // keeps its freeze until it is back or the freeze times out.
    if (!(await freezer.isFrozen(device))) {
      freezer.release(device)
    }
  }
}

const restartAndVerify = async ({
  device,
  targetPath,
  expectedVersion,
  freezer,
  abortController,
  onRestarting,
  timeouts,
}: Pick<
  InstallHarmonyOsUpdateParams,
  | "device"
  | "targetPath"
  | "expectedVersion"
  | "freezer"
  | "abortController"
  | "onRestarting"
> & { timeouts: typeof HARMONY_OS_UPDATE_TIMEOUTS }) => {
  await delay(500)

  onRestarting?.()
  await updateHarmony(device)

  const disconnected = await waitUntil(
    () => freezer.isFrozen(device),
    timeouts.disconnect,
    timeouts.pollInterval,
    abortController
  )
  if (!disconnected) {
    throw HarmonyOSUpdateError.UpdateFailed
  }

  const reconnected = await waitUntil(
    async () => !(await freezer.isFrozen(device)),
    timeouts.reconnect,
    timeouts.pollInterval,
    abortController
  )
  if (!reconnected) {
    throw HarmonyOSUpdateError.UpdateFailed
  }

  // After the restart the device may need a moment before it answers.
  let version: string | undefined
  await waitUntil(
    async () => {
      const deviceInfo = await getHarmonyInfo(device)
      version = deviceInfo.ok ? deviceInfo.body.version : undefined
      return version !== undefined
    },
    timeouts.deviceInfo,
    timeouts.pollInterval,
    abortController
  )

  await removeFileFromHarmony({ device, targetPath })

  if (!isUpdated(version, expectedVersion)) {
    throw HarmonyOSUpdateError.UpdateFailed
  }
  return version
}

// The device and the release server may format versions differently (e.g. a pre-release
// suffix), so only the numeric part is compared: the device must not report a lower version.
const isUpdated = (version: string | undefined, expectedVersion: string) => {
  const current = semver.coerce(version)
  const expected = semver.coerce(expectedVersion)
  if (!current || !expected) {
    return version === expectedVersion
  }
  return semver.gte(current, expected)
}
