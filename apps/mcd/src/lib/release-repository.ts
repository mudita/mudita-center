/**
 * Copyright (c) Mudita sp. z o.o. All rights reserved.
 * For licensing, see https://github.com/mudita/mudita-center/blob/master/LICENSE.md
 */

import { createHash } from "node:crypto"
import semver from "semver"
import {
  assertProductName,
  ChannelKind,
  getChannelKind,
  isImmutableChannel,
} from "./channels"
import { McdError } from "./errors"
import {
  CHANNELS_INDEX_KEY,
  CHANNELS_LOCK_KEY,
  indexKey,
  latestPrefix,
  lockKey,
  packageFileName,
  productPrefix,
  ROOT,
  versionPrefix,
  LATEST,
  PRIVATE_INDEXES,
} from "./layout"
import { withLock } from "./lock"
import {
  buildManifest,
  BuildInfo,
  ChannelIndex,
  ChannelsIndex,
  emptyChannelIndex,
  emptyChannelsIndex,
  IndexEntry,
  IndexImage,
} from "./manifest"
import { getProductDefinition } from "./products/products"
import { ImageInfo } from "./products/product"
import {
  DeleteDeniedError,
  getJson,
  ListedObject,
  putJson,
  ReleaseStorage,
} from "./storage/storage"
import { resolveVersion, sortVersionsDescending } from "./versions"

/** Daily keeps `latest` and this many newest versions. */
export const DAILY_KEPT_VERSIONS = 30
/**
 * Dev channels not published to for this long are removed by prune. The bucket also deletes
 * every file under v3/dev- this long after its upload (lifecycle rule), so a publication to a
 * dev channel drops older versions from its index.
 */
export const DEV_CHANNEL_RETENTION_DAYS = 180

export interface RepositoryContext {
  storage: ReleaseStorage
  /** Who publishes, stored in manifests: "cli" or "github-actions". */
  actor: string
  now?: () => Date
  /** Problems that do not fail the operation, e.g. outdated files left behind. */
  onWarning?: (message: string) => void
}

export interface PublishOptions {
  channel: string
  product: string
  data: Buffer
  fileExtension: string
  version?: string
  suffix?: string
  build?: number
  platform?: string
  mandatoryVersions?: string[]
  noLatest?: boolean
  allowLatestDowngrade?: boolean
  force?: boolean
  source?: Pick<BuildInfo, "commit" | "branch" | "run_url">
  /** The flashing image (mass storage) of the version: *-image.tar.xz of Harmony or Pure. */
  flashImage?: { name: string; data: Buffer }
  /** When the version was first published; for versions imported from an older layout. */
  publishedAt?: string
}

export interface LatestChange {
  from: string | null
  to: string | null
}

export interface PublishResult {
  channel: string
  product: string
  version: string
  file: string
  size: number
  sha256: string
  image?: ImageInfo
  flashImage?: IndexImage
  latest?: LatestChange
  removedVersions: string[]
}

export interface PublishPlan {
  channel: string
  product: string
  version: string
  file: string
  size: number
  sha256: string
  image?: ImageInfo
  flashImage?: IndexImage
  replaces: boolean
  latest?: LatestChange
}

export interface DeletePlan {
  channel: string
  product: string
  version: string
  keys: string[]
  latest?: LatestChange
}

export interface ChannelDeletePlan {
  channel: string
  products: string[]
  keys: string[]
}

export interface PrunePlan {
  channel: string
  product: string
  lastPublishedAt: string
  keys: string[]
}

// Flashing images published next to the update packages of Harmony and Pure.
const IMAGE_FILE = /-image\.tar\.xz$/

// Update packages of Harmony and Pure as published before mcd: <Product>-<version>-<PLATFORM>-Update.tar.
const LEGACY_PACKAGE = /^([A-Za-z0-9]+)-(.+)-([A-Z0-9]+)-Update\.tar$/

export interface AttachedImage {
  version: string
  file: string
  size: number
}

export class ReleaseRepository {
  private readonly storage: ReleaseStorage
  private readonly actor: string
  private readonly now: () => Date
  private readonly onWarning: (message: string) => void

  constructor({ storage, actor, now, onWarning }: RepositoryContext) {
    this.storage = storage
    this.actor = actor
    this.now = now ?? (() => new Date())
    this.onWarning = onWarning ?? (() => undefined)
  }

  // ---- reading -------------------------------------------------------------------

  async getChannels(): Promise<ChannelsIndex> {
    return (
      (await getJson<ChannelsIndex>(this.storage, CHANNELS_INDEX_KEY)) ??
      emptyChannelsIndex()
    )
  }

  /** The stored index; empty for a new product. A product with releases but no index was not migrated to mcd. */
  async getIndex(channel: string, product: string): Promise<ChannelIndex> {
    const stored = await getJson<ChannelIndex>(
      this.storage,
      indexKey(channel, product)
    )
    if (stored) {
      return stored
    }
    if (
      await this.storage.get(`${latestPrefix(channel, product)}manifest.json`)
    ) {
      throw new McdError(
        `${channel}/${product} has releases but no index.json: it was not published with mcd`
      )
    }
    return emptyChannelIndex(channel, product)
  }

  async getStoredIndex(channel: string, product: string) {
    return getJson<ChannelIndex>(this.storage, indexKey(channel, product))
  }

  // ---- flashing images ------------------------------------------------------------

  /** Flashing images (*-image.tar.xz) in the folders of published versions that the index does not list yet. */
  async planAttachImages(
    channel: string,
    product: string
  ): Promise<AttachedImage[]> {
    getChannelKind(channel)
    assertProductName(product)
    const index = await this.getIndex(channel, product)
    const images: AttachedImage[] = []
    for (const entry of index.versions) {
      if (entry.image) {
        continue
      }
      if (entry.folder) {
        continue
      }
      const prefix = versionPrefix(channel, product, entry.version)
      const image = (await this.storage.list(prefix)).find((object) =>
        IMAGE_FILE.test(object.key)
      )
      if (image) {
        images.push({
          version: entry.version,
          file: image.key.slice(prefix.length),
          size: image.size,
        })
      }
    }
    return images
  }

  /** Lists the flashing images found by planAttachImages in the index; packages and latest are unchanged. */
  async attachImages(
    channel: string,
    product: string
  ): Promise<AttachedImage[]> {
    const result = await this.locked(
      channel,
      product,
      "attach-images",
      async () => {
        const images = await this.planAttachImages(channel, product)
        if (!images.length) {
          return { images }
        }
        const index = await this.getIndex(channel, product)
        for (const { version, file, size } of images) {
          this.requireVersion(index, version).image = { file, size }
        }
        await this.saveIndex(index)
        return { images, index }
      }
    )
    if (result.index) {
      await this.updateChannels(channel, product)
    }
    return result.images
  }

  // ---- versions left in latest/ ---------------------------------------------------

  /**
   * Versions published before mcd whose update package and flashing image are left only in
   * latest/, and which the index does not list. They are linked, not copied: the index points
   * to the files where they are.
   */
  async planLinkLatest(
    channel: string,
    product: string
  ): Promise<IndexEntry[]> {
    getChannelKind(channel)
    assertProductName(product)
    const index = await this.getIndex(channel, product)
    const listed = new Set(index.versions.map((entry) => entry.version))
    const prefix = latestPrefix(channel, product)
    const objects = await this.storage.list(prefix)
    const byName = new Map(
      objects.map((object) => [object.key.slice(prefix.length), object])
    )
    const entries: IndexEntry[] = []
    for (const [name, object] of byName) {
      const match = LEGACY_PACKAGE.exec(name)
      if (!match || match[1] !== product) {
        continue
      }
      const [, , version, platform] = match
      const imageName = `${product}-${version}-${platform}-image.tar.xz`
      const image = byName.get(imageName)
      if (!semver.valid(version) || listed.has(version) || !image) {
        continue
      }
      entries.push({
        version,
        folder: LATEST,
        file: name,
        size: object.size,
        mandatory_versions: [],
        published_at: (object.lastModified ?? this.now()).toISOString(),
        image: { file: imageName, size: image.size },
      })
    }
    return sortEntries(entries)
  }

  async linkLatest(channel: string, product: string): Promise<IndexEntry[]> {
    const result = await this.locked(
      channel,
      product,
      "link-latest",
      async () => {
        const entries = await this.planLinkLatest(channel, product)
        if (!entries.length) {
          return { entries }
        }
        const index = await this.getIndex(channel, product)
        index.versions.push(...entries)
        await this.saveIndex(index)
        return { entries, index }
      }
    )
    if (result.index) {
      await this.updateChannels(channel, product)
    }
    return result.entries
  }

  // ---- publishing ----------------------------------------------------------------

  async planPublish(options: PublishOptions): Promise<PublishPlan> {
    const { channel, product } = options
    const kind = getChannelKind(channel)
    assertProductName(product)
    const index = await this.getIndex(channel, product)
    return this.preparePublish(options, kind, index)
  }

  async publish(options: PublishOptions): Promise<PublishResult> {
    const { channel, product } = options
    const kind = getChannelKind(channel)
    assertProductName(product)

    const result = await this.locked(channel, product, "publish", async () => {
      const index = await this.getIndex(channel, product)
      const plan = this.preparePublish(options, kind, index)
      const entry = await this.uploadVersion(options, plan)

      index.versions = index.versions.filter((v) => v.version !== plan.version)
      index.versions.push(entry)
      if (plan.latest) {
        await this.writeLatest(channel, product, entry, index)
        index.latest = plan.latest.to
      }
      const removedVersions =
        kind === ChannelKind.Daily
          ? await this.trimDaily(index)
          : kind === ChannelKind.Dev
            ? await this.trimDev(index, plan.version)
            : []
      await this.saveIndex(index)
      return { plan, removedVersions, index }
    })

    await this.updateChannels(channel, product)
    const { plan } = result
    return {
      channel,
      product,
      version: plan.version,
      file: plan.file,
      size: plan.size,
      sha256: plan.sha256,
      image: plan.image,
      flashImage: plan.flashImage,
      latest: plan.latest,
      removedVersions: result.removedVersions,
    }
  }

  private preparePublish(
    options: PublishOptions,
    kind: ChannelKind,
    index: ChannelIndex
  ): PublishPlan {
    const definition = getProductDefinition(options.product)
    const image = definition?.inspectImage?.(options.data)
    const existingVersions = index.versions.map((entry) => entry.version)
    const version = resolveVersion({
      kind,
      headerVersion: image?.version,
      requestedVersion: options.version,
      suffix: options.suffix,
      build: options.build,
      existingVersions,
    })

    const replaces = existingVersions.includes(version)
    if (replaces && isImmutableChannel(kind)) {
      throw new McdError(
        `${options.product} ${version} is already published in ${options.channel}; versions in this channel are never replaced`
      )
    }
    if (replaces && !options.force) {
      throw new McdError(
        `${options.product} ${version} is already published in ${options.channel}; pass --force to replace it`
      )
    }

    for (const mandatory of options.mandatoryVersions ?? []) {
      if (!existingVersions.includes(mandatory)) {
        throw new McdError(
          `Mandatory version ${mandatory} is not published in ${options.channel}`
        )
      }
      if (!semver.lt(mandatory, version)) {
        throw new McdError(
          `Mandatory version ${mandatory} must be lower than ${version}`
        )
      }
    }

    let latest: LatestChange | undefined
    if (kind !== ChannelKind.Production && !options.noLatest) {
      if (
        index.latest &&
        semver.lt(version, index.latest) &&
        !options.allowLatestDowngrade
      ) {
        throw new McdError(
          `latest is ${index.latest}; publishing ${version} would move it back. Pass --no-latest or --allow-latest-downgrade`
        )
      }
      latest = { from: index.latest, to: version }
    }

    if (options.flashImage && !IMAGE_FILE.test(options.flashImage.name)) {
      throw new McdError(
        `The flashing image must be a *-image.tar.xz file, not ${options.flashImage.name}`
      )
    }
    if (options.publishedAt && Number.isNaN(Date.parse(options.publishedAt))) {
      throw new McdError(`Invalid publication time ${options.publishedAt}`)
    }

    if (!definition && !options.platform) {
      throw new McdError(
        `Unknown product ${options.product}: pass --platform (and --version)`
      )
    }

    return {
      channel: options.channel,
      product: options.product,
      version,
      file: packageFileName(options.product, version, options.fileExtension),
      size: options.data.length,
      sha256: createHash("sha256").update(options.data).digest("hex"),
      image,
      flashImage: options.flashImage && {
        file: options.flashImage.name,
        size: options.flashImage.data.length,
        sha256: createHash("sha256")
          .update(options.flashImage.data)
          .digest("hex"),
      },
      replaces,
      latest,
    }
  }

  private async uploadVersion(
    options: PublishOptions,
    plan: PublishPlan
  ): Promise<IndexEntry> {
    const { channel, product } = options
    const prefix = versionPrefix(channel, product, plan.version)
    const publishedAt = options.publishedAt
      ? new Date(options.publishedAt).toISOString()
      : this.now().toISOString()
    const build: BuildInfo = {
      header_version: plan.image?.version,
      build_number: plan.image?.buildNumber,
      min_bootloader_version: plan.image?.minBootloaderVersion,
      encrypted: plan.image?.encrypted,
      ...options.source,
      commit: options.source?.commit ?? plan.image?.commit,
      published_at: publishedAt,
      published_by: this.actor,
    }
    const mandatoryVersions = options.mandatoryVersions ?? []
    const manifest = buildManifest({
      version: plan.version,
      platform:
        options.platform ?? getProductDefinition(product)?.platform ?? "",
      target: product,
      options: "",
      mandatory_versions: mandatoryVersions,
      // The release server reads the package name from files.tar.
      files: { image: "", tar: plan.file },
      checksums: { sha256: plan.sha256 },
      build: dropUndefined(build),
    })

    if (plan.replaces) {
      const keep = [
        `${prefix}${plan.file}`,
        `${prefix}manifest.json`,
        ...(plan.flashImage ? [`${prefix}${plan.flashImage.file}`] : []),
      ]
      const stale = await this.storage.list(prefix)
      await this.removeOutdated(
        stale.map((object) => object.key).filter((key) => !keep.includes(key))
      )
    }
    await this.storage.put(`${prefix}${plan.file}`, options.data)
    if (options.flashImage && plan.flashImage) {
      await this.storage.put(
        `${prefix}${plan.flashImage.file}`,
        options.flashImage.data
      )
    }
    await putJson(this.storage, `${prefix}manifest.json`, manifest, {
      noCache: true,
    })

    return {
      version: plan.version,
      file: plan.file,
      size: plan.size,
      sha256: plan.sha256,
      mandatory_versions: mandatoryVersions,
      published_at: publishedAt,
      build: manifest.releases[0].build,
      ...(plan.flashImage && { image: plan.flashImage }),
    }
  }

  private async trimDaily(index: ChannelIndex): Promise<string[]> {
    const kept = new Set(
      sortVersionsDescending(
        index.versions.map((entry) => entry.version)
      ).slice(0, DAILY_KEPT_VERSIONS)
    )
    if (index.latest) {
      kept.add(index.latest)
    }
    // A kept version may need an older one installed first, which may need another one.
    for (let size = 0; size !== kept.size;) {
      size = kept.size
      index.versions
        .filter((entry) => kept.has(entry.version))
        .forEach((entry) =>
          entry.mandatory_versions.forEach((v) => kept.add(v))
        )
    }

    return this.removeVersionsExcept(index, kept)
  }

  /**
   * Drops versions whose files the bucket deletes after the retention period. The version just
   * published stays, even with an earlier --published-at: its files were uploaded now.
   */
  private async trimDev(
    index: ChannelIndex,
    published: string
  ): Promise<string[]> {
    const cutoff =
      this.now().getTime() - DEV_CHANNEL_RETENTION_DAYS * 24 * 3600_000
    const kept = new Set(
      index.versions
        .filter((entry) => Date.parse(entry.published_at) >= cutoff)
        .map((entry) => entry.version)
    )
    kept.add(published)
    if (index.latest) {
      kept.add(index.latest)
    }
    return this.removeVersionsExcept(index, kept)
  }

  private async removeVersionsExcept(
    index: ChannelIndex,
    kept: Set<string>
  ): Promise<string[]> {
    const removed = index.versions.filter((entry) => !kept.has(entry.version))
    for (const entry of removed) {
      const objects = await this.storage.list(
        versionPrefix(index.channel, index.product, entry.version)
      )
      await this.removeOutdated(objects.map((object) => object.key))
    }
    index.versions = index.versions.filter((entry) => kept.has(entry.version))
    return removed.map((entry) => entry.version)
  }

  // ---- production release --------------------------------------------------------

  async planRelease(product: string, version: string): Promise<LatestChange> {
    const index = await this.getIndex("production", product)
    return this.checkRelease(index, version)
  }

  /** Makes a version published to production available to users by moving `latest` to it. */
  async release(product: string, version: string): Promise<LatestChange> {
    assertProductName(product)
    return this.moveProductionLatest(product, "release", (index) =>
      this.checkRelease(index, version)
    )
  }

  async planRollback(product: string, to?: string): Promise<LatestChange> {
    const index = await this.getIndex("production", product)
    return this.checkRollback(index, to)
  }

  /** Moves production `latest` back to an earlier version; nothing is deleted. */
  async rollback(product: string, to?: string): Promise<LatestChange> {
    assertProductName(product)
    return this.moveProductionLatest(product, "rollback", (index) =>
      this.checkRollback(index, to)
    )
  }

  private checkRelease(index: ChannelIndex, version: string): LatestChange {
    this.requireVersion(index, version)
    if (index.latest && !semver.gt(version, index.latest)) {
      throw new McdError(
        index.latest === version
          ? `${version} is already the released version`
          : `${version} is lower than the released ${index.latest}; use rollback to move back`
      )
    }
    return { from: index.latest, to: version }
  }

  private checkRollback(index: ChannelIndex, to?: string): LatestChange {
    if (!index.latest) {
      throw new McdError(`${index.product} has no released version`)
    }
    const current = index.latest
    const target =
      to ??
      sortVersionsDescending(
        index.versions
          .filter((entry) => !entry.folder)
          .map((entry) => entry.version)
      ).find((version) => semver.lt(version, current))
    if (!target) {
      throw new McdError(`No version lower than ${current} to roll back to`)
    }
    this.requireVersion(index, target)
    if (!semver.lt(target, current)) {
      throw new McdError(
        `Rollback target ${target} must be lower than the released ${current}`
      )
    }
    return { from: current, to: target }
  }

  private async moveProductionLatest(
    product: string,
    operation: string,
    check: (index: ChannelIndex) => LatestChange
  ) {
    const channel = "production"
    const result = await this.locked(channel, product, operation, async () => {
      const index = await this.getIndex(channel, product)
      const change = check(index)
      const entry = this.requireVersion(index, change.to as string)
      await this.writeLatest(channel, product, entry, index)
      index.latest = entry.version
      await this.saveIndex(index)
      return { change, index }
    })
    await this.updateChannels(channel, product)
    return result.change
  }

  // ---- deleting ------------------------------------------------------------------

  async planDeleteVersion(
    channel: string,
    product: string,
    version: string,
    forceMandatory = false
  ): Promise<DeletePlan> {
    const index = await this.getIndex(channel, product)
    return this.prepareDelete(index, version, forceMandatory)
  }

  async deleteVersion(
    channel: string,
    product: string,
    version: string,
    forceMandatory = false
  ): Promise<DeletePlan> {
    assertProductName(product)
    const result = await this.locked(channel, product, "delete", async () => {
      const index = await this.getIndex(channel, product)
      const plan = await this.prepareDelete(index, version, forceMandatory)
      await this.storage.delete(plan.keys)
      index.versions = index.versions.filter(
        (entry) => entry.version !== version
      )
      if (plan.latest) {
        const next = plan.latest.to
        if (next) {
          await this.writeLatest(
            channel,
            product,
            this.requireVersion(index, next),
            index
          )
        } else {
          const linked = linkedKeys(index)
          const objects = await this.storage.list(
            latestPrefix(channel, product)
          )
          await this.storage.delete(
            objects
              .map((object) => object.key)
              .filter((key) => !linked.includes(key))
          )
        }
        index.latest = next
      }
      if (index.versions.length) {
        await this.saveIndex(index)
      } else {
        await this.storage.delete([indexKey(channel, product)])
      }
      return { plan, index }
    })
    await this.updateChannels(channel, product)
    return result.plan
  }

  private async prepareDelete(
    index: ChannelIndex,
    version: string,
    forceMandatory: boolean
  ): Promise<DeletePlan> {
    const kind = getChannelKind(index.channel)
    if (kind === ChannelKind.Production) {
      throw new McdError(
        "Versions are never deleted from production; use rollback to stop offering a version"
      )
    }
    this.requireVersion(index, version)
    const dependants = index.versions.filter((entry) =>
      entry.mandatory_versions.includes(version)
    )
    if (dependants.length && !forceMandatory) {
      throw new McdError(
        `${version} is a mandatory version of ${dependants
          .map((entry) => entry.version)
          .join(", ")}; pass --force-mandatory to delete it anyway`
      )
    }
    const objects = await this.storage.list(
      versionPrefix(index.channel, index.product, version)
    )
    let latest: LatestChange | undefined
    if (index.latest === version) {
      const [next] = sortVersionsDescending(
        index.versions
          .filter((entry) => !entry.folder)
          .map((entry) => entry.version)
          .filter((candidate) => candidate !== version)
      )
      latest = { from: version, to: next ?? null }
    }
    return {
      channel: index.channel,
      product: index.product,
      version,
      keys: objects.map((object) => object.key),
      latest,
    }
  }

  async planDeleteChannel(
    channel: string,
    product?: string
  ): Promise<ChannelDeletePlan> {
    const kind = getChannelKind(channel)
    if (kind !== ChannelKind.Dev && kind !== ChannelKind.Qa) {
      throw new McdError(
        `Only dev-* and qa-* channels can be deleted as a whole, not ${channel}`
      )
    }
    const products = product
      ? [product]
      : await this.storage.listFolders(`${ROOT}/${channel}/`)
    const keys: string[] = []
    for (const name of products) {
      assertProductName(name)
      const objects = await this.storage.list(productPrefix(channel, name))
      keys.push(...objects.map((object) => object.key))
    }
    return { channel, products, keys }
  }

  async deleteChannel(channel: string, product?: string) {
    const plan = await this.planDeleteChannel(channel, product)
    for (const name of plan.products) {
      await this.deleteProduct(channel, name)
    }
    return plan
  }

  /** Dev channels whose newest publication is older than the retention period. */
  async planPrune(
    retentionDays = DEV_CHANNEL_RETENTION_DAYS
  ): Promise<PrunePlan[]> {
    const cutoff = this.now().getTime() - retentionDays * 24 * 3600_000
    const channels = (await this.storage.listFolders(`${ROOT}/`)).filter(
      (channel) => channel.startsWith("dev-")
    )
    const plans: PrunePlan[] = []
    for (const channel of channels) {
      for (const product of await this.storage.listFolders(
        `${ROOT}/${channel}/`
      )) {
        const objects = await this.storage.list(productPrefix(channel, product))
        const newest = newestOf(objects)
        if (newest < cutoff) {
          plans.push({
            channel,
            product,
            lastPublishedAt: new Date(newest).toISOString(),
            keys: objects.map((object) => object.key),
          })
        }
      }
    }
    return plans
  }

  async prune(retentionDays = DEV_CHANNEL_RETENTION_DAYS) {
    const cutoff = this.now().getTime() - retentionDays * 24 * 3600_000
    const plans = await this.planPrune(retentionDays)
    const pruned: PrunePlan[] = []
    for (const plan of plans) {
      // Skipped when something was published since the plan was made.
      const deleted = await this.deleteProduct(
        plan.channel,
        plan.product,
        (objects) => newestOf(objects) < cutoff
      )
      if (deleted) {
        pruned.push(plan)
      }
    }
    return pruned
  }

  // ---- maintenance ---------------------------------------------------------------

  /** channels.json and the stored indexes of every channel product. */
  async planRewriteIndexes(): Promise<string[]> {
    const channels = await this.getChannels()
    return [
      CHANNELS_INDEX_KEY,
      ...Object.entries(channels.channels).flatMap(([channel, products]) =>
        Object.keys(products).map((product) => indexKey(channel, product))
      ),
    ]
  }

  /**
   * Writes channels.json and the indexes again, unchanged, so that they get the access set by
   * PRIVATE_INDEXES; a file keeps its old access until it is written.
   */
  async rewriteIndexes(): Promise<string[]> {
    const channels = await this.getChannels()
    const rewritten: string[] = []
    for (const [channel, products] of Object.entries(channels.channels)) {
      for (const product of Object.keys(products)) {
        await this.locked(channel, product, "rewrite-indexes", async () => {
          const index = await this.getStoredIndex(channel, product)
          if (index) {
            await putJson(this.storage, indexKey(channel, product), index, {
              noCache: true,
              private: PRIVATE_INDEXES,
            })
            rewritten.push(indexKey(channel, product))
          }
        })
      }
    }
    await withLock(
      this.storage,
      CHANNELS_LOCK_KEY,
      { owner: this.owner(), operation: "rewrite-indexes", now: this.now },
      async () => {
        await putJson(
          this.storage,
          CHANNELS_INDEX_KEY,
          await this.getChannels(),
          {
            noCache: true,
            private: PRIVATE_INDEXES,
          }
        )
      }
    )
    rewritten.push(CHANNELS_INDEX_KEY)
    return rewritten
  }

  // ---- helpers -------------------------------------------------------------------

  /**
   * Deletes all files of a product under its lock, listed again under the lock so a publication
   * running meanwhile is never half removed. The lock object goes last, once it is released.
   */
  private async deleteProduct(
    channel: string,
    product: string,
    isDue: (objects: ListedObject[]) => boolean = () => true
  ): Promise<boolean> {
    const lock = lockKey(channel, product)
    const deleted = await this.locked(channel, product, "delete", async () => {
      const objects = (
        await this.storage.list(productPrefix(channel, product))
      ).filter((object) => object.key !== lock)
      if (!isDue(objects)) {
        return false
      }
      await this.storage.delete(objects.map((object) => object.key))
      return true
    })
    if (deleted) {
      await this.storage.delete([lock])
      await this.updateChannels(channel, product)
    }
    return deleted
  }

  private async writeLatest(
    channel: string,
    product: string,
    entry: IndexEntry,
    index: ChannelIndex
  ) {
    if (entry.folder) {
      throw new McdError(
        `${product} ${entry.version} has no files of its own (published before mcd) and cannot be made latest`
      )
    }
    const source = versionPrefix(channel, product, entry.version)
    const target = latestPrefix(channel, product)
    const keep = [
      `${target}${entry.file}`,
      `${target}manifest.json`,
      // Files of versions linked from latest/ stay while the index lists them.
      ...linkedKeys(index),
    ]
    await this.storage.copy(`${source}${entry.file}`, keep[0])
    await this.storage.copy(`${source}manifest.json`, keep[1])
    const stale = (await this.storage.list(target)).filter(
      (object) => !keep.includes(object.key)
    )
    await this.removeOutdated(stale.map((object) => object.key))
  }

  /**
   * Removes files no manifest points to any more. Without delete permission they are
   * left in the bucket, which is harmless, so the operation goes on with a warning.
   */
  private async removeOutdated(keys: string[]) {
    try {
      await this.storage.delete(keys)
    } catch (error) {
      if (!(error instanceof DeleteDeniedError)) {
        throw error
      }
      this.onWarning(
        `${keys.length} outdated file(s) left in the bucket (no delete permission), e.g. ${keys[0]}`
      )
    }
  }

  private async saveIndex(index: ChannelIndex) {
    index.updated_at = this.now().toISOString()
    index.versions = sortEntries(index.versions)
    await putJson(this.storage, indexKey(index.channel, index.product), index, {
      noCache: true,
      private: PRIVATE_INDEXES,
    })
  }

  /**
   * Updates the summary of a product in channels.json from its stored index, read under the
   * channels lock: summaries written after the product lock is released never go back in time.
   */
  private async updateChannels(channel: string, product: string) {
    await withLock(
      this.storage,
      CHANNELS_LOCK_KEY,
      { owner: this.owner(), operation: "channels", now: this.now },
      async () => {
        const channels = await this.getChannels()
        const products = { ...(channels.channels[channel] ?? {}) }
        const index = await this.getStoredIndex(channel, product)
        if (index?.versions.length) {
          const images = index.versions.filter((entry) => entry.image).length
          products[product] = {
            latest: index.latest,
            versions: index.versions.length,
            ...(images > 0 && { images }),
            updated_at: index.updated_at,
          }
        } else {
          delete products[product]
        }
        if (Object.keys(products).length) {
          channels.channels[channel] = products
        } else {
          delete channels.channels[channel]
        }
        channels.updated_at = this.now().toISOString()
        await putJson(this.storage, CHANNELS_INDEX_KEY, channels, {
          noCache: true,
          private: PRIVATE_INDEXES,
        })
      }
    )
  }

  private requireVersion(index: ChannelIndex, version: string): IndexEntry {
    const entry = index.versions.find(
      (candidate) => candidate.version === version
    )
    if (!entry) {
      throw new McdError(
        `${index.product} ${version} is not published in ${index.channel}`
      )
    }
    return entry
  }

  private locked<T>(
    channel: string,
    product: string,
    operation: string,
    run: () => Promise<T>
  ) {
    return withLock(
      this.storage,
      lockKey(channel, product),
      { owner: this.owner(), operation, now: this.now },
      run
    )
  }

  private owner() {
    return `${this.actor}:${process.pid}`
  }
}

/** Files in latest/ that versions published before mcd point to. */
const linkedKeys = (index: ChannelIndex) => {
  const target = latestPrefix(index.channel, index.product)
  return index.versions
    .filter((entry) => entry.folder === LATEST)
    .flatMap((entry) => [
      `${target}${entry.file}`,
      ...(entry.image ? [`${target}${entry.image.file}`] : []),
    ])
}

const sortEntries = (entries: IndexEntry[]) =>
  [...entries].sort((a, b) => semver.rcompare(a.version, b.version))

const dropUndefined = <T extends object>(value: T): T =>
  Object.fromEntries(
    Object.entries(value).filter(([, field]) => field !== undefined)
  ) as T

const newestOf = (objects: ListedObject[]) =>
  Math.max(0, ...objects.map((object) => object.lastModified?.getTime() ?? 0))
