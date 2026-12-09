/**
 * Copyright (c) Mudita sp. z o.o. All rights reserved.
 * For licensing, see https://github.com/mudita/mudita-center/blob/master/LICENSE.md
 */

import { access, mkdir, readFile, writeFile } from "node:fs/promises"
import { basename, extname, join } from "node:path"
import type { Argv } from "yargs"
import { getChannelKind, ChannelKind } from "../lib/channels"
import { getActor, resolveServerUrl } from "../lib/config"
import { isCredentialsError } from "../lib/credentials"
import { McdError } from "../lib/errors"
import { PRIVATE_INDEXES } from "../lib/layout"
import { createOutput, field, formatSize, Output, table } from "../lib/output"
import { confirm, confirmByTyping } from "../lib/prompt"
import {
  DEV_CHANNEL_RETENTION_DAYS,
  LatestChange,
  PublishOptions,
  ReleaseRepository,
} from "../lib/release-repository"
import { PublicStorage } from "../lib/storage/public-storage"
import { S3Storage } from "../lib/storage/s3-storage"
import { ReleaseStorage } from "../lib/storage/storage"
import { downloadPackage } from "../lib/download"
import { verifyOnServer } from "../lib/verify"

export interface GlobalArgs {
  json: boolean
  profile?: string
  bucket: string
  region: string
}

const createStorage = (args: GlobalArgs, readOnly = false): ReleaseStorage =>
  readOnly && !args.profile
    ? new PublicStorage(args.bucket, args.region)
    : new S3Storage({
        bucket: args.bucket,
        region: args.region,
        profile: args.profile,
      })

/** Indexes are private, so every command but download needs credentials. */
const createRepository = (out: Output, args: GlobalArgs) =>
  new ReleaseRepository({
    storage: createStorage(args),
    actor: getActor(),
    onWarning: (message) => out.warn(message),
  })

const describeLatest = (latest?: LatestChange) =>
  latest ? `${latest.from ?? "(none)"} → ${latest.to ?? "(none)"}` : "unchanged"

const verifyVersion = async (
  out: Output,
  repository: ReleaseRepository,
  server: string,
  channel: string,
  product: string,
  version: string,
  viaLatest: boolean
) => {
  const index = await repository.getIndex(channel, product)
  const entry = index.versions.find(
    (candidate) => candidate.version === version
  )
  if (!entry) {
    throw new McdError(`${product} ${version} is not published in ${channel}`)
  }
  if (!entry.sha256) {
    throw new McdError(
      `${product} ${version} was published before mcd and has no sha256 to verify`
    )
  }
  await verifyOnServer({
    serverUrl: resolveServerUrl(server),
    channel,
    product,
    expectedVersion: version,
    expectedFile: entry.file,
    expectedSha256: entry.sha256,
    requestVersion: viaLatest ? undefined : version,
  })
  out.info(field("Verify", `${server} v2-get-release ✓  sha256 ✓`))
}

export const releaseCommand = (yargs: Argv<GlobalArgs>) =>
  yargs
    .command(
      "publish",
      "Publish a firmware package to a channel",
      (command) =>
        command
          .option("product", {
            type: "string",
            demandOption: true,
            describe: "e.g. MuditaDeviceN",
          })
          .option("channel", {
            type: "string",
            demandOption: true,
            describe:
              "production, test-production, daily, dev-<name>, qa-<name>",
          })
          .option("file", {
            type: "string",
            demandOption: true,
            describe: "package file",
          })
          .option("version", {
            type: "string",
            describe: "defaults to the version in the package",
          })
          .option("suffix", {
            type: "string",
            describe: "dev versions: X.Y.Z-dev.<suffix>.<build>",
          })
          .option("build", {
            type: "number",
            describe: "dev versions: build number (default: next free)",
          })
          .option("platform", {
            type: "string",
            describe: "manifest platform for products mcd does not know",
          })
          .option("mandatory", {
            type: "string",
            array: true,
            default: [] as string[],
            describe: "versions to install first",
          })
          .option("latest", {
            type: "boolean",
            default: true,
            describe: "move latest (--no-latest: only the version folder)",
          })
          .option("allow-latest-downgrade", { type: "boolean", default: false })
          .option("force", {
            type: "boolean",
            default: false,
            describe:
              "replace an existing version (not in production or test-production)",
          })
          .option("image", {
            type: "string",
            describe:
              "flashing image (*-image.tar.xz) published with the version (Harmony, Pure)",
          })
          .option("published-at", {
            type: "string",
            describe:
              "ISO time of the first publication, for a version imported from an older layout",
          })
          .option("commit", { type: "string", default: process.env.GITHUB_SHA })
          .option("run-url", { type: "string" })
          .option("verify", {
            type: "string",
            describe:
              "check the result on a release server: stage, prod or URL",
          })
          .option("dry-run", { type: "boolean", default: false })
          .option("yes", { type: "boolean", default: false }),
      async (args) => {
        const out = createOutput(args.json)
        const channel = args.channel
        const kind = getChannelKind(channel)
        const repository = createRepository(out, args)
        const options: PublishOptions = {
          channel,
          product: args.product,
          data: await readFile(args.file),
          fileExtension: extname(args.file),
          version: args.version,
          suffix: args.suffix,
          build: args.build,
          platform: args.platform,
          mandatoryVersions: args.mandatory,
          noLatest: !args.latest,
          allowLatestDowngrade: args["allow-latest-downgrade"],
          force: args.force,
          source: {
            commit: args.commit,
            branch: process.env.GITHUB_REF_NAME,
            run_url: args["run-url"],
          },
          flashImage: args.image
            ? { name: basename(args.image), data: await readFile(args.image) }
            : undefined,
          publishedAt: args["published-at"],
        }

        const plan = await repository.planPublish(options)
        out.info(field("Package", `${args.file} (${formatSize(plan.size)})`))
        if (plan.image) {
          out.info(
            field(
              "Header",
              [
                plan.image.version,
                plan.image.buildNumber !== undefined &&
                  `build ${plan.image.buildNumber}`,
                plan.image.minBootloaderVersion &&
                  `min bootloader ${plan.image.minBootloaderVersion}`,
                plan.image.bootloaderVersion &&
                  `bootloader ${plan.image.bootloaderVersion}`,
                plan.image.commit && `commit ${plan.image.commit}`,
                plan.image.encrypted && "encrypted",
              ]
                .filter(Boolean)
                .join(", ")
            )
          )
        }
        out.info(field("Version", plan.version))
        out.info(
          field(
            "Target",
            `v3/${channel}/${args.product}/${plan.version}/${plan.file}`
          )
        )
        out.info(field("sha256", plan.sha256))
        if (plan.flashImage) {
          out.info(
            field(
              "Image",
              `${plan.flashImage.file} (${formatSize(plan.flashImage.size)})`
            )
          )
        }
        out.info(
          field(
            "latest",
            kind === ChannelKind.Production
              ? "unchanged (production is released with `mcd release release`)"
              : describeLatest(plan.latest)
          )
        )
        if (plan.replaces) {
          out.info(field("Replaces", `the existing ${plan.version}`))
        }
        if (args["dry-run"]) {
          out.result("Dry run: nothing was published", {
            dryRun: true,
            ...plan,
          })
          return
        }
        if (kind === ChannelKind.Production) {
          await confirmByTyping(
            "Publishing to PRODUCTION. Users will not see it until it is released.",
            args.product,
            args.yes
          )
        }

        const result = await repository.publish(options)
        if (result.removedVersions.length) {
          out.info(field("Trimmed", result.removedVersions.join(", ")))
        }
        if (args.verify) {
          await verifyVersion(
            out,
            repository,
            args.verify,
            channel,
            args.product,
            result.version,
            Boolean(result.latest)
          )
        }
        out.result(
          `Published ${args.product} ${result.version} to ${channel}`,
          result
        )
      }
    )
    .command(
      "list",
      "List channels, or the versions of a product in a channel",
      (command) =>
        command
          .option("product", { type: "string" })
          .option("channel", { type: "string" }),
      async (args) => {
        const out = createOutput(args.json)
        const repository = createRepository(out, args)
        if (args.channel && args.product) {
          const index = await repository.getIndex(args.channel, args.product)
          const rows = index.versions.map((entry) => [
            entry.version === index.latest
              ? `${entry.version} (latest)`
              : entry.version,
            formatSize(entry.size),
            entry.published_at.slice(0, 10),
            entry.mandatory_versions.join(",") || "-",
          ])
          out.result(
            rows.length
              ? table([["VERSION", "SIZE", "PUBLISHED", "MANDATORY"], ...rows])
              : `No versions of ${args.product} in ${args.channel}`,
            index
          )
          return
        }
        const channels = await repository.getChannels()
        const rows = Object.entries(channels.channels)
          .filter(([channel]) => !args.channel || channel === args.channel)
          .flatMap(([channel, products]) =>
            Object.entries(products)
              .filter(([product]) => !args.product || product === args.product)
              .map(([product, summary]) => [
                channel,
                product,
                summary.latest ?? "-",
                String(summary.versions),
                summary.updated_at.slice(0, 10),
              ])
          )
        out.result(
          rows.length
            ? table([
                ["CHANNEL", "PRODUCT", "LATEST", "VERSIONS", "UPDATED"],
                ...rows,
              ])
            : "Nothing published yet",
          channels
        )
      }
    )
    .command(
      "release",
      "Release a production version to users (moves production latest)",
      (command) =>
        command
          .option("product", { type: "string", demandOption: true })
          .option("version", { type: "string", demandOption: true })
          .option("verify", { type: "string", describe: "stage, prod or URL" })
          .option("yes", { type: "boolean", default: false }),
      async (args) => {
        const out = createOutput(args.json)
        const repository = createRepository(out, args)
        const change = await repository.planRelease(args.product, args.version)
        out.info(
          field(
            "latest",
            `production/${args.product}: ${describeLatest(change)}`
          )
        )
        await confirmByTyping(
          `This makes ${args.version} available to all users of ${args.product}.`,
          args.product,
          args.yes
        )
        const result = await repository.release(args.product, args.version)
        if (args.verify) {
          await verifyVersion(
            out,
            repository,
            args.verify,
            "production",
            args.product,
            args.version,
            true
          )
        }
        out.result(`Released ${args.product} ${args.version}`, result)
      }
    )
    .command(
      "rollback",
      "Move production latest back to an earlier version",
      (command) =>
        command
          .option("product", { type: "string", demandOption: true })
          .option("to", {
            type: "string",
            describe: "default: the highest version below the released one",
          })
          .option("verify", { type: "string", describe: "stage, prod or URL" })
          .option("yes", { type: "boolean", default: false }),
      async (args) => {
        const out = createOutput(args.json)
        const repository = createRepository(out, args)
        const change = await repository.planRollback(args.product, args.to)
        out.info(
          field(
            "latest",
            `production/${args.product}: ${describeLatest(change)}`
          )
        )
        await confirmByTyping(
          `Users of ${args.product} will be offered ${change.to} instead of ${change.from}.`,
          args.product,
          args.yes
        )
        const result = await repository.rollback(
          args.product,
          change.to as string
        )
        if (args.verify) {
          await verifyVersion(
            out,
            repository,
            args.verify,
            "production",
            args.product,
            result.to as string,
            true
          )
        }
        out.result(`Rolled ${args.product} back to ${result.to}`, result)
      }
    )
    .command(
      "delete",
      "Delete a version from a channel (never from production)",
      (command) =>
        command
          .option("product", { type: "string", demandOption: true })
          .option("channel", { type: "string", demandOption: true })
          .option("version", { type: "string", demandOption: true })
          .option("force-mandatory", { type: "boolean", default: false })
          .option("yes", { type: "boolean", default: false }),
      async (args) => {
        const out = createOutput(args.json)
        const repository = createRepository(out, args)
        const plan = await repository.planDeleteVersion(
          args.channel,
          args.product,
          args.version,
          args["force-mandatory"]
        )
        plan.keys.forEach((key) => out.info(`  - ${key}`))
        if (plan.latest) {
          out.info(field("latest", describeLatest(plan.latest)))
        }
        await confirm(
          `Delete ${args.product} ${args.version} from ${args.channel}?`,
          args.yes
        )
        const result = await repository.deleteVersion(
          args.channel,
          args.product,
          args.version,
          args["force-mandatory"]
        )
        out.result(
          `Deleted ${args.product} ${args.version} from ${args.channel}`,
          result
        )
      }
    )
    .command(
      "delete-channel",
      "Delete a dev-* or qa-* channel",
      (command) =>
        command
          .option("channel", { type: "string", demandOption: true })
          .option("product", { type: "string", describe: "only this product" })
          .option("yes", { type: "boolean", default: false }),
      async (args) => {
        const out = createOutput(args.json)
        const channel = args.channel
        const repository = createRepository(out, args)
        const plan = await repository.planDeleteChannel(channel, args.product)
        if (!plan.keys.length) {
          out.result(`Nothing to delete in ${channel}`, plan)
          return
        }
        out.info(field("Products", plan.products.join(", ")))
        out.info(field("Objects", String(plan.keys.length)))
        await confirm(`Delete channel ${channel}?`, args.yes)
        const result = await repository.deleteChannel(channel, args.product)
        out.result(`Deleted ${channel} (${result.keys.length} objects)`, result)
      }
    )
    .command(
      "attach-images",
      "List flashing images already in version folders (Harmony, Pure) in the index",
      (command) =>
        command
          .option("product", { type: "string", demandOption: true })
          .option("channel", { type: "string", demandOption: true })
          .option("dry-run", { type: "boolean", default: false })
          .option("yes", { type: "boolean", default: false }),
      async (args) => {
        const out = createOutput(args.json)
        const repository = createRepository(out, args)
        const images = await repository.planAttachImages(
          args.channel,
          args.product
        )
        if (!images.length) {
          out.result(
            `No images to add for ${args.product} in ${args.channel}`,
            []
          )
          return
        }
        images.forEach((image) =>
          out.info(`  - ${image.version}: ${image.file} (${image.size} B)`)
        )
        if (args["dry-run"]) {
          out.result(
            `Dry run: ${images.length} image(s) would be added`,
            images
          )
          return
        }
        await confirm(
          `Add ${images.length} image(s) to ${args.channel}/${args.product}?`,
          args.yes
        )
        const result = await repository.attachImages(args.channel, args.product)
        out.result(
          `Added ${result.length} image(s) to ${args.channel}/${args.product}`,
          result
        )
      }
    )
    .command(
      "link-latest",
      "List versions published before mcd whose package and image are left in latest/ in the index, without copying them",
      (command) =>
        command
          .option("product", { type: "string", demandOption: true })
          .option("channel", { type: "string", demandOption: true })
          .option("dry-run", { type: "boolean", default: false })
          .option("yes", { type: "boolean", default: false }),
      async (args) => {
        const out = createOutput(args.json)
        const repository = createRepository(out, args)
        const entries = await repository.planLinkLatest(
          args.channel,
          args.product
        )
        if (!entries.length) {
          out.result(
            `No versions to link for ${args.product} in ${args.channel}`,
            []
          )
          return
        }
        entries.forEach((entry) =>
          out.info(
            `  - ${entry.version}: latest/${entry.file} + ${entry.image?.file} (${entry.published_at.slice(0, 10)})`
          )
        )
        if (args["dry-run"]) {
          out.result(
            `Dry run: ${entries.length} version(s) would be linked`,
            entries
          )
          return
        }
        await confirm(
          `Link ${entries.length} version(s) in ${args.channel}/${args.product}?`,
          args.yes
        )
        const result = await repository.linkLatest(args.channel, args.product)
        out.result(
          `Linked ${result.length} version(s) in ${args.channel}/${args.product}`,
          result
        )
      }
    )
    .command(
      "prune",
      "Delete dev-* channels not published to for a long time",
      (command) =>
        command
          .option("older-than", {
            type: "number",
            default: DEV_CHANNEL_RETENTION_DAYS,
            describe: "days since the last publication",
          })
          .option("yes", { type: "boolean", default: false }),
      async (args) => {
        const out = createOutput(args.json)
        const repository = createRepository(out, args)
        const plans = await repository.planPrune(args["older-than"])
        if (!plans.length) {
          out.result("Nothing to prune", [])
          return
        }
        plans.forEach((plan) =>
          out.info(
            `  - ${plan.channel}/${plan.product} (last published ${plan.lastPublishedAt.slice(0, 10)})`
          )
        )
        await confirm(`Delete ${plans.length} channel product(s)?`, args.yes)
        const result = await repository.prune(args["older-than"])
        out.result(`Pruned ${result.length} channel product(s)`, result)
      }
    )
    .command(
      "rewrite-indexes",
      "Write channels.json and the channel indexes again with the access set by PRIVATE_INDEXES",
      (command) => command.option("yes", { type: "boolean", default: false }),
      async (args) => {
        const out = createOutput(args.json)
        const repository = createRepository(out, args)
        const keys = await repository.planRewriteIndexes()
        keys.forEach((key) => out.info(`  - ${key}`))
        await confirm(
          `Write ${keys.length} file(s) as ${PRIVATE_INDEXES ? "private" : "public"}?`,
          args.yes
        )
        const result = await repository.rewriteIndexes()
        out.result(`Rewrote ${result.length} file(s)`, result)
      }
    )
    .command(
      "verify",
      "Check that the release server returns a published version",
      (command) =>
        command
          .option("product", { type: "string", demandOption: true })
          .option("channel", { type: "string", demandOption: true })
          .option("version", { type: "string", describe: "default: latest" })
          .option("server", {
            type: "string",
            default: "stage",
            describe: "stage, prod or URL",
          }),
      async (args) => {
        const out = createOutput(args.json)
        const repository = createRepository(out, args)
        const index = await repository.getIndex(args.channel, args.product)
        const version = args.version ?? index.latest
        if (!version) {
          throw new McdError(
            `${args.product} has no latest version in ${args.channel}`
          )
        }
        await verifyVersion(
          out,
          repository,
          args.server,
          args.channel,
          args.product,
          version,
          !args.version
        )
        out.result(
          `${args.server}: ${args.product} ${version} in ${args.channel} ✓`,
          {
            server: args.server,
            channel: args.channel,
            product: args.product,
            version,
          }
        )
      }
    )
    .command(
      "download",
      "Download a published package and check its sha256",
      (command) =>
        command
          .option("product", { type: "string", demandOption: true })
          .option("channel", { type: "string", demandOption: true })
          .option("version", { type: "string", describe: "default: latest" })
          .option("out", {
            type: "string",
            default: ".",
            describe: "target folder",
          })
          .option("force", {
            type: "boolean",
            default: false,
            describe: "overwrite an existing file",
          }),
      async (args) => {
        const out = createOutput(args.json)
        const download = (storage: ReleaseStorage) =>
          downloadPackage({
            storage,
            channel: args.channel,
            product: args.product,
            version: args.version,
          })
        // Packages are public: without a valid session the private index is skipped.
        const result = await download(createStorage(args, true)).catch(
          (error: unknown) => {
            if (!args.profile || !isCredentialsError(error)) {
              throw error
            }
            out.warn("Not logged in to AWS: reading only public files")
            return download(
              createStorage({ ...args, profile: undefined }, true)
            )
          }
        )
        // The file name comes from a remote manifest: it never leaves the target folder.
        const path = join(args.out, basename(result.file))
        const exists = await access(path).then(
          () => true,
          () => false
        )
        if (exists && !args.force) {
          throw new McdError(
            `${path} already exists: pass --force to overwrite`
          )
        }
        await mkdir(args.out, { recursive: true })
        await writeFile(path, result.data)
        out.info(field("Version", result.version))
        out.info(field("File", `${path} (${formatSize(result.data.length)})`))
        out.info(
          field("sha256", `${result.sha256}${result.checked ? " ✓" : ""}`)
        )
        if (!result.checked) {
          out.warn("The manifest has no sha256, so the package was not checked")
        }
        out.result(
          `Downloaded ${args.product} ${result.version} from ${args.channel}`,
          {
            channel: args.channel,
            product: args.product,
            version: result.version,
            path,
            size: result.data.length,
            sha256: result.sha256,
            checked: result.checked,
          }
        )
      }
    )
    .demandCommand(1, "Choose a release command")
