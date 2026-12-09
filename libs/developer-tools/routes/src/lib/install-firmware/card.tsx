/**
 * Copyright (c) Mudita sp. z o.o. All rights reserved.
 * For licensing, see https://github.com/mudita/mudita-center/blob/master/LICENSE.md
 */

import styled from "styled-components"

export const Card = styled.section`
  display: flex;
  flex-direction: column;
  gap: ${({ theme }) => theme.app.space.lg};
  padding: ${({ theme }) => theme.app.space.xl};
  border-radius: 0.6rem;
  background: ${({ theme }) => theme.app.color.white};
  box-shadow: 0 0.6rem 2rem ${({ theme }) => theme.app.color.blackAlpha.light};
`
