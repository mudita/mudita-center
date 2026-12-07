/**
 * Copyright (c) Mudita sp. z o.o. All rights reserved.
 * For licensing, see https://github.com/mudita/mudita-center/blob/master/LICENSE.md
 */

import { Meta } from "@storybook/react"
import { styled } from "storybook/theming"
import { StoryObj } from "@storybook/react-vite"
import { action } from "storybook/actions"
import { storybookHelper } from "app-theme/utils"
import { OsUpdateError, OsUpdateInstallStatus } from "devices/common/models"
import {
  OsUpdateAvailableModal,
  OsUpdateCheckingModal,
  OsUpdateCompleteModal,
  OsUpdateFinishingModal,
  OsUpdateDownloadedModal,
  OsUpdateDownloadingModal,
  OsUpdateErrorModal,
  OsUpdateInstallingModal,
  OsUpdateNotAvailableModal,
} from "devices/common/ui"
import { harmonyOsUpdateMessages as m } from "./harmony-os-update.messages"

const Decorator = styled.div`
  width: 100%;
  height: 100%;

  .ReactModalPortal {
    width: 100%;
    height: 100%;
  }

  .ReactModal__Overlay {
    width: 100%;
    height: 100%;
    position: relative !important;
    padding: 2rem !important;
    box-sizing: border-box !important;
  }
`

const meta: Meta = {
  title: "Devices/Harmony/OS Update",
  decorators: [
    (Story) => (
      <Decorator className={"story-decorator"}>
        <Story />
      </Decorator>
    ),
  ],
}

export default meta

export const Default: StoryObj<typeof OsUpdateCheckingModal> = {
  name: "Checking for update modal",
  args: {
    opened: true,
    messages: { title: m.checkingTitle, description: m.checkingDescription },
    onClose: action("onClose"),
  },
  render: (args) => <OsUpdateCheckingModal {...args} />,
}

export const NotAvailable: StoryObj<typeof OsUpdateNotAvailableModal> = {
  name: "Update not available modal",
  args: {
    opened: true,
    messages: {
      title: m.notAvailableTitle,
      description: m.notAvailableDescription,
    },
    currentVersion: "1.0.0",
    onClose: action("onClose"),
  },
  render: (args) => <OsUpdateNotAvailableModal {...args} />,
}

export const Available: StoryObj<typeof OsUpdateAvailableModal> = {
  name: "Update available modal",
  args: {
    opened: true,
    messages: {
      title: m.availableTitle,
      description: m.availableDescription,
      downloadButton: m.downloadButton,
      updateButton: m.updateButton,
    },
    newVersion: "2.0.0",
    downloadRequired: true,
    onUpdate: action("onUpdate"),
    onClose: action("onClose"),
    onDownload: action("onDownload"),
  },
  render: (args) => <OsUpdateAvailableModal {...args} />,
}

export const Downloading: StoryObj<typeof OsUpdateDownloadingModal> = {
  name: "Update downloading modal",
  args: {
    opened: true,
    messages: {
      title: m.downloadingTitle,
      description: m.downloadingDescription,
    },
    progress: 45,
    onCancel: action("onCancel"),
  },
  render: (args) => <OsUpdateDownloadingModal {...args} />,
}

export const Downloaded: StoryObj<typeof OsUpdateDownloadedModal> = {
  name: "Update downloaded modal",
  args: {
    opened: true,
    messages: {
      title: m.downloadedTitle,
      description: m.downloadedDescription,
      updateButton: m.updateButton,
    },
    newVersion: "2.0.0",
    onClose: action("onClose"),
    onUpdate: action("onUpdate"),
  },
  render: (args) => <OsUpdateDownloadedModal {...args} />,
}

export const DownloadedForce: StoryObj<typeof OsUpdateDownloadedModal> = {
  name: "Update downloaded modal (force)",
  args: {
    opened: true,
    messages: {
      title: m.forcedDownloadedTitle,
      description: m.downloadedDescription,
      updateButton: m.updateButton,
    },
    newVersion: "2.0.0",
    onUpdate: action("onUpdate"),
  },
  render: (args) => <OsUpdateDownloadedModal {...args} />,
}

export const Installing: StoryObj<typeof OsUpdateInstallingModal> = {
  name: "Update installing modal",
  argTypes: {
    status: storybookHelper
      .generateEnumSelector(OsUpdateInstallStatus, "OsUpdateInstallStatus")
      .addDescription("Current status of the OS update process.")
      .apply(),
  },
  args: {
    opened: true,
    messages: {
      title: m.installingTitle,
      description: m.installingDescription,
      descriptionSequential: m.installingDescriptionSequential,
      progressIdle: m.installingProgressIdle,
      progressInstalling: m.installingProgressInstalling,
      progressRestarting: m.installingProgressRestarting,
    },
    progress: 75,
    totalSteps: 1,
    currentStep: 1,
    status: OsUpdateInstallStatus.Idle,
    onCancel: action("onCancel"),
  },
  render: (args) => <OsUpdateInstallingModal {...args} />,
}

export const Finishing: StoryObj<typeof OsUpdateFinishingModal> = {
  name: "Update finishing on the device modal",
  args: {
    opened: true,
    messages: { title: m.finishingTitle, description: m.finishingDescription },
    onClose: action("onClose"),
  },
  render: (args) => <OsUpdateFinishingModal {...args} />,
}

export const Complete: StoryObj<typeof OsUpdateCompleteModal> = {
  name: "Update complete modal",
  args: {
    opened: true,
    messages: { title: m.completeTitle, description: m.completeDescription },
    onClose: action("onClose"),
  },
  render: (args) => <OsUpdateCompleteModal {...args} />,
}

export const Error: StoryObj<typeof OsUpdateErrorModal> = {
  name: "Update error modal",
  argTypes: {
    error: storybookHelper
      .generateEnumSelector(OsUpdateError, "OsUpdateError")
      .addDescription("The error that occurred during the OS update process.")
      .apply(),
  },
  args: {
    opened: true,
    messages: {
      title: m.errorTitle,
      description: m.errorDescription,
      helpButton: m.errorHelpButton,
      tryAgainButton: m.errorTryAgainButton,
      closeButton: m.errorCloseButton,
      contactSupportButton: m.errorContactSupportButton,
      batteryFlatTitle: m.errorBatteryFlatTitle,
      batteryFlatDescription: m.errorBatteryFlatDescription,
      checkingFailedTitle: m.errorCheckingFailedTitle,
      checkingFailedDescription: m.errorCheckingFailedDescription,
      downloadFailedTitle: m.errorDownloadFailedTitle,
      downloadFailedDescription: m.errorDownloadFailedDescription,
      abortedTitle: m.errorAbortedTitle,
      abortedDescription: m.errorAbortedDescription,
      failedTitle: m.errorFailedTitle,
      failedDescription: m.errorFailedDescription,
      notEnoughSpaceTitle: m.errorNotEnoughSpaceTitle,
      notEnoughSpaceDescription: m.errorNotEnoughSpaceDescription,
    },
    onGoToHelp: action("onGoToHelp"),
    onContactSupport: action("onContactSupport"),
    onTryAgain: action("onTryAgain"),
    onButtonClose: action("onButtonClose"),
    currentVersion: "1.0.0",
    requiredSpace: 150 * 1024 ** 2,
    onClose: action("onClose"),
  },
  render: (args) => <OsUpdateErrorModal {...args} />,
}
