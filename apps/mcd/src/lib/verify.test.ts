/**
 * Copyright (c) Mudita sp. z o.o. All rights reserved.
 * For licensing, see https://github.com/mudita/mudita-center/blob/master/LICENSE.md
 */

import { createHash } from "node:crypto"
import { verifyOnServer } from "./verify"

const packageBytes = Buffer.from("package")
const sha256 = createHash("sha256").update(packageBytes).digest("hex")

const fakeFetch = (release: object, bytes = packageBytes) =>
  jest.fn(async (url: string) =>
    url.includes("v2-get-release")
      ? new Response(JSON.stringify(release))
      : new Response(bytes)
  ) as unknown as typeof fetch

const options = {
  serverUrl: "https://server/functions/",
  channel: "dev-ota",
  product: "MuditaDeviceN",
  expectedVersion: "0.3.0-dev.1",
  expectedFile: "MuditaDeviceN-0.3.0-dev.1.img",
  expectedSha256: sha256,
}

const release = {
  version: "0.3.0-dev.1",
  file: {
    url: "https://bucket/pkg",
    name: "MuditaDeviceN-0.3.0-dev.1.img",
    size: 7,
  },
  mandatoryVersions: [],
}

describe("verifyOnServer", () => {
  it("asks for latest and checks the downloaded package", async () => {
    const fetch = fakeFetch(release)
    await expect(verifyOnServer({ ...options, fetch })).resolves.toEqual(
      release
    )
    expect(fetch).toHaveBeenCalledWith(
      "https://server/functions/v2-get-release/?product=MuditaDeviceN&environment=dev-ota&version=latest"
    )
  })

  it("fails when the server returns another version", async () => {
    const fetch = fakeFetch({ ...release, version: "0.2.0" })
    await expect(verifyOnServer({ ...options, fetch })).rejects.toThrow(
      "expected 0.3.0-dev.1"
    )
  })

  it("fails when the downloaded package differs", async () => {
    const fetch = fakeFetch(release, Buffer.from("other"))
    await expect(verifyOnServer({ ...options, fetch })).rejects.toThrow(
      "sha256"
    )
  })
})
