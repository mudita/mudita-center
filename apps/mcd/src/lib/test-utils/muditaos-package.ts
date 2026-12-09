/**
 * Copyright (c) Mudita sp. z o.o. All rights reserved.
 * For licensing, see https://github.com/mudita/mudita-center/blob/master/LICENSE.md
 */

const tarEntry = (name: string, content: Buffer) => {
  const header = Buffer.alloc(512)
  header.write(name, 0, "utf8")
  header.write(content.length.toString(8).padStart(11, "0"), 124, "utf8")
  header.write("ustar", 257, "utf8")
  const padding = Buffer.alloc((512 - (content.length % 512)) % 512)
  return Buffer.concat([header, content, padding])
}

/** A minimal MuditaOS update package: a tar with version.json and an os.bin. */
export const createMuditaOsPackage = ({
  version = "2.10.0",
  commit = "37123ca4",
  versionJson,
}: { version?: string; commit?: string; versionJson?: string } = {}) =>
  Buffer.concat([
    tarEntry("bin/os.bin", Buffer.from("os")),
    tarEntry(
      "version.json",
      Buffer.from(
        versionJson ??
          JSON.stringify({
            git: { git_branch: "HEAD", git_commit: commit },
            version: { version },
            bootloader: { version: "2.0.12" },
          })
      )
    ),
    Buffer.alloc(1024),
  ])
