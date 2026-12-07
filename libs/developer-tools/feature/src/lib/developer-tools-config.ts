/**
 * Copyright (c) Mudita sp. z o.o. All rights reserved.
 * For licensing, see https://github.com/mudita/mudita-center/blob/master/LICENSE.md
 */

// Developer tools are built into development and feature branch builds only (and local runs).
export const isDeveloperToolsEnabled = () =>
  import.meta.env.DEV || import.meta.env.VITE_DEVELOPER_TOOLS_ENABLED === "true"

// developer-releases in mudita-center-server: channels and versions published with mcd.
export const getDeveloperReleasesUrl = () =>
  `${import.meta.env.VITE_MUDITA_CENTER_SERVER_URL}/developer-releases`

const TOKEN_KEY = "developer-tools-token"

// The personal developer token, saved on this computer; VITE_DEVELOPER_TOOLS_TOKEN is a fallback for local runs.
export const getDeveloperToken = () =>
  localStorage.getItem(TOKEN_KEY) ??
  import.meta.env.VITE_DEVELOPER_TOOLS_TOKEN ??
  ""

export const setDeveloperToken = (token: string) => {
  if (token) {
    localStorage.setItem(TOKEN_KEY, token)
  } else {
    localStorage.removeItem(TOKEN_KEY)
  }
}
