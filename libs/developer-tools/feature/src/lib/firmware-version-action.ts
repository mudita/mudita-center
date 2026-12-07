/**
 * Copyright (c) Mudita sp. z o.o. All rights reserved.
 * For licensing, see https://github.com/mudita/mudita-center/blob/master/LICENSE.md
 */

import semver from "semver"

export enum FirmwareVersionAction {
  Install = "install",
  Downgrade = "downgrade",
  Reinstall = "reinstall",
  // The device bootloader is older than the version requires, or the version is below the
  // lowest one the device can install.
  Blocked = "blocked",
}

const compare = (a: string, b: string) => {
  const left = semver.coerce(a, { includePrerelease: true })
  const right = semver.coerce(b, { includePrerelease: true })
  if (!left || !right) {
    return a.localeCompare(b)
  }
  return semver.compare(left, right)
}

export const isBelowMinVersion = (version: string, minVersion?: string) =>
  Boolean(minVersion) && compare(version, minVersion as string) < 0

export const getFirmwareVersionAction = (
  version: string,
  installedVersion?: string,
  minBootloaderVersion?: string,
  bootloaderVersion?: string,
  minVersion?: string
): FirmwareVersionAction => {
  if (isBelowMinVersion(version, minVersion)) {
    return FirmwareVersionAction.Blocked
  }
  if (
    minBootloaderVersion &&
    bootloaderVersion &&
    compare(bootloaderVersion, minBootloaderVersion) < 0
  ) {
    return FirmwareVersionAction.Blocked
  }
  if (!installedVersion) {
    return FirmwareVersionAction.Install
  }
  if (version === installedVersion) {
    return FirmwareVersionAction.Reinstall
  }
  return compare(version, installedVersion) < 0
    ? FirmwareVersionAction.Downgrade
    : FirmwareVersionAction.Install
}

export const isInstalledFirmwareVersion = (
  version: string,
  installedVersion?: string
) => Boolean(installedVersion) && version === installedVersion
