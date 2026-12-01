/**
 * Copyright (c) Mudita sp. z o.o. All rights reserved.
 * For licensing, see https://github.com/mudita/mudita-center/blob/master/LICENSE.md
 */

/**
 * @jest-environment jsdom
 */

import { type PropsWithChildren } from "react"
import { fireEvent, render, screen } from "@testing-library/react"
import { ImportCompleteModal } from "./import-complete-modal"

jest.mock("app-localize/utils", () => ({
  defineMessages: (messages: object) => messages,
  formatMessage: ({ id }: { id: string }) => id,
}))

jest.mock("app-theme/models", () => ({
  ButtonType: { Primary: "primary", Secondary: "secondary" },
  IconType: { Confirm: "confirm" },
}))

jest.mock("app-theme/ui", () => {
  const React = require("react")

  const Modal = ({
    children,
    opened,
  }: PropsWithChildren<{ opened: boolean }>) =>
    opened ? React.createElement("div", null, children) : null

  Modal.CloseButton = () => null
  Modal.TitleIcon = () => null
  Modal.Title = ({ message }: { message: string }) =>
    React.createElement("h1", null, message)
  Modal.Buttons = ({ children }: PropsWithChildren) =>
    React.createElement("div", { "data-testid": "buttons" }, children)

  return {
    Modal,
    Button: ({ message, onClick }: { message: string; onClick: VoidFunction }) =>
      React.createElement("button", { onClick }, message),
    Typography: {
      P1: ({ message }: { message: string }) =>
        React.createElement("p", null, message),
    },
  }
})

const DUPLICATES = "apiDevice.contacts.import.completeModal.duplicatesDetected"
const NO_DUPLICATES =
  "apiDevice.contacts.import.completeModal.noDuplicatesDetected"
const MANAGE = "apiDevice.contacts.import.completeModal.manageDuplicatesButton"

const renderModal = (duplicatesCount?: number) => {
  const onManageDuplicates = jest.fn()

  render(
    <ImportCompleteModal
      opened
      contactsCount={5}
      duplicatesCount={duplicatesCount}
      onClose={jest.fn()}
      onManageDuplicates={onManageDuplicates}
    />
  )

  return { onManageDuplicates }
}

describe("ImportCompleteModal", () => {
  it("says nothing about duplicates when the check could not run", () => {
    // Undefined means nobody looked. Claiming there are none would be a
    // statement about something never checked.
    renderModal(undefined)

    expect(screen.queryByText(NO_DUPLICATES)).toBeNull()
    expect(screen.queryByText(DUPLICATES)).toBeNull()
    expect(screen.queryByText(MANAGE)).toBeNull()
  })

  it("reports none found when the check ran and found none", () => {
    renderModal(0)

    expect(screen.getByText(NO_DUPLICATES)).toBeDefined()
    expect(screen.queryByText(MANAGE)).toBeNull()
  })

  it("offers to manage them when the check found some", () => {
    const { onManageDuplicates } = renderModal(3)

    expect(screen.getByText(DUPLICATES)).toBeDefined()

    fireEvent.click(screen.getByText(MANAGE))

    expect(onManageDuplicates).toHaveBeenCalledTimes(1)
  })
})
