import type { Starter } from '../starters.ts'
import { BYLAWS_STARTERS } from './bylaws.ts'
import { COMMITTEES_STARTERS } from './committees.ts'
import { DIVIDING_STARTERS } from './dividing.ts'
import { GROWING_STARTERS } from './growing.ts'
import { MEETING_STARTERS } from './meeting.ts'
import { OFFICERS_STARTERS } from './officers.ts'
import { RUNNING_STARTERS } from './running.ts'
import { AGENDA_STARTERS, JOINING_STARTERS, SHARING_STARTERS } from './sharing.ts'

/**
 * What other groups have written, in the order a group usually comes to need
 * it: see `STAGES`. Drawn from how small volunteer groups really run, for a
 * group to start from and make its own.
 */
export const STARTERS: readonly Starter[] = [
  ...MEETING_STARTERS,
  ...AGENDA_STARTERS,
  ...BYLAWS_STARTERS,
  ...OFFICERS_STARTERS,
  ...COMMITTEES_STARTERS,
  ...RUNNING_STARTERS,
  ...SHARING_STARTERS,
  ...GROWING_STARTERS,
  ...JOINING_STARTERS,
  ...DIVIDING_STARTERS,
]
