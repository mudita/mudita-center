/**
 * Copyright (c) Mudita sp. z o.o. All rights reserved.
 * For licensing, see https://github.com/mudita/mudita-center/blob/master/LICENSE.md
 */

import {
  getNextHighlightedIndex,
  getSelectListHeight,
  resolveSelectPlacement,
  SELECT_LIST_MAX_HEIGHT,
  SELECT_LIST_SPACING,
} from "./select.helpers"

describe("resolveSelectPlacement", () => {
  it("keeps a forced placement", () => {
    expect(
      resolveSelectPlacement({
        placement: "top",
        spaceAbove: 0,
        spaceBelow: 500,
        listHeight: 100,
      })
    ).toBe("top")
    expect(
      resolveSelectPlacement({
        placement: "bottom",
        spaceAbove: 500,
        spaceBelow: 0,
        listHeight: 100,
      })
    ).toBe("bottom")
  })

  it("opens downwards when the list fits below", () => {
    expect(
      resolveSelectPlacement({
        placement: "auto",
        spaceAbove: 800,
        spaceBelow: 200,
        listHeight: 200,
      })
    ).toBe("bottom")
  })

  it("opens upwards when the list does not fit below and there is more space above", () => {
    expect(
      resolveSelectPlacement({
        placement: "auto",
        spaceAbove: 400,
        spaceBelow: 100,
        listHeight: 200,
      })
    ).toBe("top")
  })

  it("opens downwards when it fits on neither side but there is more space below", () => {
    expect(
      resolveSelectPlacement({
        placement: "auto",
        spaceAbove: 100,
        spaceBelow: 150,
        listHeight: 200,
      })
    ).toBe("bottom")
  })
})

describe("getSelectListHeight", () => {
  it("grows with the number of options", () => {
    expect(getSelectListHeight(2)).toBe(8 + SELECT_LIST_SPACING)
  })

  it("is capped by the maximum list height", () => {
    expect(getSelectListHeight(50)).toBe(
      SELECT_LIST_MAX_HEIGHT + SELECT_LIST_SPACING
    )
  })
})

describe("getNextHighlightedIndex", () => {
  it.each([
    ["ArrowDown", 1, 5, 2],
    ["ArrowDown", 4, 5, 4],
    ["ArrowDown", -1, 5, 0],
    ["ArrowUp", 1, 5, 0],
    ["ArrowUp", 0, 5, 0],
    ["ArrowUp", -1, 5, 4],
    ["Home", 3, 5, 0],
    ["PageUp", 3, 5, 0],
    ["End", 1, 5, 4],
    ["PageDown", 1, 5, 4],
    ["Enter", 1, 5, undefined],
    ["ArrowDown", 0, 0, undefined],
  ])("%p from %p with %p options gives %p", (key, current, count, expected) => {
    expect(getNextHighlightedIndex(key, current, count)).toBe(expected)
  })
})
