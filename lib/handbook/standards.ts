import { decides, field, partsOf, policiesIn, type FactType, type Handbook, type Id, type Policy, type PolicyKind } from './model.ts'

/**
 * Standard policies: what the services ask an organization's documents, by
 * names that are the same everywhere. Each belongs to the module of the
 * service that asks it, as `membership.fairgarden.org/policies/good-standing`
 * is the membership service's, and says what kind of answer it gives and the
 * facts that service may tell it. An organization whose members are
 * themselves organizations, as a land trust's gardens are, answers the same
 * standards as one whose members are people: a member that keeps the
 * agreement it signed, and votes through its elected representative.
 *
 * Whichever policy of an organization's fills a standard, a service asks the
 * standard, and never needs the organization's own names for things:
 *
 * - `org.fairgarden.<module>.policies.<name>`, a package in the policy every
 *   service runs, imports the policy that fills it (see `folder.ts`);
 * - procedure's API answers by the standard's name too (see `api.ts`).
 *
 * A policy fills one by saying so, as `standard`, or by being the one a
 * checklist item's template writes for it, or one the app puts together from
 * the documents: whose each responsibility is. Where none does, the service
 * goes by its own rules.
 *
 * Loaded natively by the CLI as well, so it keeps to syntax Node can strip.
 */

/** The services that ask, each a module of a distribution. */
export const MODULES = {
  membership: 'Membership Management',
  growth: 'Membership Growth and Recruiting',
  documents: 'Flexible Document Management',
  www: 'Public Interface',
  procedure: 'Procedure, Bylaws, and Policies',
  finances: 'Finances and Budgeting',
  donations: 'Donor Management',
  meetings: 'Meeting Management',
  events: 'Event Management',
  authorities: 'Integration with other services and apps',
  operations: 'Operations',
  projects: 'Projects',
} as const
export type Module = keyof typeof MODULES

export interface Standard {
  module: Module
  /** Its name in a package path; in a URL, with hyphens for underscores. */
  id: Id
  /** `membership.fairgarden.org/policies/good-standing`. */
  name: string
  title: string
  kind: PolicyKind
  /** What the service may tell it, by id: anything else a policy reads would never be told. */
  facts: Readonly<Record<Id, FactType>>
  /** What it settles, for a statement: a service reads these. */
  terms?: readonly Id[]
  /** The policy a checklist item's template writes for it, or the app puts together, where one does. */
  usual?: Id
}

const yes = 'yes-no' as const
const number = 'number' as const
const money = 'money' as const
const choice = 'choice' as const

const standard = (module: Module, id: Id, title: string, kind: PolicyKind, facts: Record<Id, FactType>, more: Pick<Standard, 'terms' | 'usual'> = {}): Standard => ({
  module,
  id,
  name: `${module}.fairgarden.org/policies/${id}`,
  title,
  kind,
  facts,
  ...more,
})

/** What a member is, whether a person or an organization of its own. */
const MEMBER = { 'in-good-standing': yes, 'time-since-joined': number }

export const STANDARDS: readonly Standard[] = [
  // Membership: who may join, the kinds of member there are, and what each may do.
  standard(
    'membership',
    'joining',
    'Who may join',
    'permission',
    {
      'applicant-age': number,
      'guardian-is-member': yes,
      'applicant-hours': number,
      'talked-with-mentor': yes,
      'went-to-orientation': yes,
      'vouched-by-member': yes,
      'members-welcomed': yes,
      'welcomed-at-a-meeting': yes,
      'committee-welcomed': yes,
      'is-organization': yes,
      'runs-a-space': yes,
      'agreement-signed': yes,
    },
    { usual: 'becoming-a-member' }
  ),
  standard('membership', 'tier', 'Which kind of member someone is', 'choice', {
    ...MEMBER,
    'probation-completed': yes,
    'elected-representative': yes,
    'elected-alternate': yes,
    'is-director': yes,
    honorary: yes,
    'is-gardener': yes,
  }),
  standard(
    'membership',
    'good-standing',
    'A member in good standing',
    'permission',
    { 'dues-paid': yes, 'dues-waived': yes, 'dues-waived-by-executive': yes, 'member-hours': number, 'follows-rules': yes, 'agreement-kept': yes, 'takes-part': yes },
    { usual: 'member-in-good-standing' }
  ),
  standard('membership', 'voting', 'Who may vote', 'permission', { ...MEMBER, present: yes, 'through-representative': yes }, { usual: 'who-may-vote' }),
  standard(
    'membership',
    'holding-office',
    'Who may serve as an officer',
    'permission',
    { ...MEMBER, 'served-two-terms': yes, 'holds-another-office': yes, 'is-director': yes, 'president-and-secretary': yes, 'set-aside-votes': number, 'entire-body': number },
    { usual: 'who-may-serve' }
  ),
  standard('membership', 'directorship', 'Who may be a director', 'permission', { 'candidate-age': number, 'is-representative': yes, 'served-two-terms': yes, 'set-aside-votes': number, 'all-members': number }),
  standard('membership', 'removal-from-office', 'Removing someone from office', 'permission', { 'votes-for': number, 'in-office': number, present: number, 'entire-body': number, 'notice-days': number, heard: yes }),
  standard('membership', 'access', 'Who may get in, and to what', 'permission', { ...MEMBER, 'is-member': yes, 'during-open-hours': yes, 'has-a-key': yes }),
  standard('membership', 'leaving', 'Leaving', 'permission', { 'notice-days': number, 'in-writing': yes }),
  standard('membership', 'grievance-timing', 'The first steps of a grievance, in time', 'permission', { 'days-taken': number, extended: yes }),
  standard('membership', 'officers', 'The officers', 'statement', {}, { terms: ['offices', 'term'], usual: 'the-officers' }),
  standard('membership', 'board', 'The board', 'statement', {}, { terms: ['directors', 'term', 'in-a-row', 'meets'], usual: 'acting-between-meetings' }),
  standard('membership', 'dues', 'Dues', 'statement', {}, { terms: ['amount', 'annual-fee'], usual: 'dues' }),

  // Growth.
  standard('growth', 'minimum-members', 'Enough members', 'permission', { 'active-members': number }),
  standard('growth', 'membership-rules', 'A member group’s rules for joining', 'permission', { 'restricted-by-residency': yes, 'criteria-written': yes, discriminates: yes }),

  // Documents.
  standard('documents', 'membership-list', 'Using a membership list', 'permission', { 'for-notices': yes, 'group-approved': yes, 'board-approved': yes }),

  // The public interface.
  standard('www', 'political-activity', 'Political activity', 'permission', { 'for-or-against-a-candidate': yes, 'in-own-name': yes }),

  // Procedure.
  standard(
    'procedure',
    'amending-the-bylaws',
    'Amending the bylaws',
    'permission',
    { 'change-notice': number, 'votes-for': number, 'votes-cast': number, 'members-taking-part': number, 'voting-members': number, 'quorum-present': yes, 'quorum-votes': number },
    { usual: 'changing-the-bylaws' }
  ),

  // Meetings.
  standard('meetings', 'notice', 'Notice of a meeting', 'permission', { 'notice-days': number, 'annual-meeting': yes, 'nominees-listed': yes, 'special-meeting': yes, 'purpose-stated': yes }),
  standard('meetings', 'quorum', 'A quorum', 'permission', { 'members-present': number, 'voting-members': number }),
  standard(
    'meetings',
    'deciding',
    'Deciding at a meeting',
    'permission',
    { 'members-present': number, 'voting-members': number, 'votes-for': number, 'votes-against': number, 'votes-cast': number, 'committee-size': number, 'committee-present': number },
    { usual: 'deciding-at-a-meeting' }
  ),
  standard('meetings', 'decision-threshold', 'What a decision takes', 'choice', { matter: choice }),
  standard('meetings', 'supermajority', 'Passing what takes two-thirds', 'permission', { 'quorum-present': yes, 'votes-for': number, 'votes-cast': number, 'quorum-votes': number }),
  standard('meetings', 'elections', 'Electing someone', 'permission', { 'candidate-may-serve': yes, nominated: yes, 'quorum-present': yes, 'secret-ballot': yes, 'candidate-votes': number, 'votes-cast': number }, { usual: 'electing-an-officer' }),
  standard('meetings', 'board-decisions', 'Deciding at a board meeting', 'permission', { present: number, 'entire-body': number, 'votes-for': number, 'all-assets': yes }),
  standard('meetings', 'executive-committee', 'When the executive committee acts', 'permission', { 'board-without-quorum': yes, 'members-present': number, 'officers-present': number, 'votes-for': number, reserved: yes }),

  // Finances.
  standard('finances', 'spending-approval', 'Who approves spending', 'choice', { 'expense-cost': money, 'in-budget': yes }, { usual: 'who-approves-spending' }),
  standard('finances', 'sponsored-expenses', 'Who approves a sponsored member’s expense', 'choice', { banking: choice, 'approve-everything': yes, 'has-threshold': yes, 'expense-cost': money, threshold: money }),
  standard('finances', 'reimbursement', 'Paying somebody back', 'permission', { 'approved-first': yes, 'receipt-given': yes, 'receipt-days': number }, { usual: 'paying-back' }),
  standard('finances', 'approval-requests', 'A complete request for approval', 'permission', { 'names-the-member': yes, 'says-what-kind': yes, 'says-the-cost': yes, 'says-why': yes, 'says-when': yes }),
  standard('finances', 'approval-responses', 'Answering a request in time', 'permission', { 'business-days': number }),
  standard('finances', 'approvals', 'An approval in effect', 'permission', { 'confirmed-in-writing': yes, 'changed-since': yes }),
  standard('finances', 'check-signing', 'Signing a check', 'permission', { 'authorized-signatures': number, 'sponsor-signer-required': yes, 'sponsor-signed': yes }),
  standard('finances', 'debit-cards', 'Using a debit card', 'permission', { 'cards-approved': yes, 'held-by-cosigner': yes, cash: yes, suspended: yes }),
  standard('finances', 'minimum-balance', 'Keeping the minimum balance', 'permission', { 'balance-after': money, 'minimum-balance': money, 'restoring-funds': yes }),
  standard('finances', 'additional-controls', 'Tightening a member’s controls', 'permission', { 'compliance-issue': yes, 'suspected-misuse': yes }),
  standard('finances', 'petty-cash-fund', 'A petty cash fund', 'permission', { 'petty-cash-approved': yes, 'fund-size': money, 'largest-fund': money }),
  standard('finances', 'petty-cash-spending', 'Spending petty cash', 'permission', { 'small-and-immediate': yes, 'petty-cost': money, 'petty-limit': money, logged: yes }),
  standard('finances', 'petty-cash-refills', 'Refilling petty cash', 'permission', { 'log-reviewed': yes, 'by-check': yes }),
  standard('finances', 'petty-cash-ledger', 'The petty cash ledger', 'permission', { 'custodian-recorded': yes, 'days-since-reconciled': number }),
  standard('finances', 'tax-exempt-purchases', 'Buying without sales tax', 'permission', { 'sponsor-orders': yes, 'days-ahead': number }),
  standard('finances', 'grants', 'Applying for a grant', 'choice', { 'needs-501c3': yes, 'uses-sponsor-name': yes }),
  standard('finances', 'budget', 'The annual budget', 'permission', { 'covers-the-fiscal-year': yes, 'has-every-part': yes, approved: yes, 'sent-by-due-date': yes }),
  standard('finances', 'reports', 'Financial reports', 'permission', { 'main-account': yes, 'days-after-quarter': number, 'sent-by-due-date': yes, 'receipts-attached': yes, 'petty-cash-reported': yes, 'keeps-petty-cash': yes }),
  standard('finances', 'controls', 'A member’s financial controls', 'statement', {}, { terms: ['petty-cash'] }),
  standard('finances', 'controls-revisions', 'Revising a member’s financial controls', 'choice', { 'first-form': yes, 'member-objects': yes, significant: yes, referred: yes }),
  standard('finances', 'sponsorship', 'Fiscal sponsorship', 'statement', {}, { terms: ['fee', 'fiscal-year'] }),
  standard('finances', 'sponsorship-ending', 'Ending fiscal sponsorship', 'permission', { 'notice-days': number, 'in-writing': yes }),

  // Donations.
  standard('donations', 'cash-deposits', 'Depositing cash donations', 'permission', { 'days-since-received': number, 'designated-account': yes }),
  standard('donations', 'checks', 'Donations by check', 'permission', { 'payable-to-sponsor': yes, 'notes-the-member': yes }),
  standard('donations', 'donation-boxes', 'Donation boxes', 'permission', { portable: yes, labeled: yes, lockable: yes, monitored: yes, 'approved-first': yes, supervised: yes }),
  standard('donations', 'online-platforms', 'Collecting donations online', 'permission', { 'platform-approved': yes }),

  // Events.
  standard('events', 'activity-approval', 'Approving an activity that raises money', 'choice', { 'formal-fundraiser': yes, 'charges-or-sells': yes }),
  standard('events', 'permits', 'An event that needs a permit', 'permission', { 'asked-in-writing': yes, 'days-ahead': number, 'committee-approved': yes, 'insurance-shared': yes }),
  standard('events', 'fundraising', 'Raising money', 'permission', { approved: yes, 'all-to-charity': yes }),

  // Operations: the places a group looks after.
  standard('operations', 'public-hours', 'Open to the public', 'permission', { 'weekly-open-hours': number, 'in-season': yes, 'bad-weather': yes, 'hours-posted': yes }),
  standard('operations', 'space-use', 'Using the space', 'permission', { 'for-private-gain': yes, alcohol: yes, 'illegal-or-nuisance': yes }),
  standard('operations', 'space-changes', 'Changing the space', 'choice', { change: choice, 'tree-height': number }),
  standard('operations', 'hazardous-storage', 'Storing hazardous substances', 'permission', { hazardous: yes, 'small-fuel': yes, 'garden-chemical': yes, 'locked-away': yes }),
  standard('operations', 'animals', 'Animals', 'permission', { 'group-allows-dogs': yes, 'on-a-leash': yes, 'guardian-responsible': yes, 'cleans-up': yes }),
  standard('operations', 'incident-reports', 'Reporting an injury or loss', 'permission', { 'days-since': number, 'to-the-right-person': yes }),
  standard('operations', 'keys', 'Keys', 'permission', { 'key-procedures-adopted': yes, 'sponsor-has-current-key': yes, 'members-have-access': yes }),

  // Governance any nonprofit has: its purposes, which document governs, conflicts of interest, its records.
  standard('procedure', 'mission', 'Within the organization’s purposes', 'permission', { purpose: choice }),
  standard('procedure', 'principal-office', 'The principal office', 'statement', {}, { terms: ['county', 'state'] }),
  standard('procedure', 'precedence', 'Which document governs', 'choice', { conflict: choice }),
  standard('procedure', 'conflicts-of-interest', 'Deciding with a conflict of interest', 'permission', { disclosed: yes, 'left-the-room': yes, 'disinterested-votes-for': number, 'disinterested-present': number }),
  standard('procedure', 'interested-persons', 'An interested person', 'permission', { 'holds-a-governing-role': yes, 'financial-interest': yes, 'family-of-an-official': yes }),
  standard('procedure', 'conflict-records', 'Minutes of a conflict of interest', 'permission', { 'names-recorded': yes, 'interest-recorded': yes, 'decision-recorded': yes, 'attendance-recorded': yes }),
  standard('procedure', 'annual-disclosures', 'Annual conflict of interest statements', 'permission', { 'received-policy': yes, 'read-policy': yes, 'agreed-to-comply': yes, 'understands-charitable-purpose': yes }),
  standard('procedure', 'periodic-reviews', 'Periodic reviews', 'permission', { 'compensation-reviewed': yes, 'arrangements-reviewed': yes }),
  standard('procedure', 'agreement-changes', 'Changing an agreement', 'permission', { 'in-writing': yes, 'signed-by-both': yes }),
  standard('procedure', 'disputes', 'Settling a dispute', 'choice', { 'talked-in-good-faith': yes, mediated: yes }),
  standard('procedure', 'committee-makeup', 'A committee’s make-up', 'permission', { 'committee-size': number, 'members-on-it': number, 'directors-on-it': number, 'elected-by-majority': yes }),
  standard('procedure', 'advisory-committees', 'An advisory committee', 'permission', { 'acts-for-the-organization': yes }),
  standard('documents', 'records', 'The organization’s records', 'permission', { 'has-certificate': yes, 'has-bylaws': yes, 'has-policies': yes, 'has-minutes': yes, 'has-contact-lists': yes }),

  // Meetings any nonprofit holds.
  standard('meetings', 'annual-meeting', 'The annual meeting', 'permission', { 'days-before-year-end': number, 'before-the-board': yes }),
  standard('meetings', 'special-meetings', 'Calling a special meeting', 'permission', { 'directors-calling': number, 'officer-calling': yes, 'members-demanding': number, 'voting-members': number }),
  standard('meetings', 'presiding', 'Who presides', 'choice', { 'president-present': yes, 'vice-president-present': yes, 'treasurer-present': yes, 'secretary-present': yes }),
  standard('meetings', 'materials', 'What members get before a meeting', 'permission', { 'business-days-ahead': number, 'voter-list-ready': yes }),
  standard('meetings', 'acting-without-a-meeting', 'Acting without a meeting', 'permission', { consenting: number, eligible: number, 'consents-kept': yes }),
  standard('meetings', 'board-meetings', 'The board’s meetings', 'permission', { 'regular-meetings': number, 'days-before-year-end': number, 'after-the-members': yes }),
  standard('meetings', 'board-notice', 'Notice of a board meeting', 'permission', { 'fixed-by-the-board': yes, 'regular-meeting': yes, 'must-be-held-sooner': yes, 'notice-hours': number, 'agenda-sent': yes, waived: yes }),
  standard('meetings', 'board-quorum', 'A quorum of the board', 'permission', { present: number, 'entire-body': number }),
  standard('meetings', 'remote-participation', 'Taking part from elsewhere', 'permission', { 'all-can-hear': yes }),

  // The board and its people.
  standard('membership', 'board-makeup', 'The board’s make-up', 'permission', { directors: number, 'member-directors': number }),
  standard('membership', 'resignation', 'Resigning', 'permission', { 'in-writing': yes }),
  standard('membership', 'vacancies', 'Filling a vacancy on the board', 'permission', { 'votes-for': number, 'in-office': number, 'can-represent': yes }),
  standard('membership', 'removal-by-members', 'The members removing a director', 'permission', { 'votes-for': number, 'all-members': number, 'notice-given': yes }),
  standard('membership', 'office-vacancies', 'Filling an office', 'permission', { 'votes-for': number, 'entire-body': number }),
  standard('membership', 'officer-removal', 'Removing an officer', 'permission', { 'votes-for': number, 'entire-body': number }),
  standard('membership', 'sanctions', 'Suspending a member’s rights', 'permission', { 'on-probation': yes, 'weeks-on-probation': number, 'members-written-to': yes, heard: yes }),
  standard('membership', 'grievances', 'Hearing a member’s grievance', 'permission', { 'brought-to-committee': yes, 'president-told': yes, 'president-referred': yes, 'votes-to-hear': number, 'votes-cast': number }),
  standard('membership', 'renewal', 'Renewing a member’s agreement', 'permission', { 'days-before-expiry': number }),
  standard('membership', 'non-discrimination', 'Treating everyone fairly', 'permission', { 'protected-grounds': yes }),
  // What each member gives, how a newcomer joins on trial, and what happens when a rule is broken.
  standard('membership', 'contribution', 'A member’s share of the work', 'permission', { 'scheduled-hours': number, 'work-hours': number, 'meetings-attended': number, 'meetings-held': number, 'on-a-committee': yes }, { usual: 'a-members-share' }),
  standard(
    'membership',
    'trial-membership',
    'Finishing a trial membership',
    'permission',
    { 'months-on-trial': number, 'hours-volunteered': number, trained: yes, 'sponsor-reported': yes, 'members-approved': yes, 'meetings-attended': number },
    { usual: 'finishing-a-trial' }
  ),
  standard('membership', 'discipline', 'The next step of discipline', 'choice', { severity: choice, 'last-step': choice }, { usual: 'the-next-step' }),
  standard('growth', 'member-limit', 'Room for another member', 'permission', { members: number }),
  // Events and projects: what goes beyond the everyday, and who says yes to it.
  standard(
    'events',
    'event-approval',
    'Holding an event',
    'permission',
    {
      'event-endorsed': yes,
      'days-until-event': number,
      'person-in-charge': yes,
      'costs-approved': yes,
      'invited-guests': number,
      'regular-activity': yes,
      'charges-entry': yes,
      alcohol: yes,
      'amplified-sound': yes,
      'sound-permit': yes,
    },
    { usual: 'holding-an-event' }
  ),
  standard('projects', 'project-approval', 'Taking on a project', 'permission', { 'regular-upkeep': yes, 'proposal-complete': yes, 'steward-named': yes, funded: yes, 'project-approved': yes }, { usual: 'taking-on-a-project' }),
  standard('meetings', 'agenda', 'Adding to an agenda', 'permission', { 'days-before-meeting': number, urgent: yes, 'members-agreed': yes }, { usual: 'adding-to-the-agenda' }),

  // Money any nonprofit handles.
  standard('finances', 'compensation', 'Paying directors and officers', 'permission', { 'reasonable-expense': yes, 'board-approved': yes }),
  standard('finances', 'staff', 'Employing staff', 'permission', { 'board-appointed': yes, 'pay-authorized-by-majority': yes }),
  standard('finances', 'advisor-pay', 'Paying an advisor', 'permission', { salary: yes, 'reimbursement-authorized': yes }),
  standard('finances', 'signing-authority', 'Signing for the organization', 'permission', { 'board-authorized': yes, 'extra-signature-required': yes, 'extra-signature-given': yes }),
  standard('finances', 'investments', 'Investing the organization’s funds', 'permission', { 'board-approved': yes }),
  standard('finances', 'annual-report', 'The annual financial report', 'permission', { 'verified-or-certified': yes, 'presented-at-annual-meetings': yes, complete: yes, 'months-since-period-end': number }),
  standard('finances', 'fiscal-year', 'The fiscal year', 'statement', {}, { terms: ['starts-in', 'starts-on'], usual: 'the-fiscal-year' }),
  standard('finances', 'indemnification', 'Indemnifying someone', 'permission', { 'bad-faith-or-dishonesty': yes, 'personal-gain': yes }),
  standard('finances', 'remaining-funds', 'Where a member’s remaining funds go', 'choice', { 'new-sponsor-or-charity': yes, 'fits-the-mission': yes }),
  standard('donations', 'board-giving', 'The board’s own giving', 'permission', { 'gave-this-year': yes, 'gave-in-window': yes }),
  standard('operations', 'upkeep', 'Keeping a space up', 'permission', { 'kept-clean': yes, 'plants-cared-for': yes, 'repairs-reported': yes }),
  standard('operations', 'insurance', 'Helping with the insurance', 'permission', { 'forms-assisted': yes }),
  // Shared resources: whatever a group shares out and lends, as garden plots, beds, lockers or tools, and what having one asks.
  standard('operations', 'resource-allocation', 'Sharing out a resource', 'permission', { 'eligible-for-it': yes, 'holds-one-already': yes, 'next-in-line': yes, 'resource-approved': yes }, { usual: 'assigning-a-shared-resource' }),
  standard('operations', 'resource-keeping', 'Keeping a shared resource', 'permission', { 'kept-up': yes, 'notified-in-writing': yes, 'days-since-notice': number }, { usual: 'keeping-a-shared-resource' }),
  standard(
    'operations',
    'resource-lending',
    'Borrowing something the group shares',
    'permission',
    { 'in-good-standing': yes, 'tools-out': number, 'shown-how': yes, 'tool-kind': choice, 'leaves-the-space': yes, cleared: yes },
    { usual: 'borrowing-a-tool' }
  ),
  // When the space is used, and how loudly.
  standard('operations', 'hours-of-use', 'Being in the space at an hour', 'permission', { hour: number, 'weekend-night': yes, 'making-noise': yes, 'is-member': yes, 'with-a-member': yes }, { usual: 'using-the-space-at-a-time' }),
  // Routines: whether one is due, by how often the policy that sets it says. Who sees that it is done is the authorities standard's, with the routine as the task.
  standard('operations', 'routines', 'Whether a routine is due', 'choice', { routine: choice, 'days-since': number, month: choice }, { usual: 'when-routines-are-done' }),
  standard(
    'finances',
    'budget-spending',
    'Spending from the budget',
    'choice',
    { 'budget-line': choice, 'expense-cost': money, 'spent-on-line': money, 'fiscal-year': number, 'spender-done': yes },
    { usual: 'spending-from-the-budget' }
  ),

  // Authorities: whose each responsibility is, worked out from the positions, committees and policies.
  standard('authorities', 'responsibilities', 'Whose a responsibility is', 'choice', { task: choice }, { usual: 'who-does-what' }),
  standard('authorities', 'steps', 'Who does each step', 'choice', { step: choice }, { usual: 'who-does-each-step' }),
]

export const standardNamed = (name: string): Standard | undefined => STANDARDS.find((candidate) => candidate.name === name)

/**
 * The standards procedure's own policies answer, for every organization, from
 * what each one's documents keep (see `policies/` in this module): whose
 * something is, whether a routine is due, and what can be spent from the
 * budget. Built in layers, no policy of the documents answers them; the app's
 * own compile works them out instead.
 */
export const answeredByProcedure = (name: string): boolean =>
  name.startsWith('authorities.') || name === 'operations.fairgarden.org/policies/routines' || name === 'finances.fairgarden.org/policies/budget-spending'

/**
 * The package a standard or an agreement is asked at, by its name, in the
 * policy every service runs: `finances.fairgarden.org/policies/fiscal-year` at
 * `org.fairgarden.finances.policies["fiscal-year"]`. As `fg-policy` writes it,
 * which a test holds it to.
 */
export const packageOfStandard = (name: string): string => {
  const [host, ...rest] = name.split('/')
  const [first, ...more] = [...host.split('.').reverse(), ...rest]
  return `${first}${more.map(field).join('')}`
}

/** The package a standard is asked at, in the policy every service runs. */
export const standardPackage = ({ module, id }: Pick<Standard, 'module' | 'id'>): string => packageOfStandard(`${module}.fairgarden.org/policies/${id}`)
export const standardEntrypoint = ({ module, id }: Standard): string => `org/fairgarden/${module}/policies/${id}/decision`
/** Where a standard's package is kept in a folder of documents. */
export const standardFolder = ({ module, id }: Standard): string => `standards/${module}/${id}`

/**
 * Which policy fills each standard in these documents, by the standard's
 * name: the one that says it does, or else the usual one, if it is there and
 * of the right kind. Where two say so, neither does: the checks say which.
 * `policies` may be those the app puts together besides: see `authority.ts`.
 */
export const standardsIn = ({ policies }: Pick<Handbook, 'policies'>): Map<string, Policy> => {
  const filled = new Map<string, Policy>()
  for (const standard of STANDARDS) {
    const claiming = Object.values(policies).filter((policy) => policy.standard === standard.name)
    if (claiming.length > 1) continue
    const [policy] = claiming
    const usual = standard.usual && Object.hasOwn(policies, standard.usual) ? policies[standard.usual] : undefined
    const fills = policy ?? (usual && !usual.standard ? usual : undefined)
    if (fills && fills.kind === standard.kind) filled.set(standard.name, fills)
  }
  return filled
}

/** The facts a policy reads that a standard it fills never tells it: each would always be missing. */
export const untoldIn = (standard: Standard, policy: Policy): Id[] =>
  decides(policy) ? policy.facts.filter((fact) => !(fact.type === 'yes-no' && fact.policy) && standard.facts[fact.id] !== fact.type).map(({ id }) => id) : []

/*
 * Standard agreements: a document an organization signs with each of its
 * members, as a land trust's license with each garden, or its fiscal
 * sponsorship of one. A service that applies one asks it clause by clause:
 * the agreement's name, and as `clause` the standard a clause fills, or its
 * policy's own id, for one that fills none.
 */

export interface Agreement {
  module: Module
  id: Id
  name: string
  title: string
}

const agreement = (module: Module, id: Id, title: string): Agreement => ({ module, id, name: `${module}.fairgarden.org/policies/${id}`, title })

export const AGREEMENTS: readonly Agreement[] = [
  agreement('finances', 'fiscal-sponsorship-agreement', 'A fiscal sponsorship agreement with a member'),
  agreement('membership', 'member-agreement', 'An agreement a member signs to belong'),
]

export const agreementNamed = (name: string): Agreement | undefined => AGREEMENTS.find((candidate) => candidate.name === name)

/** Each clause of a chapter that is a document, by what it is asked by: the standard it fills, and its own id. */
export const clausesOf = (handbook: Pick<Handbook, 'policies' | 'pnp'>, chapter: Handbook['pnp']['chapters'][number]): Map<string, Id> => {
  const filled = standardsIn(handbook)
  const byPolicy = new Map([...filled].map(([standard, policy]) => [policy.id, standard]))
  const clauses = new Map<string, Id>()
  const ids = [...policiesIn(chapter), ...partsOf(chapter).flatMap(({ part }) => policiesIn(part)), ...chapter.policies].filter((id) => Object.hasOwn(handbook.policies, id))
  for (const id of ids) {
    const standard = byPolicy.get(id)
    if (standard && !clauses.has(standard)) clauses.set(standard, id)
    if (!clauses.has(id)) clauses.set(id, id)
  }
  return clauses
}

/** Which chapter is each standard agreement, by its name, and its clauses. Where two say so, neither is: the checks say which. */
export const agreementsIn = (handbook: Pick<Handbook, 'policies' | 'pnp'>): Map<string, { chapter: Id; clauses: Map<string, Id> }> => {
  const found = new Map<string, { chapter: Id; clauses: Map<string, Id> }>()
  for (const { name } of AGREEMENTS) {
    const chapters = handbook.pnp.chapters.filter((chapter) => chapter.standard === name)
    if (chapters.length === 1) found.set(name, { chapter: chapters[0].id, clauses: clausesOf(handbook, chapters[0]) })
  }
  return found
}
