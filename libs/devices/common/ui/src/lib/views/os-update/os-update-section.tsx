/**
 * Copyright (c) Mudita sp. z o.o. All rights reserved.
 * For licensing, see https://github.com/mudita/mudita-center/blob/master/LICENSE.md
 */

import { ReactNode, useCallback, useEffect, useRef, useState } from "react"
import styled from "styled-components"
import { AnimatePresence, motion } from "motion/react"
import { ButtonSize, ButtonType } from "app-theme/models"
import { theme } from "app-theme/utils"
import { Badge, Button, Typography } from "app-theme/ui"
import {
  isOsUpdateError,
  OsUpdateAvailability,
  OsUpdateError,
  OsUpdateInstallStatus,
} from "devices/common/models"
import { OsUpdateMessages, OsUpdateMessageValues } from "./os-update.messages"
import {
  OsUpdateAvailableModal,
  OsUpdateCheckingModal,
  OsUpdateCompleteModal,
  OsUpdateDownloadedModal,
  OsUpdateDownloadingModal,
  OsUpdateErrorModal,
  OsUpdateFinishingModal,
  OsUpdateInstallingModal,
  OsUpdateNotAvailableModal,
} from "./os-update-modals"

enum UpdateStatus {
  Idle,
  Checking,
  Available,
  NotAvailable,
  Downloading,
  Downloaded,
  Installing,
  // An update started earlier (e.g. before a reconnect) is still running on the device.
  FinishingOnDevice,
  // As above, for an update the user left with Cancel once the device restarted.
  FinishingAfterLeaving,
  // The user left the update before the device restarted; the flow ends once it restarts.
  LeavingBeforeRestart,
  Complete,
  Failed,
}

// Devices whose update the user left after the restart, kept for the session: the section is
// mounted again when such a device reconnects.
interface LeftUpdate {
  // "dismissed": the user also closed the modal shown for the device finishing the update.
  state: "left" | "dismissed"
  // The update was left while an intermediate version of a sequential update was installed.
  intermediate: boolean
}
const leftUpdates = new Map<string, LeftUpdate>()

// Development builds (with Developer tools) may skip a forced update, e.g. to install another
// version; it is not offered again for the device until Mudita Center restarts.
const canSkipForcedUpdate =
  import.meta.env.DEV || import.meta.env.VITE_DEVELOPER_TOOLS_ENABLED === "true"
const skippedForcedUpdates = new Set<string>()

export enum OsUpdateOnDeviceResult {
  Success = "success",
  Failed = "failed",
}

// Device specific part of the OS update. Each device provides it from its own hooks;
// the section drives the common flow and modals.
export interface OsUpdateAdapter<Release> {
  availability: {
    data?: OsUpdateAvailability<Release>
    isLoading: boolean
    check: () => Promise<{
      data?: OsUpdateAvailability<Release>
      error?: unknown
    }>
    cancelCheck: () => Promise<void>
    refetch: () => Promise<unknown>
    invalidate: () => Promise<void>
  }
  download: {
    // Resolves with null when aborted.
    run: (releases: Release[]) => Promise<unknown>
    abort: VoidFunction
    progress: number
    reset: VoidFunction
  }
  install: {
    run: (releases: Release[]) => Promise<unknown>
    abort: VoidFunction
    // Ends waiting for a restarting device, so it shows up as disconnected until it is back.
    releaseDevice: VoidFunction
    // Whether the device has really restarted (its port is gone) after the update request.
    isDeviceRestarted: () => Promise<boolean>
    progress: number
    status: OsUpdateInstallStatus
    currentStep: number
    requiredSpace: number
    reset: VoidFunction
    // Checks done before the installation starts, e.g. the battery level.
    validate?: () => OsUpdateError | undefined
    onDevice?: {
      // The device reports an update in progress that this flow did not start.
      inProgress: boolean
      result?: OsUpdateOnDeviceResult
    }
  }
}

export interface OsUpdateControls {
  // Starts the flow with the availability check, as the default button does.
  check: VoidFunction
  disabled: boolean
}

export interface OsUpdateSectionProps<Release> {
  deviceId: string
  currentVersion: string
  messages: OsUpdateMessages
  // Values available to every text, e.g. a device or OS name.
  messageValues?: OsUpdateMessageValues
  adapter: OsUpdateAdapter<Release>
  onContactSupport: VoidFunction
  // Without it the help button in the error modal is hidden.
  onGoToHelp?: VoidFunction
  // Replaces the version info and the button, e.g. with a list of versions to install.
  renderControls?: (controls: OsUpdateControls) => ReactNode
}

export const OsUpdateSection = <Release,>({
  deviceId,
  currentVersion,
  messages,
  messageValues,
  adapter: { availability, download, install },
  onContactSupport,
  onGoToHelp,
  renderControls,
}: OsUpdateSectionProps<Release>) => {
  const [updateStatus, setUpdateStatus] = useState<UpdateStatus>(
    UpdateStatus.Idle
  )
  const [error, setError] = useState<OsUpdateError>()
  // The user left the update after the device restarted: its result is not shown, the device
  // simply reconnects with the version it ends up with.
  const leftAfterRestartRef = useRef(false)

  const updateAvailability = availability.data
  const isUpdateAvailable =
    updateAvailability && updateAvailability.releases.length > 0
  const isDownloadRequired =
    isUpdateAvailable && updateAvailability.releasesToDownload.length > 0
  const forced = Boolean(updateAvailability?.forced)

  const handleModalClose = useCallback(async () => {
    setUpdateStatus(UpdateStatus.Idle)
    return new Promise<void>((resolve) => {
      setTimeout(() => resolve(), theme.app.constants.modalTransitionDuration)
    })
  }, [])

  const handleUpdateAvailabilityCheck = useCallback(async () => {
    setUpdateStatus(UpdateStatus.Checking)
    const response = await availability.check()

    if (response.data && response.data.releases.length > 0) {
      setUpdateStatus(UpdateStatus.Available)
    } else if (response.error) {
      setError(
        isOsUpdateError(response.error)
          ? response.error
          : OsUpdateError.AvailabilityCheckFailed
      )
    } else {
      setUpdateStatus(UpdateStatus.NotAvailable)
    }
  }, [availability])

  const cancelUpdateAvailabilityCheck = useCallback(async () => {
    await availability.cancelCheck()
    void handleModalClose()
  }, [availability, handleModalClose])

  // A second click on a modal button that is still fading out must not start the step again.
  const runningStepRef = useRef<"download" | "install">(undefined)

  const handleUpdatesDownload = useCallback(async () => {
    if (!updateAvailability || runningStepRef.current) {
      return
    }
    runningStepRef.current = "download"
    setUpdateStatus(UpdateStatus.Downloading)
    try {
      const data = await download.run(updateAvailability.releasesToDownload)
      if (data === null) {
        return
      }
      await availability.refetch()
      setUpdateStatus(UpdateStatus.Downloaded)
    } catch (error) {
      setError(isOsUpdateError(error) ? error : OsUpdateError.DownloadFailed)
    } finally {
      runningStepRef.current = undefined
    }
  }, [availability, download, updateAvailability])

  useEffect(() => {
    if (
      forced &&
      updateStatus === UpdateStatus.Idle &&
      !availability.isLoading &&
      !skippedForcedUpdates.has(deviceId)
    ) {
      setUpdateStatus(UpdateStatus.Available)
    }
  }, [forced, updateStatus, availability.isLoading, deviceId])

  const skipForcedUpdate = useCallback(() => {
    skippedForcedUpdates.add(deviceId)
    void handleModalClose()
  }, [deviceId, handleModalClose])
  const closeForcedModal = canSkipForcedUpdate ? skipForcedUpdate : undefined

  const onDeviceInProgress = Boolean(install.onDevice?.inProgress)
  const onDeviceResult = install.onDevice?.result

  useEffect(() => {
    if (!onDeviceInProgress || updateStatus !== UpdateStatus.Idle || error) {
      return
    }
    const left = leftUpdates.get(deviceId)?.state
    if (left === "left") {
      setUpdateStatus(UpdateStatus.FinishingAfterLeaving)
    } else if (left === undefined) {
      setUpdateStatus(UpdateStatus.FinishingOnDevice)
    }
  }, [deviceId, error, onDeviceInProgress, updateStatus])

  useEffect(() => {
    // The update the user left has finished before its modal was shown (or after it was
    // closed): nothing is shown, the section only shows the new version. The section the
    // update was left in still sees the result of an earlier update, so it is skipped.
    if (
      !leftAfterRestartRef.current &&
      leftUpdates.has(deviceId) &&
      updateStatus === UpdateStatus.Idle &&
      !onDeviceInProgress &&
      onDeviceResult
    ) {
      leftUpdates.delete(deviceId)
      void availability.invalidate()
    }
  }, [availability, deviceId, onDeviceInProgress, onDeviceResult, updateStatus])

  useEffect(() => {
    const finishing =
      updateStatus === UpdateStatus.FinishingOnDevice ||
      updateStatus === UpdateStatus.FinishingAfterLeaving
    if (!finishing || onDeviceInProgress) {
      return
    }
    const left = leftUpdates.get(deviceId)
    leftUpdates.delete(deviceId)
    if (onDeviceResult === OsUpdateOnDeviceResult.Success) {
      if (left?.intermediate) {
        // Only an intermediate version was installed: the section offers the next one.
        void handleModalClose()
      } else {
        setUpdateStatus(UpdateStatus.Complete)
      }
    } else if (onDeviceResult === OsUpdateOnDeviceResult.Failed) {
      setUpdateStatus(UpdateStatus.Failed)
      setError(OsUpdateError.UpdateFailed)
    } else {
      void handleModalClose()
    }
    void availability.invalidate()
  }, [
    availability,
    deviceId,
    handleModalClose,
    onDeviceInProgress,
    onDeviceResult,
    updateStatus,
  ])

  const handleFinishingClose = useCallback(() => {
    leftUpdates.set(deviceId, {
      state: "dismissed",
      intermediate: Boolean(leftUpdates.get(deviceId)?.intermediate),
    })
    void handleModalClose()
  }, [deviceId, handleModalClose])

  const cancelUpdatesDownload = useCallback(() => {
    download.abort()
    void handleModalClose()
    void availability.refetch()
  }, [availability, download, handleModalClose])

  const handleUpdate = useCallback(async () => {
    if (!updateAvailability || runningStepRef.current) {
      return
    }
    runningStepRef.current = "install"
    setUpdateStatus(UpdateStatus.Installing)
    leftAfterRestartRef.current = false
    leftUpdates.delete(deviceId)
    const validationError = install.validate?.()
    if (validationError) {
      runningStepRef.current = undefined
      setError(validationError)
      return
    }
    try {
      await install.run(updateAvailability.releases)
      if (!leftAfterRestartRef.current) {
        setUpdateStatus(UpdateStatus.Complete)
      }
    } catch (error) {
      if (!leftAfterRestartRef.current) {
        setError(isOsUpdateError(error) ? error : OsUpdateError.UpdateFailed)
      }
    } finally {
      runningStepRef.current = undefined
      await availability.invalidate()
    }
  }, [availability, deviceId, install, updateAvailability])

  // The device installs the update on its own and cannot be stopped. Leaving only ends the
  // flow: waiting ends and the device is shown as it really is (disconnected while restarting).
  const leaveAfterRestart = useCallback(() => {
    leftAfterRestartRef.current = true
    leftUpdates.set(deviceId, {
      state: "left",
      intermediate:
        install.currentStep < (updateAvailability?.releases.length ?? 1),
    })
    install.abort()
    install.releaseDevice()
    void handleModalClose()
  }, [deviceId, handleModalClose, install, updateAvailability])

  const handleInstallCancel = useCallback(async () => {
    if (install.status !== OsUpdateInstallStatus.Restarting) {
      install.abort()
      return
    }
    if (await install.isDeviceRestarted()) {
      leaveAfterRestart()
      return
    }
    // A device that has not restarted yet still shows its old version; leaving now would
    // offer the same update again. The flow is left as soon as the device restarts.
    setUpdateStatus(UpdateStatus.LeavingBeforeRestart)
  }, [install, leaveAfterRestart])

  // Kept in refs, so that re-renders while waiting do not restart the polling.
  const isDeviceRestartedRef = useRef(install.isDeviceRestarted)
  isDeviceRestartedRef.current = install.isDeviceRestarted
  const leaveAfterRestartRef = useRef(leaveAfterRestart)
  leaveAfterRestartRef.current = leaveAfterRestart

  useEffect(() => {
    if (updateStatus !== UpdateStatus.LeavingBeforeRestart) {
      return
    }
    let active = true
    const interval = setInterval(async () => {
      if (active && (await isDeviceRestartedRef.current())) {
        active = false
        leaveAfterRestartRef.current()
      }
    }, 500)
    return () => {
      active = false
      clearInterval(interval)
    }
  }, [updateStatus])

  const handleFinalModalClose = useCallback(async () => {
    await handleModalClose()
    setError(undefined)
    void availability.cancelCheck()
    download.reset()
    install.reset()
  }, [availability, download, handleModalClose, install])

  const handleTryAgain = useCallback(async () => {
    await handleModalClose()

    if (error === OsUpdateError.AvailabilityCheckFailed) {
      void handleUpdateAvailabilityCheck()
    }

    if (error === OsUpdateError.DownloadFailed) {
      void handleUpdatesDownload()
    }

    setError(undefined)
  }, [
    handleModalClose,
    error,
    handleUpdateAvailabilityCheck,
    handleUpdatesDownload,
  ])

  const values = messageValues
  const latestVersion = updateAvailability?.latestVersion || ""
  const finishingOnDevice = updateStatus === UpdateStatus.FinishingOnDevice

  return (
    <Wrapper data-testid="os-update-section">
      {renderControls ? (
        renderControls({
          check: handleUpdateAvailabilityCheck,
          disabled: onDeviceInProgress,
        })
      ) : (
        <>
          <Info>
            <Typography.P3 message={messages.versionLabel.id} values={values} />
            <TextWrapper>
              <Typography.P1
                color={"black"}
                message={messages.versionText.id}
                values={{ ...values, version: currentVersion }}
              />
              <AnimatePresence initial={true}>
                {!availability.isLoading && (
                  <motion.div
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    exit={{ opacity: 0 }}
                    transition={{ duration: 0.3 }}
                  >
                    {isUpdateAvailable === true && (
                      <Badge message={messages.badgeAvailable.id} />
                    )}
                    {isUpdateAvailable === false && (
                      <Badge message={messages.badgeUpToDate.id} />
                    )}
                  </motion.div>
                )}
              </AnimatePresence>
            </TextWrapper>
          </Info>
          <Button
            type={ButtonType.Primary}
            size={ButtonSize.Medium}
            message={
              isUpdateAvailable
                ? isDownloadRequired
                  ? messages.downloadButton.id
                  : messages.updateButton.id
                : messages.checkButton.id
            }
            onClick={
              isUpdateAvailable
                ? isDownloadRequired
                  ? handleUpdatesDownload
                  : handleUpdate
                : handleUpdateAvailabilityCheck
            }
            disabled={onDeviceInProgress}
            data-testid="os-update-button"
          />
        </>
      )}
      <OsUpdateCheckingModal
        opened={!error && updateStatus === UpdateStatus.Checking}
        values={values}
        messages={{
          title: messages.checkingTitle,
          description: messages.checkingDescription,
        }}
        onClose={cancelUpdateAvailabilityCheck}
      />
      <OsUpdateNotAvailableModal
        opened={!error && updateStatus === UpdateStatus.NotAvailable}
        values={values}
        messages={{
          title: messages.notAvailableTitle,
          description: messages.notAvailableDescription,
        }}
        currentVersion={currentVersion}
        onClose={handleModalClose}
      />
      <OsUpdateAvailableModal
        opened={!error && updateStatus === UpdateStatus.Available}
        values={values}
        messages={{
          title: forced
            ? messages.forcedAvailableTitle
            : messages.availableTitle,
          description: messages.availableDescription,
          downloadButton: messages.downloadButton,
          updateButton: messages.updateButton,
        }}
        newVersion={latestVersion}
        downloadRequired={isDownloadRequired}
        onUpdate={handleUpdate}
        onDownload={handleUpdatesDownload}
        onClose={forced ? closeForcedModal : handleModalClose}
      />
      <OsUpdateDownloadingModal
        opened={!error && updateStatus === UpdateStatus.Downloading}
        values={values}
        messages={{
          title: messages.downloadingTitle,
          description: messages.downloadingDescription,
        }}
        onCancel={cancelUpdatesDownload}
        progress={download.progress}
      />
      <OsUpdateDownloadedModal
        opened={!error && updateStatus === UpdateStatus.Downloaded}
        values={values}
        messages={{
          title: forced
            ? messages.forcedDownloadedTitle
            : messages.downloadedTitle,
          description: messages.downloadedDescription,
          updateButton: messages.updateButton,
        }}
        newVersion={latestVersion}
        onUpdate={handleUpdate}
        onClose={forced ? closeForcedModal : handleModalClose}
      />
      <OsUpdateInstallingModal
        opened={
          !error &&
          (updateStatus === UpdateStatus.Installing || finishingOnDevice)
        }
        values={values}
        messages={{
          title: messages.installingTitle,
          description: messages.installingDescription,
          descriptionSequential: messages.installingDescriptionSequential,
          progressIdle: messages.installingProgressIdle,
          progressInstalling: messages.installingProgressInstalling,
          progressRestarting: messages.installingProgressRestarting,
        }}
        progress={finishingOnDevice ? 100 : install.progress}
        totalSteps={finishingOnDevice ? 1 : updateAvailability?.releases.length}
        currentStep={finishingOnDevice ? 1 : install.currentStep}
        status={
          finishingOnDevice ? OsUpdateInstallStatus.Restarting : install.status
        }
        onCancel={
          finishingOnDevice ? handleFinishingClose : handleInstallCancel
        }
      />
      <OsUpdateFinishingModal
        opened={!error && updateStatus === UpdateStatus.FinishingAfterLeaving}
        values={values}
        messages={{
          title: messages.finishingTitle,
          description: messages.finishingDescription,
        }}
        onClose={handleFinishingClose}
      />
      <OsUpdateFinishingModal
        opened={!error && updateStatus === UpdateStatus.LeavingBeforeRestart}
        values={values}
        messages={{
          title: messages.finishingTitle,
          description: messages.leavingDescription,
        }}
      />
      <OsUpdateCompleteModal
        opened={!error && updateStatus === UpdateStatus.Complete}
        values={values}
        messages={{
          title: messages.completeTitle,
          description: messages.completeDescription,
        }}
        onClose={handleFinalModalClose}
      />
      <OsUpdateErrorModal
        opened={!!error && updateStatus !== UpdateStatus.Idle}
        values={values}
        messages={{
          title: messages.errorTitle,
          description: messages.errorDescription,
          helpButton: messages.errorHelpButton,
          tryAgainButton: messages.errorTryAgainButton,
          closeButton: messages.errorCloseButton,
          contactSupportButton: messages.errorContactSupportButton,
          batteryFlatTitle: messages.errorBatteryFlatTitle,
          batteryFlatDescription: messages.errorBatteryFlatDescription,
          checkingFailedTitle: messages.errorCheckingFailedTitle,
          checkingFailedDescription: messages.errorCheckingFailedDescription,
          downloadFailedTitle: messages.errorDownloadFailedTitle,
          downloadFailedDescription: messages.errorDownloadFailedDescription,
          abortedTitle: messages.errorAbortedTitle,
          abortedDescription: messages.errorAbortedDescription,
          failedTitle: messages.errorFailedTitle,
          failedDescription: messages.errorFailedDescription,
          notEnoughSpaceTitle: messages.errorNotEnoughSpaceTitle,
          notEnoughSpaceDescription: messages.errorNotEnoughSpaceDescription,
        }}
        error={error}
        currentVersion={currentVersion}
        requiredSpace={install.requiredSpace}
        onTryAgain={handleTryAgain}
        onContactSupport={onContactSupport}
        onGoToHelp={onGoToHelp}
        onClose={forced ? undefined : handleFinalModalClose}
        onButtonClose={handleFinalModalClose}
      />
    </Wrapper>
  )
}

const Wrapper = styled.div`
  display: flex;
  flex-direction: row;
  align-items: center;
  justify-content: space-between;
  width: 100%;
`

const Info = styled.div`
  display: flex;
  flex: 1;
  flex-direction: column;
  gap: 0.4rem;
`

const TextWrapper = styled.div`
  display: flex;
  flex-direction: row;
  align-items: center;
  gap: 2rem;
`
