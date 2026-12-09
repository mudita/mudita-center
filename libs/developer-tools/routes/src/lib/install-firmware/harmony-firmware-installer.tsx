/**
 * Copyright (c) Mudita sp. z o.o. All rights reserved.
 * For licensing, see https://github.com/mudita/mudita-center/blob/master/LICENSE.md
 */

import { FunctionComponent, useCallback } from "react"
import { LegacyProduct } from "app-utils/models"
import { AppFileSystem } from "app-utils/renderer"
import { useDeviceConfigQuery } from "devices/common/feature"
import { Harmony } from "devices/harmony/models"
import {
  getHarmonyOsDownloadLocation,
  HarmonyOsUpdateInfoFile,
} from "devices/harmony/feature"
import { HarmonyOverviewOsSection } from "devices/harmony/routes"
import {
  FirmwareFileError,
  FirmwareRelease,
  inspectMuditaOsFile,
  isBelowMinVersion,
} from "developer-tools/feature"
import { InstallFromFile, PickedFirmwareFile } from "./install-from-file"
import { useFirmwareAvailability } from "./use-firmware-availability"
import { FirmwareVersions } from "./firmware-versions"
import { DeviceBar } from "./device-bar"
import { Card } from "./card"

// Harmony is published as BellHybrid in the release bucket (as for v2-get-release).
const product = LegacyProduct.BellHybrid

// The bootloader is part of the firmware from 1.9.0; older versions need it swapped by hand.
const MIN_VERSION = "1.9.0"

const toRelease = (release: FirmwareRelease): HarmonyOsUpdateInfoFile => ({
  url: release.url,
  size: release.size,
  name: release.file,
  version: release.version,
})

const getReleasesToDownload = async (releases: HarmonyOsUpdateInfoFile[]) => {
  const toDownload: HarmonyOsUpdateInfoFile[] = []
  for (const release of releases) {
    const stats = await AppFileSystem.fileStats(
      getHarmonyOsDownloadLocation(release.name)
    )
    if (!stats.ok || stats.data.size !== release.size) {
      toDownload.push(release)
    }
  }
  return toDownload
}

interface Props {
  device: Harmony
}

export const HarmonyFirmwareInstaller: FunctionComponent<Props> = ({
  device,
}) => {
  const { data: config } = useDeviceConfigQuery<Harmony>(device)
  const { availability, pick, pickRelease } = useFirmwareAvailability(
    toRelease,
    getReleasesToDownload
  )

  const installFile = useCallback(
    async (file: PickedFirmwareFile, check: VoidFunction) => {
      if (isBelowMinVersion(file.version, MIN_VERSION)) {
        throw new FirmwareFileError(
          `${file.version} is below ${MIN_VERSION} and cannot be installed`
        )
      }
      const location = getHarmonyOsDownloadLocation(file.name)
      const copied = await AppFileSystem.cp({
        scopeSourcePath: { absolute: true, fileAbsolutePath: file.path },
        scopeDestinationPath: {
          ...location,
          scopeRelativePath: (location.scopeRelativePath as string[]).slice(
            0,
            -1
          ),
        },
      })
      if (!copied.ok) {
        throw new FirmwareFileError("The package could not be copied")
      }
      pickRelease({
        url: "",
        size: file.size,
        name: file.name,
        version: file.version,
      })
      check()
    },
    [pickRelease]
  )

  const renderControls = useCallback(
    ({ check, disabled }: { check: VoidFunction; disabled: boolean }) => (
      <FirmwareVersions
        toolbarAction={
          <InstallFromFile
            extensions={["tar"]}
            disabled={disabled}
            inspect={inspectMuditaOsFile}
            onInstall={(file) => installFile(file, check)}
          />
        }
        product={product}
        installedVersion={config?.version}
        minVersion={MIN_VERSION}
        disabled={disabled}
        disabledReason={
          disabled
            ? "The device is finishing the update on its own: installing is available again once it confirms the new version."
            : undefined
        }
        onInstall={(release) => {
          pick(release)
          check()
        }}
      />
    ),
    [config?.version, installFile, pick]
  )

  return (
    <>
      <DeviceBar
        name="Mudita Harmony"
        product={product}
        osVersion={config?.version}
        serialNumber={config?.serialNumber}
      />
      {config && (
        <Card>
          <HarmonyOverviewOsSection
            device={device}
            currentVersion={config.version}
            serialNumber={config.serialNumber}
            batteryLevel={config.batteryLevel}
            availability={availability}
            renderControls={renderControls}
          />
        </Card>
      )}
    </>
  )
}
