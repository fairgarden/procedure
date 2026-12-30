import { Locale } from '@fairgarden/procedure/app/_locales'
import type { Email } from './delivering.ts'
import { inForce } from './documents.ts'
import { findDraft, progressOf } from './drafts.ts'
import type { About, Row } from './emails.ts'
import { toSign, waitsFor } from './handbook/agreed.ts'
import { agreementTo, bindingsIn, bindingsOnUs, isAgreeing, type BindingPolicy } from './handbook/bindings.ts'
import { namespaceOf } from './handbook/model.ts'
import { DEFAULT_LANGUAGE, type LanguageTag } from './languages.ts'
import { inLine, letterFor, nameIn, type Written } from './letters.tsx'
import { followedBy, newestOf, type FollowedOrganization } from './parents.ts'
import { isReader, namesOf } from './people.ts'
import type { Site } from './site.ts'

/**
 * What each email to one person says, in the language that the pages it leads
 * to are in. What it is about is looked up again as it goes: nobody is sent an
 * email about what is settled by then.
 *
 * Whoever looks after deliveries can read every one of them, and is a member:
 * so it has nothing in it but what every member may read here.
 */

type Words = { locale: LanguageTag }
type On<What extends About['what']> = Extract<About, { what: What }>

/** Who else the email is for, and what the site is called. */
interface To {
  site: Site
  sub: string
  name: string
  words: Words
}

const approval = async ({ site, sub, words }: To, { draft: id, again }: On<'approval'>): Promise<Written | undefined> => {
  const draft = await findDraft(site.tenant, id)
  if (draft?.state !== 'review') return undefined
  const { needs, reviews } = await progressOf(draft)
  // It has enough by now, or their word already: either way there is nothing it needs of them.
  if (!needs.some((need) => need.kind === 'approvals' && !need.met && need.by.includes(sub))) return undefined
  if (reviews.some(({ person, commit, verdict }) => person === sub && commit === draft.head && verdict !== 'comment')) return undefined
  const title = inLine(draft.title)
  const [subject, intro, how, label] = await Promise.all([
    Locale.ApprovalSubject.text({ title }, words),
    again ? Locale.ApprovalAgain.text({ title }, words) : Locale.ApprovalIntro.text({ title }, words),
    Locale.ApprovalHow.text(undefined, words),
    Locale.ApprovalSee.text(undefined, words),
  ])
  return { subject, paragraphs: [intro, how], quote: draft.summary, leads: { to: `/drafts/${id}`, label } }
}

const changes = async ({ site, words }: To, { draft: id, commit, by }: On<'changes'>): Promise<Written | undefined> => {
  const draft = await findDraft(site.tenant, id)
  // There is another version already, or it is over.
  if (!draft || draft.head !== commit || !(draft.state === 'review' || draft.state === 'open')) return undefined
  const said = (await progressOf(draft)).reviews.filter((review) => review.person === by && review.commit === commit && review.verdict !== 'comment').at(-1)
  if (said?.verdict !== 'changes') return undefined
  const [title, unnamed] = [inLine(draft.title), await Locale.AMember.text(undefined, words)]
  const person = (await namesOf(site.tenant, [by], unnamed)).get(by) ?? unnamed
  const [subject, intro, how, label] = await Promise.all([Locale.ChangesSubject.text({ title }, words), Locale.ChangesIntro.text({ person, title }, words), Locale.ChangesHow.text(undefined, words), Locale.OpenDraft.text(undefined, words)])
  return { subject, paragraphs: [intro, how], quote: said.body, leads: { to: `/drafts/${id}`, label } }
}

const ready = async ({ site, words }: To, { draft: id, commit }: On<'ready'>): Promise<Written | undefined> => {
  const draft = await findDraft(site.tenant, id)
  if (!draft || draft.head !== commit || !(await progressOf(draft)).ready) return undefined
  const title = inLine(draft.title)
  const [subject, intro, how, label] = await Promise.all([Locale.ReadySubject.text({ title }, words), Locale.ReadyIntro.text({ title }, words), Locale.ReadyHow.text(undefined, words), Locale.OpenDraft.text(undefined, words)])
  return { subject, paragraphs: [intro, how], leads: { to: `/drafts/${id}`, label } }
}

/** Where the policies of another organization's that bind this one are read, and signed. */
const pageOf = ({ id }: Pick<FollowedOrganization, 'id'>, binding: BindingPolicy) => `/parents/${id}/policies/${binding.id}`

const sign = async ({ site, name, words }: To, { ours, agreed }: On<'sign'>): Promise<Written | undefined> => {
  const [{ handbook }, { organizations }] = await Promise.all([inForce(site.tenant), followedBy(site)])
  const own = bindingsIn(handbook).filter((binding) => ours.includes(binding.id) && waitsFor(handbook, binding, 'us'))
  const theirs = organizations.flatMap((organization) => {
    if (!organization.parent) return []
    const documents = newestOf(organization)
    return bindingsOnUs(documents).filter((binding) => {
      const agreement = agreementTo(handbook, documents, binding.id)
      // What was agreed to, and nothing that it has been changed to since.
      return agreement && agreed.includes(agreement.id) && waitsFor(documents, binding, 'them') && toSign(documents, binding)?.digest === agreement.agrees.digest
    }).map((binding) => ({ binding, to: pageOf(organization, binding) }))
  })
  const waiting = [...own.map((binding) => ({ binding, to: `/policies/${binding.id}` })), ...theirs]
  const [first] = waiting
  if (!first) return undefined
  const count = waiting.length
  const [subject, intro, how, label] = await Promise.all([
    count === 1 ? Locale.SignSubject.text({ title: inLine(first.binding.title) }, words) : Locale.SignSubjectSeveral.text({ count }, words),
    Locale.SignIntro.text({ name: handbook.organization.name || name, count }, words),
    Locale.SignHow.text({ count }, words),
    Locale.SignSee.text(undefined, words),
  ])
  // Several are listed on the front page, for whoever signs.
  return { subject, paragraphs: [intro], names: { title: how, all: waiting.map(({ binding }) => inLine(binding.title)) }, leads: { to: count === 1 ? first.to : '/', label } }
}

const bound = async ({ site, name, words }: To, { parent, policies }: On<'bound'>): Promise<Written | undefined> => {
  const [{ handbook }, { organizations }] = await Promise.all([inForce(site.tenant), followedBy(site)])
  const followed = organizations.find((one) => one.parent === parent)
  if (!followed) return undefined
  const documents = newestOf(followed)
  // Nothing to agree to any more, where that is done.
  const agrees = (binding: BindingPolicy) => Object.values(handbook.policies).some((policy) => isAgreeing(policy) && policy.agrees.with === namespaceOf(documents.organization) && policy.agrees.to === binding.id && policy.agrees.digest === toSign(documents, binding)?.digest)
  const waiting = bindingsOnUs(documents).filter((binding) => policies.includes(binding.id) && waitsFor(documents, binding, 'them') && !agrees(binding))
  const [first] = waiting
  if (!first) return undefined
  const [organization, us] = [documents.organization.name, handbook.organization.name || name]
  const [subject, intro, how, label] = await Promise.all([
    Locale.BoundSubject.text({ organization, name: us }, words),
    Locale.BoundIntro.text({ organization, name: us }, words),
    Locale.BoundHow.text(undefined, words),
    Locale.BoundSee.text(undefined, words),
  ])
  return { subject, paragraphs: [intro], names: { title: how, all: waiting.map(({ title }) => inLine(title)) }, leads: { to: waiting.length === 1 ? pageOf(followed, first) : '/', label } }
}

const written = (to: To, about: About): Promise<Written | undefined> => {
  if (about.what === 'approval') return approval(to, about)
  if (about.what === 'changes') return changes(to, about)
  if (about.what === 'ready') return ready(to, about)
  return about.what === 'sign' ? sign(to, about) : bound(to, about)
}

const TAGS: Record<About['what'], string> = { approval: 'Draft', changes: 'Draft', ready: 'Draft', sign: 'Agreement', bound: 'Agreement' }

/** The email to send about something, or undefined where there is none to send by now. */
export const emailFor = async (site: Site, { sub, about }: Pick<Row, 'sub' | 'about'>): Promise<Email | undefined> => {
  if (!(await isReader(site.tenant, sub))) return undefined
  const locale = DEFAULT_LANGUAGE
  const name = await nameIn(site, locale)
  const says = await written({ site, sub, name, words: { locale } }, about)
  return says && { from: { mailbox: 'documents' }, ...(await letterFor(site, name, locale, says)), tags: [TAGS[about.what]] }
}
