import { inWords, options, permission, phrase } from '../basics/write.ts'
import { idFrom, type StatementPolicy } from '../model.ts'
import type { Starter } from '../starters.ts'
import { asked } from './asked.ts'
import { all, atLeast, count, fails, holds, yesNo } from './helpers.ts'
import { listOf, words } from './terms.ts'

/**
 * What a group writes down as it takes on more than its everyday work:
 * proposing an activity, charging for one, taking on a partner, and keeping
 * its money in the open, a fiscal sponsor's rules among it. Each writes the
 * policy a standard names as its usual one: see `standards.ts`.
 */

const statement = (id: string, title: string, topic: StatementPolicy['topic'], purpose: string, text: string, more: Partial<StatementPolicy> = {}): StatementPolicy => ({ id, title, topic, kind: 'statement', purpose, text, ...more })
const yesOrNo = options({ yes: 'Yes', no: 'No' })
const approvedBy = (who: string) => yesNo('executive-approved', `${who} approved it`, `${who} have not approved it`)

// Proposing an activity: what programming is, a complete proposal, announcing it, changing it, the organizer, and private use.
const PROPOSALS: Starter = asked({
  id: 'activity-proposals',
  stage: 'running',
  title: 'Proposing an activity',
  description: 'What counts as the group’s programming, what a proposal says, when an activity may be announced or changed, what its organizer does, and private use of the space.',
  topic: 'events',
  chapter: 'Activities',
  questions: [
    { id: 'approves', kind: 'text', who: true, label: 'Who approves an activity?', value: 'the executive' },
    { id: 'private', kind: 'choice', label: 'May a member propose private use of the space, as a birthday party?', options: yesOrNo, value: 'yes' },
    { id: 'changes', kind: 'choice', more: true, label: 'What does a change to an approved activity take?', options: options({ told: 'Telling whoever approved it', approved: 'Their approval again' }), value: 'told' },
    {
      id: 'kinds',
      kind: 'rows',
      label: 'What kinds of programming does the group hold?',
      columns: [{ id: 'kind', label: 'Kind' }],
      value: [{ kind: 'Gardening workshops' }, { kind: 'Children’s and educational programs' }, { kind: 'Wellness' }, { kind: 'Volunteering' }, { kind: 'Arts and culture' }, { kind: 'Community gatherings' }],
      elsewhere: [{ kind: 'Classes and workshops' }, { kind: 'Children’s and educational programs' }, { kind: 'Wellness' }, { kind: 'Volunteering' }, { kind: 'Arts and culture' }, { kind: 'Community gatherings' }],
      most: 12,
      more: true,
    },
  ],
  fill(answers) {
    const approves = phrase(answers.text('approves'))
    const privately = answers.choice('private') === 'yes'
    const taken: string[] = []
    const kinds = answers.rows('kinds').flatMap((row) => {
      if (!row.kind?.trim()) return []
      const id = idFrom(row.kind, taken, 'kind')
      taken.push(id)
      return [{ id, label: phrase(row.kind) }]
    })
    const approval = approvedBy(approves)
    return {
      procedures: [
        {
          id: 'bringing-an-activity',
          title: 'Bringing an activity to the group',
          purpose: 'Every activity is planned, approved and announced the same way, and its organizer knows what is theirs to do.',
          trigger: 'A member wants to hold an activity in the space',
          outcome: 'The activity is approved and announced, or the member knows what is missing',
          steps: [
            { id: 'propose', actor: 'The member', action: `writes a proposal for ${approves}`, policies: [{ policy: 'a-complete-activity-proposal', otherwise: 'Fill in what is missing.' }] },
            { id: 'announce', actor: 'The organizer', action: 'announces it as the group’s', policies: [{ policy: 'announcing-an-activity', otherwise: 'Wait until it is approved.' }] },
            { id: 'change', actor: 'The organizer', action: 'tells of any change to it', policies: [{ policy: 'changing-an-approved-proposal', otherwise: `Tell ${approves} first.` }] },
            ...(privately ? [{ id: 'private', actor: 'Whoever wants the space for themselves', action: 'proposes it as private use', policies: [{ policy: 'private-use', otherwise: 'Hold it somewhere else.' }] }] : []),
          ],
        },
      ],
      policies: [
        statement(
          'programming',
          'Programming',
          'events',
          'Everyone knows what the group means by its programming, and that any member may propose some.',
          'Programming is what furthers the group’s mission, for its members, its neighbors or both: {kinds}. Any member may propose it; an activity is not programming only because a member organizes it.',
          { terms: [kinds.length > 0 ? listOf('kinds', 'What programming is', kinds) : words('kinds', 'What programming is', 'whatever the members agree furthers it')] }
        ),
        permission(
          { id: 'a-complete-activity-proposal', title: 'A complete activity proposal', topic: 'events', purpose: `${approves.replace(/^./, (first) => first.toUpperCase())} can decide from the proposal alone.`, subject: 'A proposal for an activity', verb: 'is', action: 'complete' },
          [
            {
              requirement: { id: 'what', condition: all(holds('describes-the-activity')), reason: 'It says what the activity is and why, when it is, who is responsible and how to reach them, and how many are expected.' },
              facts: [yesNo('describes-the-activity', 'it says what, why, when, who and how many', 'it leaves one of those out')],
              met: { 'describes-the-activity': true },
              no: [{ id: 'no-date', title: 'A good idea, with no date', facts: { 'describes-the-activity': false } }],
            },
            {
              requirement: { id: 'uses', condition: all(holds('says-what-it-uses')), reason: 'It says what of the space and its things it uses, its setup and cleanup, its budget, and any sound, electricity or equipment it needs.' },
              facts: [yesNo('says-what-it-uses', 'it says what it uses, and what it costs', 'it does not')],
              met: { 'says-what-it-uses': true },
              no: [{ id: 'no-budget', title: 'No word on what it costs', facts: { 'says-what-it-uses': false } }],
            },
            {
              requirement: { id: 'who-else', condition: all(holds('says-who-else')), reason: 'It names any outside organization, business, vendor or sponsor, and what each gives.' },
              facts: [yesNo('says-who-else', 'it names everyone outside the group taking part', 'it leaves someone out')],
              met: { 'says-who-else': true },
              no: [{ id: 'unnamed-vendor', title: 'A food truck, unnamed', facts: { 'says-who-else': false } }],
            },
            {
              requirement: { id: 'money', condition: all(holds('says-what-is-sold')), reason: 'It says whether anything is served, sold or collected, and what members get free.' },
              facts: [yesNo('says-what-is-sold', 'it says what is served, sold or collected', 'it does not')],
              met: { 'says-what-is-sold': true },
              no: [{ id: 'bake-sale', title: 'A bake sale it does not mention', facts: { 'says-what-is-sold': false } }],
            },
            {
              requirement: { id: 'approvals', condition: all(holds('lists-approvals')), reason: 'It names every permit, insurance or other approval it needs from outside the group.' },
              facts: [yesNo('lists-approvals', 'it names every permit and approval it needs', 'it leaves one out')],
              met: { 'lists-approvals': true },
              no: [{ id: 'no-permit', title: 'Amplified music, no permit named', facts: { 'lists-approvals': false } }],
            },
          ],
          { id: 'workshop', title: 'A seed-saving workshop, every part filled in' }
        ),
        permission(
          { id: 'announcing-an-activity', title: 'Announcing an activity', topic: 'events', purpose: 'Nobody hears of an activity the group has not agreed to.', subject: 'An activity', action: 'be announced as the group’s' },
          [
            {
              requirement: { id: 'approved', condition: all(holds('activity-approved')), reason: 'Not until it is approved.' },
              facts: [yesNo('activity-approved', 'it was approved', 'it has not been approved')],
              met: { 'activity-approved': true },
              no: [{ id: 'early', title: 'A flyer before the vote', facts: { 'activity-approved': false } }],
            },
          ],
          { id: 'approved', title: 'The harvest party, approved last week' }
        ),
        permission(
          { id: 'changing-an-approved-proposal', title: 'Changing an approved proposal', topic: 'events', purpose: 'What was approved is what happens.', subject: 'A change to an approved activity', action: 'go ahead' },
          [
            answers.choice('changes') === 'approved'
              ? {
                  requirement: { id: 'told', condition: all(holds('executive-told'), holds('change-approved')), reason: `A change to its date, size, partners, vendors or sound is told to ${approves}, and approved by them again.` },
                  facts: [yesNo('executive-told', `${approves} were told`, 'nobody was told'), yesNo('change-approved', `${approves} approved the change`, 'they have not approved it')],
                  met: { 'executive-told': true, 'change-approved': true },
                  no: [
                    { id: 'quiet', title: 'Moved to a Sunday, nobody told', facts: { 'executive-told': false } },
                    { id: 'unapproved', title: 'Twice the size, told and not yet approved', facts: { 'change-approved': false } },
                  ],
                }
              : {
                  requirement: { id: 'told', condition: all(holds('executive-told')), reason: `A change to its date, size, partners, vendors or sound is told to ${approves}, who may need to approve it again.` },
                  facts: [yesNo('executive-told', `${approves} were told`, 'nobody was told')],
                  met: { 'executive-told': true },
                  no: [{ id: 'quiet', title: 'Moved to a Sunday, nobody told', facts: { 'executive-told': false } }],
                },
          ],
          { id: 'rain-date', title: answers.choice('changes') === 'approved' ? 'A rain date, told and approved' : 'A rain date, told ahead' }
        ),
        statement(
          'the-organizers-duties',
          'The organizer’s duties',
          'events',
          'Every activity has someone who answers for it, from setup to cleanup.',
          'The member who proposed an approved activity organizes it, unless another is approved by {approves}. The organizer keeps to the proposal, gets its permits, sees to its setup and cleanup, takes away its trash, and leaves the space as it was.',
          { terms: [words('approves', 'Who approves an activity', approves)] }
        ),
        ...(privately
          ? [
              permission(
                { id: 'private-use', title: 'Private use', topic: 'events', purpose: 'The space can host a member’s own gathering, without passing it off as the group’s.', subject: 'A private gathering, as a birthday party', action: 'take place in the space' },
                [
                  {
                    requirement: { id: 'proposed', condition: all(holds('proposal-submitted')), reason: 'It is proposed like any activity, and plainly as private use.' },
                    facts: [yesNo('proposal-submitted', 'it was proposed, as private use', 'nobody proposed it')],
                    met: { 'proposal-submitted': true },
                    no: [{ id: 'unasked', title: 'A party that just turned up', facts: { 'proposal-submitted': false } }],
                  },
                  {
                    requirement: { id: 'approved', condition: all(holds('executive-approved')), reason: `It has the approval of ${approves}.` },
                    facts: [approval],
                    met: { 'executive-approved': true },
                    no: [{ id: 'waiting', title: 'Proposed, and not yet decided', facts: { 'executive-approved': false } }],
                  },
                  {
                    requirement: { id: 'not-official', condition: all(fails('promoted-as-official')), reason: 'It is never promoted as the group’s own.' },
                    facts: [yesNo('promoted-as-official', 'it is promoted as the group’s', 'it is plainly private')],
                    met: { 'promoted-as-official': false },
                    no: [{ id: 'flyer', title: 'A flyer calling it the group’s party', facts: { 'promoted-as-official': true } }],
                  },
                ],
                { id: 'birthday', title: 'A child’s birthday party, approved' }
              ),
            ]
          : []),
      ],
    }
  },
})

// What members are charged, and small events by donation.
const CHARGING: Starter = asked({
  id: 'charging-for-activities',
  stage: 'running',
  title: 'Charging for activities',
  description: 'When members may be charged for an activity, and small events by donation that keep the space open to everyone.',
  topic: 'events',
  chapter: 'Activities',
  questions: [
    { id: 'approves', kind: 'text', who: true, label: 'Who approves a fee for members?', value: 'the executive' },
    { id: 'small', kind: 'choice', label: 'May members hold small events by donation, open to everyone?', options: yesOrNo, value: 'yes' },
  ],
  fill(answers) {
    const approves = phrase(answers.text('approves'))
    const small = answers.choice('small') === 'yes'
    return {
      procedures: [
        {
          id: 'charging-at-an-activity',
          title: 'Charging at an activity',
          purpose: 'Members are never priced out of the group’s own activities.',
          trigger: 'An organizer wants to charge, or collect donations',
          outcome: 'What is charged or collected keeps to the rules',
          steps: [
            { id: 'charge', actor: 'The organizer', action: 'charges members only what they may', policies: [{ policy: 'charging-members', otherwise: 'Hold it free for members.' }] },
            ...(small ? [{ id: 'donations', actor: 'The organizer', action: 'holds a small event by donation', policies: [{ policy: 'small-events-by-donation', otherwise: 'Propose it as an activity.' }] }] : []),
          ],
        },
      ],
      policies: [
        permission(
          { id: 'charging-members', title: 'Charging members', topic: 'events', purpose: 'The group’s activities are its members’, free whenever they can be.', subject: 'A fee for members at an activity', action: 'be charged' },
          [
            {
              requirement: { id: 'costs', condition: all(holds('covers-direct-costs')), reason: 'Only to cover its direct costs, as materials, said in its proposal.' },
              facts: [yesNo('covers-direct-costs', 'it covers only direct costs, said in the proposal', 'it covers more than that')],
              met: { 'covers-direct-costs': true },
              no: [{ id: 'profit', title: 'A fee to raise money', facts: { 'covers-direct-costs': false } }],
            },
            {
              requirement: { id: 'approved', condition: all(holds('executive-approved')), reason: `With the approval of ${approves}.` },
              facts: [approvedBy(approves)],
              met: { 'executive-approved': true },
              no: [{ id: 'unapproved', title: 'Set by the organizer alone', facts: { 'executive-approved': false } }],
            },
            {
              requirement: { id: 'nominal', condition: all(holds('nominal')), reason: 'It is small.' },
              facts: [yesNo('nominal', 'it is small', 'it is more than a small fee')],
              met: { nominal: true },
              no: [{ id: 'steep', title: 'Forty dollars a head', facts: { nominal: false } }],
            },
            {
              requirement: { id: 'nobody-turned-away', condition: all(fails('excludes-for-inability')), reason: 'Nobody is turned away for being unable to pay.' },
              facts: [yesNo('excludes-for-inability', 'it turns away members who cannot pay', 'nobody is turned away')],
              met: { 'excludes-for-inability': false },
              no: [{ id: 'turned-away', title: 'A member turned away at the gate', facts: { 'excludes-for-inability': true } }],
            },
          ],
          { id: 'materials', title: 'Five dollars for wreath-making supplies' }
        ),
        ...(small
          ? [
              permission(
                { id: 'small-events-by-donation', title: 'Small events by donation', topic: 'events', purpose: 'Small gatherings bring neighbors in, and keep the space theirs too.', subject: 'A small event by donation', action: 'be held' },
                [
                  {
                    requirement: { id: 'rules', condition: all(holds('rules-followed')), reason: 'Every rule of the space is kept.' },
                    facts: [yesNo('rules-followed', 'every rule of the space is kept', 'a rule is broken')],
                    met: { 'rules-followed': true },
                    no: [{ id: 'beer', title: 'Beer at the potluck', facts: { 'rules-followed': false } }],
                  },
                  {
                    requirement: { id: 'open', condition: all(holds('space-stays-open')), reason: 'The space stays open to everyone during it.' },
                    facts: [yesNo('space-stays-open', 'the space stays open to everyone', 'it is closed to others')],
                    met: { 'space-stays-open': true },
                    no: [{ id: 'closed', title: 'The gate shut for a class', facts: { 'space-stays-open': false } }],
                  },
                ],
                { id: 'yoga', title: 'Yoga by donation, the gate open' }
              ),
            ]
          : []),
      ],
    }
  },
})

// Taking on a partner, where the group looks for help, and the risk each member takes on.
const PARTNERS: Starter = asked({
  id: 'partners-and-outside-help',
  stage: 'running',
  title: 'Partners and outside help',
  description: 'Who approves a partnership or sponsorship and what it has to disclose, where the group can look for help, and the risk each member takes on.',
  topic: 'events',
  chapter: 'Activities',
  questions: [
    { id: 'approves', kind: 'text', who: true, label: 'Who approves a partnership?', value: 'the executive' },
    { id: 'committee', kind: 'text', who: true, label: 'Which committee approves it too, if any?', optional: true, value: '' },
    { id: 'parent', kind: 'choice', label: 'Does a parent organization set requirements for partnerships?', options: yesOrNo, value: 'yes' },
    { id: 'help', kind: 'text', label: 'Where can the group look for materials and advice?', value: 'the city’s greening programs, and its parent organization', more: true },
    { id: 'held', kind: 'text', label: 'Whom does each member hold harmless?', value: 'the group, its parent, its volunteers and its leaders', more: true },
  ],
  fill(answers) {
    const approves = phrase(answers.text('approves'))
    const committee = phrase(answers.text('committee'))
    const parent = answers.choice('parent') === 'yes'
    return {
      procedures: [
        {
          id: 'taking-on-a-partner',
          title: 'Taking on a partner',
          purpose: 'A partner fits the group, and the members know what it gives and asks.',
          trigger: 'An organization offers to partner with the group, or sponsor it',
          outcome: 'The partnership is taken on, or declined',
          steps: [
            { id: 'propose', actor: 'The member who brings it', action: 'proposes it, saying its terms', policies: [] },
            { id: 'decide', actor: `${approves.replace(/^./, (first) => first.toUpperCase())}`, action: 'decides on it', policies: [{ policy: 'taking-on-a-partnership', otherwise: 'Decline it, or say what is missing.' }] },
          ],
        },
      ],
      policies: [
        permission(
          { id: 'taking-on-a-partnership', title: 'Taking on a partnership', topic: 'events', purpose: 'A partner fits the group’s mission, and nothing about it is hidden from the members.', subject: 'A partnership, sponsorship or other formal relationship', action: 'go ahead' },
          [
            {
              requirement: { id: 'approved', condition: all(holds('executive-approved')), reason: `${approves.replace(/^./, (first) => first.toUpperCase())} approve it, and may decline one at odds with the group’s mission, its members or its obligations.` },
              facts: [approvedBy(approves)],
              met: { 'executive-approved': true },
              no: [{ id: 'unapproved', title: 'Agreed by one member, alone', facts: { 'executive-approved': false } }],
            },
            ...(committee
              ? [
                  {
                    requirement: { id: 'committee', condition: all(holds('committee-approved')), reason: `${committee.replace(/^./, (first) => first.toUpperCase())} approve it too.` },
                    facts: [yesNo('committee-approved', `${committee} approved it`, `${committee} have not approved it`)],
                    met: { 'committee-approved': true },
                    no: [{ id: 'committee-waiting', title: 'Not yet before the committee', facts: { 'committee-approved': false } }],
                  },
                ]
              : []),
            {
              requirement: { id: 'discussed', condition: all(holds('discussed-at-meeting')), reason: 'It is discussed at a members’ meeting.' },
              facts: [yesNo('discussed-at-meeting', 'it was discussed at a members’ meeting', 'the members never discussed it')],
              met: { 'discussed-at-meeting': true },
              no: [{ id: 'undiscussed', title: 'Never brought to the members', facts: { 'discussed-at-meeting': false } }],
            },
            {
              requirement: { id: 'disclosed', condition: all(holds('discloses-the-terms')), reason: 'Its proposal says its purpose, what each side gives, any branding or press, its money, how long it lasts, and what it asks of members.' },
              facts: [yesNo('discloses-the-terms', 'its proposal says all its terms', 'its proposal leaves some out')],
              met: { 'discloses-the-terms': true },
              no: [{ id: 'vague', title: 'A sponsor whose logo goes on the gate, unsaid', facts: { 'discloses-the-terms': false } }],
            },
            ...(parent
              ? [
                  {
                    requirement: { id: 'parent', condition: all(holds('parent-requirements-met')), reason: 'Every requirement of the parent organization is met first.' },
                    facts: [yesNo('parent-requirements-met', 'every requirement of the parent organization is met', 'one is not met')],
                    met: { 'parent-requirements-met': true },
                    no: [{ id: 'parent-unmet', title: 'Signed before the parent saw it', facts: { 'parent-requirements-met': false } }],
                  },
                ]
              : []),
          ],
          { id: 'school', title: 'A school’s science class, every term disclosed' }
        ),
        statement('help-from-outside', 'Help from outside', 'other', 'The group knows where to turn when it needs more than it has.', 'When the group needs materials or advice, it can turn to {help}, best with a written plan.', {
          terms: [words('help', 'Where the group can look for help', phrase(answers.text('help')))],
        }),
        statement(
          'assuming-the-risk',
          'Assuming the risk',
          'safety',
          'Everyone knows that taking part has its risks, and takes care.',
          'What we do together has its risks: injury, and tools, insects and weather among them. Each member takes on the risk of taking part, and holds {held} harmless from any claim that comes of it. Members take care, and report any hazard at once.',
          { terms: [words('held', 'Whom members hold harmless', phrase(answers.text('held')))] }
        ),
      ],
    }
  },
})

// Money in the open: the account, every transaction, nothing personal, a second look, the treasurer's update, the budget, and a fiscal sponsor.
const MONEY: Starter = asked({
  id: 'money-in-the-open',
  stage: 'running',
  title: 'Money in the open',
  description: 'Who signs for the account, telling the treasurer of every transaction, nothing personal, a second look at the books, the treasurer’s update and the budget, and a fiscal sponsor’s rules and fee.',
  topic: 'money',
  chapter: 'Money',
  questions: [
    { id: 'signatures', kind: 'number', label: 'How many officers sign to take money from the account?', min: 1, max: 5, value: 2 },
    { id: 'opening', kind: 'number', label: 'How many sign to open a new account?', min: 1, max: 5, value: 3 },
    { id: 'reviewer', kind: 'text', who: true, label: 'Who besides the treasurer looks over the books?', value: 'the president' },
    { id: 'sponsored', kind: 'choice', label: 'Does a fiscal sponsor hold the group’s money?', options: yesOrNo, value: 'yes' },
    { id: 'sponsor', kind: 'text', label: 'Who is the fiscal sponsor?', value: 'the fiscal sponsor', when: { question: 'sponsored', is: ['yes'] }, more: true },
    { id: 'fee', kind: 'text', label: 'What share of each donation does the sponsor keep?', value: '10%', when: { question: 'sponsored', is: ['yes'] }, more: true },
    { id: 'update', kind: 'text', label: 'When does the treasurer report the money?', value: 'at every members’ meeting', more: true },
    { id: 'budget', kind: 'text', who: true, label: 'Who drafts the budget with the treasurer?', value: 'the executive', more: true },
  ],
  fill(answers) {
    const signatures = answers.number('signatures')
    const opening = answers.number('opening')
    const sponsored = answers.choice('sponsored') === 'yes'
    const sponsor = phrase(answers.text('sponsor'))
    const officers = (n: number) => (n === 1 ? 'one officer' : `${inWords(n)} officers`)
    return {
      procedures: [
        {
          id: 'spending-the-groups-money',
          title: 'Spending the group’s money',
          purpose: 'Nobody takes the group’s money alone, or for themselves.',
          trigger: 'Money is to be taken from the account',
          outcome: 'It is spent on the group, with the signatures it needs',
          steps: [
            { id: 'sign', actor: 'The officers', action: 'sign for it', policies: [{ policy: 'using-the-account', otherwise: 'Find another officer to sign.' }] },
            { id: 'spend', actor: 'Whoever spends it', action: 'spends it on the group', policies: [{ policy: 'no-personal-spending', otherwise: 'Pay it back.' }] },
            { id: 'tell', actor: 'Whoever spends it', action: 'tells the treasurer, with the receipt', policies: [] },
          ],
        },
      ],
      policies: [
        permission(
          { id: 'using-the-account', title: 'Using the account', topic: 'money', purpose: 'No one person can take the group’s money.', subject: 'Money', action: 'be taken from the group’s account, or a new account opened' },
          [
            {
              requirement: { id: 'signed', condition: all(atLeast('authorized-signatures', signatures)), reason: `It takes the signatures of ${officers(signatures)}.` },
              facts: [count('authorized-signatures', 'the number of signatures on it of those who may sign')],
              met: { 'authorized-signatures': Math.max(signatures, opening) },
              no: [{ id: 'too-few', title: signatures === 1 ? 'Nobody signed' : 'One signature short', facts: { 'authorized-signatures': signatures - 1, ...(opening > signatures ? { 'opening-an-account': false } : {}) } }],
            },
            ...(opening > signatures
              ? [
                  {
                    requirement: { id: 'opening', condition: all(atLeast('authorized-signatures', opening)), unless: all(fails('opening-an-account')), reason: `Opening a new account takes the signatures of ${officers(opening)}.` },
                    facts: [yesNo('opening-an-account', 'it opens a new account', 'it uses an account the group has')],
                    met: { 'opening-an-account': true },
                    no: [{ id: 'new-account', title: 'A new account, too few signatures', facts: { 'authorized-signatures': opening - 1 } }],
                    yes: [{ id: 'withdrawal', title: 'A withdrawal, enough signatures', facts: { 'authorized-signatures': signatures, 'opening-an-account': false } }],
                  },
                ]
              : []),
          ],
          { id: 'signed', title: opening > signatures ? 'A new savings account, every officer signing' : 'Paying for soil, signed' }
        ),
        statement('recording-every-transaction', 'Recording every transaction', 'money', 'The group always knows what it has, and where it went.', 'All of the group’s money is kept in its bank account, and {told} is told of every transaction, to keep an accurate record.', {
          terms: [words('told', 'Who is told of every transaction', 'the treasurer')],
        }),
        permission(
          { id: 'no-personal-spending', title: 'No personal spending', topic: 'money', purpose: 'The group’s money is spent on the group.', subject: 'The group’s money', action: 'be spent' },
          [
            {
              requirement: { id: 'for-the-group', condition: all(fails('personal-item')), reason: 'Never on anything for someone’s own use.' },
              facts: [yesNo('personal-item', 'it is for someone’s own use', 'it is for the group')],
              met: { 'personal-item': false },
              no: [{ id: 'own', title: 'Gloves to take home', facts: { 'personal-item': true } }],
            },
          ],
          { id: 'hose', title: 'A new hose for the garden' }
        ),
        statement('a-second-look-at-the-books', 'A second look at the books', 'money', 'The money, and the treasurer, are protected by more than one pair of eyes.', 'The treasurer is not the only one who sees the money: {reviewer} looks over the records from time to time.', {
          terms: [words('reviewer', 'Who looks over the books besides the treasurer', phrase(answers.text('reviewer')))],
        }),
        statement('the-treasurers-update', 'The treasurer’s update', 'money', 'The members always know what the group has, and what it spent.', 'The treasurer reports the income, the expenses and the balance {update}.', {
          terms: [words('update', 'When the treasurer reports the money', phrase(answers.text('update')))],
        }),
        statement('preparing-the-budget', 'Preparing the budget', 'money', 'The year’s money is planned before it is spent.', 'The treasurer drafts each year’s budget with {budget}, for the members to adopt.', {
          terms: [words('budget', 'Who drafts the budget with the treasurer', phrase(answers.text('budget')))],
        }),
        ...(sponsored
          ? [
              statement('following-the-sponsors-guidelines', 'Following the sponsor’s guidelines', 'money', 'Money raised for the group is raised as its sponsor allows.', 'Grants, fundraising, and events that raise money follow the guidelines of {sponsor}.', {
                terms: [words('sponsor', 'The fiscal sponsor', sponsor)],
              }),
              statement('the-sponsors-fee', 'The sponsor’s fee', 'money', 'Everyone knows how much of a donation reaches the group.', 'Of each donation, {fee} goes to {sponsor}, for processing it, keeping to the law, and looking after the money.', {
                terms: [words('fee', 'The sponsor’s share of each donation', answers.text('fee')), words('sponsor', 'The fiscal sponsor', sponsor)],
              }),
            ]
          : []),
      ],
    }
  },
})

export const ACTIVITY_STARTERS: readonly Starter[] = [PROPOSALS, CHARGING, PARTNERS, MONEY]
