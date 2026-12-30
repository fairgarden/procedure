import { describe, expect, it } from 'vitest'
import type { z } from 'zod'
import { changesBetween } from '../lib/handbook/changes.ts'
import { filesOf, withFile } from '../lib/handbook/files.ts'
import { emptyHandbook, Handbook } from '../lib/handbook/model.ts'
import { sidesOf, textOf } from '../lib/handbook/text.ts'

/**
 * Whoever is asked to agree to a change is told of all of it: every setting of
 * every kind of file there is, one by one. `everything` has each of them, so
 * one that is added to the model fails here until it is in there, and is then
 * either said in words or named among those that are only said to have changed.
 */

const DIGEST = 'a'.repeat(64)
const JWS = 'aaa.bbb.ccc'

const fit = { match: 'all' as const, tests: [{ fact: 'age', compare: 'at-least' as const, to: { number: 18 } }] }
/** All that a policy of any kind can have. */
const described = {
  purpose: 'So that it is fair.',
  notes: 'Ask anybody.',
  covers: 'who-belongs',
  from: 'old',
  bindsFollowers: true as const,
  readers: 'members' as const,
  setBy: ['the-form'],
  spendingOf: 'tools',
}
const everything: Handbook = {
  organization: {
    name: 'Maple Street Garden',
    namespace: 'maple',
    tenants: ['maple.example', 'elm.example'],
    currency: 'USD',
    leads: 'both',
    board: 'Board of Trustees',
    officersApart: true,
    executive: 'Steering Committee',
    member: { one: 'gardener', many: 'gardeners' },
    sends: { one: 'garden', many: 'gardens' },
    boardRun: true,
    timeZone: 'America/New_York',
  },
  bylaws: {
    title: 'The bylaws of the garden',
    articles: [
      {
        id: 'members',
        title: 'Members',
        from: 'old',
        sections: [
          {
            id: 'plots',
            title: 'Plots',
            text: '1. A plot is ten feet by four.\n2. Water it twice a week.',
            policy: 'who-may-join',
            also: ['who-approves'],
            covers: 'who-belongs',
            passages: [{ id: 'water', title: 'Water', text: '2. Water it twice a week.', policy: 'the-form', also: ['the-shed'], readWith: ['who-may-join'] }],
          },
        ],
      },
      { id: 'the-end', title: 'The end', sections: [] },
    ],
    changes: {
      noticeDays: 14,
      votes: { numerator: 2, denominator: 3, atLeast: true, of: 'present' },
      quorum: { numerator: 1, denominator: 4 },
      withoutNotice: { numerator: 4, denominator: 5 },
      atMeeting: 'within',
      consent: 'The Land Trust',
      setIn: 'bylaws/members/plots',
    },
  },
  pnp: {
    chapters: [
      {
        id: 'the-shed',
        title: 'The shed',
        intro: 'How it is kept.',
        parts: [{ id: 'keys', title: 'Keys', text: 'Two of them.', policy: 'the-form', also: ['who-approves'], passages: [{ id: 'two', title: 'Two', text: 'Two of them.' }], covers: 'keys', parts: [{ id: 'spare', title: 'The spare one' }], closing: 'That is all of the keys.' }],
        closing: 'Signed by everybody.',
        policy: 'who-may-join',
        also: ['who-approves'],
        passages: [{ id: 'kept', title: 'Kept', text: 'How it is kept.' }],
        standard: 'membership.fairgarden.org/policies/member-agreement',
        owner: 'tools',
        adoptedBy: 'membership',
        program: true,
        procedures: ['lending'],
        policies: ['the-shed'],
        from: 'old',
      },
      { id: 'the-gate', title: 'The gate', procedures: [], policies: [] },
    ],
    changes: { approvals: 2, affiliatesWithin: 30, referredDecide: true },
  },
  procedures: {
    lending: {
      id: 'lending',
      title: 'Lending a tool',
      purpose: 'So that tools come back.',
      trigger: 'somebody needs one',
      outcome: 'it is back in the shed',
      steps: [
        { id: 'ask', actor: 'A gardener', action: 'asks for it', details: 'By name.', policies: [{ policy: 'who-may-join', otherwise: 'Tell them why.', goTo: 'end' }] },
        { id: 'give', actor: 'The shed’s keeper', action: 'hands it over', policies: [] },
      ],
      covers: 'tools',
      from: 'old',
      setIn: 'pnp/the-shed/keys',
      carriesOut: { policy: 'the-shed', term: 'sweeping', assignedBy: 'the shed’s keeper' },
    },
  },
  policies: {
    'who-may-join': {
      id: 'who-may-join',
      title: 'Who may join',
      topic: 'membership',
      kind: 'permission',
      ...described,
      terms: [{ id: 'notice', type: 'number', label: 'How long beforehand', value: 7, unit: 'days' }],
      standard: 'membership.fairgarden.org/policies/joining',
      subject: 'Somebody',
      verb: 'is',
      action: 'join',
      always: true,
      facts: [
        { id: 'age', type: 'number', label: 'their age', unit: 'years', help: 'On the day.' },
        { id: 'near', type: 'yes-no', label: 'they live nearby', negative: 'they do not live nearby', help: 'Within a mile.', policy: 'who-approves' },
        { id: 'fee', type: 'money', label: 'what they paid', help: 'In all.' },
        { id: 'kind', type: 'choice', label: 'the kind of plot', choices: [{ id: 'bed', label: 'a raised bed' }, { id: 'row', label: 'a row' }], help: 'As on the map.' },
      ],
      requirements: [
        {
          id: 'grown',
          condition: {
            match: 'all',
            tests: [
              { fact: 'age', compare: 'at-least', to: { number: 18 } },
              { fact: 'near', is: true },
              { fact: 'kind', among: ['bed'], not: true },
              { fact: 'fee', compare: 'at-least', to: { fact: 'age' } },
              { fact: 'fee', compare: 'at-least', to: { share: { numerator: 1, denominator: 2, of: 'age' } } },
              { fact: 'fee', compare: 'at-most', to: { less: { number: 400, fact: 'age' } } },
            ],
          },
          unless: { match: 'any', tests: [{ fact: 'near', is: false }] },
          reason: 'You have to be eighteen.',
        },
        { id: 'close', condition: { match: 'all', tests: [{ fact: 'near', is: true }] } },
      ],
      examples: [{ id: 'young', title: 'Somebody of 17', facts: { age: 17, near: true, kind: 'row' }, expect: { allow: false, because: ['grown'] } }],
    },
    'who-approves': {
      id: 'who-approves',
      title: 'Who approves spending',
      topic: 'money',
      kind: 'choice',
      ...described,
      terms: [{ id: 'most', type: 'money', label: 'What is little', value: 60 }],
      standard: 'finances.fairgarden.org/policies/approving-spending',
      lead: 'A purchase is approved by',
      outcomes: [{ id: 'treasurer', label: 'the treasurer', authority: 'position:head' }, { id: 'all', label: 'the gardeners', authority: 'membership' }],
      cases: [{ id: 'little', condition: fit, outcome: 'treasurer' }],
      otherwise: 'all',
      facts: [{ id: 'age', type: 'number', label: 'what it costs' }],
      examples: [{ id: 'hose', title: 'A hose', facts: { age: 20 }, expect: { outcome: 'treasurer' } }],
    },
    'the-shed': {
      id: 'the-shed',
      title: 'The shed',
      topic: 'spaces',
      kind: 'statement',
      ...described,
      standard: 'operations.fairgarden.org/policies/the-shed',
      text: 'It is swept {sweeping}, by {who}, {open}. {rules} {share} {fee} {lines} {year} {from} {agreed} {hours}',
      terms: [
        { id: 'sweeping', type: 'schedule', label: 'Sweeping the shed', value: { every: 2, unit: 'week', months: ['may', 'june'] }, by: 'the tools committee', agenda: [{ id: 'who-sweeps', title: 'Who sweeps', as: 'motion', about: 'finances.fairgarden.org/policies/budget', body: 'membership', from: 'position:keeper', motion: 'That we sweep' }, { id: 'the-roof', title: 'The roof', as: 'task', body: 'membership', to: 'committee:gate' }, { id: 'the-locks', title: 'The locks', as: 'report', body: 'executive', months: ['may'], for: 'membership' }] },
        { id: 'who', type: 'choice', label: 'Who sweeps', value: 'keeper', choices: [{ id: 'keeper', label: 'its keeper' }, { id: 'all', label: 'everybody' }] },
        { id: 'open', type: 'yes-no', label: 'Whether it is open', value: true, yes: 'and it stays open', no: 'and it is locked' },
        { id: 'rules', type: 'list', label: 'Its rules', value: [{ id: 'dry', label: 'Tools are put away dry' }, { id: 'back', label: 'and in their place' }] },
        { id: 'share', type: 'share', label: 'How many agree', value: { numerator: 2, denominator: 3, atLeast: true } },
        { id: 'fee', type: 'money', label: 'What a key costs', value: 5 },
        { id: 'lines', type: 'budget-line', label: 'New rakes', value: 80, flow: 'expense', category: 'Tools', spentBy: 'The tools committee', reason: 'The old ones broke.' },
        { id: 'year', type: 'fiscal-year', label: 'The year', value: '2027-01-01' },
        { id: 'from', type: 'time', label: 'When it opens', value: '09:00' },
        { id: 'agreed', type: 'text', label: 'What was agreed', value: 'Nobody lends the saw.' },
        { id: 'hours', type: 'number', label: 'How long it is open', value: 8, unit: 'hours' },
      ],
      binds: {
        who: 'affiliate:elm',
        to: ['bylaws/members', 'policies/who-may-join'],
        signings: [
          {
            asOf: '2027-01-01T00:00:00Z',
            digest: DIGEST,
            to: ['bylaws/members'],
            policies: ['who-may-join'],
            terms: [{ id: 'fee', type: 'money', label: 'What a key costs', value: 5 }],
            us: { on: '2027-01-01', name: 'Ana Reyes', as: 'President', seal: true, paper: true, proof: { signed: JWS, since: [JWS] } },
            them: { on: '2027-01-02', name: 'Ben Ito' },
          },
        ],
      },
      agrees: { with: 'trust', to: 'the-license', digest: DIGEST },
    },
    'the-form': {
      id: 'the-form',
      title: 'The form',
      topic: 'membership',
      kind: 'statement',
      text: '{name}\n\n{heard}',
      terms: [
        { id: 'heard', type: 'question', label: 'Did somebody tell you of us?', value: 'one', options: [{ id: 'friend', label: 'A friend' }, { id: 'sign', label: 'The sign' }] },
        { id: 'name', type: 'question', label: 'Who was it?', value: 'line', optional: true, help: 'Their first name will do.', when: { question: 'heard', is: ['friend'] } },
      ],
    },
  },
  committees: {
    tools: {
      id: 'tools',
      name: 'Tools committee',
      purpose: 'It keeps the shed.',
      of: 'board',
      taskForce: true,
      reportsBy: '2027-06-01',
      handles: ['Buys the tools', 'Mends them'],
      head: 'head',
      secretary: 'helper',
      joining: 'open',
      meets: { often: 'monthly', week: 'first', day: 'monday', starts: '18:30', ends: '19:30', months: ['may', 'june'] },
      setIn: 'bylaws/members/plots',
    },
    events: { id: 'events', name: 'Events committee', meets: { often: 'twice-a-month', week: 'first-and-third', day: 'monday', starts: '18:30', ends: '19:30', months: ['may', 'june'] } },
    gate: { id: 'gate', name: 'Gate committee', meets: { often: 'weekly', day: 'monday', starts: '18:30', ends: '19:30', months: ['may', 'june'] } },
  },
  positions: {
    head: { id: 'head', title: 'Tools coordinator', duties: 'Keeps the keys.', chosen: 'elected', on: ['officers', 'committee:tools'], signs: true, covers: 'leading', setIn: 'bylaws/members/plots' },
    helper: { id: 'helper', title: 'Helper', on: ['committee:tools'] },
  },
  affiliations: { licensee: { id: 'licensee', name: 'Licensee', setIn: 'pnp/the-shed' } },
  affiliates: { elm: { id: 'elm', name: 'Elm Street Garden', affiliations: ['licensee'], url: 'https://elm.example/procedure' } },
  origins: {
    old: { id: 'old', name: 'The first garden', kind: 'previous' },
    trust: {
      id: 'trust',
      name: 'The Land Trust',
      kind: 'parent',
      version: 3,
      holds: { 'policies/insurance': DIGEST },
      asks: [{ id: 'a-gate', title: 'A gate', place: 'pnp' }],
      meetings: [{ who: 'members', policy: 'when', often: 'monthly', week: 'first', day: 'monday', starts: '18:30', ends: '19:30', months: ['may', 'june'] }],
      reports: { months: ['may', 'november'], due: 'the last day of the month' },
      fiscalYear: { month: 'may', day: 1 },
      folder: '../parents/trust/policies',
      links: { 'the license': 'membership/license' },
    },
  },
  checklist: {
    about: ['grows', 'volunteers'],
    unneeded: ['dues'],
    because: { dues: 'Nobody pays any.' },
    local: [
      {
        id: 'hear-of-meetings',
        title: 'Hearing of a meeting',
        asks: 'How do people hear of one?',
        place: 'bylaws',
        milestone: 'starting',
        starter: 'a-notice-board',
        procedure: 'lending',
        policy: 'the-shed',
        committees: [{ name: 'Seed swap committee', purpose: 'It holds the seed swap.', handles: ['Finds the tables'], seated: true }],
        answers: { where: 'On the gate' },
      },
    ],
  },
  inconsistencies: [{ id: 'keys', title: 'Who has a key', question: 'Is it the keeper, or everybody?', says: 'One page says the keeper.', reading: 'The keeper.', policies: ['the-shed'], finding: { id: 'election-month', in: 'the-shed', routine: 'sweeping', line: 'who-sweeps', of: 'trust', says: ['may'], months: ['january'], years: 1, every: 2, asked: '14' } }],
}

/** One part of a schema, whatever it is wrapped in. */
type Def = { type: string; shape?: Record<string, Schema>; element?: Schema; innerType?: Schema; valueType?: Schema; options?: Schema[]; entries?: Record<string, string>; values?: unknown[]; in?: Schema }
type Schema = z.ZodType & { def: Def }
const bare = (schema: Schema): Schema => (schema.def.innerType && ['optional', 'default', 'nullable', 'readonly'].includes(schema.def.type) ? bare(schema.def.innerType) : schema.def.type === 'pipe' ? bare(schema.def.in!) : schema)

/** The whole of a file with one thing in it otherwise, and what that is called by the kind of thing it is in. */
interface Change {
  what: string
  content: unknown
}
const SAMPLES: unknown[] = [false, true, 1, 3, 40, 'other words', 'other', 'https://oak.example/procedure', '2027-03-03', '2027-03-03T00:00:00Z', '20:00', 'EUR', 'Europe/Paris', 'membership', 'position:helper', 'affiliate:oak', 'bylaws/the-end', 'pnp/the-gate', 'committee:events', 'b'.repeat(64), 'ddd.eee.fff', '../parents/oak/policies', 'membership.fairgarden.org/policies/quorum', {}, []]

const seen = new Map<Schema, Set<string>>()
const names = new Map<Schema, string>()

/** Something else that could be there. */
const otherThan = (schema: Schema, value: unknown, name: string): unknown => {
  const [other] = [...Object.values(schema.def.entries ?? {}), ...SAMPLES].filter((sample) => sample !== value && sample !== undefined && schema.safeParse(sample).success)
  expect(other, `something else for ${name}`).toBeDefined()
  return other
}

const changesOf = (outer: Schema, value: unknown, name: string): Change[] => {
  const schema = bare(outer)
  const { def } = schema
  if (def.type === 'union') {
    const option = def.options!.map(bare).find((one) => one.safeParse(value).success && (one.def.type !== 'object' || Object.keys(value as object).every((key) => key in one.def.shape!)))!
    return typeof value === 'object' ? changesOf(option, value, name) : [{ what: name, content: otherThan(schema, value, name) }]
  }
  if (def.type === 'object') {
    const its = value as Record<string, unknown>
    names.set(schema, names.get(schema) ?? name)
    const known = seen.get(schema) ?? new Set()
    seen.set(schema, known)
    return Object.entries(def.shape!).flatMap(([key, inner]) => {
      if (its[key] === undefined) return []
      known.add(key)
      const what = `${name}.${key}`
      const { [key]: _before, ...without } = its
      const gone = inner.safeParse(undefined).success ? [{ what, content: without }] : []
      return [...gone, ...changesOf(inner, its[key], what).map((change) => ({ ...change, content: { ...its, [key]: change.content } }))]
    })
  }
  if (def.type === 'array') {
    const all = value as unknown[]
    return [
      ...all.map((_, index) => ({ what: name, content: all.toSpliced(index, 1) })),
      ...all.flatMap((one, index) => changesOf(def.element!, one, `${name}[]`).map((change) => ({ ...change, content: all.with(index, change.content) }))),
    ]
  }
  if (def.type === 'record') {
    const all = value as Record<string, unknown>
    return Object.entries(all).flatMap(([key, one]) => changesOf(def.valueType!, one, `${name}[]`).map((change) => ({ ...change, content: { ...all, [key]: change.content } })))
  }
  // What says which shape a thing has makes it another thing; and of one that is only there or not, it was taken out above.
  if (def.type === 'literal' || (def.entries && Object.keys(def.entries).length === 1)) return []
  return [{ what: name, content: otherThan(schema, value, name) }]
}

/** Each kind of file, by where one of them is, and what it is made of. */
const { shape } = Handbook
const FILES: [path: string, schema: Schema][] = [
  ['organization.json', shape.organization],
  ['bylaws/title.json', shape.bylaws.shape.title],
  ['bylaws/articles.json', shape.bylaws.shape.articles],
  ['bylaws/changes.json', shape.bylaws.shape.changes],
  ['pnp/chapters.json', shape.pnp.shape.chapters],
  ['pnp/changes.json', shape.pnp.shape.changes],
  ['checklist.json', shape.checklist],
  ['inconsistencies.json', shape.inconsistencies],
  ...(['procedures', 'policies', 'committees', 'positions', 'affiliations', 'affiliates', 'origins'] as const).flatMap((kind) => Object.keys(everything[kind]).map((id): [string, Schema] => [`${kind}/${id}.json`, shape[kind].def.valueType as Schema])),
] as [string, Schema][]

const SOMETHING_ELSE = 'Something else about it changed.'

/** What there are no words for. */
const NO_WORDS = [
  // Of one thing alone, all of them and any of them are the same.
  'policies.cases[].condition.match',
  'policies.requirements[].condition.match',
  'policies.requirements[].unless.match',
  // Where the months are named, those say it, whatever is picked for how often.
  'committees.meets.often',
  'origins.meetings[].often',
  // What the checks tell by that nobody has changed what is another organization's.
  'origins.holds',
  'origins.holds[]',
  'origins.meetings[].policy',
  // Which finding of the checks one was noted from, and what was so in it, so that it is not found again while it is: that they found it is in words, and so is what they found.
  'inconsistencies.json[].finding.asked',
  'inconsistencies.json[].finding.every',
  'inconsistencies.json[].finding.in',
  'inconsistencies.json[].finding.line',
  'inconsistencies.json[].finding.months',
  'inconsistencies.json[].finding.months[]',
  'inconsistencies.json[].finding.of',
  'inconsistencies.json[].finding.routine',
  'inconsistencies.json[].finding.says',
  'inconsistencies.json[].finding.says[]',
  'inconsistencies.json[].finding.years',
  // Which decision it is, for the service it was told by; and what is told of one is in the lines under it.
  // What was signed, and that it was: who signed it, and when, is in words.
  'policies.agrees.digest',
  'policies.binds.signings[].asOf',
  'policies.binds.signings[].digest',
  'policies.binds.signings[].policies',
  'policies.binds.signings[].policies[]',
  'policies.binds.signings[].terms',
  'policies.binds.signings[].terms[].label',
  'policies.binds.signings[].terms[].value',
  'policies.binds.signings[].to',
  'policies.binds.signings[].to[]',
  'policies.binds.signings[].us.proof',
  'policies.binds.signings[].us.proof.signed',
  'policies.binds.signings[].us.proof.since',
  'policies.binds.signings[].us.proof.since[]',
]

describe('what a change is told in', () => {
  const all = FILES.flatMap(([path, schema]) => changesOf(schema, filesOf(everything)[path], path.replace(/\/[^/]*$/, (file) => (/^(bylaws|pnp)\//.test(path) ? file : ''))).map((change) => ({ path, ...change })))

  it('goes through every setting of every kind of file', () => {
    expect(Handbook.parse(everything)).toEqual(everything)
    expect(new Set(Object.keys(filesOf(everything)))).toEqual(new Set(FILES.map(([path]) => path)))
    const missing = [...seen].flatMap(([schema, keys]) => Object.keys(schema.def.shape!).flatMap((key) => (keys.has(key) ? [] : [`${names.get(schema)}.${key}`])))
    expect(missing).toEqual([])
  })

  it('leaves none of them out', () => {
    const unsaid = new Set<string>()
    for (const { path, what, content } of all) {
      const after = withFile(everything, path, content)
      const listed = changesBetween(everything, after)
      expect(listed, what).toEqual([{ path, change: content === undefined ? 'removed' : 'changed' }])
      const sides = sidesOf(everything, after, path)
      expect(sides.before, what).not.toBe(sides.after)
      if (sides.after.endsWith(SOMETHING_ELSE)) unsaid.add(what)
    }
    // Beside those, only what each thing is called for a program.
    expect([...unsaid].filter((what) => !what.endsWith('.id')).sort()).toEqual(NO_WORDS.toSorted())
  })

  it('says so beside the words that changed, too', () => {
    const path = 'policies/the-shed.json'
    const { agrees, title: _title, ...shed } = everything.policies['the-shed'] as Extract<Handbook['policies'][string], { kind: 'statement' }>
    const after = sidesOf(everything, withFile(everything, path, { ...shed, title: 'The tool shed', agrees: { ...agrees!, digest: 'b'.repeat(64) } }), path).after
    expect(after).toMatch(/^The tool shed\n/)
    expect(after.endsWith(SOMETHING_ELSE)).toBe(true)
  })

  it('says who decides, in the words it is asked in', () => {
    const base = emptyHandbook('Maple Street Garden')
    const now = (organization: Partial<Handbook['organization']>) => {
      const { before, after } = sidesOf(base, { ...base, organization: { ...base.organization, ...organization } }, 'organization.json')
      const [was, is] = [before, after].map((side) => side.split('\n'))
      return [was.filter((line) => !is.includes(line)), is.filter((line) => !was.includes(line))]
    }
    expect(now({ boardRun: true })).toEqual([
      ['Who votes: the members.', 'What those who vote are called: members, each of them a member.'],
      ['Who votes: the board alone.', 'What those who vote are called: directors, each of them a director.'],
    ])
    expect(now({ sends: { one: 'garden', many: 'gardens' } })).toEqual([['Who votes: the members.'], ['Who votes: the members that each garden sends.', 'What the organizations that belong to it are called: gardens, each of them a garden.']])
    expect(now({ leads: 'board' })).toEqual([
      ['Who acts between their meetings: an executive committee.', 'What the executive committee is called: executive committee.'],
      ['Who acts between their meetings: a board.', 'What the board is called: Board of Directors.', 'Whether the officers are on the board: yes, as directors.'],
    ])
  })
})
