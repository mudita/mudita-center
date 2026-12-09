/**
 * Copyright (c) Mudita sp. z o.o. All rights reserved.
 * For licensing, see https://github.com/mudita/mudita-center/blob/master/LICENSE.md
 */

/** Human-readable lines go to stderr, so that --json output on stdout stays clean. */
export interface Output {
  json: boolean
  info(line: string): void
  /** Always on stderr, also with --json. */
  warn(line: string): void
  result(human: string, data: unknown): void
}

export const createOutput = (json: boolean): Output => ({
  json,
  info: (line) => {
    if (!json) {
      process.stderr.write(`${line}\n`)
    }
  },
  warn: (line) => {
    process.stderr.write(`! ${line}\n`)
  },
  result: (human, data) => {
    if (json) {
      process.stdout.write(`${JSON.stringify(data, null, 2)}\n`)
    } else {
      process.stdout.write(`${human}\n`)
    }
  },
})

export const field = (label: string, value: string) =>
  `  ${label.padEnd(13)}${value}`

export const formatSize = (bytes: number) =>
  bytes >= 1024 * 1024
    ? `${(bytes / 1024 / 1024).toFixed(1)} MB`
    : `${(bytes / 1024).toFixed(1)} kB`

export const table = (rows: string[][]) => {
  const widths = rows[0].map((_, column) =>
    Math.max(...rows.map((row) => row[column].length))
  )
  return rows
    .map((row) =>
      `  ${row.map((cell, column) => cell.padEnd(widths[column])).join("  ")}`.trimEnd()
    )
    .join("\n")
}
