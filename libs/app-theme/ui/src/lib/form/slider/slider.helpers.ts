/**
 * Copyright (c) Mudita sp. z o.o. All rights reserved.
 * For licensing, see https://github.com/mudita/mudita-center/blob/master/LICENSE.md
 */

// Above this number of steps the gaps between segments become unreadable,
// so the track is drawn as one continuous bar instead.
export const SLIDER_MAX_SEGMENTS = 20

const EPSILON = 1e-9

const normalizeStep = (step: number) => (step > 0 ? step : 1)

/**
 * Number of steps (segments) between `min` and the last value reachable
 * with the given `step`. Returns 0 for an empty or inverted range.
 */
export const getSliderStepsCount = (min: number, max: number, step: number) => {
  if (max <= min) {
    return 0
  }
  return Math.floor((max - min) / normalizeStep(step) + EPSILON)
}

/**
 * Snaps `value` to the nearest step counted from `min` and clamps it to the
 * reachable range, mirroring what a native range input does.
 */
export const snapSliderValue = (
  value: number,
  min: number,
  max: number,
  step: number
) => {
  const safeStep = normalizeStep(step)
  const stepsCount = getSliderStepsCount(min, max, safeStep)
  const stepIndex = Math.round((value - min) / safeStep)
  const clampedIndex = Math.min(Math.max(stepIndex, 0), stepsCount)
  return min + clampedIndex * safeStep
}

/**
 * Position of `value` within the range, as a fraction from 0 to 1.
 */
export const getSliderPosition = (value: number, min: number, max: number) => {
  if (max <= min) {
    return 0
  }
  const position = (value - min) / (max - min)
  return Math.min(Math.max(position, 0), 1)
}

/**
 * Number of filled segments for `value`.
 */
export const getSliderFilledSegments = (
  value: number,
  min: number,
  max: number,
  step: number
) => {
  const snapped = snapSliderValue(value, min, max, step)
  return Math.round((snapped - min) / normalizeStep(step))
}

/**
 * Value nearest to the pointer position, as a native range input sets it.
 */
export const getSliderNearestValue = (
  position: number,
  min: number,
  max: number,
  step: number
) => snapSliderValue(min + position * (max - min), min, max, step)
