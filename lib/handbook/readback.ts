import { addedFacts, carriesOver } from './additions.ts'
import { conditionsOf } from './conditions.ts'
import { askedNow, isAsAnswered } from './dues-ways.ts'
import { fillIn, termInEnglish } from './english.ts'
import { decides, emptyHandbook, type Fact, type Handbook, type Id, type Policy, type Term } from './model.ts'
import { readAnswers, unitKey, wholeOnly, type Answers, type Question } from './questions.ts'
import { DUES_PAYMENT, STANDARDS, standardsIn } from './standards.ts'
import { standardOf } from './starters.ts'

/**
 * What a group would answer to a template's questions to write the rule it has
 * already, read back from the group's own rule for the same standard: each
 * choice by what it writes, and each number, and each percentage from the
 * share it holds where that is a whole one (a half is 50; two thirds is no
 * percentage at all). A number a template writes into a rule moves with its
 * answer, as "at least {days} ahead" moves with how many days were answered:
 * so the template is written twice, once with that answer one more, and where
 * a number moved, the same fact in the group's rule, compared the same way,
 * says what the answer would be. Nothing is kept: these are where the
 * questions start, until the group answers them.
 *
 * Loaded natively by the CLI as well, so it keeps to syntax Node can strip.
 */

type Build = (handbook: Handbook, answers: Answers) => void

/** What a form gives for a question, as answered the usual way. */
const usualRaw = (question: Question): unknown => (question.kind === 'number' ? String(question.value) : question.value)

/** A number a rule holds, and where: its policy and rule, the fact, and how it is compared; and the kinds of thing the rule is kept to, by the facts it picks them out with. */
interface Held {
  policy: Id
  rule: Id
  fact: Id
  compare: string
  number: number
  kinds: string
}

/** The rules of a policy, each by its id, with its conditions. */
const rulesOf = (policy: Policy) => (policy.kind === 'permission' ? policy.requirements.map(({ id, condition, unless }) => ({ id, conditions: unless ? [condition, unless] : [condition] })) : policy.kind === 'choice' ? policy.cases.map(({ id, condition }) => ({ id, conditions: [condition] })) : [])

/** Where a comparison draws its line: "at most 60" and "more than 60" draw the same one, from either side, as do "at least 7" and "less than 7". */
const lineOf = (compare: string): string => (compare === 'more-than' ? 'at-most' : compare === 'less-than' ? 'at-least' : compare)

/** The facts a rule picks out kinds of thing by, as a limit only for sunflowers is kept to them by the kind of plant. */
const kindsOf = (conditions: readonly { tests: readonly object[] }[]): string =>
  [...new Set(conditions.flatMap(({ tests }) => tests.flatMap((test) => ('among' in test && 'fact' in test ? [String(test.fact)] : []))))].sort().join(' ')

/** Each number their rules hold, in their order. */
const numbersIn = (policies: Readonly<Record<Id, Policy>>): Held[] =>
  Object.values(policies).flatMap((policy) =>
    rulesOf(policy).flatMap(({ id: rule, conditions }) =>
      conditions.flatMap(({ tests }) =>
        tests.flatMap((test) => {
          if (!('compare' in test)) return []
          const held = { policy: policy.id, rule, compare: test.compare, kinds: kindsOf(conditions) }
          if ('number' in test.to) return [{ ...held, fact: test.fact, number: test.to.number }]
          // A share as so many of its parts, as two thirds is 2 of 3; and as the percentage it is, as two in five is 40. Held apart from numbers by what it is a share of.
          const { share } = test.to as { share?: { numerator: number; denominator: number; of: Id } }
          return share
            ? [
                { ...held, fact: `${test.fact} of ${share.of} in ${share.denominator}`, number: share.numerator },
                { ...held, fact: `${test.fact} of ${share.of}`, number: (share.numerator * 100) / share.denominator },
              ]
            : []
        })
      )
    )
  )

/**
 * The number a group's rule holds for a fact compared one way: the one there
 * is, or where it has several, the one in the rule of the same id. One kept
 * to some kinds of thing, where the template's is not, or is kept by other
 * facts, says nothing of it: a limit for sunflowers is no limit for every plant.
 */
const heldFor = (rule: Policy, { fact, compare, rule: named, kinds }: Pick<Held, 'fact' | 'compare' | 'rule' | 'kinds'>): number | undefined => {
  const same = numbersIn({ [rule.id]: rule }).filter((held) => held.fact === fact && lineOf(held.compare) === lineOf(compare))
  const found = same.length === 1 ? same[0] : same.find((held) => held.rule === named)
  return found && found.kinds === kinds ? found.number : undefined
}

/** Which side a comparison limits a number from: from below, as "at least 7", or from above, as "less than 21". */
const sideOf = (compare: string): string => (compare === 'at-least' || compare === 'more-than' ? 'below' : compare === 'at-most' || compare === 'less-than' ? 'above' : 'both')

/** The facts a policy's rule of this id tests. */
const factsOfRule = (policy: Policy, id: Id): Set<Id> => new Set(rulesOf(policy).flatMap((rule) => (rule.id === id ? rule.conditions.flatMap(({ tests }) => tests.map(({ fact }) => fact)) : [])))

/** Whether the least answer writes nothing of a number's rule: no such rule, or none that reads its fact. */
const dropped = (least: Policy | undefined, held: Held, fact: Id): boolean =>
  !least || !decides(least) || !rulesOf(least).some(({ id }) => id === held.rule) || !least.facts.some(({ id }) => id === fact)

/**
 * Whether a group's rule has nothing of a template's rule that holds a
 * number: not its fact; not something else that rule asks, as whether there
 * is music, for a quiet hour; or, among permissions, no limit on it from the
 * same side, as an hour to open by beside theirs to close by.
 */
const lacks = (theirs: Policy, template: Policy, held: Held, fact: Id): boolean => {
  if (!decides(theirs)) return false
  const read = new Set(theirs.facts.map(({ id }) => id))
  if (!read.has(fact) || [...factsOfRule(template, held.rule)].some((other) => !read.has(other))) return true
  if (template.kind !== 'permission' || theirs.kind !== 'permission') return false
  const side = sideOf(held.compare)
  return !numbersIn({ [theirs.id]: theirs }).some((other) => other.fact === held.fact && (sideOf(other.compare) === side || sideOf(other.compare) === 'both'))
}

/** Every test a policy's rules make, as text, to tell one the same as another's. */
const testsOf = (policy: Policy): Set<string> => new Set(rulesOf(policy).flatMap(({ conditions }) => conditions.flatMap(({ tests }) => tests.map((test) => JSON.stringify({ ...test, fact: askedNow(test.fact) })))))

/** The words of a label that say something, each by its first letters: "membership" and "members" both as "member". */
const stemsOf = (label: string): Set<string> => new Set(label.toLowerCase().split(/[^a-z]+/).filter((word) => word.length >= 4 && !['that', 'this', 'their', 'there', 'they', 'with', 'from', 'have', 'been', 'what'].includes(word)).map((word) => word.slice(0, 6)))

/** How alike the words for two facts are, from 0 to 1: as "the Executive Committee voted to approve it" is to "the executive committee endorsed the event". */
const alike = (one: string, other: string): number => {
  const [a, b] = [stemsOf(one), stemsOf(other)]
  const both = [...a].filter((stem) => b.has(stem)).length
  return both === 0 ? 0 : both / new Set([...a, ...b]).size
}

/** What a template writes on a blank slate, for these answers. */
const writtenFor = (build: Build, questions: readonly Question[], changed: Readonly<Record<Id, unknown>> = {}): Record<Id, Policy> => {
  const scratch = emptyHandbook('Read back')
  // What is not a question's, as the unit a number is in, is not sent: it is answered the usual way.
  build(scratch, readAnswers(questions, (id) => {
    if (Object.hasOwn(changed, id)) return changed[id]
    const question = questions.find((each) => each.id === id)
    return question && usualRaw(question)
  }))
  return scratch.policies
}

/** The group's rule for what a template's is for: the one filling its standard, or one of the same name filling no other. */
const theirsIn = (handbook: Handbook) => {
  const filled = standardsIn(handbook)
  return (template: Policy): Policy | undefined => {
    const standard = standardOf(template)
    const named = Object.hasOwn(handbook.policies, template.id) ? handbook.policies[template.id] : undefined
    if (named && (!named.standard || named.standard === standard)) return named
    return standard ? filled.get(standard) : undefined
  }
}

/** What of a group's own the answers would leave out: the facts that a rule goes by. */
export interface LeftOut {
  policy: Id
  title: string
  facts: string[]
  /** It decides nothing: these are what it says, and what it settles besides. */
  statement?: true
}

/** In place of an answer that only the group can give: something, so that the rest can be told. */
const NOT_SAID = '…'

/** What each question is answered as it stands, as a form sends it. */
const givenIn = (questions: readonly Question[]): Record<Id, unknown> =>
  Object.fromEntries(
    questions.flatMap((question) => [[question.id, question.kind === 'number' ? String(question.value) : question.kind === 'text' && question.unread ? question.value || NOT_SAID : question.value], ...(question.kind === 'number' && question.units ? [[unitKey(question.id), question.units.value]] : [])])
  )

/** The words that go around the ways to pay in a sentence that says them, and nothing besides: written again, it says the same. */
const AROUND = new Set('a all and are at be both by can dues each either equal every for in is may member members month of once one or our part parts pay payable paid the their they time times way ways year'.split(' '))

const sentencesOf = ({ text, notes }: { text?: string; notes?: string }): string[] => [text, notes].flatMap((words) => (words ?? '').split(/(?<=[.!?])\s+|\n+/)).map((sentence) => sentence.trim()).filter(Boolean)

/**
 * What the group's own statement on how the dues are paid says, and would say
 * no more once the questions write it again: its sentences, and what it
 * settles besides. The ways to pay themselves are kept, whatever they are, so
 * a sentence that says those alone is none of it.
 */
const unsaid = (handbook: Handbook, questions: readonly Question[], build: Build): LeftOut[] => {
  const theirs = standardsIn(handbook).get(DUES_PAYMENT)
  if (theirs?.kind !== 'statement' || isAsAnswered(handbook, theirs)) return []
  const after = structuredClone(handbook)
  try {
    const given = givenIn(questions)
    build(after, readAnswers(questions, (id) => given[id]))
  } catch {
    return []
  }
  const ours = after.policies[theirs.id]
  if (ours?.kind !== 'statement') return []
  const says = (term: Term) => termInEnglish(term, handbook.organization)
  const kept = new Set((theirs.terms ?? []).flatMap((term) => ((ours.terms ?? []).some((other) => other.id === term.id && says(other) === says(term)) ? [term.id] : [])))
  const said = new Set(sentencesOf(ours).map((sentence) => fillIn(sentence, ours.terms, handbook.organization)))
  const lost = sentencesOf(theirs).filter((sentence) => {
    if (said.has(fillIn(sentence, theirs.terms, handbook.organization))) return false
    const named = [...sentence.matchAll(/\{([a-z0-9-]+)\}/g)].map(([, id]) => id)
    const around = sentence.replace(/\{[a-z0-9-]+\}/g, ' ').toLowerCase().split(/[^\p{L}\p{N}$€£’']+/u).filter(Boolean)
    return named.length === 0 || !named.every((id) => kept.has(id)) || around.some((word) => !AROUND.has(word))
  })
  const besides = (theirs.terms ?? []).filter(({ id }) => !kept.has(id) && !lost.some((sentence) => sentence.includes(`{${id}}`)))
  const facts = [...lost.map((sentence) => fillIn(sentence, theirs.terms, handbook.organization)), ...besides.map((term) => `${term.label}: ${says(term)}`)]
  return facts.length > 0 ? [{ policy: theirs.id, title: theirs.title, facts, statement: true }] : []
}

/** Whether a template asks the same of another policy as a fact of the group's rule does: of one for the same thing, whatever each is called. */
const asksAsMuch = (handbook: Handbook, template: Policy, fact: Fact): boolean => {
  if (fact.type !== 'yes-no' || !fact.policy || !decides(template)) return false
  const [there, filled] = [Object.hasOwn(handbook.policies, fact.policy) ? handbook.policies[fact.policy] : undefined, standardsIn(handbook)]
  return template.facts.some((other) => {
    if (other.type !== 'yes-no' || !other.policy) return false
    const standard = STANDARDS.find(({ usual }) => usual === other.policy)?.name
    return other.policy === fact.policy || (there !== undefined && standard !== undefined && filled.get(standard)?.id === there.id)
  })
}

/**
 * What a group's own rules go by that a template, answered as its questions
 * are now, would not: each rule of theirs it would write over, with the
 * words for each fact it would leave out, one that another policy answers as
 * much as any; and what a statement of theirs says besides (see `unsaid`).
 * Shown before anyone answers, so that nothing of theirs is lost without
 * their knowing.
 */
export const leftOut = (handbook: Handbook, questions: readonly Question[], build: Build): LeftOut[] => {
  const statements = unsaid(handbook, questions, build)
  let written: Record<Id, Policy>
  try {
    written = writtenFor(build, questions, givenIn(questions))
  } catch {
    return statements
  }
  const theirs = theirsIn(handbook)
  const rules = Object.values(written).flatMap((template): LeftOut[] => {
    const rule = theirs(template)
    if (!rule || !decides(rule) || !decides(template)) return []
    const ours = new Set(template.facts.map(({ id }) => id))
    // What the group added is kept, where it can be: where it cannot, it is said to be left out as the rest is.
    const own = carriesOver(rule, template) ? addedFacts(rule) : new Set<Id>()
    const missing = rule.facts.filter((fact) => !own.has(fact.id) && !asksAsMuch(handbook, template, fact) && !ours.has(fact.id) && !ours.has(askedNow(fact.id)))
    return missing.length > 0 ? [{ policy: rule.id, title: rule.title, facts: missing.map(({ label }) => label) }] : []
  })
  return [...rules, ...statements]
}

/** What a group's own rules say of a template's questions: each answer read back, by its question. */
export interface ReadBack {
  numbers: Record<Id, number>
  units: Record<Id, string>
  choices: Record<Id, string>
  several: Record<Id, string[]>
}

/**
 * Each question's answer, as the group's own rules would have it, where they
 * say: the choices and the things ticked that write a rule reading what theirs
 * reads, and no more; then each number, and the unit it is in.
 */
export const readBack = (handbook: Handbook, questions: readonly Question[], build: Build): ReadBack => {
  const theirs = theirsIn(handbook)
  const factsOf = (policy: Policy | undefined): Set<Id> => new Set(policy && decides(policy) ? policy.facts.map(({ id }) => askedNow(id)) : [])
  /**
   * How near what it writes is to what the group has: what both read, less
   * what only the template's reads, and a half for each test the very same as
   * theirs. Where both read the same fact, whose it is can be in its words
   * alone, as who endorses an event: how alike those are is kept apart, and
   * only tells between answers that read the very same facts.
   */
  interface Near {
    score: number
    words: number
    facts: string
  }
  const nearness = (given: Readonly<Record<Id, unknown>>): Near | undefined => {
    let written: Record<Id, Policy>
    try {
      written = writtenFor(build, questions, given)
    } catch {
      return undefined
    }
    const near = { score: 0, words: 0, facts: [] as string[] }
    for (const template of Object.values(written)) {
      const rule = theirs(template)
      if (!rule) continue
      const [ours, group] = [factsOf(template), factsOf(rule)]
      for (const fact of ours) near.score += group.has(fact) ? 1 : -1
      near.facts.push(`${template.id}: ${[...ours].sort().join(' ')}`)
      if (decides(template) && decides(rule))
        for (const fact of template.facts) {
          const same = rule.facts.find(({ id }) => askedNow(id) === askedNow(fact.id))
          if (same) near.words += alike(fact.label, same.label)
        }
      const same = testsOf(rule)
      for (const test of testsOf(template)) if (same.has(test)) near.score += 0.5
    }
    return { ...near, facts: near.facts.sort().join('; ') }
  }
  /** Whether one is nearer than another: by what they read, and only between those that read the same facts, by their words. */
  const nearer = (one: Near | undefined, other: Near | undefined): boolean =>
    one !== undefined && (other === undefined || one.score > other.score || (one.score === other.score && one.facts === other.facts && one.words > other.words))
  const given: Record<Id, unknown> = {}
  const choices: Record<Id, string> = {}
  const several: Record<Id, string[]> = {}
  // Each choice, and each thing to tick, from where it stands: as usually answered, or as read already.
  const readChoices = (): void => {
    for (const question of questions) {
      if (question.kind === 'choice') {
        if (question.when && Object.hasOwn(choices, question.when.question) && choices[question.id] !== undefined) continue
        // Each option with the choices it brings up, tried every way, so that it is judged at its nearest.
        const scored = question.options.map(({ value }) => {
          const shown = questions.filter((other): other is Extract<Question, { kind: 'choice' }> => other.kind === 'choice' && other.when?.question === question.id && other.when.is.includes(value))
          let ways: Record<Id, string>[] = [{}]
          for (const other of shown) ways = ways.flatMap((way) => other.options.map((option) => ({ ...way, [other.id]: option.value }))).slice(0, 64)
          return ways.map((way) => ({ value, way, near: nearness({ ...given, ...way, [question.id]: value }) })).reduce((a, b) => (nearer(b.near, a.near) ? b : a))
        })
        const standing = choices[question.id] ?? question.value
        const now = scored.find(({ value }) => value === standing)?.near
        const best = scored.reduce((a, b) => (nearer(b.near, a.near) ? b : a))
        if (now !== undefined && best.value !== standing && nearer(best.near, now)) {
          Object.assign(given, best.way, { [question.id]: best.value })
          Object.assign(choices, best.way, { [question.id]: best.value })
          if (best.value === question.value) delete choices[question.id]
        }
      } else if (question.kind === 'several') {
        let picked = [...(several[question.id] ?? question.value)]
        let near = nearness({ ...given, [question.id]: picked })
        if (near === undefined) continue
        for (const { value } of question.options) {
          const other = picked.includes(value) ? picked.filter((each) => each !== value) : [...picked, value]
          const tried = nearness({ ...given, [question.id]: other })
          if (nearer(tried, near)) [picked, near] = [other, tried]
        }
        given[question.id] = picked
        if (picked.length !== question.value.length || picked.some((value) => !question.value.includes(value))) several[question.id] = picked
        else delete several[question.id]
      }
    }
  }
  readChoices()
  const numbers: Record<Id, number> = {}
  const units: Record<Id, string> = {}
  // Twice: a number can say which rule another's is, as a volunteer's shorter trial says which is everyone else's.
  for (let pass = 0; pass < 2; pass += 1) {
    for (const question of questions) {
      if (question.kind !== 'number' || Object.hasOwn(numbers, question.id)) continue
      // From the usual answer; or where that writes nothing, as 0 for no limit, from the least that writes something; or from the least, for a unit counted in fewer, as thirds.
      const starts = [...new Set([question.value, ...(question.value <= question.min && question.min + 1 <= question.max ? [question.min + 1] : []), question.min])]
      // In each unit it can be counted in, the usual first: the group's rule says which, by the fact it reads.
      const counted = question.units ? [question.units.value, ...question.units.options.map(({ value }) => value).filter((value) => value !== question.units!.value)] : [undefined]
      // Whether theirs reads nothing of it in a unit, by unit: where none reads it, and the least answer writes nothing of it either, the least is theirs.
      const off = new Map<string | undefined, boolean>()
      const read = (): { answer: number; unit: string | undefined } | undefined => {
        for (const at of starts) {
          const by = at + 1 <= question.max ? 1 : -1
          for (const unit of counted) {
            const as = { ...given, ...(unit === undefined ? {} : { [unitKey(question.id)]: unit }), [question.id]: String(at) }
            let base: Record<Id, Policy>
            let moved: Held[]
            let least: Record<Id, Policy>
            try {
              base = writtenFor(build, questions, as)
              moved = numbersIn(writtenFor(build, questions, { ...as, [question.id]: String(at + by) }))
              least = writtenFor(build, questions, { ...as, [question.id]: String(question.min) })
            } catch {
              continue
            }
            const answer = numbersIn(base).flatMap((held) => {
              // Only a number that moves with the answer, one for one, in the first rule it moves in.
              const after = moved.find((other) => other.policy === held.policy && other.rule === held.rule && other.fact === held.fact && other.compare === held.compare)
              if (after?.number !== held.number + by) return []
              const rule = theirs(base[held.policy])
              if (!rule) return []
              const fact = held.fact.split(' of ')[0]
              off.set(unit, (off.get(unit) ?? true) && decides(rule) && dropped(least[held.policy], held, fact) && lacks(rule, base[held.policy], held, fact))
              // Where the template's has several such numbers, only the one in a rule of the same name says which it is.
              const several = numbersIn({ [held.policy]: base[held.policy] }).filter((other) => other.fact === held.fact && lineOf(other.compare) === lineOf(held.compare)).length > 1
              const said = several ? numbersIn({ [rule.id]: rule }).find((other) => other.rule === held.rule && other.fact === held.fact && lineOf(other.compare) === lineOf(held.compare) && other.kinds === held.kinds)?.number : heldFor(rule, held)
              const read = said === undefined ? undefined : said - (held.number - at)
              // A part of one where the question takes whole ones would be refused: the group says it in its words, and the question starts where it would.
              return read !== undefined && read >= question.min && read <= question.max && (!wholeOnly(question) || Number.isInteger(read)) ? [read] : []
            })[0]
            if (answer !== undefined) return { answer, unit }
          }
        }
        return undefined
      }
      const found = read()
      if (found) {
        if (found.answer !== question.value) numbers[question.id] = found.answer
        if (found.unit !== undefined && found.unit !== question.units?.value) units[question.id] = found.unit
      } else if (pass === 1 && question.min !== question.value && off.size > 0 && [...off.values()].every(Boolean)) {
        numbers[question.id] = question.min
      } else continue
      given[question.id] = String(numbers[question.id] ?? question.value)
      if (Object.hasOwn(units, question.id)) given[unitKey(question.id)] = units[question.id]
    }
  }
  // And the choices again, now the numbers are known: a choice can matter only once one is, as the executive committee approving what nobody planned for, once nobody approves anything alone.
  if (Object.keys(numbers).length > 0) readChoices()
  return { numbers, units, choices, several }
}
