import type { PermissionPolicy, Procedure, StatementPolicy } from '../model.ts'
import { quantityInEnglish } from '../english.ts'
import { all, fails, holds, no, yes, yesNo } from './helpers.ts'
import { days as daysTerm, either, oneOf } from './terms.ts'

/**
 * Complaints between members: the right to be heard, which belongs in the
 * bylaws, the rule the people hearing one go by, and the steps, which are a
 * procedure. Written from a few choices, so the starter and the basic on
 * grievances are one thing: the starter is these choices as most groups make
 * them.
 */

export interface Grievances {
  /** Who hears a complaint. */
  hearers: 'two-members' | 'committee' | 'executive'
  /** Days from raising it to being heard, and from being heard to a decision. */
  heardDays: number
  decidedDays: number
  /** Whether each side may bring someone with them. */
  companion: boolean
  /** Whether a decision can be taken to the members. */
  appeal: boolean
  /** Who hears a complaint about an officer. */
  aboutOfficer: 'members' | 'executive' | 'meeting'
}

export const USUAL_GRIEVANCES: Grievances = {
  hearers: 'two-members',
  heardDays: 14,
  decidedDays: 14,
  companion: true,
  appeal: true,
  aboutOfficer: 'members',
}

const HEARERS = {
  'two-members': { named: 'two members who are not part of it', actor: 'The two members hearing it', plural: true },
  committee: { named: 'the grievance committee', actor: 'The grievance committee', plural: false },
  executive: { named: 'the executive committee', actor: 'The executive committee', plural: false },
} as const

const ABOUT_AN_OFFICER = {
  members: 'A complaint about an officer is heard by two members who are not officers.',
  executive: 'A complaint about an officer is heard by the executive committee, without that officer.',
  meeting: 'A complaint about an officer is heard by the members at a meeting.',
} as const

const days = (count: number) => quantityInEnglish(count, 'days')

const NOTES =
  "A complaint about harassment, violence, discrimination or a child's safety may have to be handled as the law says, and sometimes reported. Check what applies where you are, and do not handle it alone."

export const rightToBeHeard = (answers: Grievances): StatementPolicy => ({
  id: 'the-right-to-be-heard',
  title: 'The right to be heard',
  topic: 'grievances',
  kind: 'statement',
  purpose: 'A member who feels wronged by another should know, before they ever need to, that they will be heard, by whom, and how soon.',
  notes: NOTES,
  text: 'A member with a complaint about another member has the right to be heard by {hearers} within {heard} of raising it, and to a decision within {decided} of being heard. {companion} {about-officer} Nobody who is part of a complaint hears it. {appeal}',
  terms: [
    oneOf('hearers', 'Who hears a complaint', answers.hearers, { 'two-members': HEARERS['two-members'].named, committee: HEARERS.committee.named, executive: HEARERS.executive.named }),
    daysTerm('heard', 'How soon somebody is heard', answers.heardDays),
    daysTerm('decided', 'How soon after that it is decided', answers.decidedDays),
    either('companion', 'Whether each side can bring someone', answers.companion, 'Each side may bring someone with them.'),
    oneOf('about-officer', 'Who hears a complaint about an officer', answers.aboutOfficer, ABOUT_AN_OFFICER),
    either('appeal', 'Whether a decision can be taken to the members', answers.appeal, 'Either side can take the decision to the members at their next meeting, and what the members decide is final.', 'The decision is final.'),
  ],
})

const BOTH_TOLD = yesNo('both-told', 'both people in the complaint were told what it is', 'one of the people in the complaint was not told what it is')
const BOTH_HEARD = yesNo(
  'both-heard',
  'both people in the complaint had the chance to give their side',
  'one of the people in the complaint did not have the chance to give their side'
)
const COMPANION_OFFERED = yesNo(
  'companion-offered',
  'both people in the complaint were told they could bring someone with them',
  'one of the people in the complaint was not told they could bring someone with them'
)
const HEARER_INVOLVED = yesNo('hearer-involved', 'one of those hearing it is part of the complaint', 'none of those hearing it is part of the complaint')

const SUBJECTS = {
  'two-members': 'The members hearing a complaint',
  committee: 'The grievance committee',
  executive: 'The executive committee',
} as const

export const hearingAComplaint = (answers: Grievances): PermissionPolicy => {
  const fair = { 'both-told': true, 'both-heard': true, ...(answers.companion ? { 'companion-offered': true } : {}), 'hearer-involved': false }
  return {
    id: 'hearing-a-complaint',
    title: 'Hearing a complaint',
    topic: 'grievances',
    kind: 'permission',
    purpose:
      'Disagreements between members are best settled quickly, before they grow. Quick should still be fair: both people know what was said, both are heard, and those deciding have no part in it.',
    notes: NOTES,
    subject: SUBJECTS[answers.hearers],
    action: 'decide what happens',
    facts: [BOTH_TOLD, BOTH_HEARD, ...(answers.companion ? [COMPANION_OFFERED] : []), HEARER_INVOLVED],
    requirements: [
      { id: 'told', condition: all(holds('both-told')), reason: 'Tell both people what the complaint is first.' },
      { id: 'heard', condition: all(holds('both-heard')), reason: 'Hear both sides first.' },
      ...(answers.companion
        ? [{ id: 'companion', condition: all(holds('companion-offered')), reason: 'Tell both people they can bring someone with them.' }]
        : []),
      { id: 'independent', condition: all(fails('hearer-involved')), reason: 'Someone who is part of it cannot decide it. Ask someone else to hear it.' },
    ],
    examples: [
      yes('fair-hearing', 'Both told and heard, by people who were not involved', fair),
      no('one-side', 'Only one side was heard', 'heard', { ...fair, 'both-heard': false }),
      no('never-told', 'One of them never knew what it was about', 'told', { ...fair, 'both-told': false }),
      ...(answers.companion
        ? [no('came-alone', 'Nobody said they could bring a friend', 'companion', { ...fair, 'companion-offered': false })]
        : []),
      no('part-of-it', 'One of those hearing it was part of the argument', 'independent', { ...fair, 'hearer-involved': true }),
    ],
  }
}

export const complaintProcedure = (answers: Grievances): Procedure => {
  const { actor, plural } = HEARERS[answers.hearers]
  const verb = (base: string, third: string) => (plural ? base : third)
  return {
    id: 'a-complaint-between-members',
    title: 'A complaint between members',
    purpose: 'So a disagreement is settled quickly and fairly, by people who are not part of it.',
    trigger: 'A member is upset by something another member did, and talking it over has not helped',
    outcome: `Both know what was decided, within ${days(answers.decidedDays)} of being heard`,
    steps: [
      { id: 'talk', actor: 'The member with the complaint', action: 'first talks to the other member, if they feel safe to', policies: [] },
      answers.hearers === 'two-members'
        ? { id: 'raise', actor: 'The member with the complaint', action: 'tells an officer what happened, in writing or in person', policies: [] }
        : {
            id: 'raise',
            actor: 'The member with the complaint',
            action: `tells ${HEARERS[answers.hearers].named} what happened, in writing or in person`,
            policies: [],
          },
      ...(answers.hearers === 'two-members'
        ? [
            {
              id: 'choose',
              actor: 'The officer',
              action: 'asks two members who are not part of it to hear it',
              details: 'If the officer is part of it, another officer does this. A complaint about an officer is heard as the bylaws say.',
              policies: [],
            },
          ]
        : []),
      {
        id: 'hear',
        actor,
        action: `${verb('tell', 'tells')} the other member what the complaint is, and ${verb('hear', 'hears')} each side within ${days(answers.heardDays)} of the complaint${
          answers.companion ? ', with anyone either of them brings' : ''
        }`,
        policies: [],
      },
      {
        id: 'decide',
        actor,
        action: `${verb('decide', 'decides')} what happens within ${days(answers.decidedDays)}: an apology, an agreement about what changes, or a break from working together`,
        policies: [
          {
            policy: 'hearing-a-complaint',
            otherwise: 'Put right what is missing first: tell both, hear both, or find someone who is not part of it.',
          },
        ],
      },
      { id: 'tell', actor, action: `${verb('tell', 'tells')} both members what was decided, in writing`, policies: [] },
      ...(answers.appeal
        ? [{ id: 'appeal', actor: 'Either member', action: 'may take the decision to the members at their next meeting, whose decision is final', policies: [] }]
        : []),
    ],
  }
}
