/**
 * Copyright (c) Mudita sp. z o.o. All rights reserved.
 * For licensing, see https://github.com/mudita/mudita-center/blob/master/LICENSE.md
 */

import yargs from "yargs"
import { hideBin } from "yargs/helpers"
import { GlobalArgs, releaseCommand } from "./commands/release"
import { DEFAULT_BUCKET, DEFAULT_REGION } from "./lib/config"
import {
  DEFAULT_PROFILE,
  isCredentialsError,
  loginWithSso,
  resolveDefaultProfile,
} from "./lib/credentials"
import { ExitCode, McdError } from "./lib/errors"
import { askYesByDefault } from "./lib/prompt"

const run = async () => {
  await yargs(hideBin(process.argv))
    .scriptName("mcd")
    .locale("en")
    // --version is a command option (the package version), not the CLI version.
    .version(false)
    .usage("$0 <group> <command> [options]")
    .option("json", {
      type: "boolean",
      default: false,
      describe: "machine-readable output on stdout",
    })
    .option("profile", {
      type: "string",
      default: resolveDefaultProfile(),
      describe: `AWS CLI profile (default: AWS_PROFILE or ${DEFAULT_PROFILE} when configured)`,
    })
    .option("bucket", { type: "string", default: DEFAULT_BUCKET, hidden: true })
    .option("region", { type: "string", default: DEFAULT_REGION, hidden: true })
    .command(
      "release",
      "Publish and manage firmware packages on the release bucket",
      (command) => releaseCommand(command as never)
    )
    .demandCommand(1, "Choose a command group")
    .strict()
    .help()
    .fail((message, error, instance) => {
      if (error) {
        throw error
      }
      process.stderr.write(`${instance.help()}\n\n${message}\n`)
      process.exit(ExitCode.Usage)
    })
    .parseAsync()
}

/** The profile chosen with `--profile name` or `--profile=name`, else the default one. */
const profileOf = (argv = process.argv) => {
  const index = argv.indexOf("--profile")
  if (index >= 0) {
    return argv[index + 1]
  }
  const inline = argv.find((arg) => arg.startsWith("--profile="))
  return inline ? inline.slice("--profile=".length) : resolveDefaultProfile()
}

/** An expired or missing SSO session; a missing permission is not solved by logging in. */
const canLogIn = (error: unknown, profile?: string) =>
  Boolean(profile) &&
  isCredentialsError(error) &&
  !/AccessDenied/.test(
    `${(error as Error).name} ${(error as Error).message}`
  ) &&
  process.stdin.isTTY &&
  process.stderr.isTTY

const main = async () => {
  try {
    await run()
  } catch (error) {
    const profile = profileOf()
    if (
      canLogIn(error, profile) &&
      (await askYesByDefault(
        `AWS session of profile ${profile} is missing or expired. Log in now?`
      )) &&
      loginWithSso(profile as string)
    ) {
      await run()
      return
    }
    throw error
  }
}

main().catch((error: unknown) => {
  if (error instanceof McdError) {
    process.stderr.write(`✗ ${error.message}\n`)
    process.exit(error.exitCode)
  }
  if (isCredentialsError(error)) {
    const profile = profileOf()
    process.stderr.write(
      `✗ AWS credentials missing, expired or without access: ${(error as Error).message}\n` +
        (profile
          ? `  Log in with: aws sso login --profile ${profile}\n`
          : `  No AWS profile configured: run aws configure sso --profile ${DEFAULT_PROFILE} (see apps/mcd/README.md)\n`)
    )
    process.exit(ExitCode.NoPermission)
  }
  process.stderr.write(
    `✗ ${error instanceof Error ? error.stack : String(error)}\n`
  )
  process.exit(ExitCode.Failure)
})

export type { GlobalArgs }
