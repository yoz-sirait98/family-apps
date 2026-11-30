export const HOUSEHOLD_TIMEZONES = [
  { value: 'Asia/Jakarta', label: 'Asia/Jakarta (WIB)' },
  { value: 'Asia/Makassar', label: 'Asia/Makassar (WITA)' },
  { value: 'Asia/Jayapura', label: 'Asia/Jayapura (WIT)' },
  { value: 'UTC', label: 'UTC' }
] as const

export type HouseholdTimezone = (typeof HOUSEHOLD_TIMEZONES)[number]['value'] | (string & {})

export interface Family {
  id: string
  ownerUserId: string
  name: string
  timezone: string
  createdAt: string
  updatedAt: string
}

export interface FamilyMember {
  id: string
  familyId: string
  displayName: string
  relationship: string | null
  birthDate: string | null
  avatarPath: string | null
  isActive: boolean
  createdAt: string
  updatedAt: string
}

export interface CreateFamilyInput {
  name: string
  timezone: string
  ownerUserId?: string
}

export interface UpdateFamilyInput {
  name: string
  timezone: string
}

export interface CreateMemberInput {
  displayName: string
  relationship?: string | null
  birthDate?: string | null
}

export interface UpdateMemberInput {
  displayName: string
  relationship?: string | null
  birthDate?: string | null
}
