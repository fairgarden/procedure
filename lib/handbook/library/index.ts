import type { Starter } from '../starters.ts'
import { ACTIVITY_STARTERS } from './activities.ts'
import { ANIMAL_STARTERS } from './animals.ts'
import { APP_RUNNING_STARTERS } from './apps.ts'
import { BELONGING_BYLAWS_STARTERS, BELONGING_OFFICERS_STARTERS, BELONGING_RUNNING_STARTERS } from './belonging.ts'
import { COMMONS_BYLAWS_STARTERS, COMMONS_OFFICERS_STARTERS, COMMONS_RUNNING_STARTERS } from './commons.ts'
import { BYLAWS_STARTERS } from './bylaws.ts'
import { COMMITTEES_STARTERS } from './committees.ts'
import { DIVIDING_STARTERS } from './dividing.ts'
import { FOUNDING_STARTERS } from './founding.ts'
import { GARDEN_BYLAWS_STARTERS, GARDEN_COMMITTEES_STARTERS, GARDEN_GROWING_STARTERS, GARDEN_MEETING_STARTERS, GARDEN_OFFICERS_STARTERS, GARDEN_RUNNING_STARTERS } from './gardens.ts'
import { GROWING_STARTERS } from './growing.ts'
import { HOME_STARTERS } from './homes.ts'
import { MEETING_STARTERS } from './meeting.ts'
import { OFFICERS_STARTERS } from './officers.ts'
import { OUR_PROGRAM_STARTERS } from './our-programs.ts'
import { PLOT_GROWING_STARTERS, PLOT_RUNNING_STARTERS } from './plots.ts'
import { PEOPLE_STARTERS } from './people.ts'
import { PROGRAM_STARTERS } from './programs.ts'
import { RUNNING_STARTERS } from './running.ts'
import { AGENDA_STARTERS, JOINING_STARTERS, SHARING_STARTERS } from './sharing.ts'
import { STEWARDSHIP_STARTERS } from './stewardship.ts'
import { YEAR_STARTERS } from './the-year.ts'

/**
 * What other groups have written, in the order a group usually comes to need
 * it: see `STAGES`. Drawn from how small volunteer groups really run, for a
 * group to start from and make its own.
 */
export const STARTERS: readonly Starter[] = [
  ...MEETING_STARTERS,
  ...AGENDA_STARTERS,
  ...GARDEN_MEETING_STARTERS,
  ...YEAR_STARTERS,
  ...BYLAWS_STARTERS,
  ...GARDEN_BYLAWS_STARTERS,
  ...BELONGING_BYLAWS_STARTERS,
  ...COMMONS_BYLAWS_STARTERS,
  ...FOUNDING_STARTERS,
  ...OFFICERS_STARTERS,
  ...GARDEN_OFFICERS_STARTERS,
  ...BELONGING_OFFICERS_STARTERS,
  ...COMMONS_OFFICERS_STARTERS,
  ...COMMITTEES_STARTERS,
  ...GARDEN_COMMITTEES_STARTERS,
  ...RUNNING_STARTERS,
  ...BELONGING_RUNNING_STARTERS,
  ...APP_RUNNING_STARTERS,
  ...PEOPLE_STARTERS,
  ...OUR_PROGRAM_STARTERS,
  ...PROGRAM_STARTERS,
  ...STEWARDSHIP_STARTERS,
  ...HOME_STARTERS,
  ...ANIMAL_STARTERS,
  ...SHARING_STARTERS,
  ...GARDEN_RUNNING_STARTERS,
  ...PLOT_RUNNING_STARTERS,
  ...ACTIVITY_STARTERS,
  ...COMMONS_RUNNING_STARTERS,
  ...GROWING_STARTERS,
  ...JOINING_STARTERS,
  ...GARDEN_GROWING_STARTERS,
  ...PLOT_GROWING_STARTERS,
  ...DIVIDING_STARTERS,
]
