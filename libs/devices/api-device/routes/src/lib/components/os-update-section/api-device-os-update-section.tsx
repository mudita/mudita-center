/**
 * Copyright (c) Mudita sp. z o.o. All rights reserved.
 * For licensing, see https://github.com/mudita/mudita-center/blob/master/LICENSE.md
 */

import { FunctionComponent, useCallback, useMemo } from "react"
import { useSelector } from "react-redux"
import { useQueryClient } from "@tanstack/react-query"
import { useAppDispatch } from "app-store/utils"
import { AppStore } from "app-store/models"
import { OsEnvironment, Product } from "app-utils/models"
import {
  ApiDevice,
  getOsUpdateResultGroup,
  OsUpdateResultGroup,
} from "devices/api-device/models"
import {
  OsRelease,
  useApiDeviceOsDownloadMutation,
  useApiDeviceOsInfoQuery,
  useApiDeviceOsUpdateInfoQuery,
  useApiDeviceOsUpdateMutation,
} from "devices/api-device/feature"
import {
  OsUpdateAdapter,
  OsUpdateOnDeviceResult,
  OsUpdateSection,
  OsUpdateSectionProps,
} from "devices/common/ui"
import { selectHelpShortcut, useHelpShortcut } from "help/feature"
import { setContactSupportModalVisible } from "contact-support/feature"
import { apiDeviceOsUpdateMessages } from "./api-device-os-update.messages"

type HelpShortcutKey = Parameters<ReturnType<typeof useHelpShortcut>>[0]

// TODO: take the OS environment from the build variant.
const osEnvironment = OsEnvironment.Production

const onDeviceResults: Partial<
  Record<OsUpdateResultGroup, OsUpdateOnDeviceResult>
> = {
  [OsUpdateResultGroup.Success]: OsUpdateOnDeviceResult.Success,
  [OsUpdateResultGroup.Failed]: OsUpdateOnDeviceResult.Failed,
}

interface Props {
  device: ApiDevice
  product: Product
  deviceName: string
  osName: string
  // The help button is shown only when the help content contains this shortcut.
  helpShortcutKey: string
  // Versions offered instead of the update from the release server, e.g. by developer tools.
  availability?: OsUpdateAdapter<OsRelease>["availability"]
  renderControls?: OsUpdateSectionProps<OsRelease>["renderControls"]
}

export const ApiDeviceOsUpdateSection: FunctionComponent<Props> = ({
  device,
  product,
  deviceName,
  osName,
  helpShortcutKey,
  availability,
  renderControls,
}) => {
  const dispatch = useAppDispatch()
  const helpShortcut = useHelpShortcut()
  const queryClient = useQueryClient()
  const hasHelpArticle = useSelector((state: AppStore) =>
    Boolean(selectHelpShortcut(state, helpShortcutKey))
  )

  const { data: osInfo, isFetchedAfterMount } = useApiDeviceOsInfoQuery(device)
  const currentVersion = osInfo?.osVersion

  const updateInfo = useApiDeviceOsUpdateInfoQuery(
    product,
    device,
    currentVersion,
    osEnvironment
  )
  const download = useApiDeviceOsDownloadMutation(product)
  const install = useApiDeviceOsUpdateMutation(product, device)

  const queryKey = useMemo(
    () =>
      useApiDeviceOsUpdateInfoQuery.queryKey(
        product,
        device.id,
        osEnvironment,
        currentVersion
      ),
    [currentVersion, device.id, product]
  )

  // Only a state read after the section was mounted counts: the cached one may be left over
  // from before the device restarted.
  const onDeviceGroup =
    osInfo && isFetchedAfterMount
      ? getOsUpdateResultGroup(osInfo.updateStatus.state)
      : undefined

  const { refetch: checkForUpdates, data, isLoading } = updateInfo
  const {
    mutateAsync: runDownload,
    abort: abortDownload,
    progress: downloadProgress,
    reset: resetDownload,
  } = download
  const {
    mutateAsync: runInstall,
    abort: abortInstall,
    releaseDevice,
    isDeviceRestarted,
    isPending: isInstalling,
    progress: installProgress,
    status: installStatus,
    currentStep,
    requiredSpace,
    reset: resetInstall,
  } = install

  const adapter: OsUpdateAdapter<OsRelease> = useMemo(
    () => ({
      availability: availability ?? {
        data,
        isLoading,
        check: async () => {
          const response = await checkForUpdates()
          return { data: response.data, error: response.error ?? undefined }
        },
        cancelCheck: () => queryClient.cancelQueries({ queryKey }),
        refetch: () => queryClient.refetchQueries({ queryKey }),
        invalidate: () => queryClient.invalidateQueries({ queryKey }),
      },
      download: {
        run: runDownload,
        abort: abortDownload,
        progress: downloadProgress,
        reset: resetDownload,
      },
      install: {
        run: runInstall,
        abort: abortInstall,
        releaseDevice,
        isDeviceRestarted,
        progress: installProgress,
        status: installStatus,
        currentStep,
        requiredSpace,
        reset: resetInstall,
        onDevice: {
          inProgress:
            !isInstalling && onDeviceGroup === OsUpdateResultGroup.InProgress,
          result: onDeviceGroup && onDeviceResults[onDeviceGroup],
        },
      },
    }),
    [
      abortDownload,
      abortInstall,
      availability,
      checkForUpdates,
      currentStep,
      data,
      downloadProgress,
      installProgress,
      installStatus,
      isInstalling,
      isLoading,
      onDeviceGroup,
      queryClient,
      queryKey,
      releaseDevice,
      isDeviceRestarted,
      requiredSpace,
      resetDownload,
      resetInstall,
      runDownload,
      runInstall,
    ]
  )

  const messageValues = useMemo(
    () => ({
      deviceName,
      osName,
      minBatteryLevel: install.minBatteryLevel ?? "none",
    }),
    [deviceName, install.minBatteryLevel, osName]
  )

  const handleContactSupport = useCallback(() => {
    dispatch(setContactSupportModalVisible(true))
  }, [dispatch])

  const handleGoToHelp = useCallback(() => {
    helpShortcut(helpShortcutKey as HelpShortcutKey)
  }, [helpShortcut, helpShortcutKey])

  if (!currentVersion) {
    return null
  }

  return (
    <OsUpdateSection
      deviceId={device.id}
      currentVersion={currentVersion}
      messages={apiDeviceOsUpdateMessages}
      messageValues={messageValues}
      adapter={adapter}
      onContactSupport={handleContactSupport}
      onGoToHelp={hasHelpArticle ? handleGoToHelp : undefined}
      renderControls={renderControls}
    />
  )
}
