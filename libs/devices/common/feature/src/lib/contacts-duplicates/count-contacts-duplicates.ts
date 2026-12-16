/**
 * Copyright (c) Mudita sp. z o.o. All rights reserved.
 * For licensing, see https://github.com/mudita/mudita-center/blob/master/LICENSE.md
 */

import { Contact } from "devices/common/models"
import { detectContactsDuplicates } from "./detect-contacts-duplicates"

/**
 * How many contacts have a duplicate, or undefined when that cannot be
 * established at all: on a device that does not manage duplicates, or one
 * that returns phone numbers without the unified form the detection matches
 * on. An undefined result must not be reported as "no duplicates" - nothing
 * was looked at.
 *
 * An address book holding no phone numbers is not such a case. There is
 * genuinely nothing to match, so zero is the honest answer.
 *
 * The number counted is one per group of duplicates, not one per contact
 * caught up in one. Every group keeps a single contact and merges the rest
 * into it, so the count is how many contacts have at least one duplicate of
 * their own - and it is the number of rows the Manage duplicates screen will
 * show, which is what the figure is read against. Counting participants
 * instead would announce twice as many as that screen then lists.
 */
export const countContactsDuplicates = (
  contacts: Contact[],
  supported: boolean
): number | undefined => {
  if (!supported) {
    return undefined
  }

  const phoneNumbers = contacts.flatMap((contact) => contact.phoneNumbers ?? [])
  const noUnifiedNumbers =
    phoneNumbers.length > 0 &&
    !phoneNumbers.some((phoneNumber) => phoneNumber.unifiedPhoneNumber)

  if (noUnifiedNumbers) {
    return undefined
  }

  return detectContactsDuplicates(contacts).length
}
