/**
 * Copyright (c) Mudita sp. z o.o. All rights reserved.
 * For licensing, see https://github.com/mudita/mudita-center/blob/master/LICENSE.md
 */

import { FunctionComponent, useCallback } from "react"
import { Product } from "app-utils/models"
import { ApiDevice } from "devices/api-device/models"
import {
  getOsReleasesToDownload,
  getOsUpdateDownloadLocation,
  OsRelease,
  useApiDeviceOsInfoQuery,
} from "devices/api-device/feature"
import { ApiDeviceOsUpdateSection } from "devices/api-device/routes"
import { AppFileSystem } from "app-utils/renderer"
import {
  FirmwareFileError,
  FirmwareRelease,
  FirmwareVersionAction,
  getFirmwareVersionAction,
  inspectDeviceNFile,
} from "developer-tools/feature"
import { InstallFromFile, PickedFirmwareFile } from "./install-from-file"
import { useFirmwareAvailability } from "./use-firmware-availability"
import { FirmwareVersions } from "./firmware-versions"
import { DeviceBar } from "./device-bar"
import { Card } from "./card"

const product = Product.DeviceN

const toRelease = (release: FirmwareRelease): OsRelease => ({
  version: release.version,
  date: release.published_at,
  file: { url: release.url, name: release.file, size: release.size },
  // The picked version is installed as it is, without intermediate versions.
  mandatoryVersions: [],
})

const getReleasesToDownload = (releases: OsRelease[]) =>
  getOsReleasesToDownload(product, releases)

interface Props {
  device: ApiDevice
}

export const DeviceNFirmwareInstaller: FunctionComponent<Props> = ({
  device,
}) => {
  const { data: osInfo } = useApiDeviceOsInfoQuery(device)
  const { availability, pick, pickRelease } = useFirmwareAvailability(
    toRelease,
    getReleasesToDownload
  )

  const bootloaderVersion = osInfo?.bootloaderVersion ?? undefined

  const installFile = useCallback(
    async (file: PickedFirmwareFile, check: VoidFunction) => {
      if (
        getFirmwareVersionAction(
          file.version,
          undefined,
          file.minBootloaderVersion,
          bootloaderVersion
        ) === FirmwareVersionAction.Blocked
      ) {
        throw new FirmwareFileError(
          `The package requires bootloader ${file.minBootloaderVersion}, the device has ${bootloaderVersion}`
        )
      }
      const copied = await AppFileSystem.cp({
        scopeSourcePath: { absolute: true, fileAbsolutePath: file.path },
        scopeDestinationPath: {
          ...getOsUpdateDownloadLocation(product, file.name),
          scopeRelativePath: ["os-updates", product],
        },
      })
      if (!copied.ok) {
        throw new FirmwareFileError("The package could not be copied")
      }
      pickRelease({
        version: file.version,
        date: new Date().toISOString(),
        file: { url: "", name: file.name, size: file.size },
        mandatoryVersions: [],
      })
      check()
    },
    [bootloaderVersion, pickRelease]
  )

  const renderControls = useCallback(
    ({ check, disabled }: { check: VoidFunction; disabled: boolean }) => (
      <FirmwareVersions
        toolbarAction={
          <InstallFromFile
            extensions={["img"]}
            disabled={disabled}
            inspect={inspectDeviceNFile}
            onInstall={(file) => installFile(file, check)}
          />
        }
        product={product}
        installedVersion={osInfo?.osVersion}
        bootloaderVersion={osInfo?.bootloaderVersion ?? undefined}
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
    [installFile, osInfo?.bootloaderVersion, osInfo?.osVersion, pick]
  )

  return (
    <>
      <DeviceBar
        name="Device N"
        product={product}
        osVersion={osInfo?.osVersion}
        bootloaderVersion={osInfo?.bootloaderVersion ?? undefined}
        serialNumber={device.serialNumber}
      />
      <Card>
        <ApiDeviceOsUpdateSection
          device={device}
          product={product}
          deviceName="Device N"
          osName="Device N OS"
          helpShortcutKey="device-n-os-update-fail"
          availability={availability}
          renderControls={renderControls}
        />
      </Card>
    </>
  )
}
