import { existsSync, readdirSync, readFileSync } from 'node:fs'
import path from 'node:path'
import { beforeAll, describe, expect, it } from 'vitest'
import { everyItemOf } from '../lib/handbook/checklist.ts'
import { FIRST_QUESTIONS, writeFirst } from '../lib/handbook/first.ts'
import { ABOUT, emptyHandbook, type Handbook, type Id } from '../lib/handbook/model.ts'
import { STANDARDS, standardNamed, standardsIn } from '../lib/handbook/standards.ts'
import { businessOf } from '../lib/handbook/the-year.ts'
import { answering, type Given } from './helpers/answering.ts'
import { asker } from './helpers/asking.ts'

/**
 * What the other apps ask of an organization's documents, and where on the
 * checklist it is answered. An app that asks what nothing here can settle
 * goes by its own usual answer for good, and nobody can say otherwise.
 */

/** Each standard, by the app that asks it: the item that writes it, and what has to be answered other than as usual. */
const ASKED: Record<'id' | 'members' | 'delivery' | 'meetings', Record<string, Id | [item: Id, given: Given]>> = {
  id: {
    'accounts/sharing': 'accounts-on-our-site',
    'accounts/retention': 'accounts-on-our-site',
    'accounts/writing': 'writing-to-people',
    'accounts/verifying': 'checking-details',
    'accounts/correcting': 'checking-details',
    'accounts/locking': 'checking-details',
    'accounts/name-tag': ['name-tag-colors', { orange: 'the treasurer' }],
    'documents/personal-information': 'peoples-details',
  },
  members: {
    'membership/joining': 'who-belongs',
    'membership/good-standing': 'good-standing',
    'membership/applicants': 'looking-over-applicants',
    'membership/confirming': 'looking-over-applicants',
    'membership/starting-status': 'looking-over-applicants',
    'membership/application': 'membership-application',
    'membership/founding-members': 'founding-agreement',
    'membership/contribution': 'each-members-share',
    'membership/monthly-contribution': 'each-members-share',
    'membership/member-list': 'peoples-details',
    'membership/dues': ['collecting-the-dues', { 'a-year': '20' }],
    'membership/dues-keeping': 'collecting-the-dues',
    'membership/dues-payment': 'collecting-the-dues',
    'membership/dues-collection': 'collecting-the-dues',
    'membership/dues-proration': 'collecting-the-dues',
    'membership/dues-timing': 'collecting-the-dues',
    'membership/voting': 'good-standing',
    'membership/expulsion': 'membership-ends',
    'meetings/deciding': 'deciding',
    'authorities/seats': 'officers',
    'procedure/administering': 'looking-after-our-apps',
  },
  delivery: { 'procedure/administering': 'looking-after-our-apps' },
  meetings: {
    'meetings/when-the-members-meet': 'meetings',
    'meetings/when-the-board-meets': ['leading', { leads: 'board' }],
    'meetings/agenda': 'setting-the-agenda',
    'meetings/ordering-the-agenda': 'setting-the-agenda',
    'meetings/place-keepers': 'holding-a-meeting',
    'meetings/booking-the-place': 'holding-a-meeting',
    'meetings/deciding': 'deciding',
    'meetings/elections': 'electing',
    'meetings/meeting-from-elsewhere': 'from-elsewhere',
    'meetings/absentee-voting': ['from-elsewhere', { absent: 'beforehand' }],
    'meetings/minutes': 'holding-a-meeting',
    'meetings/next-agenda': ['holding-a-meeting', { next: 'yes' }],
    'meetings/recurring-business': 'the-year',
    'membership/voting': 'good-standing',
    'membership/holding-office': 'officers',
    'procedure/parliamentary-authority': 'rules-of-order',
    'authorities/seats': 'officers',
    'authorities/bodies': 'officers',
    'finances/spending-approval': 'spending',
    'projects/proposals': 'taking-on-projects',
    'projects/project-approval': 'taking-on-projects',
    'events/event-approval': 'holding-an-event',
  },
}

/** What there is to belong to, how an election is held, and who writes down who holds which position: for whichever app keeps some of that, and held to being asked by none. */
const FOR_ANY: Record<string, Id> = { 'authorities/bodies': 'officers', 'authorities/positions': 'officers', 'authorities/position-keeping': 'looking-after-our-apps', 'meetings/holding-elections': 'electing', 'meetings/changing-a-decision': 'deciding', 'membership/filling-an-office': 'electing' }

/** Worked out by procedure's own rules, in `policies/`, from what the documents say to another. */
const WORKED_OUT: Record<string, string> = {
  'accounts/verifying': 'accounts/checkers',
  'accounts/correcting': 'accounts/corrections',
  'accounts/locking': 'accounts/locks',
  'accounts/name-tag': 'accounts/name-tag-colors',
  'membership/confirming': 'membership/applicants',
  'membership/member-list': 'membership/list-readers',
  'membership/dues-keeping': 'membership/dues-keepers',
  'meetings/ordering-the-agenda': 'meetings/agenda-keepers',
  'meetings/place-keepers': 'meetings/place-bookers',
  'meetings/booking-the-place': 'meetings/place-keepers',
  'meetings/holding-elections': 'meetings/officer-elections',
  'procedure/administering': 'procedure/apps',
  'authorities/position-keeping': 'accounts/position-keepers',
}

/** What the documents say it by, however many steps it is from there. */
const saidBy = (standard: string): string => (Object.hasOwn(WORKED_OUT, standard) ? saidBy(WORKED_OUT[standard]) : standard)

/** Worked out the same way, and from no policy at all: from the positions and the committees that an item writes. */
const FROM_POSITIONS = ['authorities/seats', 'authorities/bodies', 'authorities/positions']

/** And from what the policies that an item writes bring before a meeting. */
const FROM_AGENDAS = ['meetings/recurring-business']

/** And from whichever policies say how many have to be there, and how many of those have to be for it: for any app that tells whether a vote was enough. */
const FROM_NUMBERS = ['meetings/enough-there', 'meetings/enough-votes']

/** What an app reads where there is some, with no item of its own: each with why. */
const UNASKED: Record<string, string> = {
  'membership/dues-relief': 'Whether somebody can pay less is asked with good standing, and is a policy of its own only in the longer example in the library.',
  'membership/renewal': 'When an agreement with a member is renewed: only for one written to end, as a garden’s with its land trust is.',
  'membership/tier': 'The kinds of member are a template of their own among those for gardens. Otherwise there is one kind.',
  'membership/sanctions': 'Suspending a member’s rights is a rule of its own only in longer bylaws. Otherwise whoever confirms members does it.',
  'membership/emergency-suspension': 'As suspending a member’s rights: a template of its own in the library.',
  'membership/directorship': 'How many directors there are is asked, and who may be one only in longer bylaws. Otherwise anybody may.',
  'membership/committee-membership': 'Who may be on a committee, and whether they come to a meeting of it first: a template of its own among those for committees. Otherwise anybody who belongs.',
  'documents/membership-list': 'Shown with the privacy policy where an organization wrote one.',
  'meetings/notice': 'How long before a meeting members are told of it is asked with when they meet, and is among the terms of that. A rule of its own only in longer bylaws.',
  'meetings/board-notice': 'As the notice to the members.',
  'meetings/materials': 'What goes out before a meeting, only in longer bylaws.',
  'meetings/quorum': 'Asked with what it takes to decide something, and part of that rule. A rule of its own only in a longer example in the library.',
  'meetings/board-quorum': 'As the quorum of the members.',
  'meetings/board-decisions': 'As the quorum of the members.',
  'meetings/supermajority': 'What takes two-thirds is part of the rule on deciding. A rule of its own only in longer bylaws.',
  'meetings/remote-participation': 'Whether the members can meet from elsewhere is asked in one question, and written as one statement. A rule of its own only in longer bylaws.',
  'meetings/presiding': 'Who runs a meeting is asked with when the members meet. Who does in their place, only in longer bylaws: otherwise Robert’s Rules say.',
  'meetings/order-of-business': 'Robert’s Rules have one. Another only in a longer example in the library.',
  'meetings/chair-votes': 'Robert’s Rules say. Otherwise only in a longer example in the library.',
}

/**
 * What a rule may go by that the app which asks has no way to know, and what it
 * does about that. Anything else it has to say: a rule that waits for what it
 * is never told decides nothing. `all` is where each it lacks is asked of somebody.
 */
const NOT_KNOWN: Record<string, { facts: readonly Id[] | 'all'; why: string }> = {
  'membership/joining': { facts: 'all', why: 'Whoever confirms the applicant is asked each that members does not know.' },
  'membership/good-standing': {
    facts: ['follows-rules', 'agreement-kept', 'takes-part', 'meetings-attended', 'meetings-missed-in-a-row'],
    why: 'Shown in the documents’ words, as what members cannot tell.',
  },
  'membership/contribution': { facts: ['meetings-attended', 'meetings-held', 'on-a-committee', 'workdays-attended', 'led-an-event'], why: 'It says that it cannot be told from the hours.' },
  'membership/monthly-contribution': { facts: ['in-season'], why: 'It says that it cannot be told from the hours.' },
  'membership/dues-collection': { facts: ['in-collection-month', 'arranged-otherwise'], why: 'Shown in the documents’ words, which each reads for themselves.' },
  'membership/voting': { facts: ['voting-member'], why: 'Members knows of no member who is not one in full, and nobody is told that they have no vote for that.' },
  'membership/sanctions': { facts: 'all', why: 'Whoever takes the minutes is asked each, with the decision.' },
  'membership/emergency-suspension': { facts: 'all', why: 'As suspending a member’s rights.' },
  'membership/expulsion': { facts: 'all', why: 'As suspending a member’s rights.' },
  'membership/tier': { facts: 'all', why: 'Read only for whether the members vote on it. Which kind somebody is now is said with the decision.' },
  'membership/holding-office': { facts: 'all', why: 'Where the documents ask more than Meetings knows, it says so, and whoever runs the election answers.' },
  'membership/directorship': { facts: 'all', why: 'As holding an office.' },
  'meetings/quorum': { facts: ['executive-present'], why: 'Members asks it of a vote that was taken, and leaves to whoever ran the meeting what it was not told.' },
  'meetings/deciding': { facts: ['committee-size', 'committee-present'], why: 'As the quorum: Members asks it of a vote of all the members alone.' },
  'meetings/elections': { facts: ['candidate-membership'], why: 'Nobody tells Meetings how long somebody has been a member: where the documents ask it, the count goes by Robert’s Rules, and shows what they say.' },
  'projects/proposals': { facts: 'all', why: 'What it waits for is read from its own answer, and shown in the documents’ words as what a proposal has to say.' },
  'membership/renewal': { facts: ['days-before-expiry'], why: 'Shown in the documents’ words: members knows of no day a membership ends.' },
  'membership/committee-membership': { facts: ['attended-a-committee-meeting'], why: 'Whoever joins is told to have done it first, and it is taken as done where they go on.' },
  'documents/personal-information': { facts: ['person-said-yes', 'needs-it-to-help-them', 'law-requires-it'], why: 'Shown with the privacy policy: people go by it, and no app.' },
  'documents/membership-list': { facts: ['for-notices', 'group-approved', 'board-approved'], why: 'Shown with the privacy policy: people go by it, and no app.' },
}

const full = (standard: string) => standard.replace('/', '.fairgarden.org/policies/')

describe('what the other apps ask', () => {
  let group: Handbook
  beforeAll(() => {
    group = emptyHandbook()
    writeFirst(group, answering(FIRST_QUESTIONS, { name: 'Maple Street Community Garden', purpose: 'To look after a garden', about: [...ABOUT] }))
  })

  it.each(Object.entries({ ...ASKED, any: FOR_ANY }).flatMap(([app, asked]) => Object.entries(asked).map(([standard, by]) => ({ app, standard, by }))))('can be settled on the checklist: $standard, for $app', ({ standard, by }) => {
    const [id, given] = Array.isArray(by) ? by : [by, {}]
    const item = everyItemOf(group).find((one) => one.id === id)
    expect(item?.form, id).toBeDefined()
    const handbook = structuredClone(group)
    item!.form!.build(handbook, answering(item!.form!.questions, given))
    expect(standardNamed(full(standard)), standard).toBeDefined()
    if (FROM_POSITIONS.includes(standard)) return expect(Object.keys(handbook.positions).length).toBeGreaterThan(0)
    if (FROM_AGENDAS.includes(standard)) return expect(businessOf(handbook).size).toBeGreaterThan(0)
    expect([...standardsIn(handbook).keys()]).toContain(full(saidBy(standard)))
  })

  it.each(FROM_NUMBERS)('can be told once the checklist has what a decision takes: %s', async (standard) => {
    const handbook = structuredClone(group)
    const { form } = everyItemOf(group).find(({ id }) => id === 'deciding')!
    form!.build(handbook, answering(form!.questions, {}))
    // Two of twelve are too few, whichever share of them has to be there.
    const ask = await asker(handbook)
    const told = { body: 'membership', 'entire-body': 12, 'members-told': true, matters: ['decision'], 'votes-against': 0 }
    expect([2, 12].map((present) => ask(full(standard), { ...told, present, 'votes-for': present })?.allow)).toEqual([false, true])
  })

  it('works out from the documents each that they do not answer themselves', () => {
    const rules = path.resolve(import.meta.dirname, '../policies')
    for (const [standard, from] of Object.entries(WORKED_OUT)) {
      const text = readFileSync(path.join(rules, `${standard.split('/')[1]}.rego`), 'utf8')
      expect(text).toContain(`standard: "${full(standard)}"`)
      expect(text, standard).toMatch(new RegExp(`import data\\.org\\.fairgarden\\.${from.split('/')[0]}\\.policies(\\.${from.split('/')[1]}|\\["${from.split('/')[1]}"\\])`))
      expect(STANDARDS.map(({ name }) => name)).toContain(full(from))
    }
    for (const standard of [...FROM_POSITIONS, ...FROM_AGENDAS, ...FROM_NUMBERS]) expect(readFileSync(path.join(rules, `${standard.split('/')[1]}.rego`), 'utf8')).toContain(`standard: "${full(standard)}"`)
  })

  /** Each standard an app's source names: whole, or by the domain it is in, as `meetings('notice')`. */
  const namedIn = (source: string): string[] => [
    ...[...source.matchAll(/([a-z]+)\.fairgarden\.org\/policies\/([a-z-]+)/g)].map(([, domain, name]) => `${domain}/${name}`),
    ...(/policies\/\$\{name\}/.test(source) ? [...source.matchAll(/\b(meetings|authorities|membership)\('([a-z-]+)'\)/g)].map(([, domain, name]) => `${domain}/${name}`) : []),
  ]

  // Beside the others in a distribution, what they ask is read from them.
  for (const [app, asked] of Object.entries(ASKED)) {
    const lib = path.resolve(import.meta.dirname, `../../${app}/lib`)
    it.skipIf(!existsSync(lib))(`is all of what ${app} asks`, () => {
      const said = readdirSync(lib, { recursive: true, encoding: 'utf8' })
        .filter((file) => file.endsWith('.ts'))
        .flatMap((file) => namedIn(readFileSync(path.join(lib, file), 'utf8')))
      expect([...new Set(said)].filter((standard) => !asked[standard] && !FOR_ANY[standard] && !FROM_NUMBERS.includes(standard) && !UNASKED[standard])).toEqual([])
      expect(Object.keys(asked).filter((standard) => !said.includes(standard))).toEqual([])
    })

    it.skipIf(!existsSync(lib))(`goes by nothing that ${app} never says`, () => {
      const source = readdirSync(lib, { recursive: true, encoding: 'utf8' })
        .filter((file) => file.endsWith('.ts'))
        .map((file) => readFileSync(path.join(lib, file), 'utf8'))
        .join('\n')
      const isSaid = (fact: Id) => new RegExp(`(?<![\\w-])'?${fact}'?\\s*[:,}]`).test(source)
      const never = Object.fromEntries(
        [...Object.keys(asked), ...Object.keys(UNASKED)]
          .filter((standard) => namedIn(source).includes(standard) && NOT_KNOWN[standard]?.facts !== 'all')
          .map((standard) => [standard, Object.keys(standardNamed(full(standard))!.facts).filter((fact) => !isSaid(fact))])
          .filter(([, facts]) => facts.length > 0)
      )
      expect(never).toEqual(Object.fromEntries(Object.keys(never).map((standard) => [standard, NOT_KNOWN[standard]?.facts ?? []])))
    })
  }
})
