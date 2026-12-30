import { calledIn } from './between-meetings.ts'
import type { Matter, Uncompared } from './consistent.ts'
import { capitalize, listInEnglish, lowerFirst, monthName } from './english.ts'
import type { Handbook, Id } from './model.ts'
import { standardFor } from './subjects.ts'

/**
 * What the policies were held against one another for, and what could not be,
 * in words. Nobody is to read that nothing was found where nobody could look:
 * a policy that says its month only in its own words, or a line of the year
 * that doesn't say what it is about, is compared with nothing, and is told
 * here. See `consistent.ts`.
 *
 * Loaded natively by the CLI as well, so it keeps to syntax Node can strip.
 */

/** Each, as what was looked at is told. */
const LOOKED_AT: Readonly<Record<Exclude<Matter, 'year'>, string>> = {
  election: 'the month of the election',
  nominations: 'the month of the nominations',
  term: 'the length of an officer’s term',
  budget: 'the month of the vote on the budget',
  dues: 'the month in which the dues are renewed',
  reports: 'the months of the reports on the money',
  meetings: 'the months in which something comes before a meeting with those in which there is one',
  bylaws: 'the numbers for changing the bylaws with what a policy says of that',
}

/** What was held against something: "The checks compared the month of the election and the month of the vote on the budget." Nothing, where nothing was. */
export const comparedInEnglish = (compared: readonly Matter[]): string | undefined => {
  const looked = compared.flatMap((matter) => (matter === 'year' ? [] : [LOOKED_AT[matter]]))
  return looked.length > 0 ? `The checks compared ${listInEnglish(looked, 'and')}.` : undefined
}

/** What a group has noted was found as well: how many, after what is said of the rest. Nothing, where it has noted none. */
export const besideNoted = (noted: number): string => (noted === 0 ? '' : `, beside the ${noted === 1 ? 'one' : noted} that you have noted`)

/** That nothing was found in what was compared, but for what is noted. */
export const nothingInEnglish = (noted: number): string => `They found nothing in that which doesn’t go together${besideNoted(noted)}.`

/** Whether it is the officers' election that a line or a policy is about, or one that can be of anybody. */
const isTheirs = (standard: string | undefined): boolean => standard === standardFor('election')

/** What a line of the year is, of those that say what they are about. */
const inTheYear = (about: Compared, standard: string | undefined): string =>
  ({
    election: isTheirs(standard) ? 'the officers’ election' : 'that election',
    term: 'the officers’ election',
    nominations: 'the nominations for the officers',
    budget: 'the vote on the budget',
    dues: 'the renewal of the dues',
  })[about]

/** What no policy says, of a line that is there. */
const noRule = (about: Compared, standard: string | undefined): string =>
  ({
    election: isTheirs(standard) ? 'no policy says when the officers are elected' : 'no policy says when the election is',
    nominations: 'no policy says when people are nominated',
    term: 'no policy says how long an officer serves',
    budget: 'nothing says when your fiscal year begins',
    dues: 'no policy says by when the dues are paid',
  })[about]

type Compared = Exclude<Matter, 'year' | 'meetings' | 'reports' | 'bylaws'>

/** One of them, as somebody reads it: why it was not compared, in a sentence. */
export const uncomparedInEnglish = (handbook: Handbook, { about, standard, why, policies, of, says = [], body = 'membership' }: Uncompared): string => {
  const titles = (ids: readonly Id[]) => listInEnglish(ids.map((id) => `“${handbook.policies[id]?.title || id}”`), 'and')
  const { who, many } = calledIn(handbook, body)
  if (about === 'year') return 'Nothing comes before a meeting by itself every year, so there was no year to compare your policies with.'
  if (about === 'meetings') return `No policy says in which months ${lowerFirst(who)} ${many ? 'meet' : 'meets'}, so nobody could tell whether there is a meeting for what comes before ${many ? 'them' : 'it'}.`
  if (about === 'reports') {
    if (why.includes('not-here')) return `The documents of ${of!.name} are not here, so nobody could tell whether it wants a report on the money in some months, or sets your fiscal year.`
    if (why.includes('no-rule')) return `The documents of ${of!.name} name no month that a program can read in which it wants a report on the money, so the months of yours could not be compared.`
    return `${of!.name} wants a report on the money in ${listInEnglish(says.map(monthName), 'and')}, and nothing in the year says that it is one, so the two could not be compared.`
  }
  const unread = about === 'term' ? `${titles(policies)} doesn’t say how long a term is as a number of years that a program can read` : `${titles(policies)} ${policies.length > 1 ? 'name' : 'names'} no month that a program can read`
  // The year can be held against itself all the same, as nominations are against the election in it.
  if (why.length === 1 && why.includes('unread')) return `${unread}, so the year could not be held against it.`
  const because = [
    why.includes('unread') ? unread : '',
    why.includes('no-line') ? `nothing in the year says that it is ${inTheYear(about, standard)}` : '',
    why.includes('others') ? 'the election in the year can be of others than the officers' : '',
    why.includes('no-rule') ? noRule(about, standard) : '',
    why.includes('no-months') ? `no policy says in which months ${lowerFirst(who)} ${many ? 'meet' : 'meets'}` : '',
  ].filter(Boolean)
  return `${capitalize([...because.slice(0, -2), because.slice(-2).join(', and ')].join(', '))}, so ${LOOKED_AT[about]} could not be compared.`
}

/** Those whose month a policy says. */
const BY_THE_MONTH: readonly Matter[] = ['election', 'nominations', 'dues']

/**
 * What one of them would take in a policy's Rego, for whoever writes that: the
 * term, what a line of an agenda says, or a policy that fills what the line is
 * about. Nothing, where the election is of others: it is right as it is.
 */
export const toCompare = ({ about, standard, why }: Uncompared): string | undefined => {
  if (!standard || why.includes('not-here') || why.includes('others')) return undefined
  const takes = [
    why.includes('unread') ? `a term "${about === 'term' ? 'term" that is a number of years' : 'month"'} in the policy` : '',
    why.includes('no-line') ? `"about": "${standard}" on the line of an agenda` : '',
    why.includes('no-rule') && BY_THE_MONTH.includes(about) ? `a policy that fills "${standard}"` : '',
  ].filter(Boolean)
  return takes.length > 0 ? `It takes ${listInEnglish(takes, 'and')}.` : undefined
}
