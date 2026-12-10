/**
 * Copyright (c) Mudita sp. z o.o. All rights reserved.
 * For licensing, see https://github.com/mudita/mudita-center/blob/master/LICENSE.md
 */

import semver from "semver/preload"

/**
 * The API version from which a device handles duplicate contacts at all.
 * Below it the device neither offers the screen nor returns the unified phone
 * numbers that detection matches on.
 */
const FIRST_SUPPORTED_API_VERSION = "1.0.0"

/**
 * Whether the connected device supports managing duplicate contacts.
 *
 * A device that does not report an API version is treated as not supporting
 * it, which is what the oldest devices are. An unreadable version is treated
 * the same way, so that a malformed value fails towards hiding a feature
 * rather than towards promising one that is not there.
 */
export const supportsContactsDuplicates = (apiVersion?: string): boolean => {
  const version = semver.valid(apiVersion)

  return version !== null && semver.gt(version, FIRST_SUPPORTED_API_VERSION)
}
