import { headingTitles, hrefOfHeading } from './headings.ts'
import {
  decides,
  namespaceOf,
  ownPoliciesIn,
  partsOf,
  policiesIn,
  type Affiliate,
  type Agrees,
  type Binds,
  type Chapter,
  type Fact,
  type FactValue,
  type Handbook,
  type Id,
  type Part,
  type Policy,
  type Position,
  type Signature,
  type Signing,
  type StatementPolicy,
  type Term,
  type Section,
} from './model.ts'

/**
 * Binding policies: who is expected to keep to which of the documents, and on
 * what terms.
 *
 * A land trust adopts one license agreement, and one form for a garden's
 * financial controls, and each garden is bound to them. Said in the agreement
 * itself, it would be amended for every garden that signs it; so it is said in
 * a policy beside it, adopted and changed like any other. One can bind
 * everyone that is one kind of affiliate, as each licensee to the license
 * agreement: another licensee is then bound by becoming one. Or it binds one
 * affiliate, on terms of its own: what this garden may spend without asking.
 *
 * An agreement takes both sides. Adopting the policy authorizes it, as a board
 * does before its president goes and signs; and it is in effect, and its terms
 * are gone by, once there is a signature of each. When it changes, or what it
 * binds them to does, both sign that change, and not the whole of it again: it
 * stays in effect as they last signed it until they have (see `agreed.ts`). An affiliate with a site like
 * this one signs there: its own members agree to it first, by adopting a policy
 * that says so (`Agrees`), whoever signs for it then does, and its site sends
 * the signature here (see `countersigning.ts`). For one that has none, an
 * officer writes down what was signed on paper.
 *
 * Its terms are the policy's (see `Term`), and each that has the name of a fact
 * the policies it binds somebody to ask for is what they go by for that
 * affiliate. Nobody has to say again what was adopted, or can say otherwise.
 *
 * Any service asks the standard `procedure.fairgarden.org/policies/binding`
 * whether an affiliate is bound by a policy, and on what terms: procedure's own
 * policies answer it from what is kept beside each affiliate (`policies/bindings.rego`).
 *
 * Loaded natively by the CLI as well, so it keeps to syntax Node can strip.
 */

type Documents = Pick<Handbook, 'policies' | 'bylaws' | 'pnp'>
type Affiliated = Pick<Handbook, 'affiliations' | 'affiliates'>

export type BindingPolicy = StatementPolicy & { binds: Binds }
export const isBinding = (policy: Policy): policy is BindingPolicy => policy.kind === 'statement' && policy.binds !== undefined

/** The last time both sides signed it. */
export const lastSigned = ({ binds: { signings = [] } }: Pick<BindingPolicy, 'binds'>): (Signing & Required<Pick<Signing, 'us' | 'them'>>) | undefined =>
  signings.findLast((signing): signing is Signing & Required<Pick<Signing, 'us' | 'them'>> => signing.us !== undefined && signing.them !== undefined)

/** It as it is in effect: as both sides last signed it, whatever has been adopted since. Undefined for one that waits for both to. */
export const inEffect = (binding: BindingPolicy): BindingPolicy | undefined => {
  if (binding.binds.signings === undefined) return binding
  const last = lastSigned(binding)
  if (!last) return undefined
  const { terms: _terms, ...rest } = binding
  return { ...rest, ...(last.terms ? { terms: last.terms } : {}), binds: { ...binding.binds, to: last.to } }
}

/** Those who sign for an organization what it has decided to: each position said to; its president, where none is. Any officer does, where there is neither. */
export const signatoriesOf = ({ positions }: Pick<Handbook, 'positions'>): Position[] => {
  const said = Object.values(positions).filter(({ signs }) => signs)
  return said.length > 0 ? said : Object.values(positions).filter(({ id }) => id === 'president')
}

/** Whoever it binds: one affiliate, or everyone that is something. Undefined where the documents have no such thing. */
export const boundIn = ({ affiliations, affiliates }: Affiliated, who: Binds['who']): { kind: 'affiliate' | 'affiliation'; id: Id; name: string } | undefined => {
  const [kind, id] = who.split(':') as ['affiliate' | 'affiliation', Id]
  const known = kind === 'affiliate' ? affiliates : affiliations
  return Object.hasOwn(known, id) ? { kind, id, name: known[id].name } : undefined
}

const inParts = (parts: readonly Part[]): Id[] => parts.flatMap((part) => [...policiesIn(part), ...inParts(part.parts ?? [])])

/** The policies of the passage of that name in what a heading holds: undefined where it has none. */
const inPassage = (holders: readonly Pick<Section, 'passages'>[], id: Id, known: (ids: Id[]) => Id[]): Id[] | undefined => {
  const passage = holders.flatMap(({ passages }) => passages ?? []).find((each) => each.id === id)
  return passage && known(ownPoliciesIn(passage))
}

/** Every policy it binds somebody to, by the name of where they are: undefined where there is no such place, or policy. */
export const policiesAt = ({ policies, bylaws, pnp }: Documents, to: string): Id[] | undefined => {
  const known = (ids: Id[]) => [...new Set(ids)].filter((id) => Object.hasOwn(policies, id) && !isBinding(policies[id]))
  const [document, first, ...rest] = to.split('/')
  if (document === 'policies') return Object.hasOwn(policies, first) && !isBinding(policies[first]) ? [first] : undefined
  if (document === 'bylaws') {
    const articles = first === undefined ? bylaws.articles : bylaws.articles.filter(({ id }) => id === first)
    const sections = articles.flatMap((article) => article.sections).filter(({ id }) => rest[0] === undefined || id === rest[0])
    if (rest[1] !== undefined) return inPassage(sections, rest[1], known)
    return first !== undefined && sections.length === 0 ? undefined : known(sections.flatMap(policiesIn))
  }
  const chapter: Chapter | undefined = pnp.chapters.find(({ id }) => id === first)
  if (!chapter) return undefined
  if (rest.length === 0) return known([...policiesIn(chapter), ...inParts(chapter.parts ?? []), ...chapter.policies])
  const found = partsOf(chapter).find(({ part, above }) => [...above, part].map(({ id }) => id).join('/') === rest.join('/'))
  if (found) return known(inParts([found.part]))
  const above = rest.slice(0, -1).join('/')
  if (above === '') return inPassage([chapter], rest[0], known)
  return inPassage(partsOf(chapter).flatMap(({ part, above: over }) => ([...over, part].map(({ id }) => id).join('/') === above ? [part] : [])), rest.at(-1)!, known)
}

/** Every policy that a binding policy binds somebody to, once each. */
export const policiesBoundBy = (handbook: Documents, { binds }: BindingPolicy): Id[] => [...new Set(binds.to.flatMap((to) => policiesAt(handbook, to) ?? []))]

/** Every policy that it holds somebody to now: those both sides last signed, where it takes them to; none, until they have. */
export const policiesHeldTo = (handbook: Documents, binding: BindingPolicy): Id[] =>
  binding.binds.signings === undefined ? policiesBoundBy(handbook, binding) : (lastSigned(binding)?.policies ?? [])

/** Everything somebody can be bound to by the documents' own headings, by how it is named, with what it is called. */
export const boundTitles = (handbook: Handbook): Map<string, string> =>
  new Map([['bylaws', 'Bylaws'] as const, ...handbook.bylaws.articles.map(({ id, title }) => [`bylaws/${id}`, `Bylaws: ${title}`] as const), ...headingTitles(handbook)])

/** What one of the things somebody is bound to is called, as the documents title it; its name, where there is no such thing. */
export const boundTitle = (handbook: Handbook, to: string): string => {
  const [document, id] = to.split('/')
  if (document === 'policies') return (Object.hasOwn(handbook.policies, id) && handbook.policies[id].title) || id
  return boundTitles(handbook).get(to) || to
}

/** Where it is read. */
export const boundHref = (to: string): string => {
  const [document, first, second] = to.split('/')
  if (document === 'policies') return `/policies/${first}`
  if (document === 'bylaws' && second === undefined) return first === undefined ? '/bylaws' : `/bylaws#article-${first}`
  return hrefOfHeading(to)
}

/** Every binding policy, by title. */
export const bindingsIn = ({ policies }: Pick<Handbook, 'policies'>): BindingPolicy[] => Object.values(policies).filter(isBinding).sort((one, other) => one.title.localeCompare(other.title, 'en'))

/** Every binding policy for an affiliate, in effect or not: by what it is first, and then by name, whose terms go before those. */
export const bindingsOn = (handbook: Pick<Handbook, 'policies'>, { id, affiliations }: Pick<Affiliate, 'id' | 'affiliations'>): BindingPolicy[] => {
  const all = bindingsIn(handbook)
  return [...all.filter(({ binds }) => affiliations.some((one) => binds.who === `affiliation:${one}`)), ...all.filter(({ binds }) => binds.who === `affiliate:${id}`)]
}

/**
 * The documents with every binding policy signed as it is in others, by
 * whoever has there: a draft signs nothing, whoever writes it, and nothing
 * signed while it is written is lost by it. Not where it binds somebody else.
 */
export const signedAsIn = <T extends Pick<Handbook, 'policies'>>(handbook: T, other: Pick<Handbook, 'policies'>): T => {
  const signed = bindingsIn(handbook).flatMap((binding) => {
    if (!binding.binds.signings) return []
    const was = Object.hasOwn(other.policies, binding.id) ? other.policies[binding.id] : undefined
    const signings = was && isBinding(was) && was.binds.who === binding.binds.who ? (was.binds.signings ?? []) : []
    return [[binding.id, { ...binding, binds: { ...binding.binds, signings } }] as const]
  })
  return signed.length === 0 ? handbook : { ...handbook, policies: { ...handbook.policies, ...Object.fromEntries(signed) } }
}

/** The documents with nobody having signed anything: what there is to look over in them. */
export const unsigned = (handbook: Handbook): Handbook => signedAsIn(handbook, { policies: {} })

export type AgreeingPolicy = StatementPolicy & { agrees: Agrees }
export const isAgreeing = (policy: Policy): policy is AgreeingPolicy => policy.kind === 'statement' && policy.agrees !== undefined

/** Where this organization agrees to a binding policy of another's, whose documents those are. */
export const agreementTo = ({ policies }: Pick<Handbook, 'policies'>, theirs: Pick<Handbook, 'organization'>, binding: Id): AgreeingPolicy | undefined => {
  const namespace = namespaceOf(theirs.organization)
  return Object.values(policies).find((policy): policy is AgreeingPolicy => isAgreeing(policy) && policy.agrees.with === namespace && policy.agrees.to === binding)
}

/** The binding policies in the documents of another organization that are for this one alone: it was told of no affiliate but itself. */
export const bindingsOnUs = (theirs: Pick<Handbook, 'policies' | 'affiliates'>): BindingPolicy[] => Object.values(theirs.affiliates).flatMap((itself) => bindingsOn(theirs, itself))

/** Every binding policy, in effect or not, that binds somebody to a policy. */
export const bindingsTo = (handbook: Documents, policy: Id): BindingPolicy[] => bindingsIn(handbook).filter((binding) => policiesBoundBy(handbook, binding).includes(policy))

/** A term as a policy is told it, where it is something a policy can ask: a number, an amount, a yes or no, or one of some choices. */
export const factOfTerm = (term: Term): FactValue | undefined => (term.type === 'number' || term.type === 'money' || term.type === 'yes-no' || term.type === 'choice' ? term.value : undefined)

/**
 * What is settled for an affiliate of what these policies ask, by each fact's
 * id: what the policies in effect that bind it to any of them say, its own
 * last, so that terms of its own go before those of everyone that is what it is.
 */
export const settledFor = (handbook: Documents, affiliate: Pick<Affiliate, 'id' | 'affiliations'>, asked: readonly Id[]): Record<Id, FactValue> =>
  Object.fromEntries(
    bindingsOn(handbook, affiliate)
      .filter((binding) => policiesHeldTo(handbook, binding).some((policy) => asked.includes(policy)))
      .flatMap((binding) => inEffect(binding) ?? [])
      .flatMap(({ terms = [] }) =>
        terms.flatMap((term) => {
          const value = factOfTerm(term)
          return value === undefined ? [] : [[term.id, value] as const]
        })
      )
  )

/** What each policy it binds somebody to asks, that can be settled for them once: not what another policy answers. Each fact with the first that asks it. */
export const factsBound = (handbook: Documents, binding: BindingPolicy): Array<{ policy: Policy; facts: Fact[] }> => {
  const seen = new Set<Id>()
  return policiesBoundBy(handbook, binding).flatMap((id) => {
    const policy = handbook.policies[id]
    if (!decides(policy)) return []
    const facts = policy.facts.filter((fact) => !(fact.type === 'yes-no' && fact.policy) && !seen.has(fact.id) && seen.add(fact.id))
    return facts.length > 0 ? [{ policy, facts }] : []
  })
}

/** Those of its terms that a policy it binds somebody to asks for as something else, so that it could never use them. */
export const misfitTerms = (handbook: Documents, binding: BindingPolicy): Term[] =>
  (binding.terms ?? []).filter((term) =>
    policiesBoundBy(handbook, binding).some((id) => {
      const policy = handbook.policies[id]
      const fact = decides(policy) ? policy.facts.find((one) => one.id === term.id) : undefined
      return fact !== undefined && (fact.type !== term.type || (fact.type === 'choice' && !fact.choices.some((choice) => choice.id === term.value)))
    })
  )

/** A fact, settled: the term that says it, in the fact's own words. */
export const termOfFact = (fact: Fact, value: FactValue): Term | undefined => {
  const described = { id: fact.id, label: fact.label }
  if (fact.type === 'yes-no') return typeof value === 'boolean' ? { ...described, type: 'yes-no', value, yes: fact.label, no: fact.negative } : undefined
  if (fact.type === 'choice') return typeof value === 'string' && fact.choices.some(({ id }) => id === value) ? { ...described, type: 'choice', value, choices: fact.choices } : undefined
  if (typeof value !== 'number') return undefined
  return fact.type === 'money' ? { ...described, type: 'money', value } : { ...described, type: 'number', value, ...(fact.unit ? { unit: fact.unit } : {}) }
}

/*
 * The words of one, as they are first written: a sentence that says who is
 * bound by what, and a line for each thing settled. They are the
 * organization's own from then on, to add to; each is only written again
 * where it still stands as it was written.
 */

const listed = new Intl.ListFormat('en')

/** "Maple Street Garden: License Agreement". */
export const bindingTitle = (handbook: Handbook, { who, to }: Binds): string => `${boundIn(handbook, who)?.name ?? who}: ${listed.format(to.map((one) => boundTitle(handbook, one)))}`.slice(0, 200)

/** "Each Licensee is bound by “License Agreement”." */
export const bindingSentence = (handbook: Handbook, { who, to }: Binds): string => {
  const bound = boundIn(handbook, who)
  return `${bound?.kind === 'affiliation' ? 'Each ' : ''}${bound?.name ?? who} is bound by ${listed.format(to.map((one) => `“${boundTitle(handbook, one)}”`))}.`
}

/** "Agreeing to: Maple Street Garden: License Agreement". */
export const agreementTitle = (theirs: Pick<Handbook, 'organization'>, binding: BindingPolicy): string => `Agreeing to “${binding.title}” of ${theirs.organization.name}`.slice(0, 200)

/** "Maple Street Garden agrees to “Maple Street Garden: License Agreement”, which Maple Land Trust adopted, and to be bound by it once both have signed." */
export const agreementSentence = (own: Pick<Handbook, 'organization'>, theirs: Pick<Handbook, 'organization'>, binding: BindingPolicy): string =>
  `${own.organization.name} agrees to “${binding.title}”, which ${theirs.organization.name} adopted, and is bound by it ${binding.binds.signings ? 'as both sign it' : 'from then on'}.`

/** A signature in words: "Ana Ortiz, President", or "Seal, Ana Ortiz, President". */
export const signatureLine = ({ name, as, seal }: Signature): string => [seal && 'Seal', name, as].filter(Boolean).join(', ')

/** The line that says one of its terms: "- the garden has a sub-account", or "- the threshold: $500". */
const lineOf = (term: Term): string => (term.type === 'yes-no' ? `- {${term.id}}` : `- ${term.label}: {${term.id}}`)
const ON_THESE_TERMS = 'On these terms:'

/** Its words, with a line for each term that has none yet, and without the lines of those that are gone. */
export const withTermLines = (text: string, before: readonly Term[], after: readonly Term[]): string => {
  const kept = new Set(after.map(({ id }) => id))
  const gone = new Set(before.filter(({ id }) => !kept.has(id)).map(lineOf))
  const lines = text.split('\n').filter((line) => !gone.has(line.trim()))
  const missing = after.filter(({ id }) => !lines.some((line) => line.includes(`{${id}}`))).map(lineOf)
  if (missing.length > 0) {
    const heading = lines.findIndex((line) => line.trim() === ON_THESE_TERMS)
    if (heading < 0) return [lines.join('\n').trimEnd(), [ON_THESE_TERMS, ...missing].join('\n')].filter(Boolean).join('\n\n')
    let last = lines.length - 1
    for (let at = heading + 1; at < lines.length; at += 1) {
      if (lines[at].trim() === '' || lines[at].startsWith('- ')) continue
      last = at - 1
      break
    }
    while (last > heading && lines[last].trim() === '') last -= 1
    lines.splice(last + 1, 0, ...missing)
    return lines.join('\n').trimEnd()
  }
  // Its heading, with nothing left under it.
  const heading = lines.findIndex((line) => line.trim() === ON_THESE_TERMS)
  if (heading >= 0 && !lines.slice(heading + 1).find((line) => line.trim() !== '')?.startsWith('- ')) lines.splice(heading, 1)
  return lines.join('\n').replace(/\n{3,}/g, '\n\n').trimEnd()
}

/** The documents without the binding policies that `bound` says are nobody's business here, and nothing that names them. */
export const withoutBindings = <T extends Documents & Pick<Handbook, 'procedures'>>(handbook: T, concerns: (binding: BindingPolicy) => boolean): T => {
  const gone = new Set(bindingsIn(handbook).flatMap((binding) => (concerns(binding) ? [] : [binding.id])))
  if (gone.size === 0) return handbook
  const kept = (ids: Id[]) => ids.filter((id) => !gone.has(id))
  const holding = <T extends { policy?: Id; also?: Id[] }>(holder: T): T => {
    const { policy, also, ...rest } = holder
    return { ...rest, ...(policy && !gone.has(policy) ? { policy } : {}), ...(also && kept(also).length > 0 ? { also: kept(also) } : {}) } as T
  }
  // Words a binding policy is read from are about whoever it binds: gone with it.
  const parts = (all: readonly Part[]): Part[] => all.flatMap((part) => (part.policy && gone.has(part.policy) ? [] : [{ ...holding(part), ...(part.parts ? { parts: parts(part.parts) } : {}) }]))
  return {
    ...handbook,
    policies: Object.fromEntries(Object.entries(handbook.policies).filter(([id]) => !gone.has(id))),
    bylaws: { ...handbook.bylaws, articles: handbook.bylaws.articles.map((article) => ({ ...article, sections: article.sections.flatMap((section) => (section.policy && gone.has(section.policy) ? [] : [holding(section)])) })) },
    pnp: { ...handbook.pnp, chapters: handbook.pnp.chapters.map((chapter) => ({ ...holding(chapter), policies: kept(chapter.policies), ...(chapter.parts ? { parts: parts(chapter.parts) } : {}) })) },
    procedures: Object.fromEntries(
      Object.entries(handbook.procedures).map(([id, procedure]) => [id, { ...procedure, steps: procedure.steps.map((step) => ({ ...step, policies: step.policies.filter(({ policy }) => !gone.has(policy)) })) }])
    ),
  }
}
