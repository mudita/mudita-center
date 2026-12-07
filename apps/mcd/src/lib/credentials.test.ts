/**
 * Copyright (c) Mudita sp. z o.o. All rights reserved.
 * For licensing, see https://github.com/mudita/mudita-center/blob/master/LICENSE.md
 */

import { resolveDefaultProfile } from "./credentials"

const CONFIG =
  "[default]\nregion = eu-central-1\n\n[profile mudita-releases]\nsso_session = mudita\n"

describe("resolveDefaultProfile", () => {
  it("uses AWS_PROFILE when it is set", () => {
    expect(resolveDefaultProfile({ AWS_PROFILE: "other" }, CONFIG)).toBe(
      "other"
    )
  })

  it("uses the configured SSO profile without AWS_PROFILE", () => {
    expect(resolveDefaultProfile({}, CONFIG)).toBe("mudita-releases")
  })

  it("has no profile when the SSO profile is not configured", () => {
    expect(resolveDefaultProfile({}, "[default]\n")).toBeUndefined()
  })

  it("has no profile in CI", () => {
    expect(
      resolveDefaultProfile({ GITHUB_ACTIONS: "true" }, CONFIG)
    ).toBeUndefined()
    expect(resolveDefaultProfile({ CI: "true" }, CONFIG)).toBeUndefined()
  })
})
