import { z } from 'zod'
import { policiesOf } from './authority.ts'
import { changesBetween, changesTold } from './changes.ts'
import type { Changed } from './correcting.ts'
import { differencesOf } from './differences.ts'
import { referenceOf } from './document.ts'
import { capitalize, factLabel, listInEnglish, policyText, situationInEnglish } from './english.ts'
import type { Evaluator } from './evaluate.ts'
import { suggestExamples } from './examples.ts'
import { canonical, type ChangeKind } from './files.ts'
import { decides, partsOf, policiesIn, type Answer, type Chapter, type DecidingPolicy, type FactValue, type Handbook, type Id, type Policy, type Section } from './model.ts'
import { chapterOf } from './placement.ts'
import { policyToRego, regoOptions } from './rego.ts'
import { isComplete } from './structure.ts'
import { paragraphs, sidesOf, SOMETHING_ELSE, titleOfFile, untitled } from './text.ts'
import { tryWith } from './trial.ts'

/**
 * A change to be read as a whole, by people who are asked whether it is what
 * they decided: all of what each text says, before and after, and not only
 * what differs. And of each rule, what the apps go by: its words, what it
 * comes to in a few cases, and its Rego.
 */

const ChangeOf = z.enum(['added', 'changed', 'removed'])

/** One text it touches. */
export const WholeText = z.object({
  kind: z.enum(['policy', 'procedure', 'section', 'chapter', 'other']).describe('What it is. A section of the bylaws, and a chapter of the policies and procedures, have their own words here; each policy and procedure in them is a text of its own.'),
  name: z.string().describe('What it is known by.'),
  title: z.string(),
  reference: z.string().optional().describe('Where it is printed, as “Section 2.3”. Its number alone is no change to it.'),
  change: ChangeOf,
  before: z.string().nullable().describe('All of it, as it was. Null for one that is new.'),
  after: z.string().nullable().describe('All of it, as it is with the change. Null for one that goes.'),
})
export type WholeText = z.infer<typeof WholeText>

/** What a rule comes to in one case: asked of the rule itself, compiled as the apps have it. */
export const TriedExample = z.object({
  situation: z.string().describe('The case, in a sentence or two.'),
  from: z.enum(['documents', 'worked-out']).describe('One of the examples that the documents have; or one put together to show what differs, where none of those does.'),
  before: z.string().nullable().describe('What it came to, answered by the rule as it was. Null where there was none.'),
  after: z.string().nullable().describe('What it comes to with the change.'),
})
export type TriedExample = z.infer<typeof TriedExample>

const RuleSide = z.object({
  words: z.string().nullable().describe('What it says, worked out from the rule and not written by anybody.'),
  rego: z.string().nullable().describe('What the apps go by. Null for one with a blank in it, which none can go by yet.'),
})
type RuleSide = z.infer<typeof RuleSide>

export const ChangedRule = z.object({
  policy: z.string().describe('The policy it is, by the name of its text.'),
  title: z.string(),
  change: ChangeOf,
  inWords: z.boolean().describe('Whether its words say all that differs in it. Where they do not, only its Rego does.'),
  before: RuleSide.nullable(),
  after: RuleSide.nullable(),
  examples: z.array(TriedExample).describe('What it comes to in a few cases, those that are answered otherwise now first.'),
})
export type ChangedRule = z.infer<typeof ChangedRule>

export const WholeChange = z.object({
  texts: z.array(WholeText).describe('Every text it touches, whole.'),
  rules: z.array(ChangedRule).describe('Each of those that the apps go by: one that answers something, or has a value for them to read.'),
})
export type WholeChange = z.infer<typeof WholeChange>

/** What something is on either side: nothing, where it is not there. */
type Both<T> = readonly [was: T | undefined, is: T | undefined]
const kindOf = ([was, is]: Both<unknown>): ChangeKind => (was === undefined ? 'added' : is === undefined ? 'removed' : 'changed')

/** Whether something differs that the words of either side say nothing of. */
const isUnsaid = <T>(was: T, is: T, saidBefore: (one: T) => string, saidAfter: (one: T) => string): boolean => {
  const [before, after] = [saidBefore(was), saidAfter(is)]
  return before === after || differencesOf(was, is).some(({ forth, back }) => saidBefore(forth as T) === before && saidAfter(back as T) === after)
}

/*
 * The articles are kept in one file, and so are the chapters. A section, or a
 * chapter, is a text of its own here, by what it is known by and not by its
 * number: one that is put in before it does not change it.
 */

interface Placed<T> {
  one: T
  title: string
  reference: string
}

const titled =
  ({ policies }: Handbook) =>
  (id: Id): string =>
    `Policy: ${Object.hasOwn(policies, id) ? policies[id].title : id}`

const sectionsIn = ({ bylaws, policies }: Handbook): Map<string, Placed<Section>> =>
  new Map(
    bylaws.articles.flatMap((article, a) =>
      article.sections.map((section, s) => {
        const read = section.policy && Object.hasOwn(policies, section.policy) ? policies[section.policy].title : ''
        return [`${article.id}/${section.id}`, { one: section, title: section.title || read || article.title, reference: `Section ${a + 1}.${s + 1}` }]
      })
    )
  )
const saidInSection = (handbook: Handbook) => (section: Section) => paragraphs(section.text, policiesIn(section).map(titled(handbook)).join('\n'))

const chaptersIn = ({ pnp }: Handbook): Map<string, Placed<Chapter>> => new Map(pnp.chapters.map((chapter, c) => [chapter.id, { one: chapter, title: chapter.title, reference: `Chapter ${c + 1}` }]))
/** Its own words, as a document has them; and what is in it by name, which is a text of its own. */
const saidInChapter = (handbook: Handbook) => (chapter: Chapter) =>
  paragraphs(
    chapter.intro,
    ...partsOf(chapter).map(({ part }) => paragraphs(part.title, part.text, part.closing)),
    chapter.closing,
    [...policiesIn(chapter).map(titled(handbook)), ...chapter.procedures.map((id) => `Procedure: ${Object.hasOwn(handbook.procedures, id) ? handbook.procedures[id].title : id}`), ...chapter.policies.map(titled(handbook))].join('\n')
  )

const listed = <T>(kind: 'section' | 'chapter', { before, after }: Changed, placedIn: (handbook: Handbook) => Map<string, Placed<T>>, saidIn: (handbook: Handbook) => (one: T) => string): WholeText[] => {
  const [had, has] = [placedIn(before), placedIn(after)]
  const [saidBefore, saidAfter] = [saidIn(before), saidIn(after)]
  return [...new Set([...has.keys(), ...had.keys()])].flatMap((name): WholeText[] => {
    const [was, is] = [had.get(name), has.get(name)]
    if (was && is && canonical(was.one) === canonical(is.one)) return []
    const { title, reference } = (is ?? was)!
    const now = is ? saidAfter(is.one) : null
    return [
      {
        kind,
        name,
        title,
        reference,
        change: kindOf([was, is]),
        before: was ? saidBefore(was.one) : null,
        after: was && is && isUnsaid(was.one, is.one, saidBefore, saidAfter) ? paragraphs(now!, SOMETHING_ELSE) : now,
      },
    ]
  })
}

/** What is over the sections, and the order it is all in, where that differs of what stays: a text of its own. */
const contents = (path: 'bylaws/articles.json' | 'pnp/chapters.json', { before, after }: Changed): WholeText[] => {
  const sides = [before, after].map(({ bylaws, pnp }) =>
    path === 'bylaws/articles.json'
      ? bylaws.articles.map(({ id, title, sections }, a) => ({ id, says: `Article ${a + 1}: ${title}`, title, sections: sections.map((section, s) => ({ id: `${id}/${section.id}`, says: `Section ${a + 1}.${s + 1}${section.title ? `: ${section.title}` : ''}` })) }))
      : pnp.chapters.map(({ id, title }, c) => ({ id, says: `Chapter ${c + 1}: ${title}`, title: '', sections: [] }))
  )
  const ids = sides.map((side) => new Set(side.flatMap(({ id, sections }) => [id, ...sections.map((section) => section.id)])))
  const stays = ({ id }: { id: string }) => ids.every((all) => all.has(id))
  const [was, is] = sides.map((side) => canonical(side.filter(stays).map(({ id, title, sections }) => [id, title, sections.filter(stays).map((section) => section.id)])))
  if (was === is) return []
  const [had, has] = sides.map((side) => side.map(({ says, sections }) => [says, ...sections.map((section) => section.says)].join('\n')).join(path === 'bylaws/articles.json' ? '\n\n' : '\n'))
  return [{ kind: 'other', name: path.replace(/\.json$/, ''), title: titleOfFile(path, [after]), change: 'changed', before: had, after: has }]
}

const textsOf = (change: Changed): WholeText[] => {
  const { before, after } = change
  return changesTold(before, after).flatMap(({ path, change: kind }): WholeText[] => {
    if (path === 'bylaws/articles.json') return [...contents(path, change), ...listed('section', change, sectionsIn, saidInSection)]
    if (path === 'pnp/chapters.json') return [...contents(path, change), ...listed('chapter', change, chaptersIn, saidInChapter)]
    const title = titleOfFile(path, [after, before])
    const sides = sidesOf(before, after, path)
    const [was, is] = untitled(title, [kind === 'added' ? null : sides.before, kind === 'removed' ? null : sides.after])
    const there = kind === 'removed' ? before : after
    const name = path.replace(/\.json$/, '')
    const id = name.slice(name.indexOf('/') + 1)
    if (path.startsWith('policies/')) {
      const reference = referenceOf(there, id)
      return [{ kind: 'policy', name: id, title, ...(reference ? { reference } : {}), change: kind, before: was, after: is }]
    }
    if (path.startsWith('procedures/')) {
      const number = chapterOf(there, id)?.number
      return [{ kind: 'procedure', name: id, title, ...(number ? { reference: `Procedure ${number.join('.')}` } : {}), change: kind, before: was, after: is }]
    }
    return [{ kind: 'other', name, title, change: kind, before: was, after: is }]
  })
}

/*
 * What the apps go by.
 */

/** A few are enough to see what a rule does. */
const MOST_EXAMPLES = 6
const MOST_WORKED_OUT = 2

const answerInWords = (policy: DecidingPolicy, answer: Answer): string => {
  if (answer.missing.length > 0) {
    const labels = new Map(policy.facts.map((fact) => [fact.id, factLabel(fact)]))
    return `It cannot be told without knowing this: ${listInEnglish(answer.missing.map((id) => labels.get(id) ?? id), 'and')}.`
  }
  if (answer.kind === 'statement') return answer.statement
  if (answer.kind === 'choice') return answer.label ? `${capitalize(answer.label).replace(/\.$/, '')}.` : 'It gives no answer.'
  return answer.allow ? 'Yes.' : ['No.', ...Object.values(answer.reasons)].join(' ')
}

/** A rule as one side has it, to be asked: nothing, where there is none, or where it has a blank in it or goes by one that does. */
interface Asked {
  policy: DecidingPolicy
  evaluator: Evaluator
  currency: string
}

const ask = (side: Asked | undefined, facts: Record<Id, FactValue>): string | null => {
  if (!side) return null
  try {
    return answerInWords(side.policy, side.evaluator.evaluate(side.policy.id, facts))
  } catch {
    return null
  }
}

/** All of them compiled together, which takes about as long as one does; or each by itself, where a blank in one would keep the others from it. */
const askedOf = async (handbook: Handbook, ids: readonly Id[]): Promise<Map<Id, Asked>> => {
  const { policies, organization } = handbook
  const whole = ids.flatMap((id) => {
    const policy = Object.hasOwn(policies, id) ? policies[id] : undefined
    return policy && decides(policy) && isComplete(policy) ? [policy] : []
  })
  const asked = new Map<Id, Asked>()
  const [first, ...rest] = whole.map(({ id }) => id)
  if (first === undefined) return asked
  const all = await tryWith(handbook, first, ...rest).catch(() => undefined)
  for (const policy of whole) {
    const evaluator = all ?? (await tryWith(handbook, policy.id).catch(() => undefined))
    if (evaluator) asked.set(policy.id, { policy, evaluator, currency: organization.currency })
  }
  return asked
}

/** What it comes to on either side in the cases the documents have: those it answers otherwise by now first, and one or two put together where none of them is one. */
const examplesOf = (was: Asked | undefined, is: Asked | undefined): TriedExample[] => {
  const seen = new Set<string>()
  const tried = (from: TriedExample['from'], side: Asked | undefined, examples: (side: Asked) => readonly { facts: Record<Id, FactValue> }[]): TriedExample[] =>
    side
      ? examples(side).flatMap(({ facts }) => {
          const key = canonical(facts)
          if (seen.has(key)) return []
          seen.add(key)
          return [{ situation: situationInEnglish(side.policy, facts, side), from, before: ask(was, facts), after: ask(is, facts) }]
        })
      : []
  const theirs = [is, was].flatMap((side) => tried('documents', side, ({ policy }) => policy.examples))
  const isOther = ({ before, after }: TriedExample) => before !== after
  const others = theirs.filter(isOther)
  const workedOut = was && is && others.length === 0 ? [is, was].flatMap((side) => tried('worked-out', side, ({ policy, currency }) => suggestExamples(policy, { currency }))).filter(isOther) : []
  return [...others, ...workedOut.slice(0, MOST_WORKED_OUT), ...theirs.filter((example) => !isOther(example))].slice(0, MOST_EXAMPLES)
}

/** Only what it goes by: not what it is called, or is for, and not what the text and the examples say, as what somebody is told where the answer is no. */
const ruleIn = (policy: Policy): unknown => {
  const { title: _title, topic: _topic, purpose: _purpose, notes: _notes, covers: _covers, from: _from, readers: _readers, ...rule } = policy
  if (!decides(policy)) return rule
  const { examples: _examples, ...rest } = rule as DecidingPolicy
  const requirements = policy.kind === 'permission' ? { requirements: policy.requirements.map(({ reason: _reason, ...requirement }) => requirement) } : {}
  return { ...rest, ...requirements, facts: policy.facts.map(({ help: _help, ...fact }) => fact) }
}

const rulesOf = async ({ before, after }: Changed): Promise<ChangedRule[]> => {
  const at = ({ policies }: Handbook, id: Id) => (Object.hasOwn(policies, id) ? policies[id] : undefined)
  // One that answers something, or that has a value of its own for the apps to read.
  const isGoneBy = (policy: Policy | undefined) => policy !== undefined && (decides(policy) || (policy.terms ?? []).length > 0)
  const touched = changesBetween(before, after).flatMap(({ path }) => {
    const id = path.startsWith('policies/') ? path.slice('policies/'.length, -'.json'.length) : undefined
    return id !== undefined && (isGoneBy(at(before, id)) || isGoneBy(at(after, id))) ? [id] : []
  })
  if (touched.length === 0) return []
  const [was, is] = await Promise.all([askedOf(before, touched), askedOf(after, touched)])
  const [sideBefore, sideAfter] = [before, after].map((handbook) => {
    const policies = policiesOf(handbook)
    const options = regoOptions({ ...handbook, policies })
    return (policy: Policy | undefined): RuleSide | null => policy ? { words: policyText(policy, handbook.organization).trim() || null, rego: isComplete(policy) ? policyToRego(policies[policy.id], options) : null } : null
  })
  return touched.map((id): ChangedRule => {
    const both = [at(before, id), at(after, id)] as const
    const [had, has] = both
    const [saidBefore, saidAfter] = [before, after].map(({ organization }) => (rule: unknown) => policyText(rule as Policy, organization))
    return {
      policy: id,
      title: titleOfFile(`policies/${id}.json`, [after, before]),
      change: kindOf(both),
      inWords: !had || !has || canonical(ruleIn(had)) === canonical(ruleIn(has)) || !isUnsaid(ruleIn(had), ruleIn(has), saidBefore, saidAfter),
      before: sideBefore(had),
      after: sideAfter(has),
      examples: examplesOf(was.get(id), is.get(id)),
    }
  })
}

export const readWhole = async (change: Changed): Promise<WholeChange> => ({ texts: textsOf(change), rules: await rulesOf(change) })
