import { bodyExists, decidingName, hasBoard, hasExecutive, inTheirWords } from './bodies.ts'
import { budgetsOf } from './budget.ts'
import { asSubject, byName, type Acting, type Away, type Meets, type MeetsBy } from './coming-up.ts'
import { monthsMetBy, type Bodies } from './meeting-days.ts'
import { MONTHS, policiesIn, type Handbook, type Id, type MeetingBody, type Month } from './model.ts'
import { monthsDue } from './routines.ts'
import { standardsIn } from './standards.ts'

/**
 * Who has no meeting in some months, and who acts for the members in those:
 * what `coming-up.ts` goes by, as an organization's own documents have it.
 *
 * Loaded natively by the CLI as well, so it keeps to syntax Node can strip.
 */

/** Whether a body the documents have is meant: a line about one that is gone comes before nobody. */
export const meetingBodyExists = (handbook: Pick<Handbook, 'organization' | 'committees'>, body: MeetingBody): boolean => body === 'membership' || bodyExists(handbook, body)

/** Whoever looks after what is no meeting's of the members, as the insurance is: all who vote, where that is a board. */
export const lookingAfter = ({ organization }: Partial<Pick<Handbook, 'organization'>>): MeetingBody => (organization?.boardRun ? 'membership' : organization && hasBoard(organization) ? 'board' : 'executive')

/** A body as a sentence about its meetings begins. */
export const calledIn = (handbook: Bodies, body: MeetingBody): Pick<Meets, 'who' | 'many'> => asSubject(decidingName(handbook, body), body)

/**
 * Whoever takes something in a month in which the members don't meet, the
 * first of them who meets then: the board, which looks after things between
 * their meetings, and the executive committee, which acts between the board's.
 * A group with one of the two has that one. Nobody, where a board is all there
 * is, and votes itself.
 */
export const actingFor = (handbook: Bodies): Acting[] => {
  const { organization } = handbook
  const bodies = [...(hasBoard(organization) && !organization.boardRun ? (['board'] as const) : []), ...(hasExecutive(organization) ? (['executive'] as const) : [])]
  return bodies.map((body): Acting => {
    const months = monthsMetBy(handbook, body)
    return { body, ...calledIn(handbook, body), ...(months ? { months } : {}) }
  })
}

/** When a body meets, where the documents say, and that is not in every month: or, `always`, where it is as well. */
export const meetsOf = (handbook: Bodies, body: MeetingBody, always = false): Meets | undefined => {
  const months = meetingBodyExists(handbook, body) ? monthsMetBy(handbook, body) : undefined
  if (!months || months.length === 0 || (months.length === MONTHS.length && !always)) return undefined
  const acting = body === 'membership' ? actingFor(handbook) : []
  return { ...calledIn(handbook, body), months, ...(acting.length > 0 ? { acting } : {}) }
}

/**
 * What other bodies have in place of the members of something that comes
 * round, by what it is called: because the members don't meet then, or, where
 * it was `kept` with them, whether they do or not.
 */
export const awayIn = (handbook: Bodies, title: string, kept = false): Away[] => {
  // As the documents have it, with whoever acts, and whoever votes, called what they are there.
  const theirs = inTheirWords(handbook, title)
  return Object.values(handbook.policies)
    .flatMap(({ terms = [] }) => terms)
    .flatMap((term) => {
      if (term.type !== 'schedule' || (term.label !== title && term.label !== theirs)) return []
      return (term.agenda ?? []).flatMap(({ body, months, for: whose }): Away[] => {
        if ((body !== 'board' && body !== 'executive') || !bodyExists(handbook, body) || !(whose === 'membership' || (kept && whose === undefined))) return []
        return [{ body, who: decidingName(handbook, body), months: months ?? monthsDue(term.value) ?? [], ...(whose ? { because: true } : {}) }]
      })
    })
}

/** Every body that has no meeting in some months, for a list of what comes before one: see `Question`. */
export const meetsIn = (handbook: Bodies): MeetsBy =>
  Object.fromEntries(
    (['membership', 'board', 'executive', ...Object.keys(handbook.committees).map((id): MeetingBody => `committee:${id}`)] as MeetingBody[]).flatMap((body): [string, Meets][] => {
      const meets = meetsOf(handbook, body)
      return meets ? [[body.startsWith('committee:') ? byName(handbook.committees[body.slice('committee:'.length)].name) : body, meets]] : []
    })
  )

const ELECTIONS = 'meetings.fairgarden.org/policies/officer-elections'

/** The month the officers are elected in, where the documents set it. */
export const electionMonth = (handbook: Pick<Handbook, 'policies'>): Month | undefined => {
  const term = standardsIn(handbook).get(ELECTIONS)?.terms?.find(({ id }) => id === 'month')
  return term?.type === 'choice' && MONTHS.includes(term.value as Month) ? (term.value as Month) : undefined
}

/** The same, where it is the bylaws that do. */
export const electionInBylaws = (handbook: Pick<Handbook, 'policies' | 'bylaws'>): Month | undefined => {
  const policy = standardsIn(handbook).get(ELECTIONS)?.id
  return policy !== undefined && handbook.bylaws.articles.some(({ sections }) => sections.some((section) => policiesIn(section).includes(policy))) ? electionMonth(handbook) : undefined
}

/** Whether the documents keep the budget for the members to adopt: there is one, in the bylaws or in a chapter that is theirs to adopt. */
export const budgetIsTheMembers = (handbook: Pick<Handbook, 'policies' | 'bylaws' | 'pnp'>): boolean => {
  const { bylaws, pnp } = handbook
  const isTheirs = (policy: Id) =>
    pnp.chapters.some(({ adoptedBy, policies }) => adoptedBy === 'membership' && policies.includes(policy)) || bylaws.articles.some(({ sections }) => sections.some((section) => policiesIn(section).includes(policy)))
  return budgetsOf(handbook).some(({ policy }) => isTheirs(policy))
}
