/**
 * Copyright (c) Mudita sp. z o.o. All rights reserved.
 * For licensing, see https://github.com/mudita/mudita-center/blob/master/LICENSE.md
 */

import {
  CHANNELS_INDEX_KEY,
  PRIVATE_INDEXES,
  indexKey,
  lockKey,
} from "./layout"
import { ChannelIndex, ChannelsIndex, ReleaseManifest } from "./manifest"
import {
  DAILY_KEPT_VERSIONS,
  PublishOptions,
  ReleaseRepository,
} from "./release-repository"
import { MemoryStorage } from "./storage/memory-storage"
import { getJson, putJson } from "./storage/storage"
import { createDeviceNImage } from "./test-utils/device-n-image"
import { createMuditaOsPackage } from "./test-utils/muditaos-package"

const PRODUCT = "MuditaDeviceN"

// Locks are released in place, never deleted, so they stay in the bucket.
const dataKeys = (storage: MemoryStorage) =>
  storage.keys().filter((key) => !key.endsWith(".lock"))

const setup = () => {
  const storage = new MemoryStorage()
  let time = Date.parse("2026-12-04T10:00:00Z")
  const now = () => new Date(time)
  storage.now = now
  const warnings: string[] = []
  const repository = new ReleaseRepository({
    storage,
    actor: "cli",
    now,
    onWarning: (message) => warnings.push(message),
  })
  const tick = (ms: number) => {
    time += ms
  }
  const publish = (
    options: Partial<PublishOptions> & { version?: string; header?: string }
  ) =>
    repository.publish({
      channel: "dev-ota",
      product: PRODUCT,
      data: createDeviceNImage({ version: options.header ?? "0.3.0" }),
      fileExtension: ".img",
      ...options,
    })
  const index = (channel: string) =>
    getJson<ChannelIndex>(storage, indexKey(channel, PRODUCT))
  const latestManifest = (channel: string) =>
    getJson<ReleaseManifest>(
      storage,
      `v3/${channel}/${PRODUCT}/latest/manifest.json`
    )
  return {
    storage,
    repository,
    publish,
    index,
    latestManifest,
    tick,
    warnings,
  }
}

describe("ReleaseRepository.publish", () => {
  it("publishes a dev build in the layout read by the release server", async () => {
    const { storage, publish, latestManifest } = setup()

    const result = await publish({
      suffix: "ota",
      source: { commit: "abc123" },
    })

    expect(result.version).toBe("0.3.0-dev.ota.1")
    expect(result.latest).toEqual({ from: null, to: "0.3.0-dev.ota.1" })
    expect(dataKeys(storage)).toEqual([
      "v3/channels.json",
      "v3/dev-ota/MuditaDeviceN/0.3.0-dev.ota.1/MuditaDeviceN-0.3.0-dev.ota.1.img",
      "v3/dev-ota/MuditaDeviceN/0.3.0-dev.ota.1/manifest.json",
      "v3/dev-ota/MuditaDeviceN/index.json",
      "v3/dev-ota/MuditaDeviceN/latest/MuditaDeviceN-0.3.0-dev.ota.1.img",
      "v3/dev-ota/MuditaDeviceN/latest/manifest.json",
    ])
    const [release] = (await latestManifest("dev-ota"))?.releases ?? []
    expect(release).toMatchObject({
      version: "0.3.0-dev.ota.1",
      platform: "nucleo",
      target: PRODUCT,
      files: { image: "", tar: "MuditaDeviceN-0.3.0-dev.ota.1.img" },
      checksums: { sha256: result.sha256 },
      build: { header_version: "0.3.0", commit: "abc123", published_by: "cli" },
    })
  })

  it("moves latest and leaves no package of the previous latest behind", async () => {
    const { storage, publish } = setup()
    await publish({})
    await publish({})

    const latestKeys = storage.keys().filter((key) => key.includes("/latest/"))
    expect(latestKeys).toEqual([
      "v3/dev-ota/MuditaDeviceN/latest/MuditaDeviceN-0.3.0-dev.2.img",
      "v3/dev-ota/MuditaDeviceN/latest/manifest.json",
    ])
  })

  it("never moves latest back unless allowed, and --no-latest keeps it", async () => {
    const { publish, index } = setup()
    await publish({ channel: "qa-x", header: "0.3.0" })

    await expect(publish({ channel: "qa-x", header: "0.2.0" })).rejects.toThrow(
      "would move it back"
    )
    await publish({ channel: "qa-x", header: "0.2.0", noLatest: true })
    expect((await index("qa-x"))?.latest).toBe("0.3.0")

    await publish({
      channel: "qa-x",
      header: "0.1.0",
      allowLatestDowngrade: true,
    })
    expect((await index("qa-x"))?.latest).toBe("0.1.0")
  })

  it("never replaces versions in production and test-production, elsewhere only with --force", async () => {
    const { publish } = setup()
    await publish({ channel: "test-production" })
    await expect(publish({ channel: "test-production" })).rejects.toThrow(
      "never replaced"
    )

    await publish({ channel: "qa-x" })
    await expect(publish({ channel: "qa-x" })).rejects.toThrow("--force")
    await expect(
      publish({ channel: "qa-x", force: true })
    ).resolves.toMatchObject({ version: "0.3.0" })
  })

  it("does not move production latest when publishing", async () => {
    const { publish, index, storage } = setup()
    const result = await publish({ channel: "production" })

    expect(result.latest).toBeUndefined()
    expect((await index("production"))?.latest).toBeNull()
    expect(
      storage
        .keys()
        .some((key) => key.includes("production/MuditaDeviceN/latest/"))
    ).toBe(false)
  })

  it("requires mandatory versions to be published in the channel and lower", async () => {
    const { publish } = setup()
    await expect(
      publish({ channel: "qa-x", mandatoryVersions: ["0.1.0"] })
    ).rejects.toThrow("not published")
    await publish({ channel: "qa-x", header: "0.1.0" })
    await expect(
      publish({
        channel: "qa-x",
        header: "0.3.0",
        mandatoryVersions: ["0.1.0"],
      })
    ).resolves.toBeDefined()
  })

  it("keeps latest and the newest versions in daily", async () => {
    const { publish, index } = setup()
    for (let build = 1; build <= DAILY_KEPT_VERSIONS + 2; build++) {
      await publish({ channel: "daily", build })
    }
    const daily = await index("daily")
    expect(daily?.versions).toHaveLength(DAILY_KEPT_VERSIONS)
    expect(daily?.versions.map((entry) => entry.version)).not.toContain(
      "0.3.0-dev.1"
    )
    expect(daily?.latest).toBe(`0.3.0-dev.${DAILY_KEPT_VERSIONS + 2}`)
  })

  it("drops from a dev channel the versions whose files the bucket deletes after 180 days", async () => {
    const { publish, index, storage, tick } = setup()
    await publish({ header: "0.3.0" })
    await publish({ header: "0.3.0", noLatest: true })
    tick(181 * 24 * 3600_000)
    await publish({ header: "0.3.0", noLatest: true })

    const versions = (await index("dev-ota"))?.versions.map(
      (entry) => entry.version
    )
    // dev.1 is latest, dev.3 was just published; dev.2 is past the retention period.
    expect(versions).toEqual(["0.3.0-dev.3", "0.3.0-dev.1"])
    expect(storage.keys().some((key) => key.includes("/0.3.0-dev.2/"))).toBe(
      false
    )
  })

  it("keeps a just published dev version with an earlier publication time", async () => {
    const { publish, index } = setup()
    await publish({ header: "0.3.0" })
    await publish({
      header: "0.3.0",
      noLatest: true,
      publishedAt: "2026-01-01T00:00:00Z",
    })
    expect(
      (await index("dev-ota"))?.versions.map((entry) => entry.version)
    ).toContain("0.3.0-dev.2")
  })

  it("keeps in daily every version a kept version needs, also indirectly", async () => {
    const { publish, index } = setup()
    await publish({ channel: "daily", build: 1 })
    await publish({
      channel: "daily",
      build: 2,
      mandatoryVersions: ["0.3.0-dev.1"],
    })
    await publish({
      channel: "daily",
      build: 3,
      mandatoryVersions: ["0.3.0-dev.2"],
    })
    for (let build = 4; build <= DAILY_KEPT_VERSIONS + 3; build++) {
      await publish({
        channel: "daily",
        build,
        mandatoryVersions: ["0.3.0-dev.3"],
      })
    }
    const versions = (await index("daily"))?.versions.map(
      (entry) => entry.version
    )
    expect(versions).toEqual(
      expect.arrayContaining(["0.3.0-dev.1", "0.3.0-dev.2", "0.3.0-dev.3"])
    )
  })

  it("trims daily without delete permission, leaving the files behind", async () => {
    const { storage, publish, index, warnings } = setup()
    storage.deleteDenied = true
    for (let build = 1; build <= DAILY_KEPT_VERSIONS + 1; build++) {
      await publish({ channel: "daily", build })
    }
    expect((await index("daily"))?.versions).toHaveLength(DAILY_KEPT_VERSIONS)
    expect(storage.keys().some((key) => key.includes("/0.3.0-dev.1/"))).toBe(
      true
    )
    expect(warnings).toContainEqual(
      expect.stringContaining(
        "left in the bucket (no delete permission), e.g. v3/daily/MuditaDeviceN/0.3.0-dev.1/"
      )
    )
  })

  it("refuses to publish while another operation holds the lock", async () => {
    const { storage, publish } = setup()
    await putJson(storage, lockKey("dev-ota", PRODUCT), {
      owner: "cli:1",
      operation: "publish",
      created_at: "2026-12-04T09:59:00Z",
    })
    await expect(publish({})).rejects.toThrow(
      "Another operation is in progress"
    )
  })

  it("takes over a lock left behind by a crashed run", async () => {
    const { storage, publish } = setup()
    await putJson(storage, lockKey("dev-ota", PRODUCT), {
      owner: "cli:1",
      operation: "publish",
      created_at: "2026-12-04T09:00:00Z",
    })
    await expect(publish({})).resolves.toBeDefined()
    const lock = await getJson<{ owner: string; released_at?: string }>(
      storage,
      lockKey("dev-ota", PRODUCT)
    )
    expect(lock?.owner).not.toBe("cli:1")
    expect(lock?.released_at).toBeDefined()
  })

  it("publishes repeatedly without delete permission", async () => {
    const { storage, publish, index, warnings } = setup()
    storage.deleteDenied = true
    await publish({})
    await publish({})
    expect((await index("dev-ota"))?.latest).toBe("0.3.0-dev.2")
    expect(warnings).toEqual([
      expect.stringContaining("1 outdated file(s) left in the bucket"),
    ])
  })

  it("reports missing delete permission when deleting a version", async () => {
    const { storage, publish, repository } = setup()
    await publish({})
    storage.deleteDenied = true
    await expect(
      repository.deleteVersion("dev-ota", PRODUCT, "0.3.0-dev.1")
    ).rejects.toThrow("s3:DeleteObject")
  })

  it("lists published channels in channels.json", async () => {
    const { storage, publish } = setup()
    await publish({})
    await publish({ channel: "qa-x" })
    const channels = await getJson<ChannelsIndex>(storage, CHANNELS_INDEX_KEY)
    expect(channels?.channels).toEqual({
      "dev-ota": {
        MuditaDeviceN: {
          latest: "0.3.0-dev.1",
          versions: 1,
          updated_at: expect.any(String),
        },
      },
      "qa-x": {
        MuditaDeviceN: {
          latest: "0.3.0",
          versions: 1,
          updated_at: expect.any(String),
        },
      },
    })
  })
})

describe("ReleaseRepository production release", () => {
  it("releases a published version and rolls back to the previous one", async () => {
    const { repository, publish, latestManifest } = setup()
    await publish({ channel: "production", header: "0.2.0" })
    await publish({ channel: "production", header: "0.3.0" })

    await expect(repository.release(PRODUCT, "0.2.0")).resolves.toEqual({
      from: null,
      to: "0.2.0",
    })
    await expect(repository.release(PRODUCT, "0.3.0")).resolves.toEqual({
      from: "0.2.0",
      to: "0.3.0",
    })
    expect((await latestManifest("production"))?.releases[0].version).toBe(
      "0.3.0"
    )

    await expect(repository.release(PRODUCT, "0.2.0")).rejects.toThrow(
      "use rollback"
    )
    await expect(repository.rollback(PRODUCT)).resolves.toEqual({
      from: "0.3.0",
      to: "0.2.0",
    })
    expect((await latestManifest("production"))?.releases[0].version).toBe(
      "0.2.0"
    )
  })

  it("rejects releasing an unpublished version", async () => {
    const { repository } = setup()
    await expect(repository.release(PRODUCT, "9.9.9")).rejects.toThrow(
      "not published"
    )
  })
})

describe("ReleaseRepository deleting", () => {
  it("never deletes from production", async () => {
    const { repository, publish } = setup()
    await publish({ channel: "production" })
    await expect(
      repository.deleteVersion("production", PRODUCT, "0.3.0")
    ).rejects.toThrow("never deleted")
  })

  it("moves latest to the highest remaining version when latest is deleted", async () => {
    const { repository, publish, index, latestManifest } = setup()
    await publish({ channel: "qa-x", header: "0.1.0" })
    await publish({ channel: "qa-x", header: "0.2.0" })

    const plan = await repository.deleteVersion("qa-x", PRODUCT, "0.2.0")

    expect(plan.latest).toEqual({ from: "0.2.0", to: "0.1.0" })
    expect(
      (await index("qa-x"))?.versions.map((entry) => entry.version)
    ).toEqual(["0.1.0"])
    expect((await latestManifest("qa-x"))?.releases[0].version).toBe("0.1.0")
  })

  it("removes the product from the channel with its last version", async () => {
    const { repository, publish, storage } = setup()
    await publish({ channel: "qa-x" })
    await repository.deleteVersion("qa-x", PRODUCT, "0.3.0")
    expect(dataKeys(storage)).toEqual([CHANNELS_INDEX_KEY])
    expect(
      (await getJson<ChannelsIndex>(storage, CHANNELS_INDEX_KEY))?.channels
    ).toEqual({})
  })

  it("protects mandatory versions", async () => {
    const { repository, publish } = setup()
    await publish({ channel: "qa-x", header: "0.1.0" })
    await publish({
      channel: "qa-x",
      header: "0.2.0",
      mandatoryVersions: ["0.1.0"],
    })
    await expect(
      repository.deleteVersion("qa-x", PRODUCT, "0.1.0")
    ).rejects.toThrow("mandatory")
    await expect(
      repository.deleteVersion("qa-x", PRODUCT, "0.1.0", true)
    ).resolves.toBeDefined()
  })

  it("deletes whole dev and qa channels only", async () => {
    const { repository, publish, storage } = setup()
    await publish({})
    await expect(repository.planDeleteChannel("daily")).rejects.toThrow(
      "Only dev-* and qa-*"
    )

    const plan = await repository.deleteChannel("dev-ota")
    expect(plan.products).toEqual([PRODUCT])
    expect(dataKeys(storage)).toEqual([CHANNELS_INDEX_KEY])
  })

  it("does not delete a channel while a publication holds its lock", async () => {
    const { repository, publish, storage } = setup()
    await publish({})
    await putJson(storage, lockKey("dev-ota", PRODUCT), {
      owner: "cli:1",
      operation: "publish",
      created_at: "2026-12-04T09:59:00Z",
    })
    await expect(repository.deleteChannel("dev-ota")).rejects.toThrow(
      "Another operation is in progress"
    )
    expect(
      storage
        .keys()
        .some((key) => key.endsWith("dev-ota/MuditaDeviceN/index.json"))
    ).toBe(true)
  })

  it("prunes dev channels not published to within the retention period", async () => {
    const { repository, publish, storage, tick } = setup()
    await publish({ channel: "dev-old" })
    tick(200 * 24 * 3600_000)
    await publish({ channel: "dev-new" })
    await publish({ channel: "qa-x" })

    const plans = await repository.prune(180)

    expect(plans.map((plan) => plan.channel)).toEqual(["dev-old"])
    expect(storage.keys().some((key) => key.startsWith("v3/dev-old/"))).toBe(
      false
    )
    expect(storage.keys().some((key) => key.startsWith("v3/dev-new/"))).toBe(
      true
    )
  })
})

describe("ReleaseRepository indexes", () => {
  it("refuses a product with releases but no index (not published with mcd)", async () => {
    const { storage, repository } = setup()
    await putJson(storage, `v3/production/${PRODUCT}/latest/manifest.json`, {
      releases: [],
    })

    await expect(repository.getIndex("production", PRODUCT)).rejects.toThrow(
      /no index.json/
    )
  })

  it("keeps locks private, indexes as PRIVATE_INDEXES says, and packages and manifests public", async () => {
    const { storage, publish } = setup()
    await publish({})

    const privateKeys = storage
      .keys()
      .filter((key) => storage.privateKeys.has(key))
    expect(privateKeys).toEqual(
      [
        "v3/.channels.lock",
        `v3/dev-ota/${PRODUCT}/.lock`,
        ...(PRIVATE_INDEXES
          ? [CHANNELS_INDEX_KEY, indexKey("dev-ota", PRODUCT)]
          : []),
      ].sort()
    )
    expect(
      storage
        .keys()
        .filter((key) => key.endsWith(".img") || key.endsWith("manifest.json"))
        .every((key) => !storage.privateKeys.has(key))
    ).toBe(true)
  })
})

describe("ReleaseRepository rewriting indexes", () => {
  it("writes channels.json and every index again with the PRIVATE_INDEXES access", async () => {
    const { storage, publish, repository } = setup()
    await publish({})
    await publish({ channel: "qa-x" })
    const keys = [
      CHANNELS_INDEX_KEY,
      indexKey("dev-ota", PRODUCT),
      indexKey("qa-x", PRODUCT),
    ]
    // As written before the setting was changed.
    keys.forEach((key) => storage.privateKeys.delete(key))
    const before = keys.map((key) => storage.keys().includes(key))

    expect((await repository.planRewriteIndexes()).sort()).toEqual(
      [...keys].sort()
    )
    expect((await repository.rewriteIndexes()).sort()).toEqual([...keys].sort())
    expect(keys.map((key) => storage.privateKeys.has(key))).toEqual(
      keys.map(() => PRIVATE_INDEXES)
    )
    expect(before).toEqual([true, true, true])
  })
})

describe("ReleaseRepository MuditaOS packages", () => {
  const storage = new MemoryStorage()
  const publishHarmony = (
    channel: string,
    options: { version?: string; packageVersion?: string } = {}
  ) => {
    const repository = new ReleaseRepository({ storage, actor: "cli" })
    return repository.publish({
      channel,
      product: "BellHybrid",
      data: createMuditaOsPackage({
        version: options.packageVersion ?? "2.11.0",
      }),
      fileExtension: ".tar",
      version: options.version,
    })
  }

  it("reads the version from version.json without --platform and --version", async () => {
    const result = await publishHarmony("qa-test")

    expect(result.version).toBe("2.11.0")
    const manifest = await getJson<ReleaseManifest>(
      storage,
      "v3/qa-test/BellHybrid/2.11.0/manifest.json"
    )
    expect(manifest?.releases[0]).toMatchObject({
      platform: "rt1051",
      build: { header_version: "2.11.0", commit: "37123ca4" },
    })
  })

  it("publishes a numbered build from the package version", async () => {
    expect((await publishHarmony("dev-test")).version).toBe("2.11.0-dev.1")
  })

  it("keeps a release candidate version from the package", async () => {
    const result = await publishHarmony("test-production", {
      packageVersion: "2.11.0-rc.1",
    })
    expect(result.version).toBe("2.11.0-rc.1")
  })

  it("rejects --version that does not match the package", async () => {
    await expect(
      publishHarmony("qa-test", { version: "2.12.0" })
    ).rejects.toThrow(/does not match/)
  })
})

describe("ReleaseRepository flashing images", () => {
  it("adds images found in version folders to the index and counts them in channels.json", async () => {
    const { storage, repository, publish, index } = setup()
    await publish({ header: "0.3.0" })
    await publish({ header: "0.4.0" })
    const version = (await index("dev-ota"))?.versions[1].version as string
    await storage.put(
      `v3/dev-ota/${PRODUCT}/${version}/${PRODUCT}-${version}-RT1051-image.tar.xz`,
      Buffer.alloc(7)
    )

    const plan = await repository.planAttachImages("dev-ota", PRODUCT)
    expect(plan).toEqual([
      { version, file: `${PRODUCT}-${version}-RT1051-image.tar.xz`, size: 7 },
    ])

    await repository.attachImages("dev-ota", PRODUCT)
    const entries = (await index("dev-ota"))?.versions ?? []
    expect(entries.find((entry) => entry.version === version)?.image).toEqual({
      file: `${PRODUCT}-${version}-RT1051-image.tar.xz`,
      size: 7,
    })
    expect(entries.filter((entry) => entry.image)).toHaveLength(1)
    const channels = await getJson<ChannelsIndex>(storage, CHANNELS_INDEX_KEY)
    expect(channels?.channels["dev-ota"][PRODUCT].images).toBe(1)
    expect(await repository.planAttachImages("dev-ota", PRODUCT)).toEqual([])
  })

  it("publishes a flashing image with the version, under the given publication time", async () => {
    const { storage, publish, index } = setup()
    const result = await publish({
      header: "0.3.0",
      flashImage: {
        name: "X-0.3.0-RT1051-image.tar.xz",
        data: Buffer.alloc(5),
      },
      publishedAt: "2023-06-29T10:00:00Z",
    })
    const prefix = `v3/dev-ota/${PRODUCT}/${result.version}/`
    expect(storage.keys()).toContain(`${prefix}X-0.3.0-RT1051-image.tar.xz`)
    const entry = (await index("dev-ota"))?.versions[0]
    expect(entry?.image).toEqual({
      file: "X-0.3.0-RT1051-image.tar.xz",
      size: 5,
      sha256: expect.stringMatching(/^[0-9a-f]{64}$/),
    })
    expect(entry?.published_at).toBe("2023-06-29T10:00:00.000Z")
  })

  it("refuses a flashing image that is not a *-image.tar.xz", async () => {
    const { publish } = setup()
    await expect(
      publish({ flashImage: { name: "update.tar", data: Buffer.alloc(1) } })
    ).rejects.toThrow("*-image.tar.xz")
  })
})

describe("ReleaseRepository versions left in latest/", () => {
  const HARMONY = "BellHybrid"
  const legacy = async (storage: MemoryStorage) => {
    const latest = `v3/production/${HARMONY}/latest/`
    for (const version of ["2.0.0", "2.5.0"]) {
      await storage.put(
        `${latest}${HARMONY}-${version}-RT1051-Update.tar`,
        Buffer.alloc(3)
      )
      await storage.put(
        `${latest}${HARMONY}-${version}-RT1051-image.tar.xz`,
        Buffer.alloc(2)
      )
    }
    // A package without an image is not linked.
    await storage.put(
      `${latest}${HARMONY}-2.6.0-RT1051-Update.tar`,
      Buffer.alloc(3)
    )
  }

  it("links packages and images from latest/ without copying them, and never deletes or releases them", async () => {
    const { storage, repository } = setup()
    const v1 = await repository.publish({
      channel: "production",
      product: HARMONY,
      data: createMuditaOsPackage({ version: "1.9.0" }),
      fileExtension: ".tar",
    })
    await repository.release(HARMONY, v1.version)
    await legacy(storage)
    const keysBefore = storage
      .keys()
      .filter((key) => !key.endsWith(".json") && !key.endsWith(".lock"))

    const plan = await repository.planLinkLatest("production", HARMONY)
    expect(plan.map((entry) => entry.version)).toEqual(["2.5.0", "2.0.0"])
    await repository.linkLatest("production", HARMONY)

    const index = await getJson<ChannelIndex>(
      storage,
      indexKey("production", HARMONY)
    )
    expect(
      index?.versions.find((entry) => entry.version === "2.5.0")
    ).toMatchObject({
      folder: "latest",
      file: `${HARMONY}-2.5.0-RT1051-Update.tar`,
      image: { file: `${HARMONY}-2.5.0-RT1051-image.tar.xz`, size: 2 },
    })
    expect(
      storage
        .keys()
        .filter((key) => !key.endsWith(".json") && !key.endsWith(".lock"))
    ).toEqual(keysBefore)

    // A newer release cleans latest/ but keeps the linked files.
    const v2 = await repository.publish({
      channel: "production",
      product: HARMONY,
      data: createMuditaOsPackage({ version: "2.10.0" }),
      fileExtension: ".tar",
    })
    await repository.release(HARMONY, v2.version)
    expect(storage.keys()).toContain(
      `v3/production/${HARMONY}/latest/${HARMONY}-2.5.0-RT1051-image.tar.xz`
    )
    expect(storage.keys()).not.toContain(
      `v3/production/${HARMONY}/latest/${HARMONY}-2.6.0-RT1051-Update.tar`
    )

    // Rollback skips linked versions; they cannot be made latest.
    expect(await repository.planRollback(HARMONY)).toEqual({
      from: "2.10.0",
      to: "1.9.0",
    })
    await expect(repository.rollback(HARMONY, "2.5.0")).rejects.toThrow(
      "cannot be made latest"
    )
  })
})
