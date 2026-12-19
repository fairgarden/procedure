import type { Starter } from '../starters.ts'
import { complaintProcedure, hearingAComplaint, rightToBeHeard, USUAL_GRIEVANCES } from './complaints.ts'
import { EVENTS_STARTERS } from './events.ts'
import { MONEY_STARTERS } from './money.ts'
import { RECORDS_STARTERS } from './records.ts'
import { SAFETY_STARTERS } from './safety.ts'
import { SHARED_STARTERS } from './shared.ts'

/**
 * Running things: money, events, complaints, tools, notices, children,
 * records, and speaking for the group. Policies and procedures, which
 * committees can look after and change as they learn; only the right to be
 * heard in a complaint is in the bylaws.
 */

const COMPLAINTS: Starter = {
  id: 'complaints',
  stage: 'running',
  title: 'A complaint between members',
  description:
    'Settling a disagreement within a month, fairly, by two members who are not part of it. The right to be heard goes in the bylaws; the steps in the policies and procedures.',
  topic: 'grievances',
  chapter: 'Getting along',
  procedures: [complaintProcedure(USUAL_GRIEVANCES)],
  policies: [rightToBeHeard(USUAL_GRIEVANCES), hearingAComplaint(USUAL_GRIEVANCES)],
  bylaws: {
    article: 'Grievances',
    sections: [
      { id: 'the-right-to-be-heard', title: 'The right to be heard', policy: 'the-right-to-be-heard' },
      { id: 'hearing-a-complaint', title: 'Hearing a complaint', policy: 'hearing-a-complaint' },
    ],
  },
}

export const RUNNING_STARTERS: readonly Starter[] = [
  ...MONEY_STARTERS,
  ...EVENTS_STARTERS,
  COMPLAINTS,
  ...SHARED_STARTERS,
  ...SAFETY_STARTERS,
  ...RECORDS_STARTERS,
]
