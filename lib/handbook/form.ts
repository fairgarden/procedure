import type { FormPart as GivenPart } from '@fairgarden/policy/drafting'
import { fillIn, type EnglishOptions } from './english.ts'
import { ANSWERS, idFrom, type Id, type Policy, type StatementPolicy, type Term } from './model.ts'

/**
 * A form: what somebody fills in, as an application to join, as a policy the
 * members adopt. Each question is a term of it (see `Term`), and its words are
 * the form from top to bottom, with a question wherever its name is. So what
 * is printed, what somebody fills in on a site and what was adopted are one
 * thing.
 *
 *     Placing you
 *
 *     It is alright to say no to any of these.
 *     - {gardened-before}
 *     - {what-community-means}
 *
 * A paragraph of one line, with nothing at its end, is the heading of what
 * comes after it. The service that shows a form is told it in parts, by the
 * policy as it is compiled: `form`, in order, and `unanswered`, the questions
 * that still need an answer, given the ones it has.
 *
 * Loaded natively by the CLI as well, so it keeps to syntax Node can strip.
 */

export type QuestionTerm = Extract<Term, { type: 'question' }>
export type FormPolicy = StatementPolicy & { terms: Term[] }

export const isQuestion = (term: Term): term is QuestionTerm => term.type === 'question'
/** Whether a policy is a form: it asks something. */
export const isForm = (policy: Policy | undefined): policy is FormPolicy => policy?.kind === 'statement' && Boolean(policy.terms?.some(isQuestion))

/** A part of a form, as it goes down the page. */
export type FormPart = { heading: string } | { words: string } | { question: Id }

const ALONE = /^\s*(?:[-*•]\s+)?\{([a-z][a-z0-9-]*)\}\s*$/
/** Whether words are a heading: one line, that ends as no sentence does. */
export const isHeading = (paragraph: string): boolean => paragraph.length <= 120 && !paragraph.includes('\n') && !/[.!?:;,…)"”]$/.test(paragraph) && !/^\s*[-*•] /.test(paragraph)

/** A form's parts, in the order they are in. */
export const partsOfForm = (policy: Pick<StatementPolicy, 'text' | 'terms'>, options: EnglishOptions): FormPart[] => {
  const questions = new Set((policy.terms ?? []).filter(isQuestion).map(({ id }) => id))
  return policy.text.split(/\n\s*\n/).flatMap((paragraph): FormPart[] => {
    const parts: FormPart[] = []
    let words: string[] = []
    const say = () => {
      const said = fillIn(words.join('\n'), policy.terms, options).trim()
      if (said) parts.push(isHeading(said) ? { heading: said } : { words: said })
      words = []
    }
    for (const line of paragraph.split('\n')) {
      const id = ALONE.exec(line)?.[1]
      if (id === undefined || !questions.has(id)) words.push(line)
      else {
        say()
        parts.push({ question: id })
      }
    }
    say()
    return parts
  })
}

/** Questions its words have no place for: nobody would be asked them. */
export const unplacedIn = (policy: FormPolicy): QuestionTerm[] => {
  const placed = new Set(partsOfForm(policy, { currency: 'USD' }).flatMap((part) => ('question' in part ? [part.question] : [])))
  return policy.terms.filter((term): term is QuestionTerm => isQuestion(term) && !placed.has(term.id))
}

/*
 * Writing one: from what somebody put together, on the service that shows it.
 */

/** A question as somebody puts it, before it has a name; and each part, as the service that shows the form sends it. */
export type { FormQuestion as GivenQuestion, FormPart as GivenPart } from '@fairgarden/policy/drafting'

/** Words that would be taken for a heading have the full stop they were typed without; and the other way round. */
const asWords = (text: string) => {
  // Braces are where a term goes: nobody types one by hand here.
  // A list is written right under the words that lead to it.
  const said = text.replace(/[{}]/g, '').replace(/\n\s*\n(?=\s*[-*•] )/g, '\n').split(/\n\s*\n/).map((paragraph) => paragraph.trim()).filter(Boolean)
  return said.map((paragraph) => (isHeading(paragraph) ? `${paragraph}.` : paragraph)).join('\n\n')
}
const asHeading = (text: string) => text.replace(/[{}]/g, '').replace(/\s+/g, ' ').trim().replace(/[.!?:;,…]+$/, '').slice(0, 120)

/** A form's words and its questions, from its parts. A question keeps the name it had, so what was answered to it before is still told apart. */
export const formFrom = (parts: readonly GivenPart[]): Pick<FormPolicy, 'text' | 'terms'> => {
  const terms: QuestionTerm[] = []
  const paragraphs: string[] = []
  const taken = new Set(parts.flatMap((part) => ('question' in part && part.question.id ? [part.question.id] : [])))
  for (const part of parts) {
    if ('question' in part) {
      const { id: known, asks, answer, required, help, options, when } = part.question
      const label = asks.replace(/\s+/g, ' ').trim()
      if (!label) continue
      const id = known && !terms.some((term) => term.id === known) ? known : idFrom(label.split(' ').slice(0, 8).join(' '), [...taken, ...terms.map((term) => term.id)])
      const picks = answer === 'one' || answer === 'several'
      const listed: { id: Id; label: string }[] = []
      for (const option of (picks && options) || []) {
        const said = option.label.replace(/\s+/g, ' ').trim()
        if (said) listed.push({ id: option.id && !listed.some((other) => other.id === option.id) ? option.id : idFrom(said, listed.map((other) => other.id)), label: said })
      }
      // Only after one before it, which is the only thing somebody can have answered by then.
      const before = when && terms.find((term) => term.id === when.question && (term.value === 'yes-no' || term.value === 'one'))
      const is = before ? when.is.filter((value) => (before.value === 'yes-no' ? value === 'yes' || value === 'no' : before.options?.some((option) => option.id === value))) : []
      terms.push({
        id,
        label,
        type: 'question',
        value: ANSWERS.includes(answer) ? answer : 'line',
        ...(required ? {} : { optional: true as const }),
        ...(help?.trim() ? { help: help.trim() } : {}),
        ...(listed.length > 0 ? { options: listed } : {}),
        ...(before && is.length > 0 ? { when: { question: before.id, is } } : {}),
      })
      // Under what comes before it, as a list is under the words that lead to it.
      if (paragraphs.length > 0) paragraphs[paragraphs.length - 1] += `\n- {${id}}`
      else paragraphs.push(`- {${id}}`)
    } else {
      const said = 'heading' in part ? asHeading(part.heading) : asWords(part.words)
      if (!said) continue
      paragraphs.push(said)
    }
  }
  return { text: paragraphs.join('\n\n'), terms }
}

/** A form as somebody would put it together: what `formFrom` makes the same form of. */
export const givenFrom = (policy: FormPolicy, options: EnglishOptions): GivenPart[] => {
  const questions = new Map(policy.terms.filter(isQuestion).map((term) => [term.id, term]))
  return partsOfForm(policy, options).map((part): GivenPart => {
    if (!('question' in part)) return part
    const { id, label, value, optional, help, options: picks, when } = questions.get(part.question)!
    return { question: { id, asks: label, answer: value, required: !optional, ...(help ? { help } : {}), ...(picks ? { options: picks } : {}), ...(when ? { when } : {}) } }
  })
}

/**
 * The same policy with another form. Words that were not changed are kept as
 * they were written, with whatever they say of a term of it, as a fee; and so
 * is each term they, or a question's, still have a place for.
 */
export const withForm = (policy: StatementPolicy, parts: readonly GivenPart[], options: EnglishOptions): StatementPolicy => {
  const { text, terms } = formFrom(parts)
  const others = (policy.terms ?? []).filter((term) => !isQuestion(term) && !terms.some(({ id }) => id === term.id))
  /** A paragraph's words, and the questions under them. */
  const apart = (paragraph: string): [string, string] => {
    const lines = paragraph.split('\n')
    const first = lines.findIndex((line) => ALONE.test(line))
    return first < 0 ? [paragraph.trim(), ''] : [lines.slice(0, first).join('\n').trim(), lines.slice(first).join('\n')]
  }
  const written = new Map(
    policy.text
      .split(/\n\s*\n/)
      .map((paragraph) => apart(paragraph)[0])
      .filter((said) => others.some(({ id }) => said.includes(`{${id}}`)))
      .map((said) => [fillIn(said, policy.terms, options).trim(), said])
  )
  const said = text
    .split('\n\n')
    .map((paragraph) => {
      const [first, asked] = apart(paragraph)
      return [written.get(first) ?? first, asked].filter(Boolean).join('\n')
    })
    .join('\n\n')
  const kept = others.filter(({ id }) => said.includes(`{${id}}`))
  return { ...policy, text: said, terms: [...kept, ...terms] }
}
