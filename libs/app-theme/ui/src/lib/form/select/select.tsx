/**
 * Copyright (c) Mudita sp. z o.o. All rights reserved.
 * For licensing, see https://github.com/mudita/mudita-center/blob/master/LICENSE.md
 */

import {
  KeyboardEvent,
  MouseEvent,
  useEffect,
  useId,
  useRef,
  useState,
} from "react"
import styled, { css } from "styled-components"
import {
  IconSize,
  IconType,
  SelectPlacement,
  SelectTestIds,
} from "app-theme/models"
import { Typography } from "../../typography/typography"
import { Icon } from "../../icon/icon"
import {
  getNextHighlightedIndex,
  getSelectListHeight,
  resolveSelectPlacement,
  SELECT_LIST_MAX_HEIGHT,
  SELECT_OPTION_HEIGHT,
} from "./select.helpers"

export interface SelectProps<T> {
  /** Options to choose from, as provided by the data source. */
  items: T[]
  /** Currently selected option. */
  value: T | undefined
  onChange: (item: T) => void
  /** Text displayed for an option, both in the field and in the list. */
  formatItem: (item: T) => string
  /**
   * Puts a leading number (e.g. "5" in "5 minutes") in a right-aligned
   * column, so the rest of the labels line up.
   */
  alignLeadingNumbers?: boolean
  /** Unique key of an option. Defaults to `String(item)`. */
  getItemKey?: (item: T) => string | number
  /** Side on which the list opens. "auto" chooses it based on the available space. */
  placement?: SelectPlacement
  disabled?: boolean
  /** Text displayed in the field when no option is selected. */
  placeholder?: string
  className?: string
  "aria-label"?: string
  "data-testid"?: string
}

const getRootFontSize = () => {
  return parseFloat(getComputedStyle(document.documentElement).fontSize) || 10
}

export const Select = <T,>({
  items,
  value,
  onChange,
  formatItem,
  alignLeadingNumbers,
  getItemKey = String,
  placement = "auto",
  disabled,
  placeholder,
  className,
  "aria-label": ariaLabel,
  "data-testid": dataTestId,
}: SelectProps<T>) => {
  const id = useId()
  const listId = `${id}-list`
  const wrapperRef = useRef<HTMLDivElement>(null)
  const fieldRef = useRef<HTMLButtonElement>(null)
  const listRef = useRef<HTMLUListElement>(null)
  const [opened, setOpened] = useState(false)
  const [highlightedIndex, setHighlightedIndex] = useState(-1)
  const [resolvedPlacement, setResolvedPlacement] =
    useState<Exclude<SelectPlacement, "auto">>("bottom")

  const selectedKey = value === undefined ? undefined : getItemKey(value)
  const selectedIndex = items.findIndex(
    (item) => getItemKey(item) === selectedKey
  )
  const getOptionId = (index: number) => `${id}-option-${index}`

  const open = () => {
    if (disabled || items.length === 0) {
      return
    }
    // The list covers the field, so it may also use the field's own height.
    const rect = fieldRef.current?.getBoundingClientRect()
    setResolvedPlacement(
      resolveSelectPlacement({
        placement,
        spaceAbove: rect?.bottom ?? 0,
        spaceBelow: window.innerHeight - (rect?.top ?? 0),
        listHeight: getSelectListHeight(items.length) * getRootFontSize(),
      })
    )
    setHighlightedIndex(selectedIndex >= 0 ? selectedIndex : 0)
    setOpened(true)
  }

  const close = () => {
    setOpened(false)
    setHighlightedIndex(-1)
  }

  const select = (item: T) => {
    close()
    if (getItemKey(item) !== selectedKey) {
      onChange(item)
    }
  }

  const handleFieldClick = () => {
    if (opened) {
      close()
    } else {
      open()
    }
  }

  const handleKeyDown = (event: KeyboardEvent<HTMLButtonElement>) => {
    if (!opened) {
      if (["ArrowDown", "ArrowUp", "Enter", " "].includes(event.key)) {
        event.preventDefault()
        open()
      }
      return
    }

    switch (event.key) {
      case "Escape":
        event.preventDefault()
        close()
        return
      case "Tab":
        close()
        return
      case "Enter":
      case " ":
        event.preventDefault()
        if (items[highlightedIndex] !== undefined) {
          select(items[highlightedIndex])
        }
        return
    }

    const nextIndex = getNextHighlightedIndex(
      event.key,
      highlightedIndex,
      items.length
    )
    if (nextIndex !== undefined) {
      event.preventDefault()
      setHighlightedIndex(nextIndex)
    }
  }

  const handleListMouseDown = (event: MouseEvent) => {
    // Keeps the focus on the field (also when the scrollbar is dragged),
    // so the list stays open and the keyboard keeps working after a click.
    event.preventDefault()
  }

  useEffect(() => {
    if (!opened) {
      return
    }
    const handleOutsideClick = (event: globalThis.MouseEvent) => {
      if (!wrapperRef.current?.contains(event.target as Node)) {
        setOpened(false)
        setHighlightedIndex(-1)
      }
    }
    document.addEventListener("mousedown", handleOutsideClick)
    return () => {
      document.removeEventListener("mousedown", handleOutsideClick)
    }
  }, [opened])

  useEffect(() => {
    if (!opened || highlightedIndex < 0) {
      return
    }
    const option = listRef.current?.children[highlightedIndex]
    option?.scrollIntoView?.({ block: "nearest" })
  }, [opened, highlightedIndex])

  return (
    <Wrapper ref={wrapperRef} className={className} data-testid={dataTestId}>
      <Field
        ref={fieldRef}
        type="button"
        role="combobox"
        aria-haspopup="listbox"
        aria-expanded={opened}
        aria-controls={listId}
        aria-label={ariaLabel}
        aria-activedescendant={
          opened && highlightedIndex >= 0
            ? getOptionId(highlightedIndex)
            : undefined
        }
        disabled={disabled}
        onClick={handleFieldClick}
        onKeyDown={handleKeyDown}
        onBlur={close}
        data-testid={SelectTestIds.Field}
      >
        {value === undefined ? (
          <Typography.P1 color={"grey3"} lines={1}>
            {placeholder ?? ""}
          </Typography.P1>
        ) : (
          <ItemText
            text={formatItem(value)}
            alignLeadingNumbers={alignLeadingNumbers}
          />
        )}
        <IconSlot>
          <Icon type={IconType.Dropdown} size={IconSize.Medium} />
        </IconSlot>
      </Field>
      {opened && (
        <List
          ref={listRef}
          id={listId}
          role="listbox"
          onMouseDown={handleListMouseDown}
          $placement={resolvedPlacement}
          data-testid={SelectTestIds.List}
        >
          {items.map((item, index) => {
            const selected = index === selectedIndex
            return (
              <Option
                key={getItemKey(item)}
                id={getOptionId(index)}
                role="option"
                aria-selected={selected}
                $highlighted={index === highlightedIndex}
                onMouseEnter={() => setHighlightedIndex(index)}
                onClick={() => select(item)}
                data-testid={SelectTestIds.Option}
              >
                <ItemText
                  text={formatItem(item)}
                  alignLeadingNumbers={alignLeadingNumbers}
                />
                {selected && (
                  <IconSlot>
                    <CheckIcon type={IconType.Check} size={CHECK_ICON_SIZE} />
                  </IconSlot>
                )}
              </Option>
            )
          })}
        </List>
      )}
    </Wrapper>
  )
}

const LEADING_NUMBER = /^(\d+(?:[.,]\d+)?)\s+(.+)$/

// IconType.Check at this size has the geometry of the Figma check
// (12.8 × 10.7 px); its stroke is kept at 2 px, as in Figma.
const CHECK_ICON_SIZE = 2.56

const ItemText = ({
  text,
  alignLeadingNumbers,
}: {
  text: string
  alignLeadingNumbers?: boolean
}) => {
  const match = alignLeadingNumbers ? LEADING_NUMBER.exec(text) : null
  if (!match) {
    return (
      <Typography.P1 color={"grey1"} lines={1}>
        {text}
      </Typography.P1>
    )
  }
  return (
    <ItemTextColumns>
      <LeadingNumber>
        <Typography.P1 color={"grey1"}>{match[1]}</Typography.P1>
      </LeadingNumber>
      <Typography.P1 color={"grey1"} lines={1}>
        {" "}
        {match[2]}
      </Typography.P1>
    </ItemTextColumns>
  )
}

// The space at the start of the label separates the columns (as in Figma)
// and keeps the readable text, e.g. "5 minutes", for assistive technology.
const ItemTextColumns = styled.div`
  display: flex;
  flex-direction: row;
  align-items: center;
  min-width: 0;
  white-space: pre;
`

const LeadingNumber = styled.div`
  flex-shrink: 0;
  min-width: 1.8rem;
  text-align: right;
`

const Wrapper = styled.div`
  position: relative;
  width: 100%;
`

const CheckIcon = styled(Icon)`
  path {
    vector-effect: non-scaling-stroke;
    stroke-width: 2px;
  }
`

const IconSlot = styled.div`
  display: flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
  width: 3.2rem;
  height: 3.2rem;
`

const Field = styled.button`
  display: flex;
  flex-direction: row;
  align-items: center;
  justify-content: space-between;
  width: 100%;
  height: 4rem;
  padding: 0 1.4rem;
  border: 0.1rem solid ${({ theme }) => theme.app.color.grey4};
  border-radius: ${({ theme }) => theme.app.radius.sm};
  background-color: ${({ theme }) => theme.app.color.white};
  cursor: pointer;
  text-align: left;
  transition: border-color 0.15s ease-in-out;

  &:hover,
  &:focus-visible {
    border-color: ${({ theme }) => theme.app.color.grey3};
    outline: none;
  }

  &:disabled {
    cursor: not-allowed;
    background-color: ${({ theme }) => theme.app.color.grey5};
    border-color: ${({ theme }) => theme.app.color.grey4};

    p,
    ${IconSlot} {
      color: ${({ theme }) => theme.app.color.grey3};
    }
  }
`

// The opened list covers the field (Figma): it is attached by its top edge
// to the top of the field, or by its bottom edge to the bottom of the field.
const List = styled.ul<{ $placement: Exclude<SelectPlacement, "auto"> }>`
  position: absolute;
  left: 0;
  right: 0;
  z-index: 10;
  margin: 0;
  padding: 0;
  list-style: none;
  max-height: ${SELECT_LIST_MAX_HEIGHT}rem;
  overflow-y: auto;
  border: 0.1rem solid ${({ theme }) => theme.app.color.grey4};
  border-radius: ${({ theme }) => theme.app.radius.sm};
  background-color: ${({ theme }) => theme.app.color.white};
  box-shadow: 0 1rem 5rem ${({ theme }) => theme.app.color.blackAlpha.light};

  ${({ $placement }) =>
    $placement === "top"
      ? css`
          bottom: 0;
        `
      : css`
          top: 0;
        `}
`

const Option = styled.li<{ $highlighted: boolean }>`
  display: flex;
  flex-direction: row;
  align-items: center;
  justify-content: space-between;
  flex-shrink: 0;
  height: ${SELECT_OPTION_HEIGHT}rem;
  padding: 0 1.2rem 0 1.4rem;
  cursor: pointer;
  background-color: ${({ theme, $highlighted }) =>
    $highlighted ? theme.app.color.grey5 : "transparent"};
`
