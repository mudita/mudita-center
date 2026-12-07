/**
 * Copyright (c) Mudita sp. z o.o. All rights reserved.
 * For licensing, see https://github.com/mudita/mudita-center/blob/master/LICENSE.md
 */

import { spawnSync } from "node:child_process"
import { readFileSync } from "node:fs"
import { homedir } from "node:os"
import { join } from "node:path"

/** The SSO profile from the setup in apps/mcd/README.md. */
export const DEFAULT_PROFILE = "mudita-releases"

export const isCredentialsError = (error: unknown) =>
  error instanceof Error &&
  /CredentialsProviderError|ExpiredToken|TokenProviderError|SSO|AccessDenied|InvalidAccessKeyId/.test(
    `${error.name} ${error.message}`
  )

const readAwsConfig = (env: NodeJS.ProcessEnv) => {
  try {
    return readFileSync(
      env.AWS_CONFIG_FILE ?? join(homedir(), ".aws", "config"),
      "utf8"
    )
  } catch {
    return ""
  }
}

/**
 * AWS_PROFILE when set; otherwise the default SSO profile when it is configured on this
 * machine. In CI (credentials from the environment) there is no profile.
 */
export const resolveDefaultProfile = (
  env: NodeJS.ProcessEnv = process.env,
  awsConfig: string = readAwsConfig(env)
): string | undefined => {
  if (env.AWS_PROFILE) {
    return env.AWS_PROFILE
  }
  if (env.CI || env.GITHUB_ACTIONS === "true") {
    return undefined
  }
  return new RegExp(`^\\[profile ${DEFAULT_PROFILE}\\]`, "m").test(awsConfig)
    ? DEFAULT_PROFILE
    : undefined
}

/** Runs `aws sso login` in this terminal; true when it succeeded. */
export const loginWithSso = (profile: string) =>
  spawnSync("aws", ["sso", "login", "--profile", profile], {
    stdio: "inherit",
  }).status === 0
