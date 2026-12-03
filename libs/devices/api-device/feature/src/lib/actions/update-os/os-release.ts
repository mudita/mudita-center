/**
 * Copyright (c) Mudita sp. z o.o. All rights reserved.
 * For licensing, see https://github.com/mudita/mudita-center/blob/master/LICENSE.md
 */

import {
  AppFileSystemGuardOptions,
  OsEnvironment,
  Product,
} from "app-utils/models"
import { AppFileSystem, AppHttp } from "app-utils/renderer"
import { selectOsUpdateVersions } from "./os-update-plan"

export interface OsRelease {
  version: string
  date: string
  file: {
    url: string
    name: string
    size: number
  }
  mandatoryVersions: string[]
}

interface GetOsReleaseOptions {
  environment?: OsEnvironment
  version?: string
  signal?: AbortSignal
}

export const getOsRelease = async (
  product: Product,
  {
    environment = OsEnvironment.Production,
    version = "latest",
    signal,
  }: GetOsReleaseOptions = {}
): Promise<OsRelease | undefined> => {
  const promise = AppHttp.request<
    Omit<OsRelease, "file"> & {
      file: { url: string; name: string; size: string | number }
    }
  >({
    method: "GET",
    url: `${import.meta.env.VITE_MUDITA_CENTER_SERVER_URL}/v2-get-release/`,
    params: {
      product,
      version,
      environment,
    },
  })
  signal?.addEventListener("abort", () => promise.abort())

  const response = await promise
  if (!response.ok || !response.data) {
    return undefined
  }
  return {
    ...response.data,
    mandatoryVersions: response.data.mandatoryVersions ?? [],
    file: { ...response.data.file, size: Number(response.data.file.size) },
  }
}

export interface OsUpdatePlan {
  latest?: OsRelease
  releases: OsRelease[]
}

export const getOsUpdatePlan = async (
  product: Product,
  currentVersion: string,
  { environment, signal }: Omit<GetOsReleaseOptions, "version"> = {}
): Promise<OsUpdatePlan | undefined> => {
  const latest = await getOsRelease(product, { environment, signal })
  if (!latest) {
    return undefined
  }
  const versions = selectOsUpdateVersions(
    currentVersion,
    latest.version,
    latest.mandatoryVersions
  )
  const releases: OsRelease[] = []
  for (const version of versions) {
    if (version === latest.version) {
      releases.push(latest)
      continue
    }
    const release = await getOsRelease(product, {
      environment,
      version,
      signal,
    })
    if (!release) {
      return undefined
    }
    releases.push(release)
  }
  return { latest, releases }
}

export const getOsUpdateDownloadLocation = (
  product: Product,
  fileName: string
): AppFileSystemGuardOptions => ({
  scopeRelativePath: ["os-updates", product, fileName],
  scope: "userData",
})

export const downloadOsRelease = async (
  product: Product,
  release: OsRelease,
  onProgress: (loaded: number) => void,
  signal?: AbortSignal
) => {
  const location = getOsUpdateDownloadLocation(product, release.file.name)
  const promise = AppHttp.request({
    method: "GET",
    url: release.file.url,
    responseType: "arraybuffer",
    savePath: location.scopeRelativePath,
    onDownloadProgress: (progress) => onProgress(progress.loaded),
  })
  signal?.addEventListener("abort", () => promise.abort())

  const response = await promise
  return response.ok ? location : undefined
}

// Releases whose package is not in the local cache yet (or has a different size).
export const getOsReleasesToDownload = async (
  product: Product,
  releases: OsRelease[]
): Promise<OsRelease[]> => {
  const toDownload: OsRelease[] = []
  for (const release of releases) {
    const location = getOsUpdateDownloadLocation(product, release.file.name)
    const exists = await AppFileSystem.pathExists(location)
    if (!exists.ok || !exists.data) {
      toDownload.push(release)
      continue
    }
    const stats = await AppFileSystem.fileStats(location)
    if (!stats.ok || stats.data.size !== release.file.size) {
      toDownload.push(release)
    }
  }
  return toDownload
}
