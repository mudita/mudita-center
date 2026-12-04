/**
 * Copyright (c) Mudita sp. z o.o. All rights reserved.
 * For licensing, see https://github.com/mudita/mudita-center/blob/master/LICENSE.md
 */

import semver from "semver"

/**
 * Versions to install, in order: the mandatory intermediate versions that are newer
 * than the current one and older than the latest, then the latest itself.
 * Returns an empty list when the device is already up to date.
 */
export const selectOsUpdateVersions = (
  currentVersion: string,
  latestVersion: string,
  mandatoryVersions: string[]
): string[] => {
  const current = semver.coerce(currentVersion)
  const latest = semver.coerce(latestVersion)
  if (!current || !latest || !semver.gt(latest, current)) {
    return []
  }
  const intermediate = mandatoryVersions
    .filter((version) => {
      const parsed = semver.coerce(version)
      return parsed && semver.gt(parsed, current) && semver.lt(parsed, latest)
    })
    .sort((a, b) => semver.compare(semver.coerce(a)!, semver.coerce(b)!))
  return [...new Set(intermediate), latestVersion]
}
