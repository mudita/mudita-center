/**
 * Copyright (c) Mudita sp. z o.o. All rights reserved.
 * For licensing, see https://github.com/mudita/mudita-center/blob/master/LICENSE.md
 */

import { FunctionComponent, useMemo } from "react"
import { Button, Modal, ProgressBar, Typography } from "app-theme/ui"
import { ButtonSize, ButtonType, IconType } from "app-theme/models"
import { defineMessages, formatMessage, Messages } from "app-localize/utils"
import { OsUpdateError, OsUpdateInstallStatus } from "devices/common/models"
import { OsUpdateMessageValues } from "./os-update.messages"

const generalMessages = defineMessages({
  cancelButton: {
    id: "general.app.cancelButton.text",
  },
  closeButton: {
    id: "general.app.closeButton.text",
  },
  doneButton: {
    id: "general.app.doneButton.text",
  },
})

interface BaseProps {
  opened: boolean
  values?: OsUpdateMessageValues
}

export const OsUpdateCheckingModal: FunctionComponent<
  BaseProps & {
    messages: { title: Messages; description: Messages }
    onClose: VoidFunction
  }
> = ({ opened, values, messages, onClose }) => {
  return (
    <Modal opened={opened}>
      <Modal.CloseButton onClick={onClose} />
      <Modal.TitleIcon type={IconType.Spinner} />
      <Modal.Title text={formatMessage(messages.title, values)} />
      <Typography.P1 message={messages.description.id} values={values} />
    </Modal>
  )
}

export const OsUpdateNotAvailableModal: FunctionComponent<
  BaseProps & {
    messages: { title: Messages; description: Messages }
    currentVersion: string
    onClose: VoidFunction
  }
> = ({ opened, values, messages, currentVersion, onClose }) => {
  return (
    <Modal opened={opened}>
      <Modal.CloseButton onClick={onClose} />
      <Modal.TitleIcon type={IconType.MuditaLogo} />
      <Modal.Title text={formatMessage(messages.title, values)} />
      <Typography.P1
        message={messages.description.id}
        values={{ ...values, version: currentVersion }}
      />
      <Modal.Buttons>
        <Button
          type={ButtonType.Secondary}
          size={ButtonSize.Medium}
          onClick={onClose}
          message={generalMessages.closeButton.id}
        />
      </Modal.Buttons>
    </Modal>
  )
}

export const OsUpdateAvailableModal: FunctionComponent<
  BaseProps & {
    messages: {
      title: Messages
      description: Messages
      downloadButton: Messages
      updateButton: Messages
    }
    newVersion: string
    downloadRequired?: boolean
    onUpdate: VoidFunction
    onDownload: VoidFunction
    onClose?: VoidFunction
  }
> = ({
  opened,
  values,
  messages,
  newVersion,
  downloadRequired,
  onUpdate,
  onDownload,
  onClose,
}) => {
  return (
    <Modal opened={opened}>
      {onClose && <Modal.CloseButton onClick={onClose} />}
      <Modal.TitleIcon type={IconType.MuditaLogo} />
      <Modal.Title text={formatMessage(messages.title, values)} />
      <Typography.P1
        message={messages.description.id}
        values={{ ...values, version: newVersion }}
      />
      <Modal.Buttons>
        {downloadRequired ? (
          <Button
            type={ButtonType.Primary}
            size={ButtonSize.Medium}
            onClick={onDownload}
            message={messages.downloadButton.id}
          />
        ) : (
          <Button
            type={ButtonType.Primary}
            size={ButtonSize.Medium}
            onClick={onUpdate}
            message={messages.updateButton.id}
          />
        )}
      </Modal.Buttons>
    </Modal>
  )
}

export const OsUpdateDownloadingModal: FunctionComponent<
  BaseProps & {
    messages: { title: Messages; description: Messages }
    progress?: number
    onCancel: VoidFunction
  }
> = ({ opened, values, messages, progress = 0, onCancel }) => {
  return (
    <Modal opened={opened}>
      <Modal.TitleIcon type={IconType.Download} />
      <Modal.Title text={formatMessage(messages.title, values)} />
      <Typography.P1 message={messages.description.id} values={values} />
      <ProgressBar value={progress} />
      <Modal.Buttons>
        <Button
          type={ButtonType.Secondary}
          size={ButtonSize.Medium}
          onClick={onCancel}
          message={generalMessages.cancelButton.id}
        />
      </Modal.Buttons>
    </Modal>
  )
}

export const OsUpdateDownloadedModal: FunctionComponent<
  BaseProps & {
    messages: { title: Messages; description: Messages; updateButton: Messages }
    newVersion: string
    onUpdate: VoidFunction
    onClose?: VoidFunction
  }
> = ({ opened, values, messages, newVersion, onUpdate, onClose }) => {
  return (
    <Modal opened={opened}>
      {onClose && <Modal.CloseButton onClick={onClose} />}
      <Modal.TitleIcon type={IconType.MuditaLogo} />
      <Modal.Title text={formatMessage(messages.title, values)} />
      <Typography.P1
        message={messages.description.id}
        values={{ ...values, version: newVersion }}
      />
      <Modal.Buttons>
        <Button
          type={ButtonType.Primary}
          size={ButtonSize.Medium}
          onClick={onUpdate}
          message={messages.updateButton.id}
        />
      </Modal.Buttons>
    </Modal>
  )
}

export const OsUpdateInstallingModal: FunctionComponent<
  BaseProps & {
    messages: {
      title: Messages
      description: Messages
      descriptionSequential: Messages
      progressIdle: Messages
      progressInstalling: Messages
      progressRestarting: Messages
    }
    progress?: number
    status?: OsUpdateInstallStatus
    totalSteps?: number
    currentStep?: number
    // Without it the modal has no Cancel (or Close) button.
    onCancel?: VoidFunction
  }
> = ({
  opened,
  values,
  messages,
  progress = 0,
  status,
  totalSteps = 1,
  currentStep = 1,
  onCancel,
}) => {
  const progressMessage = useMemo(() => {
    if (
      status === OsUpdateInstallStatus.Installing ||
      status === OsUpdateInstallStatus.Starting
    ) {
      return formatMessage(messages.progressInstalling, {
        ...values,
        currentStep,
        totalSteps,
      })
    }
    if (status === OsUpdateInstallStatus.Restarting) {
      return formatMessage(messages.progressRestarting, values)
    }
    return formatMessage(messages.progressIdle, values)
  }, [currentStep, messages, status, totalSteps, values])

  return (
    <Modal opened={opened}>
      <Modal.TitleIcon type={IconType.MuditaLogo} />
      <Modal.Title text={formatMessage(messages.title, values)} />
      <Typography.P1
        message={
          totalSteps > 1
            ? messages.descriptionSequential.id
            : messages.description.id
        }
        values={values}
      />
      <ProgressBar
        value={progress}
        message={progressMessage}
        indeterminate={status === OsUpdateInstallStatus.Restarting}
      />
      {onCancel && status !== OsUpdateInstallStatus.Starting && (
        <Modal.Buttons>
          <Button
            type={ButtonType.Secondary}
            size={ButtonSize.Medium}
            onClick={onCancel}
            message={
              // Once the device restarts the update cannot be stopped; the button only leaves it.
              status === OsUpdateInstallStatus.Restarting
                ? generalMessages.closeButton.id
                : generalMessages.cancelButton.id
            }
          />
        </Modal.Buttons>
      )}
    </Modal>
  )
}

export const OsUpdateFinishingModal: FunctionComponent<
  BaseProps & {
    messages: { title: Messages; description: Messages }
    // Without it the modal has no button and closes when the flow moves on.
    onClose?: VoidFunction
  }
> = ({ opened, values, messages, onClose }) => {
  return (
    <Modal opened={opened}>
      <Modal.TitleIcon type={IconType.Spinner} />
      <Modal.Title text={formatMessage(messages.title, values)} />
      <Typography.P1 message={messages.description.id} values={values} />
      {onClose && (
        <Modal.Buttons>
          <Button
            type={ButtonType.Secondary}
            size={ButtonSize.Medium}
            onClick={onClose}
            message={generalMessages.closeButton.id}
          />
        </Modal.Buttons>
      )}
    </Modal>
  )
}

export const OsUpdateCompleteModal: FunctionComponent<
  BaseProps & {
    messages: { title: Messages; description: Messages }
    onClose: VoidFunction
  }
> = ({ opened, values, messages, onClose }) => {
  return (
    <Modal opened={opened}>
      <Modal.CloseButton onClick={onClose} />
      <Modal.TitleIcon type={IconType.CheckCircle} />
      <Modal.Title text={formatMessage(messages.title, values)} />
      <Typography.P1 message={messages.description.id} values={values} />
      <Modal.Buttons>
        <Button
          type={ButtonType.Primary}
          size={ButtonSize.Medium}
          onClick={onClose}
          message={generalMessages.doneButton.id}
        />
      </Modal.Buttons>
    </Modal>
  )
}

export interface OsUpdateErrorModalMessages {
  title: Messages
  description: Messages
  helpButton: Messages
  tryAgainButton: Messages
  closeButton: Messages
  contactSupportButton: Messages
  batteryFlatTitle: Messages
  batteryFlatDescription: Messages
  checkingFailedTitle: Messages
  checkingFailedDescription: Messages
  downloadFailedTitle: Messages
  downloadFailedDescription: Messages
  abortedTitle: Messages
  abortedDescription: Messages
  failedTitle: Messages
  failedDescription: Messages
  notEnoughSpaceTitle: Messages
  notEnoughSpaceDescription: Messages
}

const getErrorTexts = (
  messages: OsUpdateErrorModalMessages,
  error?: OsUpdateError
): { title: Messages; description: Messages } => {
  switch (error) {
    case OsUpdateError.BatteryFlat:
      return {
        title: messages.batteryFlatTitle,
        description: messages.batteryFlatDescription,
      }
    case OsUpdateError.AvailabilityCheckFailed:
      return {
        title: messages.checkingFailedTitle,
        description: messages.checkingFailedDescription,
      }
    case OsUpdateError.DownloadFailed:
      return {
        title: messages.downloadFailedTitle,
        description: messages.downloadFailedDescription,
      }
    case OsUpdateError.UpdateAborted:
      return {
        title: messages.abortedTitle,
        description: messages.abortedDescription,
      }
    case OsUpdateError.UpdateFailed:
      return {
        title: messages.failedTitle,
        description: messages.failedDescription,
      }
    case OsUpdateError.NotEnoughSpace:
      return {
        title: messages.notEnoughSpaceTitle,
        description: messages.notEnoughSpaceDescription,
      }
    default:
      return { title: messages.title, description: messages.description }
  }
}

export const OsUpdateErrorModal: FunctionComponent<
  BaseProps & {
    messages: OsUpdateErrorModalMessages
    error?: OsUpdateError
    currentVersion: string
    // In bytes.
    requiredSpace?: number
    onContactSupport: VoidFunction
    // Without it the help button is hidden (no help article for the device).
    onGoToHelp?: VoidFunction
    onTryAgain: VoidFunction
    onClose?: VoidFunction
    onButtonClose: VoidFunction
  }
> = ({
  opened,
  values,
  messages,
  error,
  currentVersion,
  requiredSpace = 0,
  onContactSupport,
  onGoToHelp,
  onTryAgain,
  onClose,
  onButtonClose,
}) => {
  const texts = getErrorTexts(messages, error)
  const textValues = {
    ...values,
    version: currentVersion,
    requiredSpace: Math.ceil(requiredSpace / 1024 ** 2),
  }
  const canTryAgain =
    error === OsUpdateError.AvailabilityCheckFailed ||
    error === OsUpdateError.DownloadFailed

  return (
    <Modal opened={opened}>
      {onClose && <Modal.CloseButton onClick={onClose} />}
      <Modal.TitleIcon
        type={
          error === OsUpdateError.BatteryFlat
            ? IconType.BatteryFlat
            : IconType.Failed
        }
      />
      <Modal.Title text={formatMessage(texts.title, textValues)} />
      <Typography.P1 message={texts.description.id} values={textValues} />
      {error === OsUpdateError.UpdateAborted ? (
        <Modal.Buttons>
          <Button
            type={ButtonType.Secondary}
            size={ButtonSize.Medium}
            onClick={onButtonClose}
            message={messages.closeButton.id}
          />
        </Modal.Buttons>
      ) : (
        <Modal.Buttons>
          <Button
            type={ButtonType.Secondary}
            size={ButtonSize.Medium}
            onClick={onContactSupport}
            message={messages.contactSupportButton.id}
          />
          {canTryAgain && (
            <Button
              type={ButtonType.Primary}
              size={ButtonSize.Medium}
              onClick={onTryAgain}
              message={messages.tryAgainButton.id}
            />
          )}
          {!canTryAgain && onGoToHelp && (
            <Button
              type={ButtonType.Primary}
              size={ButtonSize.Medium}
              onClick={onGoToHelp}
              message={messages.helpButton.id}
            />
          )}
        </Modal.Buttons>
      )}
    </Modal>
  )
}
