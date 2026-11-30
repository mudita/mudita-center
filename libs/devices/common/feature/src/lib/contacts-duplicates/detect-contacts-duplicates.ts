/**
 * Copyright (c) Mudita sp. z o.o. All rights reserved.
 * For licensing, see https://github.com/mudita/mudita-center/blob/master/LICENSE.md
 */

import { Contact, ContactId } from "devices/common/models"

interface SimpleContact {
  contactId: ContactId
  phoneNumbers: string[]
}

/**
 * Detects duplicate contacts based on matching phone numbers.
 *
 * This function identifies groups of contacts that share at least one phone number.
 * Contacts are considered duplicates if they are directly or transitively linked
 * through common phone numbers (e.g., A shares a number with B, and B shares
 * a different number with C - all three are grouped together).
 *
 * The links are followed through an index built once, keyed by phone number,
 * rather than by comparing every contact against every other one. The whole
 * address book is walked after an import, on the thread that draws the UI, so
 * the pairwise comparison made the wait grow with the square of the number of
 * contacts.
 *
 * @param contacts - Array of contacts to analyze for duplicates
 * @returns Array of duplicate groups, each containing:
 *   - `toKeep`: The contact ID to keep (the one with the highest ID - newest)
 *   - `toMerge`: Array of contact IDs that should be merged into `toKeep`
 *
 * @example
 * const contacts = [
 *   { contactId: "1", phoneNumbers: [{ unifiedPhoneNumber: "111" }] },
 *   { contactId: "2", phoneNumbers: [{ unifiedPhoneNumber: "111" }] },
 * ]
 * detectContactsDuplicates(contacts)
 * // Returns: [{ toKeep: "2", toMerge: ["1"] }]
 */
export const detectContactsDuplicates = (contacts: Contact[]) => {
  const simpleContacts = contacts
    .map(extractPhoneNumbers)
    .sort((a, b) => sortByIdDescending(a.contactId, b.contactId))

  const contactsByPhoneNumber = new Map<string, SimpleContact[]>()

  for (const contact of simpleContacts) {
    for (const phoneNumber of contact.phoneNumbers) {
      const sharing = contactsByPhoneNumber.get(phoneNumber)
      if (sharing) {
        sharing.push(contact)
      } else {
        contactsByPhoneNumber.set(phoneNumber, [contact])
      }
    }
  }

  const processedContacts = new Set<ContactId>()
  // A number is read only once. Everyone carrying it joins the group the first
  // time it comes up, so meeting it again can only lead back to those same
  // contacts - and to the group they are already in, since a number belongs to
  // exactly one of them.
  const processedPhoneNumbers = new Set<string>()

  const collectLinkedContacts = (start: SimpleContact): ContactId[] => {
    const linkedContacts = new Set<ContactId>([start.contactId])
    const pending: SimpleContact[] = [start]

    while (pending.length > 0) {
      const contact = pending.pop() as SimpleContact

      for (const phoneNumber of contact.phoneNumbers) {
        if (processedPhoneNumbers.has(phoneNumber)) {
          continue
        }
        processedPhoneNumbers.add(phoneNumber)

        for (const other of contactsByPhoneNumber.get(phoneNumber) ?? []) {
          if (linkedContacts.has(other.contactId)) {
            continue
          }
          linkedContacts.add(other.contactId)
          pending.push(other)
        }
      }
    }

    return Array.from(linkedContacts)
  }

  return simpleContacts.reduce<{ toKeep: ContactId; toMerge: ContactId[] }[]>(
    (duplicates, contact) => {
      if (processedContacts.has(contact.contactId)) return duplicates

      const linkedContacts = collectLinkedContacts(contact)

      if (linkedContacts.length > 1) {
        const [toKeep, ...toMerge] = linkedContacts.sort(sortByIdDescending)
        duplicates.push({ toKeep, toMerge })
        linkedContacts.forEach((id) => processedContacts.add(id))
      }

      return duplicates
    },
    []
  )
}

const extractPhoneNumbers = (contact: Contact): SimpleContact => ({
  contactId: contact.contactId,
  phoneNumbers:
    contact.phoneNumbers
      ?.map((p) => p.unifiedPhoneNumber)
      ?.filter((p): p is string => Boolean(p))
      .slice(0, 2) ?? [],
})

const sortByIdDescending = (a: string, b: string): number => {
  const idA = a.padStart(32, "0")
  const idB = b.padStart(32, "0")
  return idB.localeCompare(idA)
}
