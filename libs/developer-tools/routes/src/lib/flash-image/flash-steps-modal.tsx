/**
 * Copyright (c) Mudita sp. z o.o. All rights reserved.
 * For licensing, see https://github.com/mudita/mudita-center/blob/master/LICENSE.md
 */

import { FunctionComponent } from "react"
import styled, { css } from "styled-components"
import { ButtonType, IconType } from "app-theme/models"
import { Button, Modal, ProgressBar } from "app-theme/ui"
import { platform } from "app-utils/common"
import { Platform } from "app-utils/models"
import { FlashFlowState, FlashStep } from "./use-flash-image-flow"

const steps: Record<FlashStep, string> = {
  [FlashStep.SwitchToMsc]: "Switch the device to mass storage",
  [FlashStep.PrepareImage]: "Prepare the image",
  [FlashStep.WriteImage]:
    platform === Platform.windows
      ? "Confirm the administrator prompt and write the image"
      : "Confirm the administrator password and write the image",
  [FlashStep.Restart]: "Restart the device",
}

const stepList = Object.values(FlashStep).filter(
  (step): step is FlashStep => typeof step === "number"
)

const actionHints = {
  "manual-msc":
    "This version cannot switch to mass storage by itself. Switch the Harmony to mass storage mode by hand; flashing goes on when it connects.",
  terminal:
    "Switch to the Terminal opened in the background, press Enter and type your computer password twice when asked.",
  "back-button":
    "Press the back button on the Harmony to finish writing the image.",
}

interface Props {
  state: FlashFlowState
  onConfirm: VoidFunction
  onClose: VoidFunction
}

export const FlashStepsModal: FunctionComponent<Props> = ({
  state,
  onConfirm,
  onClose,
}) => {
  if (state.status === "idle") {
    return null
  }
  const current =
    state.status === "running"
      ? state.step
      : state.status === "done"
        ? stepList.length
        : -1

  const title = {
    confirm: `Flash ${state.label}?`,
    running: `Flashing ${state.label}`,
    done: `${state.label} flashed`,
    failed: `Flashing ${state.label} failed`,
  }[state.status]

  return (
    <Modal opened>
      <Modal.TitleIcon type={IconType.RecoveryMode} />
      <Modal.Title>{title}</Modal.Title>
      <Steps data-testid="developer-tools-flash-steps">
        {stepList.map((step) => (
          <Step
            key={step}
            $state={
              step < current ? "done" : step === current ? "current" : "next"
            }
          >
            <StepNumber>{step < current ? "✓" : step + 1}</StepNumber>
            {steps[step]}
          </Step>
        ))}
      </Steps>
      {state.status === "running" && (
        <>
          {state.progress !== undefined && state.progress < 100 && (
            <ProgressBar value={state.progress} />
          )}
          {state.action && <Hint>{actionHints[state.action]}</Hint>}
          <Warning>Do not disconnect the device.</Warning>
        </>
      )}
      {state.status === "confirm" && (
        <Warning>All data on the device is erased.</Warning>
      )}
      {state.status === "done" && (
        <Hint>
          Hold the light button to turn the Harmony on, then finish the
          onboarding on it.
        </Hint>
      )}
      {state.status === "failed" && <Warning>{state.error}</Warning>}
      {state.status === "confirm" ? (
        <Modal.Buttons>
          <Button type={ButtonType.Secondary} onClick={onClose}>
            Cancel
          </Button>
          <Button
            type={ButtonType.Primary}
            onClick={onConfirm}
            data-testid="developer-tools-flash-confirm"
          >
            Flash
          </Button>
        </Modal.Buttons>
      ) : (
        // A single button: Modal.Buttons counts empty children too, so none is passed here.
        <Modal.Buttons>
          <Button type={ButtonType.Secondary} onClick={onClose}>
            {state.status === "running" ? "Cancel" : "Close"}
          </Button>
        </Modal.Buttons>
      )}
    </Modal>
  )
}

const Steps = styled.ol`
  display: flex;
  flex-direction: column;
  gap: 1.2rem;
  margin: 0;
  padding: 0;
  list-style: none;
  align-self: stretch;
`

const StepNumber = styled.span`
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 2.4rem;
  height: 2.4rem;
  border-radius: 50%;
  flex-shrink: 0;
  font-size: 1.2rem;
  font-weight: ${({ theme }) => theme.app.fontWeight.bold};
  border: 0.1rem solid currentColor;
`

const Step = styled.li<{ $state: "done" | "current" | "next" }>`
  display: flex;
  align-items: center;
  gap: 1.2rem;
  font-size: 1.4rem;
  color: ${({ theme }) => theme.app.color.grey2};

  ${({ $state, theme }) =>
    $state !== "next" &&
    css`
      color: ${theme.app.color.black};
    `}

  ${({ $state, theme }) =>
    $state === "current" &&
    css`
      font-weight: ${theme.app.fontWeight.bold};

      ${StepNumber} {
        background: ${theme.app.color.black};
        border-color: ${theme.app.color.black};
        color: ${theme.app.color.white};
      }
    `}
`

const Hint = styled.p`
  margin: 0;
  align-self: stretch;
  font-size: 1.4rem;
  color: ${({ theme }) => theme.app.color.black};
`

const Warning = styled.p`
  margin: 0;
  align-self: stretch;
  font-size: 1.2rem;
  color: ${({ theme }) => theme.app.color.grey2};
`
