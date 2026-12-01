/**
 * Copyright (c) Mudita sp. z o.o. All rights reserved.
 * For licensing, see https://github.com/mudita/mudita-center/blob/master/LICENSE.md
 */

import { supportsContactsDuplicates } from "./supports-contacts-duplicates"

describe("supportsContactsDuplicates", () => {
  it.each(["1.0.1", "1.1.0", "2.0.0"])("is true for %s", (version) => {
    expect(supportsContactsDuplicates(version)).toBe(true)
  })

  it.each(["1.0.0", "0.9.9"])("is false for %s", (version) => {
    expect(supportsContactsDuplicates(version)).toBe(false)
  })

  it("is false when the device reports no version", () => {
    expect(supportsContactsDuplicates(undefined)).toBe(false)
    expect(supportsContactsDuplicates("")).toBe(false)
  })

  it("is false for a version it cannot read", () => {
    // Fails towards hiding the feature rather than promising one that may
    // not be there.
    expect(supportsContactsDuplicates("not-a-version")).toBe(false)
  })
})
