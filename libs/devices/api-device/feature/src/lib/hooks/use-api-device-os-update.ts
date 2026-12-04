/**
 * Copyright (c) Mudita sp. z o.o. All rights reserved.
 * For licensing, see https://github.com/mudita/mudita-center/blob/master/LICENSE.md
 */

import { useCallback, useEffect, useMemo, useRef, useState } from "react"
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { OsEnvironment, Product } from "app-utils/models"
import { useDeviceFreezer } from "app-serialport/renderer"
import {
  OsUpdateAvailability,
  OsUpdateError,
  OsUpdateInstallStatus,
} from "devices/common/models"
import {
  ApiDevice,
  getOsUpdateResultGroup,
  OsInfo,
  OsUpdateResultGroup,
} from "devices/api-device/models"
import { apiDeviceQueryKeys } from "./api-device-query-keys"
import { getOsInfo } from "../api/get-os-info"
import {
  downloadOsRelease,
  getOsReleasesToDownload,
  getOsUpdateDownloadLocation,
  getOsUpdatePlan,
  OsRelease,
} from "../actions/update-os/os-release"
import { updateOs, UpdateOsStep } from "../actions/update-os/update-os"
import { getOsUpdateErrorInfo } from "../actions/update-os/os-update-error"

const OS_INFO_IN_PROGRESS_POLL_INTERVAL = 3_000

/**
 * OS info of the device. While the device reports an update in progress (e.g. it
 * reconnected during the self-check after an update started earlier), it is polled
 * until a final result arrives.
 */
export const useApiDeviceOsInfoQuery = (device?: ApiDevice) => {
  return useQuery({
    queryKey: apiDeviceQueryKeys.osInfo(device?.id),
    queryFn: async () => {
      if (!device) {
        throw new Error("Device is required to read OS info")
      }
      const response = await getOsInfo(device)
      if (!response.ok) {
        throw new Error("OS info request failed")
      }
      return response.body
    },
    enabled: Boolean(device),
    retry: false,
    refetchInterval: (query) => {
      const state = query.state.data?.updateStatus.state
      return state &&
        getOsUpdateResultGroup(state) === OsUpdateResultGroup.InProgress
        ? OS_INFO_IN_PROGRESS_POLL_INTERVAL
        : false
    },
  })
}

export const useApiDeviceOsUpdateInfoQuery = (
  product: Product,
  device?: ApiDevice,
  currentVersion?: string,
  environment: OsEnvironment = OsEnvironment.Production
) => {
  return useQuery<OsUpdateAvailability<OsRelease>, OsUpdateError>({
    queryKey: useApiDeviceOsUpdateInfoQuery.queryKey(
      product,
      device?.id,
      environment,
      currentVersion
    ),
    queryFn: async ({ signal }) => {
      if (!currentVersion) {
        throw OsUpdateError.AvailabilityCheckFailed
      }
      const plan = await getOsUpdatePlan(product, currentVersion, {
        environment,
        signal,
      })
      if (!plan?.latest) {
        throw OsUpdateError.AvailabilityCheckFailed
      }
      return {
        latestVersion: plan.latest.version,
        // TODO: Read the minimum supported version (app configuration) once the product has one.
        forced: false,
        releases: plan.releases,
        releasesToDownload: await getOsReleasesToDownload(
          product,
          plan.releases
        ),
      }
    },
    enabled: Boolean(device && currentVersion),
    retry: false,
    refetchOnReconnect: true,
  })
}
useApiDeviceOsUpdateInfoQuery.queryKey = (
  product: Product,
  deviceId?: string,
  environment?: OsEnvironment,
  currentVersion?: string
) => [
  ...apiDeviceQueryKeys.osRelease(product, deviceId),
  environment,
  currentVersion,
]

export const useApiDeviceOsDownloadMutation = (product: Product) => {
  const abortControllerRef = useRef(new AbortController())
  const [progress, setProgress] = useState(0)

  const mutation = useMutation<OsRelease[] | null, OsUpdateError, OsRelease[]>({
    mutationFn: async (releases) => {
      const signal = abortControllerRef.current.signal
      const totalSize = releases.reduce((sum, r) => sum + r.file.size, 0) || 1
      let downloadedSize = 0
      for (const release of releases) {
        const location = await downloadOsRelease(
          product,
          release,
          (loaded) =>
            setProgress(
              Math.floor(((downloadedSize + loaded) / totalSize) * 100)
            ),
          signal
        )
        if (signal.aborted) {
          return null
        }
        if (!location) {
          throw OsUpdateError.DownloadFailed
        }
        downloadedSize += release.file.size
      }
      return releases
    },
    onMutate: () => {
      // A new controller for every download: the previous one may already be aborted.
      abortControllerRef.current = new AbortController()
      if (!navigator.onLine) {
        throw OsUpdateError.DownloadFailed
      }
      setProgress(0)
    },
  })

  const { reset } = mutation
  const abort = useCallback(() => {
    abortControllerRef.current.abort()
    reset()
    setProgress(0)
  }, [reset])

  useEffect(() => {
    return () => {
      abortControllerRef.current.abort()
    }
  }, [])

  return { ...mutation, abort, progress }
}

const installStatusByStep: Record<UpdateOsStep, OsUpdateInstallStatus> = {
  [UpdateOsStep.Validating]: OsUpdateInstallStatus.Idle,
  [UpdateOsStep.Uploading]: OsUpdateInstallStatus.Installing,
  [UpdateOsStep.Installing]: OsUpdateInstallStatus.Starting,
  [UpdateOsStep.Restarting]: OsUpdateInstallStatus.Restarting,
  [UpdateOsStep.Verifying]: OsUpdateInstallStatus.Restarting,
}

export const useApiDeviceOsUpdateMutation = (
  product: Product,
  device?: ApiDevice
) => {
  const queryClient = useQueryClient()
  const { freeze, releaseFreeze, isDeviceFrozen } = useDeviceFreezer()
  const abortControllerRef = useRef(new AbortController())
  const [step, setStep] = useState<UpdateOsStep>()
  const [progress, setProgress] = useState(0)
  const [currentStep, setCurrentStep] = useState(1)
  const [requiredSpace, setRequiredSpace] = useState(0)
  const [minBatteryLevel, setMinBatteryLevel] = useState<number>()

  const freezer = useMemo(
    () => ({
      freeze: (frozenDevice: ApiDevice, duration: number) =>
        freeze(frozenDevice, duration),
      isFrozen: (frozenDevice: ApiDevice) => isDeviceFrozen(frozenDevice),
      release: (frozenDevice: ApiDevice) => releaseFreeze(frozenDevice),
    }),
    [freeze, isDeviceFrozen, releaseFreeze]
  )

  const mutation = useMutation<OsInfo | undefined, OsUpdateError, OsRelease[]>({
    mutationFn: async (releases) => {
      if (!device) {
        throw OsUpdateError.UpdateFailed
      }
      const abortController = abortControllerRef.current
      let result: OsInfo | undefined
      try {
        for (const [index, release] of releases.entries()) {
          setCurrentStep(index + 1)
          // Each step checks that the device reports the step's version before the
          // next one starts, so intermediate versions are installed strictly in order.
          result = await updateOs({
            device,
            packageLocation: getOsUpdateDownloadLocation(
              product,
              release.file.name
            ),
            packageFileName: release.file.name,
            expectedVersion: release.version,
            freezer,
            abortController,
            onStep: setStep,
            onUploadProgress: (uploadProgress) =>
              setProgress(
                Math.floor((index * 100 + uploadProgress) / releases.length)
              ),
          })
        }
      } catch (error) {
        const info = getOsUpdateErrorInfo(error)
        setRequiredSpace(info.requiredSpace ?? 0)
        setMinBatteryLevel(info.minBatteryLevel)
        throw info.error
      }
      return result
    },
    onMutate: () => {
      abortControllerRef.current = new AbortController()
      setStep(undefined)
      setProgress(0)
      setCurrentStep(1)
      setRequiredSpace(0)
      setMinBatteryLevel(undefined)
    },
    onSettled: async () => {
      // After the restart nothing refreshes the device data by itself. Only the update
      // related queries are refreshed: invalidating every device query would also reset
      // the device status (kept only in the cache) and send the user to "Connecting".
      await Promise.all([
        queryClient.invalidateQueries({
          queryKey: apiDeviceQueryKeys.osInfo(device?.id),
        }),
        queryClient.invalidateQueries({
          queryKey: apiDeviceQueryKeys.feature("mc-overview", device?.id),
        }),
      ])
    },
  })

  // Before OS_UPDATE cancelling stops the upload. After it the device installs the update on
  // its own; cancelling only stops waiting for the result (as for Harmony).
  const abort = useCallback(() => {
    abortControllerRef.current.abort()
  }, [])

  // Ends waiting for the restarting device: it is shown as disconnected until it is back.
  const releaseDevice = useCallback(() => {
    if (device) {
      releaseFreeze(device)
    }
  }, [device, releaseFreeze])

  // A restarting device is frozen until it is back.
  const isDeviceRestarted = useCallback(
    async () => (device ? isDeviceFrozen(device) : false),
    [device, isDeviceFrozen]
  )

  const { reset: resetMutation } = mutation
  const reset = useCallback(() => {
    resetMutation()
    setStep(undefined)
    setProgress(0)
    setCurrentStep(1)
  }, [resetMutation])

  useEffect(() => {
    return () => {
      abortControllerRef.current.abort()
    }
  }, [])

  return {
    ...mutation,
    status: step ? installStatusByStep[step] : OsUpdateInstallStatus.Idle,
    progress,
    currentStep,
    requiredSpace,
    minBatteryLevel,
    abort,
    releaseDevice,
    isDeviceRestarted,
    reset,
  }
}
