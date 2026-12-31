import { Locale } from '@fairgarden/procedure/app/_locales'
import { findDraft, progressOf } from './drafts.ts'
import { countsFromTelling } from './handbook/approval.ts'
import { heldToByBylaws, noticeAsked } from './handbook/by-the-numbers.ts'
import { changesBetween } from './handbook/changes.ts'
import { canonical } from './handbook/files.ts'
import type { Handbook, Organization } from './handbook/model.ts'
import { nameOfFile } from './handbook/text.ts'
import { LANGUAGE_TAGS, type LanguageTag } from './languages.ts'
import { inLine, letterFor, nameIn, type Written } from './letters.tsx'
import type { NoticeRow } from './notices.ts'
import { hasMeetings } from './services.ts'
import type { Site } from './site.ts'

/**
 * What every member is told of a draft that they vote on: what it is called
 * and why it was written, the names of what it changes, how long they have to
 * read it, and where. In every language that the pages are in, as nobody here
 * knows which of them reads what.
 */

/** As many as anybody reads through. The page has them all. */
const MOST_NAMED = 12

/** As a name that things are together by: see the delivery service's `campaign`. */
const asCampaign = (title: string): string | undefined => {
  const name = title.replace(/[/\\?#%]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 100).trim()
  return /[\p{L}\p{N}]/u.test(name) ? name : undefined
}

/** The articles, or the chapters, that say something else than they did, are new or are gone. One that only has another procedure or rule in it is not: that is named by itself. */
const partsOtherThan = <T extends { id: string; title: string }>(before: readonly T[], after: readonly T[]): string[] => {
  const says = (part: T | undefined) => part && canonical({ ...part, procedures: undefined, policies: undefined })
  const at = (parts: readonly T[], id: string) => parts.find((part) => part.id === id)
  return [...after, ...before.filter(({ id }) => !at(after, id))].filter(({ id }) => says(at(before, id)) !== says(at(after, id))).map(({ title }) => title)
}

/** The name of everything that a draft changes, in the order it is read. */
export const namesOfChanged = (before: Handbook, after: Handbook): string[] => {
  const names = changesBetween(before, after).flatMap(({ path }) => {
    if (path === 'bylaws/articles.json') return partsOtherThan(before.bylaws.articles, after.bylaws.articles)
    if (path === 'pnp/chapters.json') return partsOtherThan(before.pnp.chapters, after.pnp.chapters)
    return nameOfFile(path, [after, before]) ?? []
  })
  return [...new Set(names.map(inLine).filter(Boolean))]
}

/**
 * What to send, or undefined where nobody is to vote on that version any more,
 * as where a meeting has decided it already. `later`, where it isn't in front
 * of anybody just now, and can be again. So it is with one whose vote counts
 * from when they were told, and had enough for it to do without: that vote can
 * be put right, or taken back, and then they have to be told after all.
 *
 * Where the organization's meetings are kept beside this, the notice of the
 * one that votes on it has all of its words. So then this is sent only where
 * the vote has to wait for it.
 *
 * The members service knows it by which version of which draft it is, and the day
 * that takes effect: taken back and put in review again as it was, it is the one
 * that they were told of. And which draft it is `about`, so that what has not
 * gone of an earlier version, as a letter that nobody has mailed, does not.
 */
export const noticeFor = async (site: Site, { draft: id, commit, again }: Pick<NoticeRow, 'draft' | 'commit' | 'again'>): Promise<{ spec: Record<string, unknown>; /** Whether what the vote takes counts from when it was sent. */ counts: boolean; /** Whose calendar that is by. */ organization: Organization } | 'later' | undefined> => {
  const draft = await findDraft(site.tenant, id)
  if (draft?.state === 'approved' || (draft?.state === 'review' && draft.head !== commit)) return 'later'
  if (draft?.state !== 'review') return undefined
  const { touched, current, merged, needs } = await progressOf(draft)
  const counts = countsFromTelling(current, touched)
  if (!needs.some(({ kind, met }) => (kind === 'vote' || kind === 'members') && !met)) return counts ? 'later' : undefined
  if (!counts && (await hasMeetings(site))) return undefined
  const [title, organization] = [inLine(draft.title), current.organization.name]
  const { withoutNotice } = heldToByBylaws(current)
  const days = touched.bylaws ? noticeAsked(current) : 0
  const named = namesOfChanged(current, merged)

  const says = async (locale: LanguageTag) => {
    const [words, name] = [{ locale }, await nameIn(site, locale)]
    const more = named.length - MOST_NAMED
    const [subject, intro, before, when, changes, others, label] = await Promise.all([
      Locale.NoticeSubject.text({ title }, words),
      touched.bylaws ? Locale.NoticeBylaws.text({ name: organization || name, title }, words) : Locale.NoticeMembers.text({ name: organization || name, title }, words),
      draft.priorAt || again ? Locale.NoticeAgain.text(undefined, words) : undefined,
      days > 0 ? (withoutNotice ? Locale.NoticeDaysOrEnough : Locale.NoticeDays).text({ days }, words) : Locale.NoticeMeeting.text(undefined, words),
      Locale.NoticeChanges.text(undefined, words),
      more > 0 ? Locale.NoticeMore.text({ count: more }, words) : undefined,
      Locale.NoticeSee.text(undefined, words),
    ])
    const written: Written = {
      subject,
      paragraphs: [intro, ...(before ? [before] : []), when],
      quote: draft.summary,
      names: { title: changes, all: named.slice(0, MOST_NAMED), more: others },
      leads: { to: `/drafts/${id}`, label },
    }
    return [locale, await letterFor(site, name, locale, written)] as const
  }
  const campaign = asCampaign(title)
  const versions = Object.fromEntries(await Promise.all(LANGUAGE_TAGS.map(says)))
  const idempotencyKey = [id, commit, draft.effectiveOn].filter(Boolean).join('-')
  return { spec: { idempotencyKey, about: id, mailbox: 'documents', ...(campaign ? { campaign } : {}), tags: ['Notice'], versions }, counts, organization: current.organization }
}
