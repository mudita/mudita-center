/**
 * Copyright (c) Mudita sp. z o.o. All rights reserved.
 * For licensing, see https://github.com/mudita/mudita-center/blob/master/LICENSE.md
 */

import {
  ChangeEvent,
  FunctionComponent,
  KeyboardEvent,
  PointerEvent,
  ReactNode,
  useEffect,
  useRef,
  useState,
} from "react"
import styled, { css } from "styled-components"
import { SliderTestIds } from "app-theme/models"
import { Typography } from "../../typography/typography"
import {
  getSliderFilledSegments,
  getSliderNearestValue,
  getSliderPosition,
  getSliderStepsCount,
  SLIDER_MAX_SEGMENTS,
  snapSliderValue,
} from "./slider.helpers"

const VALUE_KEYS = [
  "ArrowLeft",
  "ArrowRight",
  "ArrowUp",
  "ArrowDown",
  "PageUp",
  "PageDown",
  "Home",
  "End",
]

export interface SliderProps {
  /** Lowest value, as provided by the data source. */
  min: number
  /** Highest value, as provided by the data source. */
  max: number
  /** Distance between two consecutive values. Defaults to 1. */
  step?: number
  /** Current (controlled) value. */
  value: number
  /** Called on every step while the user moves the handle. */
  onChange: (value: number) => void
  /** Called once the user releases the handle or finishes a key press. */
  onChangeEnd?: (value: number) => void
  disabled?: boolean
  /** Formats the min, max, current and hover value labels. */
  formatValue?: (value: number) => ReactNode
  /** Shows, above the track, the value a click under the pointer would set. Defaults to true. */
  showHoverValue?: boolean
  className?: string
  "aria-label"?: string
  "data-testid"?: string
}

export const Slider: FunctionComponent<SliderProps> = ({
  min,
  max,
  step = 1,
  value,
  onChange,
  onChangeEnd,
  disabled,
  formatValue = String,
  showHoverValue = true,
  className,
  "aria-label": ariaLabel,
  "data-testid": dataTestId,
}) => {
  const currentValue = snapSliderValue(value, min, max, step)
  const stepsCount = getSliderStepsCount(min, max, step)
  const segmented = stepsCount > 0 && stepsCount <= SLIDER_MAX_SEGMENTS
  const filledSegments = getSliderFilledSegments(currentValue, min, max, step)
  const position = getSliderPosition(currentValue, min, max)
  const showValueLabel = currentValue !== min && currentValue !== max

  const inputRef = useRef<HTMLInputElement>(null)
  const [hovered, setHovered] = useState(false)
  const [pressed, setPressed] = useState(false)
  const [hoverTarget, setHoverTarget] = useState<number>()

  useEffect(() => {
    if (!pressed) return
    const release = () => setPressed(false)
    window.addEventListener("pointerup", release)
    window.addEventListener("pointercancel", release)
    return () => {
      window.removeEventListener("pointerup", release)
      window.removeEventListener("pointercancel", release)
    }
  }, [pressed])

  // The value a native press at the pointer would set: the nearest one.
  const getPointerValue = (clientX: number) => {
    const input = inputRef.current
    if (!input) return undefined
    const rect = input.getBoundingClientRect()
    const thumbSize = rect.height
    const trackWidth = rect.width - thumbSize
    if (trackWidth <= 0) return undefined
    const pointerPosition = (clientX - rect.left - thumbSize / 2) / trackWidth
    return getSliderNearestValue(pointerPosition, min, max, step)
  }

  const clearHover = () => {
    setHovered(false)
    setHoverTarget(undefined)
  }

  const handleControlPointerMove = (event: PointerEvent<HTMLDivElement>) => {
    if (disabled || event.pointerType === "touch") return
    setHovered(true)
    setHoverTarget(getPointerValue(event.clientX))
  }

  const handleControlPointerDown = (event: PointerEvent<HTMLDivElement>) => {
    if (disabled || event.button !== 0) return
    setPressed(true)
  }

  const preview =
    !disabled && hovered && !pressed && hoverTarget !== undefined
      ? hoverTarget
      : undefined
  const previewSegments =
    preview === undefined
      ? filledSegments
      : getSliderFilledSegments(preview, min, max, step)
  const showHoverLabel =
    showHoverValue &&
    preview !== undefined &&
    preview !== currentValue &&
    preview !== min &&
    preview !== max

  const getSegmentState = (index: number): SegmentState => {
    if (index < filledSegments) {
      return index >= previewSegments ? "removing" : "filled"
    }
    return index < previewSegments ? "adding" : "empty"
  }

  const handleChange = (event: ChangeEvent<HTMLInputElement>) => {
    const nextValue = Number(event.target.value)
    if (nextValue !== currentValue) {
      onChange(nextValue)
    }
  }

  const handlePointerUp = (event: PointerEvent<HTMLInputElement>) => {
    onChangeEnd?.(Number(event.currentTarget.value))
  }

  const handleKeyUp = (event: KeyboardEvent<HTMLInputElement>) => {
    if (VALUE_KEYS.includes(event.key)) {
      onChangeEnd?.(Number(event.currentTarget.value))
    }
  }

  return (
    <Wrapper className={className} data-testid={dataTestId}>
      <Labels>
        <Label $position={0} data-testid={SliderTestIds.MinLabel}>
          <Typography.P5 color={"grey2"}>{formatValue(min)}</Typography.P5>
        </Label>
        {showValueLabel && (
          <Label $position={position} data-testid={SliderTestIds.ValueLabel}>
            <Typography.P5 color={"black"}>
              {formatValue(currentValue)}
            </Typography.P5>
          </Label>
        )}
        {showHoverLabel && (
          <Label
            $position={getSliderPosition(preview, min, max)}
            data-testid={SliderTestIds.HoverValueLabel}
          >
            <Typography.P5 color={"grey3"}>
              {formatValue(preview)}
            </Typography.P5>
          </Label>
        )}
        <Label $position={1} data-testid={SliderTestIds.MaxLabel}>
          <Typography.P5 color={"grey2"}>{formatValue(max)}</Typography.P5>
        </Label>
      </Labels>
      <Control
        onPointerEnter={handleControlPointerMove}
        onPointerMove={handleControlPointerMove}
        onPointerLeave={clearHover}
        onPointerDown={handleControlPointerDown}
      >
        <Track $disabled={disabled}>
          {segmented ? (
            Array.from({ length: stepsCount }, (_, index) => (
              <Segment
                key={index}
                data-state={getSegmentState(index)}
                $state={getSegmentState(index)}
              />
            ))
          ) : (
            <ContinuousTrack>
              <ContinuousFill style={{ width: `${position * 100}%` }} />
            </ContinuousTrack>
          )}
        </Track>
        <Input
          ref={inputRef}
          $pressed={pressed}
          type="range"
          min={min}
          max={max}
          step={step > 0 ? step : 1}
          value={currentValue}
          disabled={disabled}
          aria-label={ariaLabel}
          onChange={handleChange}
          onPointerUp={handlePointerUp}
          onKeyUp={handleKeyUp}
          data-testid={SliderTestIds.Input}
        />
      </Control>
    </Wrapper>
  )
}

const THUMB_SIZE = "2.4rem"
const TRACK_HEIGHT = "0.8rem"

// Native range inputs move the thumb centre between half a thumb from each
// edge, so the track and labels are inset by the same amount to line up.
const thumbOffset = (position: number) =>
  `calc(${THUMB_SIZE} / 2 + (100% - ${THUMB_SIZE}) * ${position})`

const Wrapper = styled.div`
  display: flex;
  flex-direction: column;
  width: 100%;
`

const Labels = styled.div`
  position: relative;
  height: ${({ theme }) => theme.app.lineHeight.paragraph5};
`

const Label = styled.div<{ $position: number }>`
  position: absolute;
  top: 0;
  left: ${({ $position }) => thumbOffset($position)};
  transform: translateX(-50%);
  white-space: nowrap;
`

const Control = styled.div`
  position: relative;
  height: ${THUMB_SIZE};
`

const Track = styled.div<{ $disabled?: boolean }>`
  position: absolute;
  top: 50%;
  left: calc(${THUMB_SIZE} / 2);
  right: calc(${THUMB_SIZE} / 2);
  height: ${TRACK_HEIGHT};
  transform: translateY(-50%);
  display: flex;
  flex-direction: row;
  gap: 0.2rem;
  pointer-events: none;
  opacity: ${({ $disabled }) => ($disabled ? 0.5 : 1)};
`

type SegmentState = "filled" | "empty" | "adding" | "removing"

// Hover, drag and focus states are not in Figma; they are kept subtle and use
// Center tokens. On hover, segments that a click would fill get a grey3
// border, and filled segments that it would empty are dimmed. The pressed
// thumb gets the grey5 background of Button secondary, keyboard focus is a
// black border like text inputs.
const stateTransition = css`
  transition-property: background-color, border-color, opacity;
  transition-duration: ${({ theme }) =>
    theme.app.constants.buttonTransitionDuration}ms;
`

const segmentColor = (state: SegmentState) => css`
  background-color: ${({ theme }) =>
    state === "filled" || state === "removing"
      ? theme.app.color.grey1
      : theme.app.color.grey5};
  border-color: ${({ theme }) =>
    ({
      filled: theme.app.color.grey1,
      removing: theme.app.color.grey1,
      adding: theme.app.color.grey3,
      empty: theme.app.color.grey4,
    })[state]};
  opacity: ${state === "removing" ? 0.8 : 1};
`

const emptyStyles = css`
  background-color: ${({ theme }) => theme.app.color.grey5};
  border-color: ${({ theme }) => theme.app.color.grey4};
`

// Only the ends of the whole track are rounded.
const Segment = styled.div<{ $state: SegmentState }>`
  flex: 1;
  border: 0.1rem solid;
  ${({ $state }) => segmentColor($state)};
  ${stateTransition};

  &:first-child {
    border-top-left-radius: ${({ theme }) => theme.app.radius.sm};
    border-bottom-left-radius: ${({ theme }) => theme.app.radius.sm};
  }

  &:last-child {
    border-top-right-radius: ${({ theme }) => theme.app.radius.sm};
    border-bottom-right-radius: ${({ theme }) => theme.app.radius.sm};
  }
`

const ContinuousTrack = styled.div`
  flex: 1;
  overflow: hidden;
  border: 0.1rem solid;
  border-radius: ${({ theme }) => theme.app.radius.sm};
  ${emptyStyles};
`

const ContinuousFill = styled.div`
  height: 100%;
  background-color: ${({ theme }) => theme.app.color.grey1};
`

const thumbStyles = css<{ $pressed: boolean }>`
  box-sizing: border-box;
  width: ${THUMB_SIZE};
  height: ${THUMB_SIZE};
  border-radius: 50%;
  border: 0.15rem solid ${({ theme }) => theme.app.color.grey1};
  background-color: ${({ theme, $pressed }) =>
    $pressed ? theme.app.color.grey5 : theme.app.color.white};
  cursor: pointer;
  ${stateTransition};
`

const focusThumbStyles = css`
  border: 0.2rem solid ${({ theme }) => theme.app.color.black};
`

const Input = styled.input<{ $pressed: boolean }>`
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  margin: 0;
  background: transparent;
  appearance: none;
  cursor: pointer;

  &::-webkit-slider-runnable-track {
    height: 100%;
    background: transparent;
  }

  &::-webkit-slider-thumb {
    appearance: none;
    ${thumbStyles};
  }

  &::-moz-range-thumb {
    ${thumbStyles};
  }

  &:focus {
    outline: none;
  }

  &:focus-visible::-webkit-slider-thumb {
    ${focusThumbStyles};
  }

  &:focus-visible::-moz-range-thumb {
    ${focusThumbStyles};
  }

  &:disabled {
    cursor: not-allowed;

    &::-webkit-slider-thumb {
      cursor: not-allowed;
      border-color: ${({ theme }) => theme.app.color.grey3};
    }
  }
`
