/**
 * Copyright (c) Mudita sp. z o.o. All rights reserved.
 * For licensing, see https://github.com/mudita/mudita-center/blob/master/LICENSE.md
 */

import { createHash } from "node:crypto"
import { downloadPackage } from "./download"
import { ReleaseRepository } from "./release-repository"
import { MemoryStorage } from "./storage/memory-storage"
import { putJson } from "./storage/storage"
import { createMuditaOsPackage } from "./test-utils/muditaos-package"

const sha256 = (data: Buffer) => createHash("sha256").update(data).digest("hex")

const publish = async (storage: MemoryStorage, version: string) => {
  const repository = new ReleaseRepository({ storage, actor: "cli" })
  return repository.publish({
    channel: "qa-test",
    product: "BellHybrid",
    data: createMuditaOsPackage({ version }),
    fileExtension: ".tar",
  })
}

/** A publication from before mcd: manifest without checksums, no index.json. */
const putLegacy = async (storage: MemoryStorage, data: Buffer) => {
  const prefix = "v3/production/BellHybrid/latest/"
  await putJson(storage, `${prefix}manifest.json`, {
    releases: [
      {
        version: "2.10.0",
        platform: "rt1051",
        target: "BellHybrid",
        options: "",
        mandatory_versions: [],
        files: { image: "", tar: "BellHybrid-2.10.0-RT1051-Update.tar" },
      },
    ],
  })
  await storage.put(`${prefix}BellHybrid-2.10.0-RT1051-Update.tar`, data)
}

describe("downloadPackage", () => {
  it("downloads the latest version and checks its sha256", async () => {
    const storage = new MemoryStorage()
    await publish(storage, "2.9.2")
    await publish(storage, "2.10.0")

    const result = await downloadPackage({
      storage,
      channel: "qa-test",
      product: "BellHybrid",
    })

    expect(result.version).toBe("2.10.0")
    expect(result.file).toBe("BellHybrid-2.10.0.tar")
    expect(result.data).toEqual(createMuditaOsPackage({ version: "2.10.0" }))
    expect(result.checked).toBe(true)
  })

  it("downloads a given version", async () => {
    const storage = new MemoryStorage()
    await publish(storage, "2.9.2")
    await publish(storage, "2.10.0")

    const result = await downloadPackage({
      storage,
      channel: "qa-test",
      product: "BellHybrid",
      version: "2.9.2",
    })

    expect(result.version).toBe("2.9.2")
    expect(result.sha256).toBe(
      sha256(createMuditaOsPackage({ version: "2.9.2" }))
    )
  })

  it("checks an older publication against the index when its manifest has no checksum", async () => {
    const storage = new MemoryStorage()
    const data = Buffer.from("legacy")
    await putLegacy(storage, data)
    await putJson(storage, "v3/production/BellHybrid/index.json", {
      versions: [{ version: "2.10.0", sha256: sha256(data) }],
    })

    const result = await downloadPackage({
      storage,
      channel: "production",
      product: "BellHybrid",
    })

    expect(result.checked).toBe(true)
  })

  it("downloads an older publication without a checksum", async () => {
    const storage = new MemoryStorage()
    await putLegacy(storage, Buffer.from("legacy"))

    const result = await downloadPackage({
      storage,
      channel: "production",
      product: "BellHybrid",
    })

    expect(result.file).toBe("BellHybrid-2.10.0-RT1051-Update.tar")
    expect(result.checked).toBe(false)
  })

  it("downloads a version linked to files left in latest/", async () => {
    const storage = new MemoryStorage()
    const older = Buffer.from("legacy 2.9.0")
    await putLegacy(storage, Buffer.from("legacy 2.10.0"))
    await storage.put(
      "v3/production/BellHybrid/latest/BellHybrid-2.9.0-RT1051-Update.tar",
      older
    )
    await putJson(storage, "v3/production/BellHybrid/index.json", {
      versions: [
        {
          version: "2.9.0",
          folder: "latest",
          file: "BellHybrid-2.9.0-RT1051-Update.tar",
          sha256: sha256(older),
        },
      ],
    })

    const result = await downloadPackage({
      storage,
      channel: "production",
      product: "BellHybrid",
      version: "2.9.0",
    })

    expect(result.version).toBe("2.9.0")
    expect(result.file).toBe("BellHybrid-2.9.0-RT1051-Update.tar")
    expect(result.data).toEqual(older)
    expect(result.checked).toBe(true)
  })

  it("returns only the file name of a manifest path", async () => {
    const storage = new MemoryStorage()
    const prefix = "v3/qa-test/BellHybrid/latest/"
    await putJson(storage, `${prefix}manifest.json`, {
      releases: [
        { version: "2.10.0", files: { image: "", tar: "../../evil.tar" } },
      ],
    })
    await storage.put(`${prefix}../../evil.tar`, Buffer.from("x"))

    const result = await downloadPackage({
      storage,
      channel: "qa-test",
      product: "BellHybrid",
    })

    expect(result.file).toBe("evil.tar")
  })

  it("fails when the package differs from the manifest", async () => {
    const storage = new MemoryStorage()
    await publish(storage, "2.10.0")
    await storage.put(
      "v3/qa-test/BellHybrid/latest/BellHybrid-2.10.0.tar",
      Buffer.from("broken")
    )

    await expect(
      downloadPackage({ storage, channel: "qa-test", product: "BellHybrid" })
    ).rejects.toThrow(/differs from the published/)
  })

  it("fails when the version is not published", async () => {
    const storage = new MemoryStorage()
    await publish(storage, "2.10.0")

    await expect(
      downloadPackage({
        storage,
        channel: "qa-test",
        product: "BellHybrid",
        version: "1.0.0",
      })
    ).rejects.toThrow(/BellHybrid 1.0.0 not found in qa-test/)
  })
})
