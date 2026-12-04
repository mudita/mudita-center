/**
 * Copyright (c) Mudita sp. z o.o. All rights reserved.
 * For licensing, see https://github.com/mudita/mudita-center/blob/master/LICENSE.md
 */

import semver from "semver"
import { AppFileSystemGuardOptions } from "app-utils/models"
import { AppFileSystem } from "app-utils/renderer"
import { delay } from "app-utils/common"
import {
  ApiDevice,
  getOsUpdateResultGroup,
  OsInfo,
  OsUpdateErrorBodyValidator,
  OsUpdateResultGroup,
} from "devices/api-device/models"
import { getOsInfo } from "../../api/get-os-info"
import { postPreUpdateOsValidation } from "../../api/post-pre-update-os-validation"
import { postOsUpdate } from "../../api/post-os-update"
import { serialUploadFilesFromPath } from "../serial-upload-files/serial-upload-files-from-path"

export enum UpdateOsStep {
  Validating = "validating",
  Uploading = "uploading",
  Installing = "installing",
  // OS_UPDATE was accepted: the device restarts and installs the update on its own.
  Restarting = "restarting",
  Verifying = "verifying",
}

export enum UpdateOsErrorName {
  DeviceInfoFailed = "DeviceInfoFailed",
  UpdateInProgress = "UpdateInProgress",
  PackageReadFailed = "PackageReadFailed",
  ValidationFailed = "ValidationFailed",
  UploadFailed = "UploadFailed",
  InstallRejected = "InstallRejected",
  ReconnectTimeout = "ReconnectTimeout",
  ResultTimeout = "ResultTimeout",
  UpdateFailed = "UpdateFailed",
  Aborted = "Aborted",
}

export class UpdateOsError extends Error {
  constructor(
    public readonly errorName: UpdateOsErrorName,
    public readonly details?: unknown
  ) {
    super(errorName)
  }
}

export interface UpdateOsFreezer {
  freeze: (device: ApiDevice, duration: number) => void
  isFrozen: (device: ApiDevice) => Promise<boolean>
  // Ends the readiness to freeze, e.g. when the device did not restart at all.
  release: (device: ApiDevice) => void
}

export interface UpdateOsParams {
  device: ApiDevice
  packageLocation: AppFileSystemGuardOptions
  packageFileName: string
  expectedVersion: string
  freezer: UpdateOsFreezer
  abortController: AbortController
  lang?: string
  onStep?: (step: UpdateOsStep) => void
  onUploadProgress?: (progress: number) => void
  timeouts?: Partial<typeof DEFAULT_TIMEOUTS>
}

// Timeouts from the Update 0.2.0 contract, counted from the OS_UPDATE response.
export const DEFAULT_TIMEOUTS = {
  disconnect: 5_000,
  reconnect: 2 * 60_000,
  result: 6 * 60_000,
  pollInterval: 3_000,
  freezeDuration: 6 * 60_000,
}

const throwIfAborted = (abortController: AbortController) => {
  if (abortController.signal.aborted) {
    throw new UpdateOsError(UpdateOsErrorName.Aborted)
  }
}

const readOsInfo = async (device: ApiDevice): Promise<OsInfo | undefined> => {
  const response = await getOsInfo(device)
  return response.ok ? response.body : undefined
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

export const updateOs = async ({
  device,
  packageLocation,
  packageFileName,
  expectedVersion,
  freezer,
  abortController,
  lang = "en-US",
  onStep,
  onUploadProgress,
  timeouts: customTimeouts,
}: UpdateOsParams): Promise<OsInfo> => {
  const timeouts = { ...DEFAULT_TIMEOUTS, ...customTimeouts }

  onStep?.(UpdateOsStep.Validating)
  const osInfo = await readOsInfo(device)
  if (!osInfo) {
    throw new UpdateOsError(UpdateOsErrorName.DeviceInfoFailed)
  }
  if (
    getOsUpdateResultGroup(osInfo.updateStatus.state) ===
    OsUpdateResultGroup.InProgress
  ) {
    throw new UpdateOsError(UpdateOsErrorName.UpdateInProgress, osInfo)
  }

  const [stats, crc32] = await Promise.all([
    AppFileSystem.fileStats(packageLocation),
    AppFileSystem.calculateFileCrc32(packageLocation),
  ])
  if (!stats.ok || !crc32.ok) {
    throw new UpdateOsError(UpdateOsErrorName.PackageReadFailed)
  }
  const updateFileSize = stats.data.size

  const validation = await postPreUpdateOsValidation(device, {
    lang,
    updateFileSize,
  })
  if (!validation.ok) {
    throw new UpdateOsError(UpdateOsErrorName.ValidationFailed, validation)
  }
  const { battery, storage } = validation.body
  if (!battery.validated || !storage.validated) {
    throw new UpdateOsError(UpdateOsErrorName.ValidationFailed, {
      battery,
      storage,
    })
  }
  throwIfAborted(abortController)

  onStep?.(UpdateOsStep.Uploading)
  const path = `${osInfo.updatesPath}/${packageFileName}`
  const upload = await serialUploadFilesFromPath({
    device,
    files: [
      {
        id: packageFileName,
        source: { type: "fileLocation", fileLocation: packageLocation },
        target: { type: "path", path },
      },
    ],
    abortController,
    onProgress: ({ progress }) => onUploadProgress?.(progress),
  })
  throwIfAborted(abortController)
  const failed = upload.ok ? upload.data.failed : undefined
  if (!upload.ok || (failed && failed.length > 0)) {
    throw new UpdateOsError(UpdateOsErrorName.UploadFailed, failed)
  }

  onStep?.(UpdateOsStep.Installing)
  const installResponse = await postOsUpdate(device, {
    path,
    updateFileSize,
    crc32: crc32.data,
  })
  if (!installResponse.ok) {
    const errorBody = OsUpdateErrorBodyValidator.safeParse(installResponse.body)
    throw new UpdateOsError(UpdateOsErrorName.InstallRejected, {
      status: installResponse.status,
      error: errorBody.success ? errorBody.data.error : undefined,
    })
  }
  const acceptedAt = Date.now()

  // Freeze only after the 200 response: a request pending while the device is freezable
  // is re-sent after the restart, and a repeated OS_UPDATE would replace the update result.
  freezer.freeze(device, timeouts.freezeDuration)
  onStep?.(UpdateOsStep.Restarting)
  try {
    return await waitForResult({
      device,
      expectedVersion,
      freezer,
      abortController,
      onStep,
      timeouts,
      acceptedAt,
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

const waitForResult = async ({
  device,
  expectedVersion,
  freezer,
  abortController,
  onStep,
  timeouts,
  acceptedAt,
}: Pick<
  UpdateOsParams,
  "device" | "expectedVersion" | "freezer" | "abortController" | "onStep"
> & { timeouts: typeof DEFAULT_TIMEOUTS; acceptedAt: number }) => {
  const disconnected = await waitUntil(
    () => freezer.isFrozen(device),
    timeouts.disconnect,
    500,
    abortController
  )

  if (disconnected) {
    const reconnected = await waitUntil(
      async () => !(await freezer.isFrozen(device)),
      timeouts.reconnect,
      500,
      abortController
    )
    if (!reconnected) {
      throw new UpdateOsError(UpdateOsErrorName.ReconnectTimeout)
    }
  }

  onStep?.(UpdateOsStep.Verifying)
  let lastOsInfo: OsInfo | undefined
  const finished = await waitUntil(
    async () => {
      lastOsInfo = await readOsInfo(device)
      return (
        lastOsInfo !== undefined &&
        getOsUpdateResultGroup(lastOsInfo.updateStatus.state) !==
          OsUpdateResultGroup.InProgress
      )
    },
    Math.max(timeouts.result - (Date.now() - acceptedAt), 0),
    timeouts.pollInterval,
    abortController
  )

  if (!finished || !lastOsInfo) {
    throw new UpdateOsError(UpdateOsErrorName.ResultTimeout, lastOsInfo)
  }
  if (
    getOsUpdateResultGroup(lastOsInfo.updateStatus.state) !==
      OsUpdateResultGroup.Success ||
    !isExpectedVersion(lastOsInfo.osVersion, expectedVersion)
  ) {
    throw new UpdateOsError(UpdateOsErrorName.UpdateFailed, lastOsInfo)
  }
  return lastOsInfo
}

// The device and the release server may format the same version differently (e.g. a "v"
// prefix or a pre-release suffix), so only the numeric part is compared.
const isExpectedVersion = (version: string, expectedVersion: string) => {
  const current = semver.coerce(version)
  const expected = semver.coerce(expectedVersion)
  if (!current || !expected) {
    return version === expectedVersion
  }
  return semver.eq(current, expected)
}
