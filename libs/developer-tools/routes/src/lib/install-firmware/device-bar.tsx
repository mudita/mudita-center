/**
 * Copyright (c) Mudita sp. z o.o. All rights reserved.
 * For licensing, see https://github.com/mudita/mudita-center/blob/master/LICENSE.md
 */

import { FunctionComponent } from "react"
import styled from "styled-components"

interface Props {
  name: string
  product: string
  osVersion?: string
  bootloaderVersion?: string
  serialNumber?: string
}

// The connected device the firmware is installed on.
export const DeviceBar: FunctionComponent<Props> = ({
  name,
  product,
  osVersion,
  bootloaderVersion,
  serialNumber,
}) => {
  return (
    <Wrapper aria-label="Connected device" data-testid="developer-tools-device">
      <Name>{name}</Name>
      <Field>
        <span>OS</span> <strong>{osVersion ?? "–"}</strong>
      </Field>
      {bootloaderVersion && (
        <Field>
          <span>Bootloader</span> <strong>{bootloaderVersion}</strong>
        </Field>
      )}
      {serialNumber && (
        <Field>
          <span>Serial</span> {serialNumber}
        </Field>
      )}
      <Product>
        <span>Product</span> <strong>{product}</strong>
      </Product>
    </Wrapper>
  )
}

const Wrapper = styled.section`
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 2.8rem;
  padding: 1.8rem ${({ theme }) => theme.app.space.xl};
  border-radius: 0.6rem;
  background: ${({ theme }) => theme.app.color.white};
  box-shadow: 0 0.6rem 2rem ${({ theme }) => theme.app.color.blackAlpha.light};
  font-size: 1.4rem;

  span {
    color: ${({ theme }) => theme.app.color.grey2};
  }
`

const Name = styled.h2`
  margin: 0;
  font-size: 2rem;
  font-weight: ${({ theme }) => theme.app.fontWeight.bold};
`

const Field = styled.span`
  && {
    color: ${({ theme }) => theme.app.color.black};
  }
`

const Product = styled(Field)`
  margin-left: auto;
`
