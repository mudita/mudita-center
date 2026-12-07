/**
 * Copyright (c) Mudita sp. z o.o. All rights reserved.
 * For licensing, see https://github.com/mudita/mudita-center/blob/master/LICENSE.md
 */

import { McdError } from "./errors"

export const DEFAULT_BUCKET =
  "muditacenterosreleaseweb-muditaoslatestreleases07-fomskribsxjs"
export const DEFAULT_REGION = "eu-central-1"

export const SERVERS: Record<string, string> = {
  stage: "https://stage.api.center.mudita.com/.netlify/functions",
  prod: "https://api.center.mudita.com/.netlify/functions",
}

/** A server alias (stage, prod) or a release server base URL. */
export const resolveServerUrl = (server: string) => {
  const url = SERVERS[server] ?? server
  if (!/^https?:\/\//.test(url)) {
    throw new McdError(
      `Unknown server "${server}": use ${Object.keys(SERVERS).join(", ")} or a URL`
    )
  }
  return url
}

/** Stored in manifests as `published_by`; deliberately not a personal name. */
export const getActor = () =>
  process.env.GITHUB_ACTIONS === "true" ? "github-actions" : "cli"
