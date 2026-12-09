/**
 * Copyright (c) Mudita sp. z o.o. All rights reserved.
 * For licensing, see https://github.com/mudita/mudita-center/blob/master/LICENSE.md
 */

import { useCallback, useMemo, useRef, useState } from "react"
import { OsUpdateAvailability } from "devices/common/models"
import { OsUpdateAdapter } from "devices/common/ui"
import { FirmwareRelease } from "developer-tools/feature"

// Offers the version picked in developer tools to the OS update flow of a device instead
// of the update from the release server.
export const useFirmwareAvailability = <Release extends { version: string }>(
  toRelease: (release: FirmwareRelease) => Release,
  // Packages not downloaded yet; a package of the same name may come from another channel,
  // so it is always downloaded again when the version is picked.
  getReleasesToDownload: (releases: Release[]) => Promise<Release[]>
) => {
  const pickedRef = useRef<Release>(undefined)
  // A package picked from disk is already in the download location.
  const isLocalRef = useRef(false)
  const [data, setData] = useState<OsUpdateAvailability<Release>>()

  const pick = useCallback(
    (release: FirmwareRelease) => {
      pickedRef.current = toRelease(release)
      isLocalRef.current = false
    },
    [toRelease]
  )

  // A package picked from disk, already copied to the download location.
  const pickRelease = useCallback((release: Release) => {
    pickedRef.current = release
    isLocalRef.current = true
  }, [])

  const availability: OsUpdateAdapter<Release>["availability"] = useMemo(
    () => ({
      data,
      isLoading: false,
      check: async () => {
        const release = pickedRef.current
        if (!release) {
          return { data: undefined }
        }
        const picked = {
          latestVersion: release.version,
          forced: false,
          releases: [release],
          releasesToDownload: isLocalRef.current ? [] : [release],
        }
        setData(picked)
        return { data: picked }
      },
      cancelCheck: async () => undefined,
      refetch: async () => {
        if (!data) {
          return
        }
        const releasesToDownload = await getReleasesToDownload(data.releases)
        setData({ ...data, releasesToDownload })
      },
      invalidate: async () => setData(undefined),
    }),
    [data, getReleasesToDownload]
  )

  return { availability, pick, pickRelease }
}
