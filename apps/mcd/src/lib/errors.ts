/**
 * Copyright (c) Mudita sp. z o.o. All rights reserved.
 * For licensing, see https://github.com/mudita/mudita-center/blob/master/LICENSE.md
 */

export enum ExitCode {
  Ok = 0,
  Failure = 1,
  Usage = 2,
  NoDevice = 3,
  NoPermission = 4,
}

/** An expected failure: the message is shown to the user without a stack trace. */
export class McdError extends Error {
  constructor(
    message: string,
    readonly exitCode: ExitCode = ExitCode.Failure
  ) {
    super(message)
    this.name = "McdError"
  }
}
