import { aboutOf, starterFits, starterIsFor } from './about.ts'
import { options } from './basics/write.ts'
import { hasBoard, boardName } from './bodies.ts'
import { OWN_PROGRAM, writeBlank } from './blanks.ts'
import type { Form } from './checklist.ts'
import { committeeNamed } from './committee-names.ts'
import { YOUR_PROGRAMS } from './limits.ts'
import { HOW_OFTEN } from './library/our-programs.ts'
import { titleKey, type Chapter, type Handbook, type Id, type Said } from './model.ts'
import { bodiesThere } from './library/the-year.ts'
import { readAnswers, usualAnswers, type Option, type Question } from './questions.ts'
import { buildStarter, STARTERS, writtenByStarter, type Starter } from './starters.ts'
import { whoThereIs } from './who.ts'

/**
 * Programs: what a group puts on for people, as live music, crafts, workdays
 * or a mentor for whoever is new. It is what people outside hear of most, and
 * more often than of the committee behind it.
 *
 * Each is a chapter of the policies and procedures, marked as a program: what
 * it is, the policies it goes by, and how one is held. So it is adopted,
 * checked and kept as the rest are, and shown in a list of its own besides,
 * where one can be read or printed alone.
 *
 * Whichever committee runs a program looks after its chapter: that committee
 * alone starts it, changes it and ends it, as an events committee does its
 * concerts. A group with enough people who like to plan can have a committee
 * for programs alone, which writes them for the others: see `referrals.ts`.
 */

/** Every program there is, in the order of the chapters. */
export const programsIn = ({ pnp }: Pick<Handbook, 'pnp'>): Chapter[] => pnp.chapters.filter(({ program }) => program)

/** The templates that write one. */
const PROGRAMS: readonly Starter[] = STARTERS.filter(({ program }) => program)

/** The template a program was written from, where it was from one: its questions are asked again to change it. */
export const templateOf = (handbook: Pick<Handbook, 'written'>, chapter: Pick<Chapter, 'policies'>): Starter | undefined =>
  PROGRAMS.find((starter) => writtenByStarter(handbook, starter).some((id) => chapter.policies.includes(id)))

/** Who looks after one, by name: its committee, or whoever does what no committee does. */
export const keeperOf = ({ organization, committees }: Pick<Handbook, 'organization' | 'committees'>, { owner }: Pick<Chapter, 'owner'>): string | undefined =>
  (owner && Object.hasOwn(committees, owner) ? committees[owner].name : undefined) ?? (hasBoard(organization) ? boardName(organization) : organization.executive)

/** A body that something was for while there was one. Not as "the" one that it was: whoever took its place would be called that. */
const GONE: Readonly<Record<string, string>> = { board: 'A board’s: none any more', executive: 'An executive committee’s: none any more' }

/** A template's questions, with the committee whose work it most often is, of those the group has, as who runs it; and the position that most often does it, of those it has, or else an officer. As `said`, whatever was for a body that is gone is still for that, until somebody says whose it is. */
export const suiting = (handbook: Pick<Handbook, 'organization' | 'committees' | 'positions'>, questions: readonly Question[], said?: Said): Question[] =>
  questions.map((question): Question => {
    if (question.kind === 'text' && question.held) {
      const { positions } = whoThereIs(handbook)
      if (positions.length === 0) return question
      const called = question.held.map((title) => titleKey(`the ${title}`)).map((title) => positions.find((position) => titleKey(position) === title))
      return { ...question, value: called.find((position) => position !== undefined) ?? 'an officer' }
    }
    // Whose meeting something comes before: no board's, where there is none.
    if (question.kind === 'rows' && question.columns.some(({ bodies }) => bodies)) {
      const rows = said?.[question.id]
      const isFor = (column: Id, body: string) => Array.isArray(rows) && rows.some((row) => typeof row === 'object' && row[column] === body)
      const offered = (column: Id, options: readonly Option[] = []) => options.flatMap((option) => (bodiesThere(handbook, option.value) ? [option] : isFor(column, option.value) ? [{ ...option, label: GONE[option.value], gone: true as const }] : []))
      return { ...question, columns: question.columns.map((column) => (column.bodies ? { ...column, options: offered(column.id, column.options) } : column)) }
    }
    if (question.kind !== 'text' || !question.suits) return question
    const id = question.suits.map((name) => committeeNamed(handbook, name)).find((found) => found !== undefined)
    return id === undefined ? question : { ...question, value: `the ${handbook.committees[id].name.replace(/^the\s+/i, '')}` }
  })

const hasOne = (handbook: Handbook, { id, program }: Starter): boolean =>
  writtenByStarter(handbook, { id }).some((policy) => Object.hasOwn(handbook.policies, policy)) || programsIn(handbook).some(({ title }) => title === program?.title)

/** The questions that start some. They add to the programs there are, so what was picked the last time is not kept. */
export const programsForm = (handbook: Handbook): Form => {
  // Those for a group like it first: one that starts a program may be doing something it never did before.
  const others = PROGRAMS.filter((starter) => starterFits(handbook, starter.id) && !hasOne(handbook, starter))
  const [likely, rest] = [true, false].map((like) => others.filter(({ id }) => starterIsFor(handbook, id) === like))
  const offered = [...likely, ...rest]
  const about = aboutOf(handbook)
  return {
    saidAs: YOUR_PROGRAMS,
    questions: [
      ...(offered.length > 0
        ? [
            {
              id: 'which',
              kind: 'several' as const,
              label: 'Which of these do you have, or want to start?',
              note: 'Each is written the way most groups do it. You can change how often it is, who it is for and who runs it afterwards.',
              options: offered.map(({ id, program }) => ({ value: id, label: program!.title, note: program!.about })),
              // Whoever grows things together has workdays; nothing else is anybody's to assume.
              value: about?.includes('grows') && offered.some(({ id }) => id === 'community-gardening-program') ? ['community-gardening-program'] : [],
            },
          ]
        : []),
      {
        id: 'others',
        kind: 'rows',
        label: offered.length > 0 ? 'Any others?' : 'What is it?',
        note: 'One on each line. Leave it empty if there are none.',
        columns: [
          { id: 'name', label: 'Program' },
          { id: 'about', label: 'What it is' },
          { id: 'often', label: 'How often', options: options(HOW_OFTEN) },
          { id: 'keeper', label: 'Who runs it', who: true },
        ],
        value: [],
        most: 12,
      },
    ],
    build(draft, answers) {
      const picked = offered.length > 0 ? answers.several('which') : []
      for (const starter of offered.filter(({ id }) => picked.includes(id))) buildStarter(draft, starter, usualAnswers(suiting(draft, starter.questions!)))
      for (const { name = '', about: what, often, keeper } of answers.rows('others')) {
        if (!name.trim() || programsIn(draft).some(({ title }) => title.toLowerCase() === name.trim().toLowerCase())) continue
        const given: Record<Id, unknown> = { name, about: what || name, often, ...(keeper ? { keeper } : {}) }
        writeBlank(draft, OWN_PROGRAM, readAnswers(OWN_PROGRAM.questions, (id) => given[id] ?? usualOf(OWN_PROGRAM.questions, id)))
      }
    },
  }
}

const usualOf = (questions: readonly Question[], id: Id): unknown => {
  const question = questions.find((candidate) => candidate.id === id)
  return question?.kind === 'number' ? String(question.value) : question?.value
}
