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
  accounts: 'Accounts and Sign-In',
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
  staff: 'Staff and Pay',
  programs: 'Programs and Services',
  delivery: 'Sending and Delivery',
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

/** Who is there of a body, and how many could be: of a board with empty seats, how many are in office as well; and of the members, how many there are with those who have no vote. */
const WHO_IS_THERE = { body: choice, present: number, 'entire-body': number, 'in-office': number, 'all-members': number, 'officers-present': number, 'executive-present': number, 'executive-size': number } as const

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
      'is-who-it-is-for': yes,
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
      'came-to-a-meeting': yes,
      'days-before-meeting': number,
      'commitments-agreed': yes,
      'application-reviewed': yes,
      'joined-a-committee': yes,
      'fee-paid': yes,
      'form-completed': yes,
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
    'voted-full': yes,
    reduced: yes,
    'voted-new': yes,
    'on-probation': yes,
    'voted-friend': yes,
  }, { usual: 'the-kinds-of-member' }),
  standard(
    'membership',
    'good-standing',
    'A member in good standing',
    'permission',
    { 'dues-paid': yes, 'dues-up-to-date': yes, 'dues-waived': yes, 'dues-waived-by-executive': yes, 'member-hours': number, 'follows-rules': yes, 'agreement-kept': yes, 'takes-part': yes, 'meetings-attended': number, 'meetings-missed-in-a-row': number },
    { usual: 'member-in-good-standing' }
  ),
  standard('membership', 'voting', 'Who may vote', 'permission', { ...MEMBER, 'voting-member': yes, present: yes, 'through-representative': yes, 'by-absentee-ballot': yes, 'bylaws-amendment': yes, 'at-the-meeting': yes }, { usual: 'who-may-vote' }),
  standard(
    'membership',
    'holding-office',
    'Who may serve as an officer',
    'permission',
    { ...MEMBER, 'served-two-terms': yes, 'holds-another-office': yes, 'is-director': yes, 'president-and-secretary': yes, 'set-aside-votes': number, 'entire-body': number, kind: choice },
    { usual: 'who-may-serve' }
  ),
  standard('membership', 'directorship', 'Who may be a director', 'permission', { 'candidate-age': number, 'is-representative': yes, 'served-two-terms': yes, 'set-aside-votes': number, 'all-members': number }),
  standard('membership', 'removal-from-office', 'Removing someone from office', 'permission', { 'votes-for': number, 'in-office': number, present: number, 'entire-body': number, 'notice-days': number, heard: yes }),
  standard('membership', 'access', 'Who may get in, and to what', 'permission', { ...MEMBER, 'is-member': yes, 'during-open-hours': yes, 'has-a-key': yes }),
  standard('membership', 'leaving', 'Leaving', 'permission', { 'notice-days': number, 'in-writing': yes }),
  standard('membership', 'grievance-timing', 'The first steps of a grievance, in time', 'permission', { 'days-taken': number, extended: yes }),
  standard('membership', 'officers', 'The officers', 'statement', {}, { terms: ['offices', 'term'], usual: 'the-officers' }),
  // Who a new group starts with: Members puts each on its list, to be invited.
  standard('membership', 'founding-members', 'The founding members', 'statement', {}, { terms: ['members'], usual: 'founding-members' }),
  standard('membership', 'board', 'The board', 'statement', {}, { terms: ['directors', 'term', 'in-a-row'], usual: 'acting-between-meetings' }),
  standard('membership', 'dues', 'Dues', 'statement', {}, { terms: ['amount', 'annual-fee'], usual: 'dues' }),
  // Each way there is to pay, and what a part of it comes to: see dues-ways.ts.
  standard('membership', 'dues-payment', 'How the dues are paid', 'statement', {}, { terms: ['yearly', 'monthly', 'season', 'yearly-amount', 'monthly-amount', 'season-amount'], usual: 'how-the-dues-are-paid' }),

  // Growth.
  standard('growth', 'minimum-members', 'Enough members', 'permission', { 'active-members': number }),
  standard('growth', 'membership-rules', 'A member group’s rules for joining', 'permission', { 'restricted-by-residency': yes, 'criteria-written': yes, discriminates: yes }),

  // Documents.
  standard('documents', 'membership-list', 'Using a membership list', 'permission', { 'for-notices': yes, 'group-approved': yes, 'board-approved': yes }),

  // The public interface.
  standard('www', 'political-activity', 'Political activity', 'permission', { 'for-or-against-a-candidate': yes, 'in-own-name': yes, 'political-activity': yes }, { usual: 'no-political-activity' }),

  // Procedure.
  standard(
    'procedure',
    'amending-the-bylaws',
    'Amending the bylaws',
    'permission',
    { 'change-notice': number, 'votes-for': number, 'votes-cast': number, 'members-taking-part': number, 'voting-members': number, 'quorum-present': yes, 'quorum-votes': number, 'discussed-first': yes, 'voted-at-subsequent-meeting': yes, 'proposed-in-writing': yes, 'leadership-reviewed': yes, 'voted-as-sent': yes },
    { usual: 'changing-the-bylaws' }
  ),

  // Meetings.
  standard('meetings', 'notice', 'Notice of a meeting', 'permission', { 'notice-days': number, 'annual-meeting': yes, 'nominees-listed': yes, 'special-meeting': yes, 'purpose-stated': yes }),
  standard('meetings', 'quorum', 'A quorum', 'permission', { 'members-present': number, 'voting-members': number, 'executive-present': number }, { usual: 'a-quorum' }),
  standard(
    'meetings',
    'deciding',
    'Deciding at a meeting',
    'permission',
    { 'members-present': number, 'voting-members': number, 'votes-for': number, 'votes-against': number, 'votes-cast': number, 'committee-size': number, 'committee-present': number, 'quorum-present': yes },
    { usual: 'deciding-at-a-meeting' }
  ),
  standard('meetings', 'changing-a-decision', 'Going back on a decision', 'permission', { 'members-told': yes, 'voting-members': number, 'votes-for': number, 'votes-against': number, 'votes-cast': number }, { usual: 'changing-a-decision' }),
  // Whether enough of a body are there for it to decide anything, and whether so many votes are enough for all that a vote is about, by every rule in the documents that says so: see policies/votes.rego.
  standard('meetings', 'enough-there', 'Whether there are enough to decide', 'permission', WHO_IS_THERE),
  standard('meetings', 'enough-votes', 'Whether a vote is enough', 'permission', {
    ...WHO_IS_THERE,
    matters: choice,
    'votes-for': number,
    'votes-against': number,
    'votes-cast': number,
    'members-told': yes,
    position: choice,
    'change-notice': number,
    'voted-as-sent': yes,
    'discussed-first': yes,
    'voted-at-subsequent-meeting': yes,
    'proposed-in-writing': yes,
    'leadership-reviewed': yes,
    'all-assets': yes,
    'notice-given': number,
    'offered-hearing': yes,
    'officer-notice': number,
    'officer-heard': yes,
    'found-so': yes,
  }),
  standard('meetings', 'decision-threshold', 'What a decision takes', 'choice', { matter: choice, 'decision-kind': choice }, { usual: 'who-decides-what' }),
  standard('meetings', 'supermajority', 'Passing what takes two-thirds', 'permission', { 'quorum-present': yes, 'votes-for': number, 'votes-cast': number, 'quorum-votes': number }),
  standard(
    'meetings',
    'elections',
    'Electing someone',
    'permission',
    { 'candidate-may-serve': yes, nominated: yes, 'quorum-present': yes, 'secret-ballot': yes, 'candidate-votes': number, 'votes-cast': number, 'most-votes': yes, 'candidate-membership': number },
    { usual: 'electing-an-officer' }
  ),
  // How the officers are elected, as the bylaws have it; and how somebody is elected to one position, which is worked out from that and from how long an officer or a director serves: see policies/holding-elections.rego.
  standard('meetings', 'officer-elections', 'How the officers are elected', 'statement', {}, { terms: ['month', 'nominated', 'ballot', 'unopposed', 'win'], usual: 'how-officers-are-elected' }),
  standard('meetings', 'holding-elections', 'How an election is held', 'statement', { position: choice }, { terms: ['seconded', 'runoff', 'declared', 'method', 'begins', 'candidates-days', 'term', 'in-a-row', 'two-offices'] }),
  standard('meetings', 'board-decisions', 'Deciding at a board meeting', 'permission', { present: number, 'entire-body': number, 'votes-for': number, 'all-assets': yes }),
  standard('meetings', 'executive-committee', 'When the executive committee acts', 'permission', { 'board-without-quorum': yes, 'members-present': number, 'officers-present': number, 'votes-for': number, reserved: yes }),

  // Finances.
  standard('finances', 'spending-approval', 'Who approves spending', 'choice', { 'expense-cost': money, 'in-budget': yes, routine: yes, emergency: yes }, { usual: 'who-approves-spending' }),
  standard('finances', 'sponsored-expenses', 'Who approves a sponsored member’s expense', 'choice', { banking: choice, 'approve-everything': yes, 'has-threshold': yes, 'expense-cost': money, threshold: money }),
  standard('finances', 'reimbursement', 'Paying somebody back', 'permission', { 'approved-first': yes, 'receipt-given': yes, 'receipt-days': number }, { usual: 'paying-back' }),
  standard('finances', 'approval-requests', 'A complete request for approval', 'permission', { 'names-the-member': yes, 'says-what-kind': yes, 'says-the-cost': yes, 'says-why': yes, 'says-when': yes }),
  standard('finances', 'approval-responses', 'Answering a request in time', 'permission', { 'business-days': number }),
  standard('finances', 'approvals', 'An approval in effect', 'permission', { 'confirmed-in-writing': yes, 'changed-since': yes }),
  standard('finances', 'check-signing', 'Signing a check', 'permission', { 'authorized-signatures': number, 'sponsor-signer-required': yes, 'sponsor-signed': yes }, { usual: 'signing-a-check' }),
  standard('finances', 'debit-cards', 'Using a debit card', 'permission', { 'cards-approved': yes, 'held-by-cosigner': yes, cash: yes, suspended: yes }),
  standard('finances', 'minimum-balance', 'Keeping the minimum balance', 'permission', { 'balance-after': money, 'minimum-balance': money, 'restoring-funds': yes }),
  standard('finances', 'additional-controls', 'Tightening a member’s controls', 'permission', { 'compliance-issue': yes, 'suspected-misuse': yes }),
  standard('finances', 'petty-cash-fund', 'A petty cash fund', 'permission', { 'petty-cash-approved': yes, 'fund-size': money, 'largest-fund': money }, { usual: 'keeping-petty-cash' }),
  standard('finances', 'petty-cash-spending', 'Spending petty cash', 'permission', { 'small-and-immediate': yes, 'petty-cost': money, 'petty-limit': money, logged: yes }),
  standard('finances', 'petty-cash-refills', 'Refilling petty cash', 'permission', { 'log-reviewed': yes, 'by-check': yes }),
  standard('finances', 'petty-cash-ledger', 'The petty cash ledger', 'permission', { 'custodian-recorded': yes, 'days-since-reconciled': number }),
  standard('finances', 'tax-exempt-purchases', 'Buying free of tax', 'permission', { 'sponsor-orders': yes, 'days-ahead': number }),
  standard('finances', 'grants', 'Applying for a grant', 'choice', { 'needs-501c3': yes, 'uses-sponsor-name': yes }),
  standard('finances', 'budget', 'The annual budget', 'permission', { 'covers-the-fiscal-year': yes, 'has-every-part': yes, approved: yes, 'sent-by-due-date': yes }),
  standard('finances', 'reports', 'Financial reports', 'permission', { 'main-account': yes, 'days-after-quarter': number, 'sent-by-due-date': yes, 'receipts-attached': yes, 'petty-cash-reported': yes, 'keeps-petty-cash': yes }),
  // When the reports of those an organization sponsors are due to it. Asked of nobody's own documents, but of those of whoever they follow: see `report-dates.ts`.
  standard('finances', 'report-dates', 'When the reports of those it sponsors are due', 'statement', {}, { terms: ['months', 'due'], usual: 'when-reports-are-due' }),
  standard('finances', 'controls', 'A member’s financial controls', 'statement', {}, { terms: ['petty-cash'] }),
  standard('finances', 'controls-revisions', 'Revising a member’s financial controls', 'choice', { 'first-form': yes, 'member-objects': yes, significant: yes, referred: yes }),
  standard('finances', 'sponsorship', 'Fiscal sponsorship', 'statement', {}, { terms: ['fee', 'fiscal-year'] }),
  standard('finances', 'sponsorship-ending', 'Ending fiscal sponsorship', 'permission', { 'notice-days': number, 'in-writing': yes }),

  // Donations.
  standard('donations', 'cash-deposits', 'Depositing cash donations', 'permission', { 'days-since-received': number, 'designated-account': yes }),
  standard('donations', 'checks', 'Donations by check', 'permission', { 'payable-to-sponsor': yes, 'notes-the-member': yes }, { usual: 'donation-checks' }),
  standard('donations', 'donation-boxes', 'Donation boxes', 'permission', { portable: yes, labeled: yes, lockable: yes, monitored: yes, 'approved-first': yes, supervised: yes, 'box-approved': yes }, { usual: 'donation-boxes' }),
  standard('donations', 'online-platforms', 'Collecting donations online', 'permission', { 'platform-approved': yes }),

  // Events.
  standard('events', 'activity-approval', 'Approving an activity that raises money', 'choice', { 'formal-fundraiser': yes, 'charges-or-sells': yes }),
  standard('events', 'permits', 'An event that needs a permit', 'permission', { 'asked-in-writing': yes, 'days-ahead': number, 'committee-approved': yes, 'insurance-shared': yes, 'needs-a-permit': yes }, { usual: 'proposing-in-time' }),
  standard('events', 'fundraising', 'Raising money', 'permission', { approved: yes, 'all-to-charity': yes, 'results-reported': yes, 'givers-told-what-for': yes, 'two-count-the-cash': yes, 'fundraiser-licensed': yes, 'fundraiser-has-a-share': yes }, { usual: 'raising-money-in-the-groups-name' }),

  // Operations: the places a group looks after.
  standard('operations', 'public-hours', 'Open to the public', 'permission', { 'weekly-open-hours': number, 'in-season': yes, 'bad-weather': yes, 'hours-posted': yes, 'posted-hours': number, 'weekend-posted-hours': number }, { usual: 'keeping-the-garden-open' }),
  standard('operations', 'space-use', 'Using the space', 'permission', { 'for-private-gain': yes, alcohol: yes, 'illegal-or-nuisance': yes, litter: yes, stealing: yes, loud: yes, respectful: yes, smoking: yes, 'illicit-drugs': yes, gambling: yes }, { usual: 'what-the-space-allows' }),
  standard('operations', 'space-changes', 'Changing the space', 'choice', { change: choice, 'tree-height': number }),
  standard('operations', 'hazardous-storage', 'Storing hazardous substances', 'permission', { hazardous: yes, 'small-fuel': yes, 'garden-chemical': yes, 'locked-away': yes }),
  standard('operations', 'animals', 'Animals', 'permission', { 'group-allows-dogs': yes, 'on-a-leash': yes, 'guardian-responsible': yes, 'cleans-up': yes, 'is-a-pet': yes }, { usual: 'pets-in-the-garden' }),
  standard('operations', 'incident-reports', 'Reporting an injury or loss', 'permission', { 'days-since': number, 'to-the-right-person': yes, 'says-who-when-where': yes, 'says-what-happened': yes, 'says-resolution': yes }, { usual: 'a-complete-incident-report' }),
  standard('operations', 'keys', 'Keys', 'permission', { 'key-procedures-adopted': yes, 'sponsor-has-current-key': yes, 'members-have-access': yes }),

  // Governance any nonprofit has: its purposes, which document governs, conflicts of interest, its records.
  standard('procedure', 'mission', 'Within the organization’s purposes', 'permission', { purpose: choice }, { usual: 'within-the-mission' }),
  standard('procedure', 'principal-office', 'The principal office', 'statement', {}, { terms: ['county', 'state'] }),
  standard('procedure', 'precedence', 'Which document governs', 'choice', { conflict: choice }),
  standard('procedure', 'conflicts-of-interest', 'Deciding with a conflict of interest', 'permission', { disclosed: yes, 'left-the-room': yes, 'disinterested-votes-for': number, 'disinterested-present': number }),
  standard('procedure', 'interested-persons', 'An interested person', 'permission', { 'holds-a-governing-role': yes, 'financial-interest': yes, 'family-of-an-official': yes }),
  standard('procedure', 'conflict-records', 'Minutes of a conflict of interest', 'permission', { 'names-recorded': yes, 'interest-recorded': yes, 'decision-recorded': yes, 'attendance-recorded': yes }),
  standard('procedure', 'annual-disclosures', 'Annual conflict of interest statements', 'permission', { 'received-policy': yes, 'read-policy': yes, 'agreed-to-comply': yes, 'understands-charitable-purpose': yes }),
  standard('procedure', 'periodic-reviews', 'Periodic reviews', 'permission', { 'compensation-reviewed': yes, 'arrangements-reviewed': yes }),
  standard('procedure', 'agreement-changes', 'Changing an agreement', 'permission', { 'in-writing': yes, 'signed-by-both': yes }),
  standard('procedure', 'disputes', 'Settling a dispute', 'choice', { 'talked-in-good-faith': yes, mediated: yes }, { usual: 'settling-a-dispute' }),
  standard('procedure', 'committee-makeup', 'A committee’s make-up', 'permission', { 'committee-size': number, 'members-on-it': number, 'directors-on-it': number, 'elected-by-majority': yes }),
  standard('procedure', 'advisory-committees', 'An advisory committee', 'permission', { 'acts-for-the-organization': yes }),
  standard('documents', 'records', 'The organization’s records', 'permission', { 'has-certificate': yes, 'has-bylaws': yes, 'has-policies': yes, 'has-minutes': yes, 'has-contact-lists': yes }),

  // Meetings any nonprofit holds.
  standard('meetings', 'when-the-members-meet', 'When the members meet', 'statement', {}, { terms: ['often', 'week', 'day', 'starts', 'ends', 'months'], usual: 'monthly-meeting-day' }),
  standard('meetings', 'when-the-board-meets', 'When the board meets', 'statement', {}, { terms: ['often', 'week', 'day', 'starts', 'ends', 'months'], usual: 'when-the-board-meets' }),
  standard('meetings', 'annual-meeting', 'The annual meeting', 'permission', { 'days-before-year-end': number, 'before-the-board': yes }),
  standard('meetings', 'special-meetings', 'Calling a special meeting', 'permission', { 'directors-calling': number, 'officer-calling': yes, 'members-demanding': number, 'voting-members': number, 'officers-agree': yes, 'notice-days': number }, { usual: 'calling-a-special-meeting' }),
  standard('meetings', 'presiding', 'Who presides', 'choice', { 'president-present': yes, 'vice-president-present': yes, 'treasurer-present': yes, 'secretary-present': yes }),
  standard('meetings', 'materials', 'What members get before a meeting', 'permission', { 'business-days-ahead': number, 'voter-list-ready': yes }),
  standard('meetings', 'acting-without-a-meeting', 'Acting without a meeting', 'permission', { consenting: number, eligible: number, 'consents-kept': yes }),
  standard('meetings', 'board-meetings', 'The board’s meetings', 'permission', { 'regular-meetings': number, 'days-before-year-end': number, 'after-the-members': yes }),
  standard('meetings', 'board-notice', 'Notice of a board meeting', 'permission', { 'fixed-by-the-board': yes, 'regular-meeting': yes, 'must-be-held-sooner': yes, 'notice-hours': number, 'agenda-sent': yes, waived: yes }),
  standard('meetings', 'board-quorum', 'A quorum of the board', 'permission', { present: number, 'entire-body': number, 'officers-present': number }, { usual: 'a-quorum-of-the-executive' }),
  standard('meetings', 'remote-participation', 'Taking part from elsewhere', 'permission', { 'all-can-hear': yes }),
  // The bylaws' words on it, whole: what they let somebody do from elsewhere, and how notices go.
  standard('meetings', 'meeting-from-elsewhere', 'Meeting and voting from elsewhere', 'statement', {}, { terms: ['members', 'bodies', 'absent', 'proxies', 'email'], usual: 'meeting-from-elsewhere' }),
  // A ballot sent in before a meeting, by what is decided there: nobody has one where no document says so.
  standard('meetings', 'absentee-voting', 'Voting before a meeting', 'permission', { matter: choice }, { usual: 'voting-before-a-meeting' }),
  // What Meetings does once one is over, and at the end of it.
  standard('meetings', 'minutes', 'The minutes of a meeting', 'statement', {}, { terms: ['draft-due', 'remind', 'list-names'], usual: 'the-minutes-of-a-meeting' }),
  standard('meetings', 'next-agenda', 'The next meeting’s agenda', 'statement', {}, { terms: ['at-the-meeting'], usual: 'the-next-agenda' }),

  // The board and its people.
  standard('membership', 'board-makeup', 'The board’s make-up', 'permission', { directors: number, 'member-directors': number }),
  standard('membership', 'resignation', 'Resigning', 'permission', { 'in-writing': yes, 'notice-days': number, 'circumstances-prevent': yes, 'resignation-notice': number }, { usual: 'an-officer-resigning' }),
  standard('membership', 'vacancies', 'Filling a vacancy on the board', 'permission', { 'votes-for': number, 'in-office': number, 'can-represent': yes }),
  standard('membership', 'removal-by-members', 'The members removing a director', 'permission', { 'votes-for': number, 'all-members': number, 'notice-given': yes }),
  standard('membership', 'office-vacancies', 'Filling an office', 'permission', { 'votes-for': number, 'entire-body': number }),
  // Which of the two it is: whose office is empty is told, and policies/empty-office.rego knows whether it is the president's, and whether there is a vice president.
  standard('membership', 'filling-an-office', 'Who fills an empty office', 'choice', { position: choice, 'is-presidency': yes, 'has-vice-president': yes }, { usual: 'filling-an-office' }),
  standard(
    'membership',
    'officer-removal',
    'Removing an officer',
    'permission',
    { 'votes-for': number, 'votes-against': number, 'votes-cast': number, 'entire-body': number, 'voting-members': number, 'members-told': yes, 'officer-notice': number, 'officer-heard': yes, 'found-so': yes },
    { usual: 'removing-an-officer' }
  ),
  standard('membership', 'sanctions', 'Suspending a member’s rights', 'permission', { 'on-probation': yes, 'weeks-on-probation': number, 'members-written-to': yes, heard: yes }),
  standard('membership', 'grievances', 'Hearing a member’s grievance', 'permission', { 'brought-to-committee': yes, 'president-told': yes, 'president-referred': yes, 'votes-to-hear': number, 'votes-cast': number }),
  // Asked as somebody applies: who sees to it, and what they are at first. Whether somebody may is worked out from the first, by their role: see policies/applicants.rego.
  standard('membership', 'applicants', 'Who looks over somebody who wants to join', 'choice', {}, { usual: 'who-looks-over-an-applicant' }),
  standard('membership', 'confirming', 'Who may welcome somebody who asks to join', 'permission', { roles: choice }),
  // The list of members: whom the documents leave it to, as one answer (`every-member`, `members-in-full`, or whoever the answer names), and whether somebody with these roles is one of them, which is worked out from that: see policies/member-list.rego.
  standard('membership', 'list-readers', 'Whom the list of members is for', 'choice', { 'on-probation': yes }, { usual: 'who-sees-the-list-of-members' }),
  standard('membership', 'member-list', 'Who may see the list of members', 'permission', { roles: choice, 'on-probation': yes }),
  // Who has paid their dues: whom the documents leave the record to, and whether somebody with these roles keeps it: see policies/dues-keeping.rego.
  standard('membership', 'dues-keepers', 'Whose the record of dues is', 'choice', {}, { usual: 'who-keeps-the-record-of-dues' }),
  standard('membership', 'dues-keeping', 'Who may keep the record of dues', 'permission', { roles: choice }),
  // What Members asks somebody who wants to join, before anybody looks them over: a form, see form.ts.
  standard('membership', 'application', 'What somebody who wants to join is asked', 'statement', {}, { usual: 'membership-application' }),
  standard('membership', 'starting-status', 'What a newcomer is at first', 'choice', {}, { usual: 'what-a-newcomer-is' }),
  standard('membership', 'renewal', 'Renewing a member’s agreement', 'permission', { 'days-before-expiry': number }),
  standard('membership', 'non-discrimination', 'Treating everyone fairly', 'permission', { 'protected-grounds': yes }, { usual: 'treating-everyone-fairly' }),
  // What each member gives, how a newcomer joins on trial, and what happens when a rule is broken.
  standard('membership', 'committee-membership', 'Joining a committee', 'permission', { 'in-good-standing': yes, 'attended-a-committee-meeting': yes }, { usual: 'joining-a-committee' }),
  standard('membership', 'committee-service', 'Serving on a committee', 'permission', { 'on-a-committee': yes, 'on-the-executive': yes }, { usual: 'serving-on-a-committee' }),
  standard('membership', 'contribution', 'A member’s share of the work', 'permission', { 'scheduled-hours': number, 'work-hours': number, 'meetings-attended': number, 'meetings-held': number, 'on-a-committee': yes, 'workdays-attended': number, 'led-an-event': yes }, { usual: 'a-members-share' }),
  standard(
    'membership',
    'trial-membership',
    'Finishing a trial membership',
    'permission',
    { 'months-on-trial': number, 'hours-volunteered': number, trained: yes, 'kept-the-guidelines': yes, 'sponsor-reported': yes, 'members-approved': yes, 'meetings-attended': number, 'joining-as': choice, 'weeks-on-trial': number },
    { usual: 'finishing-a-trial' }
  ),
  standard('membership', 'discipline', 'The next step of discipline', 'choice', { severity: choice, 'last-step': choice }, { usual: 'the-next-step' }),
  // The kinds of member, and how one becomes another: full, new, reduced, or a friend of the group.
  standard('membership', 'leadership', 'Who may lead', 'permission', { kind: choice }, { usual: 'who-may-lead' }),
  standard('membership', 'friends', 'Becoming a friend of the group', 'permission', { 'members-voted': yes }, { usual: 'becoming-a-friend' }),
  standard(
    'membership',
    'full-membership',
    'Becoming a full member',
    'permission',
    { 'months-since-joining': number, 'sped-up': yes, 'meetings-attended': number, 'meetings-held': number, 'kept-their-hours': yes, 'took-part': yes, 'members-approved': yes },
    { usual: 'becoming-a-full-member' }
  ),
  standard('membership', 'stages', 'The stages of membership', 'statement', {}, { usual: 'the-stages-of-membership' }),
  standard(
    'membership',
    'staying-active',
    'Staying a full member',
    'permission',
    { 'on-a-committee': yes, 'months-as-full-member': number, 'meetings-missed-in-a-row': number, 'meetings-attended': number, 'meetings-held': number },
    { usual: 'staying-a-full-member' }
  ),
  standard('membership', 'reduced-membership', 'Removing a member who was reduced', 'permission', { 'months-since-reduced': number }, { usual: 'removing-a-reduced-member' }),
  standard('membership', 'monthly-contribution', 'A member’s share this month', 'permission', { 'in-season': yes, 'scheduled-this-month': number, 'worked-this-month': number }, { usual: 'this-months-share' }),
  // Dues: when they are collected, and what a newcomer pays.
  standard('membership', 'dues-collection', 'Collecting dues', 'permission', { 'in-collection-month': yes, 'arranged-otherwise': yes }, { usual: 'collecting-dues' }),
  standard('membership', 'dues-timing', 'When a newcomer’s dues are due', 'permission', { 'days-since-joining': number }, { usual: 'when-dues-are-due' }),
  standard('membership', 'dues-proration', 'What a newcomer pays', 'choice', { 'joined-in-season': yes }, { usual: 'what-a-newcomer-pays' }),
  // Discipline beyond the next step: how serious, suspensions, appeals, expulsion, and due process.
  standard('membership', 'offense-severity', 'How serious an offense is', 'choice', { offense: choice }, { usual: 'how-serious-it-is' }),
  standard('membership', 'suspension', 'During a suspension', 'permission', { suspension: choice, 'at-an-event': yes, 'on-the-property': yes, 'has-key': yes }, { usual: 'during-a-suspension' }),
  standard('membership', 'suspension-breach', 'Breaking a suspension', 'choice', { suspended: yes }, { usual: 'breaking-a-suspension' }),
  standard('membership', 'appeals', 'Appealing a suspension', 'permission', { appealed: yes, 'executive-voted-to-reverse': yes }, { usual: 'appealing-a-suspension' }),
  standard('membership', 'appeal-waiting', 'Waiting on an appeal', 'permission', { 'chair-agrees': yes, 'coordinator-agrees': yes, 'members-agreeing': number, 'voting-members': number }, { usual: 'waiting-on-an-appeal' }),
  standard(
    'membership',
    'expulsion',
    'Expelling a member',
    'permission',
    { 'notice-given': number, 'offered-hearing': yes, 'votes-for': number, 'votes-cast': number, stole: yes, harassed: yes, 'raised-money-unapproved': yes, 'results-unreported': yes, consensus: yes, 'cure-period-over': yes, 'told-in-writing': yes, 'members-present': number, 'voting-members': number },
    { usual: 'ending-a-membership' }
  ),
  standard('membership', 'due-process', 'Due process', 'statement', {}, { usual: 'the-right-to-be-heard' }),
  standard('membership', 'emergency-action', 'Acting in an emergency', 'statement', {}, { usual: 'acting-in-an-emergency' }),
  // Officers: missing meetings, vacancies, and how they are removed.
  standard('membership', 'officer-standing', 'An officer in good standing', 'permission', { 'meetings-missed-in-a-row': number, 'meetings-attended': number, 'meetings-held': number }, { usual: 'an-officer-in-good-standing' }),
  standard('membership', 'officer-absence', 'An officer who misses meetings', 'permission', { 'meetings-missed-in-a-row': number, 'told-in-writing': yes, 'meetings-attended': number, 'meetings-held': number }, { usual: 'asking-an-officer-to-step-down' }),
  standard('membership', 'vacancy-elections', 'Filling a vacancy by election', 'permission', { 'members-notified': yes, 'office-empty': yes, 'elected-at-next-meeting': yes }, { usual: 'electing-to-a-vacancy' }),
  standard('membership', 'removal-procedures', 'How someone is removed from office', 'statement', {}, { usual: 'removing-from-office' }),
  standard('growth', 'membership-priority', 'Who is offered membership first', 'permission', { 'member-elsewhere': yes }, { usual: 'offered-membership-first' }),
  // The space: keys, locking up, what is left behind, planting, water, trash and food.
  standard('operations', 'children', 'Children in the space', 'permission', { 'guardian-permission': yes, 'adults-in-charge': number, 'child-age': number, 'guardian-present': yes, 'adult-supervising': yes }, { usual: 'children-at-activities' }),
  standard('operations', 'looking-after', 'Looking after the space', 'statement', {}, { usual: 'looking-after-the-space' }),
  standard(
    'operations',
    'key-holding',
    'Who holds a key',
    'permission',
    { 'volunteer-hours': number, 'volunteer-oriented': yes, 'vouched-for': yes, 'agreed-key-rules': yes, kind: choice, 'sponsorship-done': yes, 'group-agreed': yes, 'requirements-completed': yes, 'fee-paid': yes },
    { usual: 'getting-a-key' }
  ),
  standard('operations', 'key-care', 'Keeping a key', 'permission', { 'copied-or-handed-on': yes, 'lost-one': yes, 'paid-for-lost': yes, 'gate-locked': yes, 'property-secured': yes }, { usual: 'keeping-a-key' }),
  standard('operations', 'locking-up', 'Locking up', 'permission', { 'gate-locked': yes, 'property-secured': yes, 'present-while-open': yes }, { usual: 'locking-up' }),
  standard('operations', 'resource-return', 'Giving back a shared resource', 'permission', { 'signed-a-letter': yes }, { usual: 'giving-back-a-resource' }),
  standard('operations', 'resource-review', 'Reviewing who holds what', 'statement', {}, { usual: 'reviewing-the-shares' }),
  standard('operations', 'abandoned-items', 'Things left behind', 'permission', { 'left-overnight': yes, warnings: number, 'members-voted': yes }, { usual: 'things-left-behind' }),
  standard('operations', 'planting-approval', 'Planting in shared ground', 'permission', { 'planting-approved': yes }, { usual: 'planting-in-shared-ground' }),
  standard('operations', 'water-use', 'Watering from a hydrant', 'permission', { 'permit-in-effect': yes, 'in-season': yes, hour: number, 'before-hours': yes }, { usual: 'using-a-hydrant' }),
  standard('operations', 'trash', 'Putting out trash', 'permission', { night: choice, hour: number, recycling: yes }, { usual: 'when-trash-goes-out' }),
  standard('operations', 'food', 'Serving food', 'permission', { 'temporary-food-permit': yes, 'home-processed-safe': yes }, { usual: 'serving-food' }),
  standard('operations', 'open-hours', 'The open hours', 'statement', {}, { usual: 'the-open-hours' }),
  // Meetings: the regular meeting, taking part, the rules of order, and the executive's say.
  standard('meetings', 'regular-meetings', 'Holding the regular meeting', 'permission', { 'in-season': yes, 'on-the-set-day': yes, 'on-the-fallback-day': yes, 'notice-posted': yes }, { usual: 'holding-the-regular-meeting' }),
  standard('meetings', 'participation', 'Taking part in a meeting', 'permission', { 'follows-posted-rules': yes }, { usual: 'taking-part-in-a-meeting' }),
  standard('meetings', 'attendance-load', 'The meetings each role attends', 'choice', { role: choice }, { usual: 'meetings-each-role-attends' }),
  standard('meetings', 'floor', 'Having the floor', 'permission', { 'given-the-floor': yes }, { usual: 'having-the-floor' }),
  standard('meetings', 'chair-in-debate', 'The chair in debate', 'permission', { 'temporary-chair-asked': yes }, { usual: 'the-chair-in-debate' }),
  standard('meetings', 'chair-motions', 'The chair making motions', 'statement', {}, { usual: 'the-chair-making-motions' }),
  standard('meetings', 'order-of-business', 'The order of business', 'statement', {}, { usual: 'the-order-of-business' }),
  standard('meetings', 'chair-votes', 'When the chair votes', 'permission', { tied: yes }, { usual: 'when-the-chair-votes' }),
  standard('meetings', 'veto', 'Vetoing a decision of the members', 'permission', { 'votes-for': number, 'executive-members': number }, { usual: 'vetoing-a-decision' }),
  standard('meetings', 'nominations', 'Nominating a candidate', 'permission', { 'at-the-nominating-meeting': yes, 'for-a-vacancy': yes, seconded: yes, 'candidate-may-serve': yes, nominated: yes }, { usual: 'nominating-a-candidate' }),
  // Procedure: the parliamentary authority, the committees, and the rules above the group's own.
  // The services: whose each is to look after, and whether somebody with these roles may put a change together for one: see policies/administering.rego.
  standard('procedure', 'apps', 'Who looks after each app', 'choice', { 'which-app': choice }, { usual: 'who-looks-after-each-app' }),
  standard('procedure', 'administering', 'Who may change what an app goes by', 'permission', { 'which-app': choice, roles: choice }),
  standard('procedure', 'parliamentary-authority', 'The parliamentary authority', 'statement', {}, { usual: 'rules-of-order' }),
  standard(
    'procedure',
    'committee-creation',
    'Starting a committee',
    'permission',
    { 'purpose-written': yes, 'committee-members': number, 'has-head': yes, 'votes-for': number, 'votes-cast': number, 'head-on-the-executive': yes },
    { usual: 'starting-a-committee' }
  ),
  standard('procedure', 'committees', 'The committees', 'statement', {}, { usual: 'the-committees' }),
  standard('procedure', 'additional-committees', 'Committees the members added', 'statement', {}, { usual: 'committees-the-members-created' }),
  standard('procedure', 'compliance', 'Keeping to the rules above the group’s own', 'permission', { 'keeps-the-bylaws': yes, 'keeps-the-license': yes, lawful: yes }, { usual: 'keeping-to-the-rules-above' }),
  standard('procedure', 'parent-work', 'Taking part in a parent’s work', 'statement', {}, { usual: 'taking-part-in-the-parents-work' }),
  // Records: the minutes, the seal, and the secretary.
  standard('documents', 'minutes', 'Complete minutes', 'permission', { 'lists-who-came': yes, 'lists-motions': yes, 'minutes-posted': yes }, { usual: 'complete-minutes' }),
  standard('documents', 'minutes-timing', 'Notices and minutes on time', 'permission', { 'notice-days': number, 'days-to-minutes': number }, { usual: 'the-secretary-on-time' }),
  standard('documents', 'seal', 'Who keeps the seal', 'choice', { 'secretary-holds-it': yes }, { usual: 'keeping-the-seal' }),
  standard('documents', 'secretary-duties', 'The duties of the secretary', 'statement', {}, { usual: 'the-secretarys-duties' }),
  standard('finances', 'report-checks', 'A quarterly report ready to send', 'permission', { 'balance-matches': yes, 'money-missing': yes, 'shortfall-noted': yes, 'transactions-valid': yes, 'receipts-attached': yes, 'checks-cleared': yes }, { usual: 'a-report-ready' }),
  // Publicity: flyers, photos, and the group's chat.
  standard('www', 'flyers', 'A flyer', 'permission', { 'name-written-right': yes, serif: yes, 'black-ink': yes, 'text-editable': yes, 'margin-inches': number }, { usual: 'a-flyer' }),
  standard('www', 'photos', 'A photo to post', 'permission', { 'awkward-faces': yes, 'clutter-in-frame': yes, 'empty-audience': yes, 'plants-in-frame': yes }, { usual: 'a-photo-to-post' }),
  standard('www', 'chat-rooms', 'Where a message goes', 'choice', { topic: choice }, { usual: 'where-a-message-goes' }),
  standard('events', 'amplified-sound', 'Amplified sound', 'permission', { 'sound-permit': yes, 'hours-of-music': number, 'ends-at': number }, { usual: 'amplified-sound' }),
  standard('events', 'event-proposals', 'An event proposal', 'permission', { 'charges-entry': yes, 'donations-to-group': yes, alcohol: yes, 'member-supervising': yes }, { usual: 'an-event-proposal' }),
  standard('growth', 'member-limit', 'Room for another member', 'permission', { members: number }, { usual: 'room-for-a-member' }),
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
      'joint-effort': yes,
      'discussed-at-meeting': yes,
    },
    { usual: 'holding-an-event' }
  ),
  standard('projects', 'project-approval', 'Taking on a project', 'permission', { 'regular-upkeep': yes, 'proposal-complete': yes, 'steward-named': yes, funded: yes, 'project-approved': yes }, { usual: 'taking-on-a-project' }),
  standard('projects', 'proposals', 'A complete project proposal', 'permission', Object.fromEntries(['description', 'sketch', 'benefits', 'challenges', 'maintenance', 'funding', 'tools', 'space', 'timeline', 'steward', 'alternatives', 'details'].map((part) => [`answers-${part}`, yes])), { usual: 'a-complete-project-proposal' }),
  standard('meetings', 'agenda', 'Adding to an agenda', 'permission', { 'days-before-meeting': number, urgent: yes, 'members-agreed': yes }, { usual: 'adding-to-the-agenda' }),
  // Whom the documents leave the agenda of the members' meeting to, and whether somebody with these roles may put a body's in order, which is worked out from that and from who runs its meetings: see policies/ordering-the-agenda.rego.
  standard('meetings', 'agenda-keepers', 'Who keeps the agenda', 'choice', {}, { usual: 'who-keeps-the-agenda' }),
  standard('meetings', 'ordering-the-agenda', 'Who may put an agenda in order', 'permission', { roles: choice, body: choice }),
  // Whom the documents leave the place of a meeting to; and what is worked out from that and from the positions: whose task it is by their titles, and whether somebody with these roles may book one for a body: see policies/place-keepers.rego and policies/booking-the-place.rego.
  standard('meetings', 'place-bookers', 'Who books the place for a meeting', 'choice', { 'committee-meeting': yes }, { usual: 'who-books-the-place' }),
  standard('meetings', 'place-keepers', 'Who books the places to meet', 'statement', {}, { terms: ['positions', 'committee-heads'] }),
  standard('meetings', 'booking-the-place', 'Who may book the place for a meeting', 'permission', { roles: choice, body: choice }),

  // Money any nonprofit handles.
  standard('finances', 'compensation', 'Paying directors and officers', 'permission', { 'reasonable-expense': yes, 'board-approved': yes }),
  standard('finances', 'staff', 'Employing staff', 'permission', { 'board-appointed': yes, 'pay-authorized-by-majority': yes }),
  standard('finances', 'advisor-pay', 'Paying an advisor', 'permission', { salary: yes, 'reimbursement-authorized': yes }),
  standard('finances', 'signing-authority', 'Signing for the organization', 'permission', { 'board-authorized': yes, 'extra-signature-required': yes, 'extra-signature-given': yes }),
  standard('finances', 'investments', 'Investing the organization’s funds', 'permission', { 'board-approved': yes }),
  standard('finances', 'annual-report', 'The annual financial report', 'permission', { 'verified-or-certified': yes, 'presented-at-annual-meetings': yes, complete: yes, 'months-since-period-end': number }),
  standard('finances', 'kind-of-organization', 'What kind of non-profit it is', 'statement', {}, { terms: ['kind', 'support', 'supports', 'tie', 'under'], usual: 'kind-of-organization' }),
  standard('finances', 'fiscal-year', 'The fiscal year', 'statement', {}, { terms: ['starts-in', 'starts-on'], usual: 'the-fiscal-year' }),
  standard('finances', 'indemnification', 'Indemnifying someone', 'permission', { 'bad-faith-or-dishonesty': yes, 'personal-gain': yes }),
  standard('finances', 'remaining-funds', 'Where a member’s remaining funds go', 'choice', { 'new-sponsor-or-charity': yes, 'fits-the-mission': yes }),
  standard('donations', 'board-giving', 'The board’s own giving', 'permission', { 'gave-this-year': yes, 'gave-in-window': yes }),
  standard('operations', 'upkeep', 'Keeping a space up', 'permission', { 'kept-clean': yes, 'plants-cared-for': yes, 'repairs-reported': yes }),
  standard('operations', 'insurance', 'Helping with the insurance', 'permission', { 'forms-assisted': yes }),
  // Shared resources: whatever a group shares out and lends, as garden plots, beds, lockers or tools, and what having one asks.
  standard('operations', 'resource-allocation', 'Sharing out a resource', 'permission', { 'eligible-for-it': yes, 'holds-one-already': yes, 'sharing-it': yes, 'next-in-line': yes, 'resource-approved': yes, 'household-holds': number, 'second-requests-open': yes }, { usual: 'assigning-a-shared-resource' }),
  standard('operations', 'resource-keeping', 'Keeping a shared resource', 'permission', { 'kept-up': yes, 'notified-in-writing': yes, 'days-since-notice': number, notices: number }, { usual: 'keeping-a-shared-resource' }),
  standard(
    'operations',
    'resource-lending',
    'Borrowing something the group shares',
    'permission',
    { 'in-good-standing': yes, 'tools-out': number, 'shown-how': yes, 'tool-kind': choice, 'leaves-the-space': yes, cleared: yes },
    { usual: 'borrowing-a-tool' }
  ),
  standard('operations', 'resource-terms', 'What holding a shared resource gives', 'statement', {}, { usual: 'the-plots' }),
  standard('operations', 'early-reservation', 'Reserving a shared resource early', 'permission', { 'only-hours-or-meeting-left': yes, 'days-to-next-chance': number, 'executive-agreed': yes }, { usual: 'reserving-a-plot-early' }),
  standard('operations', 'planting-deadline', 'Putting a resource to use by the deadline', 'permission', { planted: yes }, { usual: 'planting-by-the-deadline' }),
  standard('operations', 'cleanup-deadline', 'Cleaning up at the end of the season', 'permission', { 'cleaned-up': yes }, { usual: 'cleaning-up-by-the-deadline' }),
  standard('operations', 'others-resources', 'Using a resource someone else holds', 'permission', { 'own-resource': yes, 'owner-permission': yes }, { usual: 'tending-only-your-own' }),
  standard('operations', 'structures', 'Building a structure', 'permission', { 'structure-approved': yes, 'structure-height': number }, { usual: 'building-on-a-plot' }),
  standard('operations', 'planting-limits', 'What may be planted', 'permission', { invasive: yes, 'in-raised-bed': yes, 'plant-kind': choice, annual: yes, 'plant-height': number, 'changes-shared-beds': yes }, { usual: 'what-may-be-planted' }),
  standard('operations', 'organic', 'Growing organically', 'permission', { 'chemicals-used': yes }, { usual: 'growing-organically' }),
  standard('operations', 'shared-supplies', 'Using shared supplies', 'permission', { supply: choice, 'written-permission': yes }, { usual: 'using-shared-supplies' }),
  standard('operations', 'personal-storage', 'Leaving personal things in the space', 'permission', { 'storage-allowed': yes }, { usual: 'storing-personal-items' }),
  standard('operations', 'compost', 'Using the compost', 'permission', { 'compost-trained': yes }, { usual: 'using-the-compost' }),
  standard('operations', 'produce', 'Giving away produce', 'permission', { 'produce-items': number, 'members-voted': yes, reserved: yes, 'grown-here': yes }, { usual: 'giving-away-produce' }),
  // The space through the year: its seasons, who opens it, guests, booking it, and private use.
  standard('operations', 'seasons', 'The seasons', 'statement', {}, { usual: 'the-seasons' }),
  standard('operations', 'winter-access', 'Using the space out of season', 'statement', {}, { usual: 'out-of-season' }),
  standard('operations', 'open-gate', 'Keeping the gate open', 'permission', { 'minutes-working': number, daylight: yes }, { usual: 'keeping-the-gate-open' }),
  standard('operations', 'opening-duties', 'Whoever opens the space', 'statement', {}, { usual: 'whoever-opens' }),
  standard('operations', 'guests', 'Guests', 'permission', { 'accompanied-by-member': yes }, { usual: 'bringing-a-guest' }),
  standard('operations', 'space-booking', 'Booking part of the space', 'permission', { 'space-free': yes, 'will-clean-up': yes, 'days-ahead': number }, { usual: 'using-the-space' }),
  standard('operations', 'private-use', 'Private use of the space', 'permission', { 'proposal-submitted': yes, 'executive-approved': yes, 'promoted-as-official': yes }, { usual: 'private-use' }),
  standard('operations', 'design-approval', 'Approving a design or a structure', 'permission', { 'design-approved': yes }, { usual: 'changing-the-design' }),
  standard('operations', 'water-and-litter', 'Water and litter', 'statement', {}, { usual: 'water-and-litter' }),
  // Members: what they do and may expect, volunteers, organizations as members, rejoining, and hardship.
  standard('membership', 'member-responsibilities', 'What members do', 'statement', {}, { usual: 'what-members-do' }),
  standard('membership', 'member-rights', 'Members’ rights', 'statement', {}, { usual: 'members-rights' }),
  standard('membership', 'volunteers', 'Volunteers', 'statement', {}, { usual: 'what-volunteers-do' }),
  standard('membership', 'volunteer-logging', 'Logging volunteer work', 'statement', {}, { usual: 'logging-volunteer-work' }),
  standard('membership', 'signatures', 'Signing the bylaws', 'statement', {}, { usual: 'signing-the-bylaws' }),
  standard(
    'membership',
    'group-membership',
    'An organization joining as a member',
    'permission',
    { representatives: number, 'applicant-hours': number, 'joined-a-committee': yes, 'came-to-a-meeting': yes, 'fee-paid': yes, 'form-completed': yes, 'agreement-signed': yes },
    { usual: 'an-organization-joining' }
  ),
  standard(
    'membership',
    'sponsored-organizations',
    'Being a sponsored organization',
    'permission',
    { 'group-requirements-met': yes, 'representative-meetings': number, 'in-touch': yes, 'terms-kept': yes, 'contribution-accepted': yes },
    { usual: 'a-sponsored-organization' }
  ),
  standard('membership', 'sponsorship-terms', 'What being a sponsored organization gives', 'statement', {}, { usual: 'what-sponsorship-gives' }),
  standard('membership', 'readmission', 'Rejoining after removal', 'permission', { 'next-season': yes, 'requirements-met': yes, 'problem-allows': yes, 'members-voted': yes }, { usual: 'rejoining-after-removal' }),
  standard('membership', 'emergency-suspension', 'Suspending in an emergency', 'permission', { 'immediate-risk': yes, 'executive-approving': number, 'involved-recused': yes, 'reviewed-at-next-meeting': yes }, { usual: 'suspending-in-an-emergency' }),
  standard('membership', 'dues-relief', 'Dues in hardship', 'choice', { 'unable-to-afford': yes }, { usual: 'dues-in-hardship' }),
  standard('membership', 'grievance-presiding', 'Who presides over a grievance', 'choice', { 'against-the-president': yes }, { usual: 'who-presides-over-a-grievance' }),
  standard('membership', 'interim-officers', 'Filling an office until the next election', 'permission', { contested: yes, elected: yes }, { usual: 'filling-an-office-for-now' }),
  // Meetings and committees: the executive's own meetings, conflicts, and staffing the committees.
  // How often it meets, as a routine or as the members' does, and on which day, where it has one.
  standard('meetings', 'executive-meetings', 'The executive’s meetings', 'statement', {}, { terms: ['often', 'week', 'day', 'starts', 'ends', 'months'], usual: 'the-executives-meetings' }),
  standard('meetings', 'conflicts-at-a-meeting', 'Settling a conflict at a meeting', 'permission', { 'conflict-resolved': yes, 'on-the-next-agenda': yes }, { usual: 'settling-a-conflict-at-a-meeting' }),
  standard('procedure', 'committee-staffing', 'Staffing the committees', 'statement', {}, { usual: 'staffing-the-committees' }),
  standard('procedure', 'outside-help', 'Help from outside groups', 'statement', {}, { usual: 'help-from-outside' }),
  standard('procedure', 'liability', 'Assuming the risk', 'statement', {}, { usual: 'assuming-the-risk' }),
  standard(
    'procedure',
    'partnerships',
    'Taking on a partnership',
    'permission',
    { 'executive-approved': yes, 'committee-approved': yes, 'discussed-at-meeting': yes, 'discloses-the-terms': yes, 'parent-requirements-met': yes },
    { usual: 'taking-on-a-partnership' }
  ),
  // Activities: proposing one, changing it, announcing it, its organizer, and what members are charged.
  standard('events', 'programming', 'Programming', 'statement', {}, { usual: 'programming' }),
  standard(
    'events',
    'proposal-contents',
    'A complete activity proposal',
    'permission',
    { 'describes-the-activity': yes, 'says-what-it-uses': yes, 'says-who-else': yes, 'says-what-is-sold': yes, 'lists-approvals': yes },
    { usual: 'a-complete-activity-proposal' }
  ),
  standard('events', 'proposal-changes', 'Changing an approved proposal', 'permission', { 'executive-told': yes, 'change-approved': yes }, { usual: 'changing-an-approved-proposal' }),
  standard('events', 'announcements', 'Announcing an activity', 'permission', { 'activity-approved': yes }, { usual: 'announcing-an-activity' }),
  standard('events', 'organizer-duties', 'The organizer’s duties', 'statement', {}, { usual: 'the-organizers-duties' }),
  standard('events', 'member-fees', 'Charging members for an activity', 'permission', { 'covers-direct-costs': yes, 'executive-approved': yes, nominal: yes, 'excludes-for-inability': yes }, { usual: 'charging-members' }),
  standard('events', 'small-events', 'A small event by donation', 'permission', { 'rules-followed': yes, 'space-stays-open': yes }, { usual: 'small-events-by-donation' }),
  // Money: the account, every transaction, a second look at the books, the budget, and the sponsor's rules.
  standard('finances', 'account-signatures', 'Using the bank account', 'permission', { 'authorized-signatures': number, 'opening-an-account': yes }, { usual: 'using-the-account' }),
  standard('finances', 'transaction-records', 'Recording every transaction', 'statement', {}, { usual: 'recording-every-transaction' }),
  standard('finances', 'personal-use', 'Spending on personal things', 'permission', { 'personal-item': yes }, { usual: 'no-personal-spending' }),
  standard('finances', 'oversight', 'A second look at the books', 'statement', {}, { usual: 'a-second-look-at-the-books' }),
  standard('finances', 'financial-updates', 'The treasurer’s update at each meeting', 'statement', {}, { usual: 'the-treasurers-update' }),
  standard('finances', 'budget-preparation', 'Preparing the annual budget', 'statement', {}, { usual: 'preparing-the-budget' }),
  standard('finances', 'sponsor-guidelines', 'Following the fiscal sponsor’s guidelines', 'statement', {}, { usual: 'following-the-sponsors-guidelines' }),
  standard('donations', 'sponsor-fee', 'The sponsor’s fee on donations', 'statement', {}, { terms: ['fee'], usual: 'the-sponsors-fee' }),
  // When the space is used, and how loudly.
  standard('operations', 'hours-of-use', 'Being in the space at an hour', 'permission', { hour: number, 'weekend-night': yes, 'making-noise': yes, 'is-member': yes, 'with-a-member': yes, 'during-open-hours': yes }, { usual: 'using-the-space-at-a-time' }),
  // Routines: whether one is due, by how often the policy that sets it says. Who sees that it is done is the authorities standard's, with the routine as the task.
  // What any organization comes to, whatever it is for: the people it pays and trusts, who it helps and how, and what it is trusted with.
  standard('staff', 'hiring', 'Filling a job', 'permission', { 'job-agreed': yes, 'job-posted': yes, 'references-asked': yes, 'terms-in-writing': yes, 'relative-of-a-decider': yes, 'relative-stepped-aside': yes }, { usual: 'filling-a-job' }),
  standard('staff', 'leaders-pay', 'Setting the pay of whoever is in charge', 'permission', { 'deciders-gain-nothing': yes, 'jobs-compared': number, 'work-reviewed': yes, 'pay-written-down': yes }, { usual: 'setting-pay' }),
  standard('staff', 'time-off', 'Taking time off', 'permission', { 'days-asked-for': number, 'days-off-left': number, 'days-ahead-asked': number, 'unwell-or-urgent': yes }, { usual: 'taking-time-off' }),
  standard('operations', 'safeguarding', 'Working with children, or people at risk', 'permission', { 'check-rules-them-out': yes, 'background-clear': yes, 'checked-person-beside-them': yes, 'two-people-asked': yes, 'trained-to-notice-harm': yes, 'agreed-to-safeguards': yes, 'years-since-checked': number }, { usual: 'working-with-children-or-people-at-risk' }),
  standard('operations', 'harm-reports', 'Who is told that somebody may be being harmed', 'choice', { 'how-sure': choice }, { usual: 'who-is-told-of-harm' }),
  standard('operations', 'driving', 'Driving for the group', 'permission', { 'has-a-license': yes, 'car-insured': yes, 'drivers-age': number, 'years-without-accident': number }, { usual: 'driving-for-us' }),
  standard('finances', 'travel', 'Paying for a trip', 'permission', { 'trip-for-the-group': yes, 'trip-agreed': yes }, { usual: 'paying-for-a-trip' }),
  standard('programs', 'eligibility', 'Who gets help', 'permission', { 'who-it-is-for': yes, 'in-real-trouble': yes, 'says-they-need-it': yes, 'shows-they-need-it': yes, 'times-this-month': number, 'times-this-year': number, 'times-this-week': number }, { usual: 'getting-help' }),
  standard('programs', 'enrollment', 'Being in a class', 'permission', { 'a-place-is-free': yes, 'form-signed': yes, 'fee-paid-or-lowered': yes, 'participants-age': number, 'fit-for-it': yes }, { usual: 'being-in-a-program' }),
  standard('programs', 'refunds', 'How much of a fee is given back', 'choice', { 'group-called-it-off': yes, 'days-of-warning': number }, { usual: 'how-much-is-given-back' }),
  standard('programs', 'fee-assistance', 'Paying less than the fee', 'permission', { 'cannot-pay-it-all': yes, 'money-left-for-it': yes, 'showed-what-they-earn': yes }, { usual: 'paying-less' }),
  standard('programs', 'awards', 'Who may have a grant or a scholarship', 'permission', { 'fits-what-was-written': yes, 'related-to-who-chooses': yes, 'reported-on-the-last': yes, 'awards-in-a-row': number }, { usual: 'having-an-award' }),
  standard('programs', 'adjustments', 'Saying no to what somebody needs', 'permission', { 'another-way-tried': yes, 'danger-or-ruin': yes, 'two-people-agreed-to-say-no': yes }, { usual: 'turning-down-what-somebody-needs' }),
  standard('programs', 'exclusion', 'Keeping somebody away', 'permission', { 'hurt-or-threatened': yes, 'warned-and-went-on': yes, 'told-why-and-how-to-ask': yes, 'days-away': number }, { usual: 'keeping-somebody-away' }),
  standard('programs', 'complaints', 'Closing a complaint', 'permission', { 'complaint-answered': yes, 'told-who-else-to-ask': yes, 'answered-by-who-it-is-about': yes }, { usual: 'closing-a-complaint' }),
  standard('donations', 'restricted-gifts', 'Spending a gift meant for one thing', 'permission', { 'spent-on-what-it-is-for': yes, 'giver-agreed-in-writing': yes }, { usual: 'spending-a-gift-for-something' }),
  standard('donations', 'receipts', 'What somebody who gives is sent', 'choice', { 'gift-size': money }, { usual: 'what-a-giver-is-sent' }),
  standard('donations', 'naming-givers', 'Naming somebody who gave', 'permission', { 'agreed-to-be-named': yes }, { usual: 'naming-somebody-who-gave' }),
  // Sending: which ways are right for what the group sends. Nothing asks either yet, and procedure sends nothing itself. Who may have something sent to somebody is asked by id: see `accounts/writing`.
  standard('delivery', 'ways', 'How something is sent', 'choice', { 'what-is-sent': choice }, { usual: 'how-something-is-sent' }),
  standard('delivery', 'agreements', 'Sending an agreement to be signed', 'permission', { 'how-it-is-sent': choice }, { usual: 'sending-an-agreement' }),
  standard('finances', 'contracts', 'Who signs a contract', 'choice', { 'contract-cost': money, 'contract-months': number }, { usual: 'who-signs-a-contract' }),
  standard('finances', 'large-purchases', 'Choosing who to buy from', 'permission', { 'prices-asked-for': number, 'only-one-sells-it': yes, 'purchase-cannot-wait': yes, 'decider-gains-from-it': yes }, { usual: 'choosing-a-seller' }),
  standard('finances', 'reserve', 'Using what is set aside', 'permission', { 'could-not-be-seen-coming': yes, 'reserve-use-agreed': yes, 'months-to-put-back': number }, { usual: 'using-the-reserve' }),
  standard('documents', 'personal-information', 'Passing on what we know about somebody', 'permission', { 'person-said-yes': yes, 'needs-it-to-help-them': yes, 'law-requires-it': yes }, { usual: 'passing-on-what-we-know' }),
  // Accounts: what the id service asks of an account somebody has on the organization's own sites, and what it says of their privacy.
  standard('accounts', 'eligibility', 'Who may have an account', 'permission', { 'persons-age': number, 'guardian-agreed': yes }, { usual: 'having-an-account-here' }),
  standard('accounts', 'sharing', 'What a service is given from an account', 'permission', { 'which-detail': choice, 'person-agreed': yes, 'service-is-ours': yes }, { usual: 'giving-a-service-what-it-asks' }),
  // Asked each time something is to be sent, before whoever delivers it is told where somebody is.
  standard('accounts', 'writing', 'Who may have something sent to somebody', 'permission', { 'which-service': choice, 'how-it-goes': choice, 'service-is-ours': yes }, { usual: 'having-something-sent' }),
  standard('accounts', 'retention', 'How long what an account did is kept', 'statement', {}, { terms: ['sharing-days', 'decision-days'], usual: 'how-long-we-keep-what-you-do' }),
  standard('accounts', 'closing', 'Closing an account', 'permission', { 'person-asked': yes, 'days-since-asked': number }, { usual: 'closing-an-account' }),
  standard('accounts', 'leaks', 'Telling people that something got out', 'permission', { 'days-since-found': number, 'told-what-got-out': yes }, { usual: 'telling-people-it-got-out' }),
  // Details that somebody has checked. What the documents say: who checks them; who puts one right, which is `themselves` where nobody else does; and whether it is `locked` from then on, or `open`. An answer counts by its id for as long as its words are those the id stands for: see left-to.ts. And what id asks about somebody with these roles, worked out from that: see policies/verifying.rego, correcting.rego and locking.rego.
  standard('accounts', 'checkers', 'Who checks somebody’s details', 'choice', { 'which-detail': choice }, { usual: 'who-checks-somebodys-details' }),
  standard('accounts', 'corrections', 'Who puts right what is wrong in an account', 'choice', { 'which-detail': choice, 'person-asked': yes }, { usual: 'putting-a-detail-right' }),
  standard('accounts', 'locks', 'What a detail is once it is checked', 'choice', { 'which-detail': choice }, { usual: 'locking-a-checked-detail' }),
  standard('accounts', 'verifying', 'Who may say that a detail was checked', 'permission', { roles: choice, 'which-detail': choice }),
  standard('accounts', 'correcting', 'Who may put a detail right for somebody', 'permission', { roles: choice, 'which-detail': choice, 'person-asked': yes }),
  standard('accounts', 'locking', 'Who may lock a detail', 'permission', { roles: choice, 'which-detail': choice }),
  // Who holds which position is written down there: by whoever the documents leave it to. See policies/position-keeping.rego.
  standard('accounts', 'position-keepers', 'Who writes down who holds which position', 'choice', {}, { usual: 'who-writes-down-who-holds-a-position' }),
  // Name tags. What the documents say: whose each color is, by a term for each, and `everybody-else`'s; and `which-counts` of two; see `name-tags.ts`. And what id asks, with somebody's roles: the `color` of their tag, and the `role` it is for, to say in words on it. A color it does not know is white to it, and so is every tag where nothing is said.
  standard('accounts', 'name-tag-colors', 'What color name tags are', 'statement', {}, { terms: ['orange', 'purple', 'red', 'yellow', 'blue', 'green', 'everybody-else', 'which-counts'], usual: 'what-color-name-tags-are' }),
  standard('accounts', 'name-tag', 'What color somebody’s name tag is', 'statement', { roles: choice }, { terms: ['color', 'role'] }),
  standard('documents', 'account-access', 'Getting into the group’s accounts', 'permission', { 'needs-the-account': yes, 'sign-in-of-their-own': yes, 'second-step-on': yes }, { usual: 'having-an-account' }),
  standard('documents', 'disclosure', 'Who may see the group’s papers', 'choice', { 'which-paper': choice }, { usual: 'who-may-see-a-paper' }),
  standard('www', 'name-use', 'Putting our name on something', 'permission', { 'name-use-agreed': yes, 'for-a-candidate': yes, 'money-comes-to-the-group': yes, 'name-on-something-sold': yes }, { usual: 'putting-our-name-on-something' }),
  standard('finances', 'card-purchases', 'Putting something on the group’s card', 'permission', { 'bought-for-the-group': yes, 'charge-amount': money, 'charge-agreed': yes, 'takes-out-cash': yes, 'earlier-receipts-in': yes }, { usual: 'putting-it-on-the-card' }),
  standard('finances', 'late-payments', 'When a payment is late', 'choice', { 'days-late': number, 'keeping-to-a-plan': yes }, { usual: 'when-a-payment-is-late' }),
  standard('documents', 'ai-tools', 'Using an AI tool', 'permission', { 'ai-tool-is-known': yes, 'given-something-private': yes, 'a-person-reads-it': yes, 'ai-decides-about-somebody': yes, 'readers-are-told': yes }, { usual: 'using-an-ai-tool' }),
  standard('operations', 'home-alterations', 'Starting work on a home', 'permission', { 'home-work-agreed': yes, 'worker-licensed': yes, 'worker-insured': yes, 'permits-in-hand': yes, 'days-neighbors-told': number }, { usual: 'starting-work-on-a-home' }),
  standard('operations', 'home-rentals', 'Leasing out a home', 'permission', { 'months-rented-for': number, 'months-lived-there': number, 'homes-rented-out': number, 'told-who-moves-in': yes }, { usual: 'renting-it-out-is-fine' }),
  standard('operations', 'parking', 'Parking here', 'permission', { 'leaves-the-way-clear': yes, 'the-space-is-theirs': yes, 'days-without-moving': number }, { usual: 'parking-here' }),
  standard('programs', 'animal-adoption', 'Taking an animal home', 'permission', { 'adopters-age': number, 'everyone-met-the-animal': yes, 'home-allows-animals': yes, 'somebody-asked-about-them': yes, 'seen-by-a-vet': yes, 'cannot-have-young': yes }, { usual: 'taking-an-animal-home' }),
  standard('programs', 'animal-fostering', 'Looking after an animal at home', 'permission', { 'animals-with-them': number, 'home-was-seen': yes, 'own-animals-have-shots': yes }, { usual: 'looking-after-one-at-home' }),
  standard('programs', 'euthanasia', 'When it is the kindest thing', 'permission', { 'vet-says-no-recovery': yes, 'people-who-agreed': number, 'vet-says-it-cannot-wait': yes, 'for-room-or-money': yes }, { usual: 'when-it-is-the-kindest-thing' }),
  standard('operations', 'recurring-work', 'What comes round again', 'statement', {}, { usual: 'what-comes-round-again' }),
  standard('operations', 'closures', 'Who calls something off', 'choice', { 'danger-right-now': yes, 'officials-say-close': yes }, { usual: 'who-calls-it-off' }),
  standard('procedure', 'policy-review', 'When a policy is looked over', 'statement', {}, { terms: ['review-months', 'review-by'], usual: 'when-a-policy-is-looked-over' }),
  standard('membership', 'board-service', 'Doing one’s part on the board', 'permission', { 'board-meetings-attended': number, 'board-meetings-held': number, 'gave-something-this-year': yes, 'signed-this-year': yes, 'kept-confidences': yes }, { usual: 'doing-ones-part-on-the-board' }),
  // What the year puts before a meeting, worked out from what each routine says it brings to one: see policies/recurring-business.rego.
  standard('meetings', 'recurring-business', 'What comes before a meeting by itself', 'statement', { body: choice, month: choice }, { terms: ['body', 'known', 'meets', 'months', 'business'] }),
  standard('operations', 'routines', 'Whether a routine is due', 'choice', { routine: choice, 'days-since': number, month: choice }, { usual: 'when-routines-are-done' }),
  standard(
    'finances',
    'budget-spending',
    'Spending from the budget',
    'choice',
    { 'budget-line': choice, 'expense-cost': money, 'spent-on-line': money, 'fiscal-year': number, 'spender-done': yes },
    { usual: 'spending-from-the-budget' }
  ),

  // Who is bound by which of the policies, and on what terms: worked out from the binding policies.
  standard('procedure', 'binding', 'Whether an affiliate is bound by a policy', 'permission', { affiliate: choice, policy: choice }),
  // Authorities: whose each responsibility is, worked out from the positions, committees and policies.
  standard('authorities', 'responsibilities', 'Whose a responsibility is', 'choice', { task: choice }, { usual: 'who-does-what' }),
  standard('authorities', 'steps', 'Who does each step', 'choice', { step: choice }, { usual: 'who-does-each-step' }),
  // What somebody sits on by their roles, every body there is with how people join a committee, and every position with whether somebody is elected to it, worked out from the positions and committees: see policies/seats.rego, policies/bodies.rego and policies/positions.rego.
  standard('authorities', 'seats', 'What somebody sits on', 'statement', { roles: choice }, { terms: ['bodies', 'chairs', 'keeps-minutes'] }),
  standard('authorities', 'bodies', 'The bodies that meet', 'statement', {}, { terms: ['bodies'] }),
  standard('authorities', 'positions', 'The positions there are', 'statement', {}, { terms: ['positions'] }),
  // Whether somebody with these roles may write down by hand who holds one, from whom the documents leave that to: see policies/position-keeping.rego.
  standard('authorities', 'position-keeping', 'Who may write down who holds which position', 'permission', { position: choice, elected: yes, roles: choice }),
]

export const standardNamed = (name: string): Standard | undefined => STANDARDS.find((candidate) => candidate.name === name)

/**
 * The standards procedure's own policies answer, for every organization, from
 * what each one's documents keep (see `policies/` in this module): whose
 * something is, who sits on what, whether a routine is due, what can be spent
 * from the budget, and who is bound by what. Built in layers, no policy of the documents answers them; the app's
 * own compile works them out instead.
 */
export const answeredByProcedure = (name: string): boolean =>
  name.startsWith('authorities.') || OF_PROCEDURE.has(name)
const OF_PROCEDURE = new Set(['operations.fairgarden.org/policies/routines', 'meetings.fairgarden.org/policies/recurring-business', 'finances.fairgarden.org/policies/budget-spending', 'procedure.fairgarden.org/policies/binding'])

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

/** Whose each app is to look after, which only the apps ask: no step has to. */
export const LOOKED_AFTER = 'procedure.fairgarden.org/policies/apps'
/** Whose the record of dues is, which only Members asks. */
export const DUES_KEPT = 'membership.fairgarden.org/policies/dues-keepers'
/** What color name tags are, which procedure's own policy answers id from. */
export const NAME_TAG_COLORS = 'accounts.fairgarden.org/policies/name-tag-colors'
/** What the dues are, and the ways there are to pay them. */
export const WHAT_DUES_ARE = 'membership.fairgarden.org/policies/dues'
export const DUES_PAYMENT = 'membership.fairgarden.org/policies/dues-payment'
/** When they are collected, and what a newcomer pays of them. */
export const COLLECTING_DUES = 'membership.fairgarden.org/policies/dues-collection'
export const A_NEWCOMERS_DUES = 'membership.fairgarden.org/policies/dues-proration'
/** Who writes down who holds which position, which only the id service asks. */
export const POSITIONS_KEPT = 'accounts.fairgarden.org/policies/position-keepers'
/** Whose the agenda of the members' meeting is, which only Meetings asks. */
export const AGENDA_KEPT = 'meetings.fairgarden.org/policies/agenda-keepers'
/** How often the executive committee meets, and when. */
export const EXECUTIVE_MEETS = 'meetings.fairgarden.org/policies/executive-meetings'
/** Who books the place for a meeting, which only Meetings asks. */
export const PLACE_BOOKED = 'meetings.fairgarden.org/policies/place-bookers'
export const VOTING_BEFOREHAND = 'meetings.fairgarden.org/policies/absentee-voting'
/** What a member keeps up. */
export const REPORT_DATES = 'finances.fairgarden.org/policies/report-dates'
export const GOOD_STANDING = 'membership.fairgarden.org/policies/good-standing'
/** What somebody who wants to join is asked. */
export const APPLICATION = 'membership.fairgarden.org/policies/application'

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

/** The policies that are an organization's own: not those that a parent's documents came with, which are about the parent. */
export const ownPolicies = ({ policies, origins = {} }: Pick<Handbook, 'policies'> & Partial<Pick<Handbook, 'origins'>>): Handbook['policies'] => {
  const held = (id: Id) => Object.values(origins).some(({ kind, holds }) => kind === 'parent' && holds !== undefined && Object.hasOwn(holds, `policies/${id}`))
  return Object.fromEntries(Object.entries(policies).filter(([id]) => !held(id)))
}

/** The same as `standardsIn`, of its own alone: where a parent's policy says it fills one as well, its own still does. */
export const ownStandards = (handbook: Parameters<typeof ownPolicies>[0]): Map<string, Policy> => standardsIn({ policies: ownPolicies(handbook) })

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
  agreement('procedure', 'partnership-agreement', 'An agreement with an organization that supports the group'),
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
