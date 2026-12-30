import { ABOUT_LABELS } from './about.ts'
import { authorityIn } from './authority.ts'
import { boardName, executiveName, hasBoard, hasExecutive } from './bodies.ts'
import { votersOf, withArticle } from './calling.ts'
import { capitalize, listInEnglish, monthName, placedInPolicy, policyInEnglish, policyText, situationInEnglish, termInEnglish } from './english.ts'
import { headingTitles } from './headings.ts'
import { decides, namespaceOf, ownPoliciesIn, partsOf, type Authority, type DecidingPolicy, type Example, type Fact, type Handbook, type Id, type Organization, type Passage, type Policy, type Term } from './model.ts'
import { whenInEnglish } from './regular-days.ts'
import { reportDatesInEnglish } from './report-dates.ts'
import { routinesOf } from './routines.ts'
import { standardNamed, STANDARDS } from './standards.ts'
import { broughtInEnglish, businessIn, itsOwnMonths } from './the-year.ts'

/**
 * What is kept with a document that its words don't say, in a sentence each,
 * in the words of the question it answers: who votes, who heads a committee,
 * what other apps ask of a policy. Somebody who is asked to agree to a change
 * is told of these the way they are told of its words.
 *
 * What isn't here has no words for it, as the id of something: a change to that
 * is said to be there all the same. See `sidesOf` in `text.ts`.
 *
 * Loaded natively by the CLI as well, so it keeps to syntax Node can strip.
 */
export interface Said {
  text: string
  /** Only worth a word where it changes, and not of something that is new as a whole. */
  onlyChanged?: true
}

const sentence = (text: string): string => (/[.!?…”]$/.test(text) ? text : `${text}.`)
const said = (what: string, is: string | undefined): Said[] => (is ? [{ text: `${what}: ${sentence(is)}` }] : [])
const onlyChanged = (all: readonly Said[]): Said[] => all.map((one) => ({ ...one, onlyChanged: true }))

/** All that says what the organization is, and who decides in it. */
export const organizationText = (organization: Organization): string => {
  const { currency, timeZone, tenants, officersApart, sends, boardRun } = organization
  const voters = votersOf(organization)
  const [board, executive] = [hasBoard(organization), hasExecutive(organization)]
  return [
    ...said('What it is called', organization.name),
    ...said('Who votes', boardRun ? 'the board alone' : sends ? `the ${voters.many} that each ${sends.one} sends` : `the ${voters.many}`),
    ...said('What those who vote are called', `${voters.many}, each of them ${withArticle(voters.one)}`),
    ...said('What the organizations that belong to it are called', sends && `${sends.many}, each of them ${withArticle(sends.one)}`),
    ...said('Who acts between their meetings', board && executive ? 'a board, with an executive committee that acts for it' : board ? 'a board' : 'an executive committee'),
    ...said('What the board is called', board ? boardName(organization) : organization.board),
    ...said('What the executive committee is called', executive ? executiveName(organization) : organization.executive),
    ...said('Whether the officers are on the board', board ? (officersApart ? 'no: they come to its meetings, and do not vote there' : 'yes, as directors') : undefined),
    ...said('Its currency', currency),
    ...said('Its time zone', timeZone),
    ...said('What its rules are kept under, for other apps', namespaceOf(organization)),
    ...said('The sites its documents are for', tenants && listInEnglish(tenants, 'and')),
  ]
    .map(({ text }) => text)
    .join('\n')
}

const own = <T>(all: Readonly<Record<string, T>>, id: string | undefined): T | undefined => (id !== undefined && Object.hasOwn(all, id) ? all[id] : undefined)
const words = (id: Id): string => id.replaceAll('-', ' ')
const titled = ({ policies }: Pick<Handbook, 'policies'>, ids: readonly Id[] | undefined): string | undefined => (ids?.length ? listInEnglish(ids.map((id) => own(policies, id)?.title ?? words(id)), 'and') : undefined)

/** What it was written for, whose it was, and the words that make it: each kept with whatever has it. */
const kept = (handbook: Handbook, { covers, from, setIn }: { covers?: Id; from?: Id; setIn?: string }): Said[] =>
  onlyChanged([
    ...said('What it settles on the checklist', covers && words(covers)),
    ...said('Whose it was', from && (own(handbook.origins, from)?.name ?? words(from))),
    ...said('Where it is set', setIn && (headingTitles(handbook).get(setIn) ?? setIn)),
  ])

/** What other apps ask that a policy answers: by what it says it fills, or by being the usual one for it. */
const askedOf = ({ id, standard }: Pick<Policy, 'id' | 'standard'>): string | undefined => {
  const found = standard === undefined ? STANDARDS.find(({ usual }) => usual === id) : standardNamed(standard)
  return found?.title ?? standard
}

const exampleText = (policy: DecidingPolicy, example: Example, organization: Organization): string => {
  const situation = situationInEnglish(policy, example.facts, organization)
  // What the policy never asks is no part of what it is told: see `situationInEnglish`.
  const asked = new Set(policy.facts.map(({ id }) => id))
  const besides = Object.keys(example.facts).filter((id) => !asked.has(id))
  const { expect } = example
  const english = policyInEnglish(policy, organization)
  const because = 'allow' in expect ? (expect.because ?? []).map((id) => (english.kind === 'permission' ? english.items.find((item) => item.id === id)?.text : undefined) ?? words(id)) : []
  const answer = 'allow' in expect ? (expect.allow ? 'yes' : 'no') : ((policy.kind === 'choice' ? policy.outcomes.find(({ id }) => id === expect.outcome)?.label : undefined) ?? words(expect.outcome))
  return [
    `An example: ${sentence([situation.startsWith(example.title) ? '' : sentence(example.title), situation, besides.length > 0 ? `It says ${listInEnglish(besides.map(words), 'and')} as well.` : ''].filter(Boolean).join(' '))}`,
    `The answer: ${answer}${because.length > 0 ? `, since ${because.length > 1 ? 'these are' : 'this is'} not so: ${because.join('; ')}` : ''}.`,
  ].join(' ')
}

/** Whoever has a role. */
const holding = ({ organization, positions, committees, policies }: Handbook, role: Authority): string => {
  const [kind, id] = role.split(':')
  if (kind === 'position') return `the ${own(positions, id)?.title ?? words(id)}`
  if (kind === 'committee') return `the ${own(committees, id)?.name ?? words(id)}`
  if (kind === 'policy') return `whoever “${own(policies, id)?.title ?? words(id)}” says`
  return kind === 'membership' ? `the ${votersOf(organization).many}` : kind === 'officers' ? 'any officer' : `the ${kind === 'board' ? boardName(organization) : executiveName(organization)}`
}

/** Whose an answer is for other apps, where a policy says so beside its words: worth a word whenever its words come to somebody else. */
const answersSaid = (handbook: Handbook, policy: Policy): Said[] =>
  (policy.kind === 'choice' ? policy.outcomes : []).flatMap(({ label, authority }) => {
    const all = said(`Whose it is for other apps, where the answer is “${label}”`, authority && holding(handbook, authority))
    return authority === authorityIn(handbook, label) ? onlyChanged(all) : all
  })

const factSaid = ({ policies }: Handbook, fact: Fact): Said[] => [
  ...said(`What is said beside “${fact.label}” to whoever is asked`, fact.help && `“${fact.help}”`),
  ...said(`What says whether “${fact.label}” is so`, fact.type === 'yes-no' && fact.policy ? `“${own(policies, fact.policy)?.title ?? words(fact.policy)}”` : undefined),
  ...said(`What “${fact.label}” can be`, fact.type === 'choice' ? fact.choices.map(({ label }) => label).join('; ') : undefined),
]

const ANSWERED_WITH = { line: 'a few words', paragraph: 'a paragraph', phone: 'a phone number', address: 'an address', 'yes-no': 'yes or no', one: 'one of these', several: 'any of these', agree: 'that it is agreed to' } as const

/** What a routine brings before a meeting by itself. Where the words have it, that is only worth a word as it changes. */
const agendaSaid = (handbook: Handbook, policy: Policy): Said[] => {
  const routines = routinesOf({ policies: { [policy.id]: policy }, procedures: handbook.procedures }).filter(({ agenda }) => agenda.length > 0)
  if (routines.length === 0) return []
  const read = policyText(policy, handbook.organization).toLowerCase()
  return routines.flatMap((routine) => businessIn(handbook, routine).map((line) => ({ line, of: routine.label, only: itsOwnMonths(routine, line) }))).flatMap(({ line, of, only }) => {
    const all = said(`What “${of}” brings before a meeting`, `“${line.title}”, ${broughtInEnglish(handbook, line)}${only ? `, ${only}` : ''}${line.motion ? `, in these words: “${line.motion}”` : ''}`)
    return [
      ...(read.includes(line.title.toLowerCase()) ? onlyChanged(all) : all),
      // The title says it to people. What it is held against goes by this.
      ...onlyChanged(said(`What “${line.title}” is about, for the checks`, line.about && `“${standardNamed(line.about)?.title ?? line.about}”`)),
    ]
  })
}

/** What a term is, beside what it comes to in the words. */
const termSaid = (term: Term): Said[] => {
  const label = term.label.trim() || words(term.id)
  const its = said('Something it settles', `“${label}”`)
  switch (term.type) {
    case 'yes-no':
      return [...its, ...said(`What it says of “${label}”`, `for yes, “${term.yes}”, and for no, “${term.no}”`)]
    case 'choice':
      return [...its, ...said(`What “${label}” could be`, term.choices.map((choice) => choice.label).join('; '))]
    case 'schedule':
      return [...its, ...said(`Who sees to “${label}”`, term.by)]
    case 'budget-line':
      return [...its, ...said(`Which way the money of “${label}” goes`, term.flow === 'income' ? 'it comes in' : 'it goes out')]
    case 'question':
      return [...its, ...said(`What “${label}” is answered with`, ANSWERED_WITH[term.value])]
    default:
      return its
  }
}

const policySaid = (handbook: Handbook, policy: Policy): Said[] => {
  const { organization, committees } = handbook
  const placed = placedInPolicy(policy)
  const english = policyInEnglish(policy, organization)
  return [
    // A number that a program goes by, and nobody would read. Every one that a decision has is in the lines under it.
    ...(policy.terms ?? []).filter(({ id }) => !placed.has(id)).flatMap((term) => said(capitalize(term.label.trim() || words(term.id)), termInEnglish(term, organization, policy.terms) || 'nothing')),
    ...said('What other apps ask of it', askedOf(policy)),
    ...(policy.bindsFollowers ? [{ text: 'It binds each organization that follows these documents too.' }] : []),
    ...said('Whose spending it is about', policy.spendingOf && (own(committees, policy.spendingOf)?.name ?? words(policy.spendingOf))),
    ...(policy.kind === 'statement' ? said('What it agrees to be bound by', policy.agrees && `“${words(policy.agrees.to)}”, of ${policy.agrees.with}`) : []),
    ...answersSaid(handbook, policy),
    ...agendaSaid(handbook, policy),
    ...onlyChanged([
      ...said('What it is about', policy.topic),
      ...(policy.terms ?? []).flatMap(termSaid),
      ...(decides(policy) ? policy.facts.flatMap((fact) => factSaid(handbook, fact)) : []),
      ...(policy.kind === 'permission' && policy.always ? [{ text: 'It asks nothing of anybody, and is meant to.' }] : []),
      ...said('What sets the rest of it', titled(handbook, policy.setBy)),
      ...(english.kind === 'permission' && decides(policy) ? english.items.flatMap(({ letter, reason }) => said(`What somebody is told where ${english.items.length > 1 ? `(${letter})` : 'it'} is not so`, `“${reason}”`)) : []),
      ...(decides(policy) ? policy.examples.map((example) => ({ text: exampleText(policy, example, organization) })) : []),
    ]),
    ...kept(handbook, policy),
  ]
}

/** What of a section's words, or a part's, are rules of their own, and which policies are read from each. */
const passagesSaid = (handbook: Handbook, where: string, passages: readonly Passage[] | undefined): Said[] =>
  (passages ?? []).flatMap((passage) =>
    said(`A rule of its own in “${where}”, called “${passage.title}”`, [`“${passage.text}”`, ownPoliciesIn(passage).length > 0 ? `Its policies: ${titled(handbook, ownPoliciesIn(passage))}` : '', passage.readWith?.length ? `Read with: ${titled(handbook, passage.readWith)}` : ''].filter(Boolean).join(' '))
  )

/** The same for something in a list of many, which is named. */
const keptOf = (handbook: Handbook, what: string, its: { covers?: Id; from?: Id }): Said[] => kept(handbook, its).map(({ text }) => ({ text: `“${what}”. ${text}`, onlyChanged: true }))

/** What a file has besides its words. */
export const settingsSaid = (handbook: Handbook, path: string): Said[] => {
  const [folder, file = ''] = path.split('/')
  const id = file.replace(/\.json$/, '')
  const { bylaws, pnp, positions, checklist } = handbook
  if (path === 'bylaws/articles.json') {
    return bylaws.articles.flatMap((article) => [
      ...keptOf(handbook, article.title, article),
      ...article.sections.flatMap((section) => {
        const where = [article.title, section.title].filter(Boolean).join(': ')
        return [...onlyChanged(passagesSaid(handbook, where, section.passages)), ...keptOf(handbook, where, section)]
      }),
    ])
  }
  if (path === 'pnp/chapters.json') {
    return pnp.chapters.flatMap((chapter) => [
      ...onlyChanged(passagesSaid(handbook, chapter.title, chapter.passages)),
      ...keptOf(handbook, chapter.title, chapter),
      ...partsOf(chapter).flatMap(({ part, above }) => {
        const where = [chapter, ...above, part].map(({ title }) => title).join(': ')
        return [...onlyChanged(passagesSaid(handbook, where, part.passages)), ...keptOf(handbook, where, part)]
      }),
    ])
  }
  if (path === 'bylaws/changes.json') return kept(handbook, bylaws.changes)
  if (path === 'checklist.json') {
    return onlyChanged([
      ...said('What the group does, or has', checklist?.about?.map((about) => ABOUT_LABELS[about]).join('; ')),
      ...(checklist?.local ?? []).flatMap(({ title, place, starter, procedure, policy, committees, answers }) => [
        ...said(`“${title}” is for`, place === 'bylaws' ? 'their bylaws' : 'their policies and procedures'),
        ...said(`“${title}” starts from`, [starter && words(starter), procedure && (own(handbook.procedures, procedure)?.title ?? words(procedure)), titled(handbook, policy ? [policy] : undefined)].filter(Boolean).join('; ')),
        ...said(`“${title}” starts from these committees`, committees?.map(({ name, purpose, handles, seated }) => [name, purpose, ...(handles ?? []), seated && 'Its head sits on the executive committee'].filter(Boolean).join(', ')).join('; ')),
        ...said(`“${title}” starts from these answers`, answers && Object.entries(answers).map(([question, given]) => `${words(question)}, ${[given].flat().join(', ')}`).join('; ')),
      ]),
    ])
  }
  if (folder === 'policies') {
    const policy = own(handbook.policies, id)
    return policy ? policySaid(handbook, policy) : []
  }
  if (folder === 'procedures') {
    const procedure = own(handbook.procedures, id)
    if (!procedure) return []
    const { carriesOut } = procedure
    const policy = own(handbook.policies, carriesOut?.policy)
    return [
      ...said('What it carries out', carriesOut && [policy?.terms?.find((term) => term.id === carriesOut.term)?.label ?? words(carriesOut.term), `as often as “${policy?.title ?? words(carriesOut.policy)}” says`].join(', ')),
      ...said('Who asks somebody to do it each time', carriesOut?.assignedBy),
      ...kept(handbook, procedure),
    ]
  }
  if (folder === 'committees') {
    const committee = own(handbook.committees, id)
    if (!committee) return []
    const has = (position: Id | undefined) => position && (own(positions, position)?.title ?? words(position))
    return [...said('Who heads it', has(committee.head)), ...said('Who keeps its minutes in place of its head', has(committee.secretary)), ...kept(handbook, committee)]
  }
  if (folder === 'positions') {
    const position = own(positions, id)
    return position ? kept(handbook, position) : []
  }
  if (folder === 'origins') {
    const origin = own(handbook.origins, id)
    if (!origin) return []
    return onlyChanged([
      ...said('What their rules are kept under, for other apps', origin.id),
      ...said('What they ask of those who follow them', origin.asks?.map(({ title, asks, place }) => [title, asks, place === 'bylaws' ? 'in their bylaws' : 'in their policies and procedures'].filter(Boolean).join(', ')).join('; ')),
      ...(origin.meetings ?? []).flatMap((meets) => said({ members: 'When their members meet', board: 'When their board meets', executive: 'When their executive committee meets' }[meets.who], whenInEnglish(meets))),
      ...said('When they want the reports of those they sponsor', origin.reports && reportDatesInEnglish(origin.reports)),
      ...said('When the fiscal year starts that they set for those who follow them', origin.fiscalYear && `${monthName(origin.fiscalYear.month)} ${origin.fiscalYear.day}`),
      ...said('Where their documents are kept', origin.folder),
      ...said('Which words lead to their documents', origin.links && Object.entries(origin.links).map(([text, to]) => `“${text}” to ${to}`).join('; ')),
    ])
  }
  return []
}
