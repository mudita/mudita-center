/**
 * Copyright (c) Mudita sp. z o.o. All rights reserved.
 * For licensing, see https://github.com/mudita/mudita-center/blob/master/LICENSE.md
 */

import semver from "semver"
import { ChannelKind } from "./channels"
import { McdError } from "./errors"

const SUFFIX_PATTERN = /^[a-z0-9]+(-[a-z0-9]+)*$/

export const compareVersions = (a: string, b: string) => semver.compare(a, b)

export const sortVersionsDescending = (versions: string[]) =>
  [...versions].sort((a, b) => semver.rcompare(a, b))

const assertValidVersion = (version: string) => {
  if (!semver.valid(version) || version.includes("+")) {
    throw new McdError(
      `Invalid version "${version}": expected SemVer without build metadata, e.g. 1.2.3 or 1.2.3-rc.1`
    )
  }
}

const baseOf = (version: string) => {
  const parsed = semver.parse(version)
  return parsed ? `${parsed.major}.${parsed.minor}.${parsed.patch}` : version
}

interface ResolveVersionOptions {
  kind: ChannelKind
  /** Version read from the package, when the product has one (X.Y.Z, or with a pre-release part). */
  headerVersion?: string
  /** Version given on the command line. */
  requestedVersion?: string
  /** Optional name in dev versions: X.Y.Z-dev.<suffix>.<build>. */
  suffix?: string
  /** Build number in dev versions; the next free one when not given. */
  build?: number
  /** Versions already published in the channel. */
  existingVersions: string[]
}

/** The version under which a package is published, following the channel rules. */
export const resolveVersion = ({
  kind,
  headerVersion,
  requestedVersion,
  suffix,
  build,
  existingVersions,
}: ResolveVersionOptions): string => {
  if (kind === ChannelKind.Daily || kind === ChannelKind.Dev) {
    return resolveDevVersion({
      base: headerVersion ? baseOf(headerVersion) : requestedVersion,
      suffix,
      build,
      existingVersions,
    })
  }
  if (suffix !== undefined || build !== undefined) {
    throw new McdError(
      "--suffix and --build apply only to the daily and dev-* channels"
    )
  }

  const version = requestedVersion ?? headerVersion
  if (!version) {
    throw new McdError("Version unknown: pass --version")
  }
  assertValidVersion(version)
  // A pre-release package keeps its own version; a release package may be published as an RC.
  const headerMatches = semver.prerelease(headerVersion ?? "")
    ? version === headerVersion
    : baseOf(version) === baseOf(headerVersion ?? version)
  if (headerVersion && !headerMatches) {
    throw new McdError(
      `Version ${version} does not match the version in the package ${headerVersion}`
    )
  }

  const prerelease = semver.prerelease(version)
  if (kind === ChannelKind.Production && prerelease) {
    throw new McdError(
      `Production versions have no pre-release part, got ${version}`
    )
  }
  if (
    kind === ChannelKind.TestProduction &&
    prerelease &&
    !(prerelease.length === 2 && prerelease[0] === "rc")
  ) {
    throw new McdError(
      `Test-production versions are X.Y.Z or X.Y.Z-rc.N, got ${version}`
    )
  }
  return version
}

const resolveDevVersion = ({
  base,
  suffix,
  build,
  existingVersions,
}: {
  base?: string
  suffix?: string
  build?: number
  existingVersions: string[]
}): string => {
  if (!base) {
    throw new McdError("Version unknown: pass --version with X.Y.Z")
  }
  if (!semver.valid(base) || semver.prerelease(base) || base.includes("+")) {
    throw new McdError(
      `Dev versions are built from X.Y.Z, got ${base}: the dev part is added by mcd`
    )
  }
  if (suffix !== undefined && !SUFFIX_PATTERN.test(suffix)) {
    throw new McdError(
      `Invalid suffix "${suffix}": use lowercase letters, digits and single dashes`
    )
  }
  if (suffix !== undefined && /^\d+$/.test(suffix)) {
    throw new McdError(
      `Invalid suffix "${suffix}": it cannot be a number, it would read as a build number`
    )
  }
  if (build !== undefined && (!Number.isInteger(build) || build < 1)) {
    throw new McdError(`Invalid build number ${build}: use a positive integer`)
  }

  const prefix = suffix ? `${base}-dev.${suffix}.` : `${base}-dev.`
  const nextBuild =
    Math.max(
      0,
      ...existingVersions
        .filter((version) => version.startsWith(prefix))
        .map((version) => Number(version.slice(prefix.length)))
        .filter((value) => Number.isInteger(value))
    ) + 1
  return `${prefix}${build ?? nextBuild}`
}
