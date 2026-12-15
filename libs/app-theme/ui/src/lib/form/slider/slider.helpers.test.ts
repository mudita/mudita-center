/**
 * Copyright (c) Mudita sp. z o.o. All rights reserved.
 * For licensing, see https://github.com/mudita/mudita-center/blob/master/LICENSE.md
 */

import {
  getSliderFilledSegments,
  getSliderNearestValue,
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
