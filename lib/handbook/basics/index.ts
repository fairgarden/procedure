import type { Basic } from '../basics.ts'
import { LEADING_BASIC } from './board.ts'
import { DIRECTORS_BASIC } from './directors.ts'
import { CHANGING_THE_BYLAWS_BASIC, ENDING_OR_DIVIDING_BASIC, RULES_OF_ORDER_BASIC } from './documents.ts'
import { COMMITTEES_BASIC, GRIEVANCES_BASIC } from './groups.ts'
import { KIND_OF_ORGANIZATION_BASIC } from './kind.ts'
import { CONFLICTS_BASIC, DECIDING_BASIC, FROM_ELSEWHERE_BASIC, MEETINGS_BASIC } from './meetings.ts'
import { GOOD_STANDING_BASIC, MEMBERSHIP_ENDS_BASIC, NAME_AND_PURPOSE_BASIC, WHO_BELONGS_BASIC } from './membership.ts'
import { ELECTING_BASIC, OFFICERS_BASIC } from './officers.ts'

/**
 * What every organization has to settle, in the order a set of bylaws has it,
 * as Robert's Rules of Order Newly Revised lays one out: what it is, who
 * belongs, its officers, its meetings, who acts between them, its committees,
 * the rules it goes by, and how all of it changes, or ends.
 */
export const BASICS: readonly Basic[] = [
  NAME_AND_PURPOSE_BASIC,
  KIND_OF_ORGANIZATION_BASIC,
  WHO_BELONGS_BASIC,
  GOOD_STANDING_BASIC,
  MEMBERSHIP_ENDS_BASIC,
  OFFICERS_BASIC,
  ELECTING_BASIC,
  MEETINGS_BASIC,
  DECIDING_BASIC,
  FROM_ELSEWHERE_BASIC,
  CONFLICTS_BASIC,
  LEADING_BASIC,
  DIRECTORS_BASIC,
  COMMITTEES_BASIC,
  GRIEVANCES_BASIC,
  RULES_OF_ORDER_BASIC,
  CHANGING_THE_BYLAWS_BASIC,
  ENDING_OR_DIVIDING_BASIC,
]
