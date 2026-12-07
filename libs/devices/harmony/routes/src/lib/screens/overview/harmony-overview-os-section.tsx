/**
 * Copyright (c) Mudita sp. z o.o. All rights reserved.
 * For licensing, see https://github.com/mudita/mudita-center/blob/master/LICENSE.md
 */

import { FunctionComponent, useCallback, useMemo } from "react"
import { useQueryClient } from "@tanstack/react-query"
import { useAppDispatch } from "app-store/utils"
import { Harmony, HarmonyOSUpdateStatus } from "devices/harmony/models"
import { OsUpdateError, OsUpdateInstallStatus } from "devices/common/models"
import {
  HarmonyOsUpdateInfoFile,
  useHarmonyOsDownloadMutation,
  useHarmonyOsUpdateInfoQuery,
  useHarmonyOsUpdateMutation,
} from "devices/harmony/feature"
import { harmonyOsUpdateMessages } from "devices/harmony/ui"
import {
  OsUpdateAdapter,
  OsUpdateSection,
  OsUpdateSectionProps,
} from "devices/common/ui"
import { useHelpShortcut } from "help/feature"
import { setContactSupportModalVisible } from "contact-support/feature"

// Harmony errors use the same values as the common OS update errors.
const installStatuses: Record<HarmonyOSUpdateStatus, OsUpdateInstallStatus> = {
  [HarmonyOSUpdateStatus.Idle]: OsUpdateInstallStatus.Idle,
  [HarmonyOSUpdateStatus.Installing]: OsUpdateInstallStatus.Installing,
  [HarmonyOSUpdateStatus.Restarting]: OsUpdateInstallStatus.Restarting,
}

interface Props {
  device: Harmony
  currentVersion: string
  serialNumber?: string
  batteryLevel: number
  // Versions offered instead of the update from the release server, e.g. by developer tools.
  availability?: OsUpdateAdapter<HarmonyOsUpdateInfoFile>["availability"]
  renderControls?: OsUpdateSectionProps<HarmonyOsUpdateInfoFile>["renderControls"]
}

export const HarmonyOverviewOsSection: FunctionComponent<Props> = ({
  device,
  currentVersion,
  serialNumber,
  batteryLevel,
  availability,
  renderControls,
}) => {
  const dispatch = useAppDispatch()
  const helpShortcut = useHelpShortcut()
  const queryClient = useQueryClient()

  const {
    data: updateInfo,
    refetch: checkForUpdates,
    isLoading: isUpdateCheckLoading,
  } = useHarmonyOsUpdateInfoQuery({
    device,
    currentVersion,
    serialNumber,
  })
  const {
    mutateAsync: downloadUpdates,
    abort: abortUpdatesDownload,
    progress: downloadingProgress,
    reset: resetDownloadMutation,
  } = useHarmonyOsDownloadMutation()
  const {
    mutateAsync: updateDevice,
    abort: abortDeviceUpdate,
    releaseDevice,
    isDeviceRestarted,
    progress: deviceUpdateProgress,
    status: deviceUpdateStatus,
    currentStep: deviceUpdateStep,
    reset: resetUpdateMutation,
    requiredSpace,
  } = useHarmonyOsUpdateMutation(device)

  const queryKey = useMemo(
    () => useHarmonyOsUpdateInfoQuery.queryKey(device.id),
    [device.id]
  )

  const adapter: OsUpdateAdapter<HarmonyOsUpdateInfoFile> = useMemo(
    () => ({
      availability: availability ?? {
        data: updateInfo && {
          latestVersion: updateInfo.latestVersion,
          forced: updateInfo.forced,
          releases: updateInfo.allFiles,
          releasesToDownload: updateInfo.filesToDownload,
        },
        isLoading: isUpdateCheckLoading,
        check: async () => {
          const response = await checkForUpdates()
          return {
            data: response.data && {
              latestVersion: response.data.latestVersion,
              forced: response.data.forced,
              releases: response.data.allFiles,
              releasesToDownload: response.data.filesToDownload,
            },
            error: response.error ?? undefined,
          }
        },
        cancelCheck: () => queryClient.cancelQueries({ queryKey }),
        refetch: () => queryClient.refetchQueries({ queryKey }),
        invalidate: () => queryClient.invalidateQueries({ queryKey }),
      },
      download: {
        run: downloadUpdates,
        abort: abortUpdatesDownload,
        progress: downloadingProgress,
        reset: resetDownloadMutation,
      },
      install: {
        run: updateDevice,
        abort: abortDeviceUpdate,
        releaseDevice,
        isDeviceRestarted,
        progress: deviceUpdateProgress,
        status: installStatuses[deviceUpdateStatus],
        currentStep: deviceUpdateStep,
        requiredSpace,
        reset: resetUpdateMutation,
        validate: () =>
          batteryLevel < 5 ? OsUpdateError.BatteryFlat : undefined,
      },
    }),
    [
      abortDeviceUpdate,
      abortUpdatesDownload,
      availability,
      releaseDevice,
      isDeviceRestarted,
      batteryLevel,
      checkForUpdates,
      deviceUpdateProgress,
      deviceUpdateStatus,
      deviceUpdateStep,
      downloadUpdates,
      downloadingProgress,
      isUpdateCheckLoading,
      queryClient,
      queryKey,
      requiredSpace,
      resetDownloadMutation,
      resetUpdateMutation,
      updateDevice,
      updateInfo,
    ]
  )

  const handleContactSupport = useCallback(() => {
    dispatch(setContactSupportModalVisible(true))
  }, [dispatch])

  const handleGoToHelp = useCallback(() => {
    helpShortcut("harmony-os-update-fail")
  }, [helpShortcut])

  return (
    <OsUpdateSection
      deviceId={device.id}
      currentVersion={currentVersion}
      messages={harmonyOsUpdateMessages}
      adapter={adapter}
      onContactSupport={handleContactSupport}
      onGoToHelp={handleGoToHelp}
      renderControls={renderControls}
    />
  )
}
