/**
 * Copyright (c) Mudita sp. z o.o. All rights reserved.
 * For licensing, see https://github.com/mudita/mudita-center/blob/master/LICENSE.md
 */

import {
  getSliderFilledSegments,
  getSliderNearestValue,
  getSliderPointerTarget,
  getSliderPosition,
  getSliderStepsCount,
  snapSliderValue,
} from "./slider.helpers"

describe("getSliderStepsCount", () => {
  it.each([
    [1, 10, 1, 9],
    [0, 100, 10, 10],
    [1, 3, 1, 2],
    [0, 10, 3, 3],
    [0, 1, 0.1, 10],
    [5, 5, 1, 0],
    [10, 1, 1, 0],
  ])("min %p, max %p, step %p gives %p steps", (min, max, step, expected) => {
    expect(getSliderStepsCount(min, max, step)).toBe(expected)
  })

  it("treats a non-positive step as 1", () => {
    expect(getSliderStepsCount(1, 10, 0)).toBe(9)
    expect(getSliderStepsCount(1, 10, -2)).toBe(9)
  })
})

describe("snapSliderValue", () => {
  it.each([
    [6, 1, 10, 1, 6],
    [6.4, 1, 10, 1, 6],
    [6.6, 1, 10, 1, 7],
    [-5, 1, 10, 1, 1],
    [42, 1, 10, 1, 10],
    [44, 0, 100, 10, 40],
    [45, 0, 100, 10, 50],
    [10, 0, 10, 3, 9],
    [7, 5, 5, 1, 5],
  ])(
    "value %p in %p–%p step %p snaps to %p",
    (value, min, max, step, expected) => {
      expect(snapSliderValue(value, min, max, step)).toBe(expected)
    }
  )
})

describe("getSliderPosition", () => {
  it.each([
    [1, 1, 10, 0],
    [10, 1, 10, 1],
    [50, 0, 100, 0.5],
    [-1, 0, 100, 0],
    [101, 0, 100, 1],
    [5, 5, 5, 0],
  ])("value %p in %p–%p is at %p", (value, min, max, expected) => {
    expect(getSliderPosition(value, min, max)).toBe(expected)
  })
})

describe("getSliderFilledSegments", () => {
  it.each([
    [1, 1, 10, 1, 0],
    [6, 1, 10, 1, 5],
    [10, 1, 10, 1, 9],
    [30, 0, 100, 10, 3],
    [12, 0, 10, 3, 3],
  ])(
    "value %p in %p–%p step %p fills %p segments",
    (value, min, max, step, expected) => {
      expect(getSliderFilledSegments(value, min, max, step)).toBe(expected)
    }
  )
})

describe("getSliderPointerTarget", () => {
  const base = { value: 6, min: 1, max: 10, step: 1, segmented: true }
  // 9 segments; segment n (1-based) spans positions (n-1)/9 .. n/9

  it.each([
    ["start of the 7th segment", (6 + 0.1) / 9, 8],
    ["end of the 7th segment", (6 + 0.9) / 9, 8],
    ["the 6th segment, right after the handle", (5 + 0.1) / 9, 7],
    ["the last segment", (8 + 0.5) / 9, 10],
    ["beyond the end of the track", 1.2, 10],
  ])("fills up to the end of an empty segment: %s", (_, position, expected) => {
    expect(getSliderPointerTarget({ ...base, position })).toBe(expected)
  })

  it.each([
    ["end of the 3rd segment", (2 + 0.9) / 9, 3],
    ["start of the 3rd segment", (2 + 0.1) / 9, 3],
    ["the 5th segment, right before the handle", (4 + 0.9) / 9, 5],
    ["the first segment", 0.05, 1],
    ["before the start of the track", -0.2, 1],
  ])("empties a filled segment from its start: %s", (_, position, expected) => {
    expect(getSliderPointerTarget({ ...base, position })).toBe(expected)
  })

  it("respects min and step", () => {
    // 0–100 step 10: 10 segments, value 40 fills 4
    const params = { value: 40, min: 0, max: 100, step: 10, segmented: true }
    expect(getSliderPointerTarget({ ...params, position: 0.61 })).toBe(70)
    expect(getSliderPointerTarget({ ...params, position: 0.15 })).toBe(10)
  })

  it("uses the nearest value without segments", () => {
    const params = { value: 35, min: 0, max: 100, step: 1, segmented: false }
    expect(getSliderPointerTarget({ ...params, position: 0.704 })).toBe(70)
    expect(getSliderPointerTarget({ ...params, position: 0.706 })).toBe(71)
  })

  it("returns min for an empty range", () => {
    expect(
      getSliderPointerTarget({
        position: 0.5,
        value: 5,
        min: 5,
        max: 5,
        step: 1,
        segmented: true,
      })
    ).toBe(5)
  })
})

describe("getSliderNearestValue", () => {
  it.each([
    [0, 1],
    [0.5, 6],
    [(9.4 - 1) / 9, 9],
    [1.5, 10],
  ])("position %p gives %p", (position, expected) => {
    expect(getSliderNearestValue(position, 1, 10, 1)).toBe(expected)
  })
})
