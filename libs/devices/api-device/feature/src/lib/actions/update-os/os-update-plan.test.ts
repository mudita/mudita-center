/**
 * Copyright (c) Mudita sp. z o.o. All rights reserved.
 * For licensing, see https://github.com/mudita/mudita-center/blob/master/LICENSE.md
 */

import { selectOsUpdateVersions } from "./os-update-plan"

describe("selectOsUpdateVersions", () => {
  it("returns only the latest version when no intermediate version is needed", () => {
    expect(selectOsUpdateVersions("0.1.0", "0.2.0", [])).toEqual(["0.2.0"])
  })

  it("returns nothing when the device is up to date or newer", () => {
    expect(selectOsUpdateVersions("0.2.0", "0.2.0", [])).toEqual([])
    expect(selectOsUpdateVersions("0.3.0", "0.2.0", [])).toEqual([])
  })

  it("puts newer mandatory versions first, in ascending order", () => {
    expect(
      selectOsUpdateVersions("0.1.0", "0.5.0", ["0.4.0", "0.2.0", "0.0.9"])
    ).toEqual(["0.2.0", "0.4.0", "0.5.0"])
  })

  it("skips mandatory versions that are not between the current and latest version", () => {
    expect(
      selectOsUpdateVersions("0.3.0", "0.5.0", ["0.2.0", "0.3.0", "0.5.0"])
    ).toEqual(["0.5.0"])
  })

  it("ignores duplicated mandatory versions", () => {
    expect(
      selectOsUpdateVersions("0.1.0", "0.3.0", ["0.2.0", "0.2.0"])
    ).toEqual(["0.2.0", "0.3.0"])
  })

  it("returns nothing for versions that cannot be compared", () => {
    expect(selectOsUpdateVersions("unknown", "0.2.0", [])).toEqual([])
  })
})
