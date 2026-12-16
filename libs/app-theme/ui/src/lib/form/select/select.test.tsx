/**
 * Copyright (c) Mudita sp. z o.o. All rights reserved.
 * For licensing, see https://github.com/mudita/mudita-center/blob/master/LICENSE.md
 */

/**
 * @jest-environment jsdom
 */

import { fireEvent, render, screen } from "@testing-library/react"
import { ThemeProvider } from "styled-components"
import { theme } from "app-theme/utils"
import { SelectTestIds } from "app-theme/models"
import { Select, SelectProps } from "./select"

jest.mock("app-localize/utils", () => ({
  formatMessage: ({ id }: { id: string }) => id,
}))

jest.mock("../../icon/icon", () => {
  const React = require("react")
  const Icon = ({ type }: { type: string }) =>
    React.createElement("span", { "data-testid": `icon-${type}` })
  Icon.getSize = () => "2.4rem"
  return { Icon }
})

const items = [5, 10, 15, 20, 30]

const renderSelect = (props: Partial<SelectProps<number>> = {}) => {
  const onChange = jest.fn()
  render(
    <ThemeProvider theme={theme}>
      <Select
        items={items}
        value={10}
        onChange={onChange}
        formatItem={(item) => `${item} minutes`}
        {...props}
      />
    </ThemeProvider>
  )
  return { onChange, field: screen.getByTestId(SelectTestIds.Field) }
}

const getOptions = () => screen.getAllByTestId(SelectTestIds.Option)

describe("Select", () => {
  it("shows the formatted value and keeps the list closed", () => {
    const { field } = renderSelect()

    expect(field.textContent).toContain("10 minutes")
    expect(field.getAttribute("aria-expanded")).toBe("false")
    expect(screen.queryByTestId(SelectTestIds.List)).toBeNull()
  })

  it("opens on click and marks the selected option", () => {
    const { field } = renderSelect()

    fireEvent.click(field)

    const options = getOptions()
    expect(options).toHaveLength(items.length)
    expect(options[1].getAttribute("aria-selected")).toBe("true")
    expect(
      options[1].querySelector('[data-testid="icon-check"]')
    ).not.toBeNull()
    expect(options[0].getAttribute("aria-selected")).toBe("false")
    expect(field.getAttribute("aria-activedescendant")).toBe(options[1].id)
  })

  it("selects an option on click and closes the list", () => {
    const { field, onChange } = renderSelect()

    fireEvent.click(field)
    fireEvent.click(getOptions()[3])

    expect(onChange).toHaveBeenCalledWith(20)
    expect(screen.queryByTestId(SelectTestIds.List)).toBeNull()
  })

  it("does not call onChange when the selected option is chosen again", () => {
    const { field, onChange } = renderSelect()

    fireEvent.click(field)
    fireEvent.click(getOptions()[1])

    expect(onChange).not.toHaveBeenCalled()
  })

  it("supports the keyboard", () => {
    const { field, onChange } = renderSelect()

    fireEvent.keyDown(field, { key: "ArrowDown" })
    expect(screen.getByTestId(SelectTestIds.List)).toBeTruthy()

    fireEvent.keyDown(field, { key: "ArrowDown" })
    fireEvent.keyDown(field, { key: "ArrowDown" })
    expect(field.getAttribute("aria-activedescendant")).toBe(getOptions()[3].id)

    fireEvent.keyDown(field, { key: "Home" })
    expect(field.getAttribute("aria-activedescendant")).toBe(getOptions()[0].id)

    fireEvent.keyDown(field, { key: "Enter" })
    expect(onChange).toHaveBeenCalledWith(5)
    expect(screen.queryByTestId(SelectTestIds.List)).toBeNull()
  })

  it("closes on Escape without changing the value", () => {
    const { field, onChange } = renderSelect()

    fireEvent.keyDown(field, { key: "Enter" })
    fireEvent.keyDown(field, { key: "End" })
    fireEvent.keyDown(field, { key: "Escape" })

    expect(onChange).not.toHaveBeenCalled()
    expect(screen.queryByTestId(SelectTestIds.List)).toBeNull()
  })

  it("closes on a click outside", () => {
    const { field } = renderSelect()

    fireEvent.click(field)
    fireEvent.mouseDown(document.body)

    expect(screen.queryByTestId(SelectTestIds.List)).toBeNull()
  })

  it("does not open when disabled", () => {
    const { field } = renderSelect({ disabled: true })

    fireEvent.click(field)
    fireEvent.keyDown(field, { key: "ArrowDown" })

    expect(screen.queryByTestId(SelectTestIds.List)).toBeNull()
  })

  it("shows the placeholder when there is no value", () => {
    const { field } = renderSelect({ value: undefined, placeholder: "Choose" })

    expect(field.textContent).toContain("Choose")
  })

  it("puts a leading number in its own column and keeps the readable text", () => {
    const { field } = renderSelect({ alignLeadingNumbers: true })

    expect(field.textContent).toContain("10 minutes")
    expect(field.querySelectorAll("p")[0].textContent).toBe("10")
  })
})
