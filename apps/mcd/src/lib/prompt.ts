/**
 * Copyright (c) Mudita sp. z o.o. All rights reserved.
 * For licensing, see https://github.com/mudita/mudita-center/blob/master/LICENSE.md
 */

import { createInterface } from "node:readline/promises"
import { McdError } from "./errors"

const ask = async (question: string) => {
  if (!process.stdin.isTTY) {
    throw new McdError(
      "Confirmation needed but the terminal is not interactive: pass --yes"
    )
  }
  const readline = createInterface({
    input: process.stdin,
    output: process.stderr,
  })
  try {
    return (await readline.question(question)).trim()
  } finally {
    readline.close()
  }
}

/** Y/n question, for offers rather than confirmations of changes. */
export const askYesByDefault = async (question: string) => {
  const answer = await ask(`${question} [Y/n] `)
  return answer === "" || /^y(es)?$/i.test(answer)
}

/** y/N question; --yes skips it. */
export const confirm = async (question: string, yes: boolean) => {
  if (yes) {
    return
  }
  const answer = await ask(`${question} [y/N] `)
  if (!/^y(es)?$/i.test(answer)) {
    throw new McdError("Aborted")
  }
}

/** For operations that reach users: the exact product name must be typed; --yes skips it. */
export const confirmByTyping = async (
  warning: string,
  expected: string,
  yes: boolean
) => {
  process.stderr.write(`⚠ ${warning}\n`)
  if (yes) {
    return
  }
  const answer = await ask(`Type ${expected} to confirm: `)
  if (answer !== expected) {
    throw new McdError("Aborted")
  }
}
