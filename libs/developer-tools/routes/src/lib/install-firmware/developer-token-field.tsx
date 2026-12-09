/**
 * Copyright (c) Mudita sp. z o.o. All rights reserved.
 * For licensing, see https://github.com/mudita/mudita-center/blob/master/LICENSE.md
 */

import { FormEvent, FunctionComponent, useState } from "react"
import styled from "styled-components"
import { Button } from "app-theme/ui"
import { ButtonSize, ButtonType } from "app-theme/models"
import {
  DeveloperTokenError,
  getDeveloperToken,
  useFirmwareChannelsQuery,
  useSaveDeveloperToken,
} from "developer-tools/feature"

// The personal token that lets developer-releases in mudita-center-server list the versions.
// Shown only while no token is set (in the app or in VITE_DEVELOPER_TOOLS_TOKEN) or the server
// refuses it.
export const DeveloperTokenField: FunctionComponent = () => {
  const saveToken = useSaveDeveloperToken()
  const { error } = useFirmwareChannelsQuery()
  const [isSaved, setIsSaved] = useState(() => Boolean(getDeveloperToken()))
  const [value, setValue] = useState("")
  const isRejected = error instanceof DeveloperTokenError

  if (isSaved && !isRejected) {
    return null
  }

  const onSubmit = (event: FormEvent) => {
    event.preventDefault()
    saveToken(value)
    setIsSaved(Boolean(value.trim()))
    setValue("")
  }

  return (
    <Form onSubmit={onSubmit}>
      <Label htmlFor="developer-token">Developer token</Label>
      <Input
        id="developer-token"
        type="password"
        autoComplete="off"
        placeholder={
          isSaved
            ? "The token was refused, paste a new one"
            : "Paste your token"
        }
        value={value}
        onChange={(event) => setValue(event.target.value)}
      />
      {/* A <button> without a type submits the form, which saves the token. */}
      <Button
        type={ButtonType.Secondary}
        size={ButtonSize.Small}
        disabled={!value.trim()}
      >
        Save
      </Button>
    </Form>
  )
}

const Form = styled.form`
  display: flex;
  align-items: center;
  gap: ${({ theme }) => theme.app.space.md};
`

const Label = styled.label`
  font-size: 1.2rem;
  color: ${({ theme }) => theme.app.color.grey2};
`

const Input = styled.input`
  flex: 0 1 32rem;
  padding: 0.6rem 1rem;
  font-size: 1.3rem;
  border: 0.1rem solid ${({ theme }) => theme.app.color.grey4};
  border-radius: 0.4rem;
`
