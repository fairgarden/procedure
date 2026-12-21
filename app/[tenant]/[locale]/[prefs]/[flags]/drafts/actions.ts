'use server'

import { refresh } from 'next/cache'
import { redirect } from 'next/navigation'
import * as drafts from '@fairgarden/procedure/lib/drafts'
import { DraftError, type DraftErrorCode } from '@fairgarden/procedure/lib/drafts'
import { IncompleteError, fieldsOf, intentOf, nextId, number, oneOf, optional, row, text } from '@fairgarden/procedure/lib/forms/fields'
import {
  addChapter,
  addPolicy,
  addProcedure,
  movePolicy,
  readBylaws,
  readLocal,
  readOutline,
  readProcedure,
  readStructure,
  removePolicy,
  removeProcedure,
  wantedPolicy,
} from '@fairgarden/procedure/lib/forms/outline'
import { putExample, readExample, readPolicy } from '@fairgarden/procedure/lib/forms/policy'
import { pathOf } from '@fairgarden/procedure/lib/handbook/files'
import { bylawsAsRule, ruleAsBylaws } from '@fairgarden/procedure/lib/handbook/in-step'
import { keysToKeep, takeUpdate, updatesIn } from '@fairgarden/procedure/lib/handbook/updates'
import { keep, keepAbout, keptIn } from '@fairgarden/procedure/lib/kept'
import { lookOver } from '@fairgarden/procedure/lib/upkeep'
import type { KeptKind } from '@fairgarden/procedure/lib/handbook/upkeep'
import { standingOf } from '@fairgarden/procedure/lib/people'
import { updatesNow, updatingOf } from '@fairgarden/procedure/lib/updates-page'
import { ABOUT, decides, emptyHandbook, Id, isRefusal, type Handbook } from '@fairgarden/procedure/lib/handbook/model'
import { chapterOf, homesOf } from '@fairgarden/procedure/lib/handbook/placement'
import { alsoTakes, alsoWhen } from '@fairgarden/procedure/lib/handbook/additions'
import { agree, setTerms, takeOut, turn, unreadIn } from '@fairgarden/procedure/lib/handbook/adjust'
import { setUnneeded } from '@fairgarden/procedure/lib/handbook/basics'
import { inconsistencyIn, reopenInconsistency, settleInconsistency as settleIt } from '@fairgarden/procedure/lib/handbook/inconsistencies'
import { moveToPnp, suggestionsIn } from '@fairgarden/procedure/lib/handbook/suggestions'
import { tellAgent } from '@fairgarden/procedure/lib/agent/findings'
import { readReply, ReplyError } from '@fairgarden/procedure/lib/agent/reply'
import { addBlank, BLANKS } from '@fairgarden/procedure/lib/handbook/blanks'
import { askedFor, blankCandidates, candidatesIn, copyTheirs, formFor, itemIn, oursIn, settleWith, writeItem } from '@fairgarden/procedure/lib/handbook/checklist'
import { FIRST_QUESTIONS, writeFirst } from '@fairgarden/procedure/lib/handbook/first'
import { readAnswers, unanswered, unreadable, wholeOnly, type Answers, type Question } from '@fairgarden/procedure/lib/handbook/questions'
import { tryOut } from '@fairgarden/procedure/lib/handbook/trial'
import { follow, holderOf, makeOwn, readPasted, readSent, stopFollowing, takeOver, UnreadableError } from '@fairgarden/procedure/lib/handbook/inherit'
import { addStarter, STARTERS } from '@fairgarden/procedure/lib/handbook/starters'
import { isGroupRef } from '@fairgarden/procedure/lib/groups'
import { href, type Place } from '@fairgarden/procedure/lib/href'
import { dropReply, keepReply, putIn } from '@fairgarden/procedure/lib/replies'
import { VERDICTS } from '@fairgarden/procedure/lib/schema'
import { currentSession } from '@fairgarden/procedure/lib/session'
import { siteOf } from '@fairgarden/procedure/lib/site-request'

/*
 * Each action is bound to where the page is — its tenant and locale, and
 * which draft — which a client could change. What it may do is decided from
 * the session, in `lib/drafts.ts`, under the lock it writes with, so changing
 * it gets nowhere.
 */

/** A number that was typed and could not be used: what it was for, and what it takes. */
export interface Unread {
  label: string
  min: number
  /** None, where it takes any number from `min` up. */
  max?: number
  /** Whole numbers only. */
  whole: boolean
}

export interface ActionState {
  error?: DraftErrorCode | 'session_ended' | 'incomplete' | 'numbers' | 'unreadable' | 'unfit' | 'held' | 'unknown'
  /** When it was answered, so the same answer twice is two. */
  at?: number
  /** The list a row was added to, to go on in. */
  added?: string
  /** What its checks are stopped by, each with where it is put right. */
  fix?: { title: string; href: string }[]
  /** What an AI agent has to be told, for what it gave back to be any use. */
  tell?: string
  /** The numbers that could not be read, for `numbers`. */
  numbers?: Unread[]
}

export type EditorAction = (state: ActionState, form: FormData) => Promise<ActionState>

type Who = { tenant: string; sub: string }

/** Do something as whoever is signed in, and say what went wrong as a code the form has words for. Goes `to` a page, if it says where. */
const act = async (place: Place, work: (who: Who) => Promise<{ to?: string; added?: string } | void>): Promise<ActionState> => {
  const site = await siteOf(place.tenant)
  const session = await currentSession(site)
  if (!session) return { error: 'session_ended', at: Date.now() }
  let done
  try {
    done = await work({ tenant: site.tenant, sub: session.sub })
  } catch (error) {
    if (error instanceof DraftError) {
      // What is there now is somebody else's, or the checks have more to say: show it.
      refresh()
      return { error: error.code, at: Date.now() }
    }
    if (error instanceof StoppedError) {
      refresh()
      return { error: 'checks_failed', at: Date.now(), fix: error.fix }
    }
    if (error instanceof ReplyError) return { error: 'unfit', at: Date.now(), tell: tellAgent(error.findings) }
    if (error instanceof UnreadableError) return { error: 'unreadable', at: Date.now() }
    if (error instanceof HeldError) return { error: 'held', at: Date.now() }
    if (error instanceof NumbersError) return { error: 'numbers', at: Date.now(), numbers: error.numbers }
    if (error instanceof IncompleteError || isRefusal(error)) return { error: 'incomplete', at: Date.now() }
    console.error('[procedure] an action failed', error)
    return { error: 'unknown', at: Date.now() }
  }
  if (done?.to) redirect(href(done.to, place))
  refresh()
  return { at: Date.now(), ...(done?.added ? { added: done.added } : {}) }
}

/** It is a parent organization's, and not this one's to change. */
class HeldError extends Error {}

/** Numbers were typed that cannot be used as they are: nothing is changed, rather than any of them made into another. */
class NumbersError extends Error {
  readonly numbers: Unread[]

  constructor(numbers: Unread[]) {
    super('Some numbers could not be read')
    this.numbers = numbers
  }
}

/** The checks do not pass, and these are the rules that they stop at. */
class StoppedError extends Error {
  readonly fix: NonNullable<ActionState['fix']>

  constructor(fix: NonNullable<ActionState['fix']>) {
    super('The checks do not pass')
    this.fix = fix
  }
}

const refuseHeld = (handbook: Handbook, kind: 'policies' | 'procedures', id: string) => {
  if (holderOf(handbook, { kind, id })) throw new HeldError()
}

/** Fill in everything a form cannot do without. */
const needed = (...values: (string | undefined)[]) => {
  if (values.some((value) => !value)) throw new IncompleteError()
}

const seenIn = (form: FormData, path: string) => {
  const digest = String(form.get('seen') ?? '')
  return digest ? { path, digest } : undefined
}

const groupsIn = (form: FormData) => form.getAll('groups').filter(isGroupRef)

/*
 * Drafts.
 */

export async function startDraft(place: Place, _state: ActionState, form: FormData): Promise<ActionState> {
  return act(place, async ({ tenant, sub }) => {
    // What it starts from: an item of the checklist, to settle first; or an example, which is in it from the start.
    const start = String(form.get('start') ?? '')
    const { handbook } = await drafts.inForce(tenant)
    const ours = oursIn(handbook).find((candidate) => candidate.start === start)
    const from = ours ?? [...candidatesIn(handbook), ...blankCandidates()].find((candidate) => candidate.start === start)
    const typed = text(String(form.get('title') ?? '')).slice(0, 200)
    // A word typed to find it is not what they would call it.
    const title = from && !from.start.startsWith('blank:') && !typed.includes(' ') ? from.title : typed
    needed(title)
    const summary = text(String(form.get('summary') ?? '')).slice(0, 2000) || null
    // Named for the item it starts from, as picked: it follows what it settles, as one the checklist starts does.
    const named = !ours && from?.start.startsWith('item:') && title === from.title
    const draft = await drafts.createDraft(tenant, sub, { title, summary, groups: groupsIn(form), ...(named ? { kind: 'checklist' as const } : {}) })
    if (form.get('with') === 'agent') return { to: `/drafts/${draft.id}/agent` }
    if (ours) return { to: `/drafts/${draft.id}/${ours.to}` }
    const [kind, id] = from?.start.split(':') ?? []
    if (kind === 'item') return { to: `/drafts/${draft.id}/checklist/${id}` }
    if (kind === 'blank' || STARTERS.some((starter) => starter.id === id && starter.questions)) return { to: `/drafts/${draft.id}/starters/${id}` }
    if (kind === 'starter') await drafts.editDraft(tenant, draft.id, sub, (blank) => addStarter(blank, id))
    return { to: `/drafts/${draft.id}` }
  })
}

/** What a form answered to some questions. Throws for one there is nothing to write without. */
const answersIn = (questions: readonly Question[], form: FormData): Answers => {
  const given = row(fieldsOf(form).answers)
  const wrong = unreadable(questions, (question) => given[question])
  if (wrong.length > 0) throw new NumbersError(wrong.map((question) => ({ label: question.label, min: question.min, max: question.max, whole: wholeOnly(question) })))
  const answers = readAnswers(questions, (question) => given[question])
  if (unanswered(questions, answers).length > 0) throw new IncompleteError()
  return answers
}

/** Write a first draft from one page of questions: the least a group needs, all at once. Called `title` until somebody calls it something else. */
export async function startFirst(place: Place, title: string, _state: ActionState, form: FormData): Promise<ActionState> {
  return act(place, async ({ tenant, sub }) => {
    const answers = answersIn(FIRST_QUESTIONS, form)
    const zone = text(String(form.get('timeZone') ?? ''))
    // Tried first, so that an answer that will not do leaves no empty draft behind.
    writeFirst(emptyHandbook(), answers, zone)
    const draft = await drafts.createDraft(tenant, sub, { title })
    await drafts.editDraft(tenant, draft.id, sub, (handbook) => writeFirst(handbook, answers, zone))
    return { to: `/drafts/${draft.id}` }
  })
}

const WAYS = ['agent', 'agent/import', 'inherit'] as const

/** The same without the questions: a draft with nothing in it, at the page for one of the other ways to write it. */
export async function startFirstWith(place: Place, title: string, way: (typeof WAYS)[number], _state: ActionState, _form: FormData): Promise<ActionState> {
  return act(place, async ({ tenant, sub }) => {
    const page = oneOf(way, WAYS, 'agent')
    return { to: `/drafts/${(await drafts.createDraft(tenant, sub, { title })).id}/${page}` }
  })
}

export async function saveDetails(place: Place, draft: string, _state: ActionState, form: FormData): Promise<ActionState> {
  return act(place, async ({ tenant, sub }) => {
    const title = text(String(form.get('title') ?? '')).slice(0, 200)
    needed(title)
    const summary = text(String(form.get('summary') ?? '')).slice(0, 2000) || null
    // Only there while it can be changed; left empty, it takes effect as soon as it is adopted.
    const given = form.get('effectiveOn')
    const on = given === null ? undefined : text(String(given)) || null
    if (on && (!/^\d{4}-\d{2}-\d{2}$/.test(on) || Number.isNaN(Date.parse(on)))) throw new IncompleteError()
    await drafts.describeDraft(tenant, draft, sub, { title, summary, groups: groupsIn(form), effectiveOn: on })
  })
}

/** Say which rules a refusal is about: nobody should have to look for them. */
const sending = async (tenant: string, id: string, send: () => Promise<unknown>): Promise<void> => {
  try {
    await send()
  } catch (error) {
    if (!(error instanceof DraftError) || error.code !== 'checks_failed' || !error.report) throw error
    const draft = await drafts.findDraft(tenant, id)
    const handbook = draft && (await drafts.draftHandbook(draft))
    const wrong = new Set(error.report.examples.filter(({ passed }) => !passed).map(({ policy }) => policy))
    throw new StoppedError([...wrong].map((policy) => ({ title: handbook?.policies[policy]?.title || policy, href: `/drafts/${id}/policies/${policy}` })))
  }
}

export async function saveVersion(place: Place, draft: string, _state: ActionState, form: FormData): Promise<ActionState> {
  return act(place, async ({ tenant, sub }) => {
    if (intentOf(form).verb === 'discard') return drafts.discardWorking(tenant, draft, sub)
    const message = text(String(form.get('message') ?? '')).slice(0, 500)
    needed(message)
    const group = form.get('group')
    await sending(tenant, draft, () => drafts.saveVersion(tenant, draft, sub, { message, group: isGroupRef(group) ? group : undefined }))
  })
}

/** Everything on a draft's page that is one button: the checks, review, and giving up. `sent` is what a version saved along the way is called, since only a page has words. */
export async function moveDraft(place: Place, draft: string, sent: string, _state: ActionState, form: FormData): Promise<ActionState> {
  return act(place, async ({ tenant, sub }) => {
    const { verb } = intentOf(form)
    if (verb === 'check') await drafts.runChecks(tenant, draft, sub)
    if (verb === 'review') await sending(tenant, draft, () => drafts.sendForReview(tenant, draft, sub, sent))
    if (verb === 'reopen') await drafts.setState(tenant, draft, sub, 'open')
    if (verb === 'close') await drafts.setState(tenant, draft, sub, 'closed')
    if (verb === 'adopt') await drafts.adopt(tenant, draft, sub)
  })
}

export async function catchUp(place: Place, draft: string, _state: ActionState, form: FormData): Promise<ActionState> {
  return act(place, async ({ tenant, sub }) => {
    const settled = Object.fromEntries(
      [...form].flatMap(([name, value]) =>
        name.startsWith('settle:') && (value === 'mine' || value === 'theirs') ? [[name.slice('settle:'.length), value] as const] : []
      )
    )
    await drafts.catchUp(tenant, draft, sub, settled)
  })
}

export async function saveReview(place: Place, draft: string, _state: ActionState, form: FormData): Promise<ActionState> {
  return act(place, async ({ tenant, sub }) => {
    const verdict = oneOf(intentOf(form).verb, VERDICTS, 'comment')
    const body = text(String(form.get('body') ?? '')).slice(0, 4000) || null
    if (verdict !== 'approve') needed(body ?? undefined)
    await drafts.review(tenant, draft, sub, { verdict, body, seen: String(form.get('seen') ?? '') })
  })
}

/** Say that a change made since stays within what the members were told of: an officer's to say, which `ruleWithinNotice` sees to. */
export async function saveScope(place: Place, draft: string, seen: string, _state: ActionState, _form: FormData): Promise<ActionState> {
  return act(place, async ({ tenant, sub }) => {
    await drafts.ruleWithinNotice(tenant, draft, sub, seen)
  })
}

export async function saveVote(place: Place, draft: string, _state: ActionState, form: FormData): Promise<ActionState> {
  return act(place, async ({ tenant, sub }) => {
    const fields = fieldsOf(form)
    const heldOn = text(fields.heldOn)
    const count = (name: string) => {
      const given = number(fields[name])
      return given !== undefined && Number.isInteger(given) && given >= 0 && given < 10_000_000 ? given : undefined
    }
    const [inFavor, against, abstained, entitled] = ['inFavor', 'against', 'abstained', 'entitled'].map(count)
    if (
      !/^\d{4}-\d{2}-\d{2}$/.test(heldOn) ||
      Number.isNaN(Date.parse(heldOn)) ||
      inFavor === undefined ||
      against === undefined ||
      abstained === undefined ||
      entitled === undefined ||
      // More votes than voters is a slip of somebody's pen.
      inFavor + against + abstained > entitled
    ) {
      throw new IncompleteError()
    }
    const minutes = optional(fields.minutes)?.slice(0, 500) ?? null
    await drafts.recordVote(tenant, draft, sub, { heldOn, inFavor, against, abstained, entitled, minutes, seen: text(fields.seen) })
  })
}

/*
 * Writing.
 */

/** The chapters that are this organization's to put things in. */
const ours = (handbook: Handbook) => handbook.pnp.chapters.filter(({ id }) => !holderOf(handbook, { kind: 'chapters', id }))

export async function writeProcedure(place: Place, draft: string, title: string, _state: ActionState, form: FormData): Promise<ActionState> {
  return act(place, async ({ tenant, sub }) => {
    const named = text(String(form.get('title') ?? '')).slice(0, 200)
    needed(named)
    const id = await drafts.editDraft(tenant, draft, sub, (handbook) => {
      const wanted = String(form.get('chapter') ?? '')
      const chapter =
        ours(handbook).find((candidate) => candidate.id === wanted) ?? ours(handbook)[0] ?? addChapter(handbook, title)
      return addProcedure(handbook, { title: named, chapter: chapter.id }).id
    })
    return { to: `/drafts/${draft}/procedures/${id}?from=new` }
  })
}

export async function saveProcedure(place: Place, draft: string, id: string, _state: ActionState, form: FormData): Promise<ActionState> {
  return act(place, async ({ tenant, sub }) => {
    const [fields, intent] = [fieldsOf(form), intentOf(form)]
    const policy = await drafts.editDraft(
      tenant,
      draft,
      sub,
      (handbook) => {
        const before = own(handbook.procedures, id)
        refuseHeld(handbook, 'procedures', id)
        if (intent.verb === 'delete') return void removeProcedure(handbook, id)
        const procedure = readProcedure(before, fields, intent)
        handbook.procedures[id] = procedure
        const wanted = wantedPolicy(fields, intent)
        const step = wanted && procedure.steps[wanted.step]
        const chapter = chapterOf(handbook, id)
        if (!wanted || !step || !chapter) return undefined
        // A policy starts in the chapter of the procedure that needed it: whether it belongs in the bylaws is asked once it says something.
        const made = addPolicy(handbook, { title: wanted.title.slice(0, 200), kind: wanted.kind, where: { place: 'pnp', chapter: chapter.id } })
        step.policies.push({ policy: made.id })
        return made.id
      },
      seenIn(form, pathOf('procedures', id))
    )
    if (intent.verb === 'delete') return { to: `/drafts/${draft}` }
    if (policy) return { to: `/drafts/${draft}/policies/${policy}?from=${id}` }
    return intent.verb === 'add' ? { added: intent.path.join('.') } : undefined
  })
}

/** One of the documents' own things, by its id: `constructor` is none of them. */
const own = <T>(things: Record<string, T>, id: string): T => {
  if (!Object.hasOwn(things, id)) throw new DraftError('not_found')
  return things[id]
}

export async function savePolicy(place: Place, draft: string, id: string, named: string, _state: ActionState, form: FormData): Promise<ActionState> {
  return act(place, async ({ tenant, sub }) => {
    const [fields, intent] = [fieldsOf(form), intentOf(form)]
    await drafts.editDraft(
      tenant,
      draft,
      sub,
      (handbook) => {
        const before = own(handbook.policies, id)
        if (intent.verb === 'own') {
          const chapter = handbook.pnp.chapters.find(({ title, from }) => title === named && !from) ?? addChapter(handbook, named)
          return makeOwn(handbook, id, chapter)
        }
        refuseHeld(handbook, 'policies', id)
        if (intent.verb === 'delete') return removePolicy(handbook, id)
        if (intent.verb === 'move') {
          const to = intent.path[0] === 'bylaws' ? 'bylaws' : 'pnp'
          return movePolicy(handbook, id, to, named)
        }
        handbook.policies[id] = readPolicy(before, fields, intent)
      },
      // Moving it changes where it is, and not what it says.
      intent.verb === 'move' ? undefined : seenIn(form, pathOf('policies', id))
    )
    if (intent.verb === 'delete') return { to: `/drafts/${draft}` }
    return intent.verb === 'add' ? { added: addedTo(intent.path) } : undefined
  })
}

/**
 * Change a policy without taking it apart: the numbers in it, or one of the
 * things it asks. Or say that its examples should come out as they do now.
 */
export async function adjustPolicy(place: Place, draft: string, id: string, _state: ActionState, form: FormData): Promise<ActionState> {
  return act(place, async ({ tenant, sub }) => {
    const { verb, path } = intentOf(form)
    const turned = new Map([...form].flatMap(([name, value]) => (name.startsWith('turn:') ? [[name.slice('turn:'.length), String(value)] as const] : [])))
    const numbers = new Map(
      [...turned].flatMap(([at, typed]) => {
        const read = number(typed)
        return read === undefined ? [] : [[at, read] as const]
      })
    )
    // Compiled before it is changed: that takes a moment, and the draft is held while it is.
    const found = verb === 'agree' ? await drafts.findDraft(tenant, draft) : undefined
    const handbook = found && (await drafts.draftHandbook(found))
    const policy = handbook && own(handbook.policies, id)
    const set = new Map([...form].flatMap(([name, value]) => (name.startsWith('set:') ? [[name.slice('set:'.length), String(value)] as const] : [])))
    const evaluator = policy && decides(policy) ? (await tryOut(policy, handbook.organization)).evaluator : undefined
    await drafts.editDraft(
      tenant,
      draft,
      sub,
      (documents) => {
        const before = own(documents.policies, id)
        refuseHeld(documents, 'policies', id)
        const unread = unreadIn(before, turned, set)
        if (unread.length > 0) throw new NumbersError(unread.map((label) => ({ label, min: 0, whole: false })))
        if (!decides(before)) {
          documents.policies[id] = setTerms(before, set)
          return
        }
        if (verb === 'also') {
          const so = text(String(form.get('so') ?? ''))
          const told = text(String(form.get('told') ?? ''))
          needed(so)
          if (before.kind === 'permission') documents.policies[id] = alsoTakes(turn(before, numbers), so, told)
          else {
            needed(told)
            documents.policies[id] = alsoWhen(turn(before, numbers), so, told)
          }
          return
        }
        const changed =
          evaluator ? agree(before, (facts) => evaluator.evaluate(id, facts), documents.organization.currency) : verb === 'out' ? takeOut(turn(before, numbers), path[0] ?? '') : turn(before, numbers)
        documents.policies[id] = setTerms(changed, set)
      },
      seenIn(form, pathOf('policies', id))
    )
  })
}

/**
 * Where the rule for changing the bylaws and the numbers kept with them say
 * different things, make them say the same: `match:bylaws` has the rule say
 * what the bylaws do, `match:rule` the bylaws what the rule does.
 */
export async function matchAmending(place: Place, draft: string, _state: ActionState, form: FormData): Promise<ActionState> {
  return act(place, async ({ tenant, sub }) => {
    const { verb, path } = intentOf(form)
    if (verb !== 'match') throw new DraftError('not_found')
    await drafts.editDraft(tenant, draft, sub, (handbook) => (path[0] === 'rule' ? bylawsAsRule(handbook) : ruleAsBylaws(handbook)))
  })
}

/** `facts.yes_no` adds to `facts`; `facts.2.choices` to that. */
const addedTo = (path: string[]) => (path[0] === 'facts' && path.length === 2 ? 'facts' : path.join('.'))

/** An example of a policy's: a new one, one changed, or one taken away. */
export async function saveExample(place: Place, draft: string, id: string, example: string | null, _state: ActionState, form: FormData): Promise<ActionState> {
  return act(place, async ({ tenant, sub }) => {
    const [fields, intent] = [fieldsOf(form), intentOf(form)]
    await drafts.editDraft(
      tenant,
      draft,
      sub,
      (handbook) => {
        const policy = own(handbook.policies, id)
        refuseHeld(handbook, 'policies', id)
        if (!decides(policy)) throw new DraftError('not_found')
        if (intent.verb === 'remove') {
          if (policy.kind === 'permission') policy.examples = policy.examples.filter((candidate) => candidate.id !== example)
          else policy.examples = policy.examples.filter((candidate) => candidate.id !== example)
          return
        }
        // Answered by a button, for a situation that was suggested.
        const given = intent.verb === 'answer' ? { ...fields, answer: intent.path[0] ?? '' } : fields
        const made = readExample(policy, example ?? nextId('example', policy.examples), given)
        // Every question answered, and what should happen: an example that leaves something out shows nothing.
        if (!made || !made.title || policy.facts.some((fact) => made.facts[fact.id] === undefined)) throw new IncompleteError()
        putExample(policy, made)
      },
      seenIn(form, pathOf('policies', id))
    )
  })
}

export async function saveBylaws(place: Place, draft: string, _state: ActionState, form: FormData): Promise<ActionState> {
  return act(place, async ({ tenant, sub }) => {
    const [fields, intent] = [fieldsOf(form), intentOf(form)]
    const made = await drafts.editDraft(
      tenant,
      draft,
      sub,
      (handbook) => {
        const before = homesOf(handbook)
        // A parent's articles are not on the form, and stay first.
        const theirs = handbook.bylaws.articles.filter(({ id }) => holderOf(handbook, { kind: 'articles', id }))
        const ours = handbook.bylaws.articles.filter((article) => !theirs.includes(article))
        const read = readBylaws({ ...handbook.bylaws, articles: ours }, fields, intent)
        // The rule that says how they change, in their words, is kept in step by `editDraft`.
        handbook.bylaws = { ...read, articles: [...theirs, ...read.articles] }
        keepPlaced(handbook, before)
        if (intent.verb !== 'write') return undefined
        const wanted = row(fields.write)
        const article = read.articles.find(({ id }) => id === text(wanted.article)) ?? read.articles[0]
        if (!article || !text(wanted.title)) throw new IncompleteError()
        return addPolicy(handbook, {
          title: text(wanted.title).slice(0, 200),
          kind: oneOf(wanted.kind, ['permission', 'choice', 'statement'], 'permission'),
          topic: 'membership',
          where: { place: 'bylaws', article: article.id },
        }).id
      },
      seenIn(form, 'bylaws/articles.json')
    )
    if (made) return { to: `/drafts/${draft}/policies/${made}?from=bylaws` }
    return intent.verb === 'add' ? { added: intent.path.join('.') } : undefined
  })
}

/** A section taken out of the bylaws takes its policy with it, unless something still uses it: that one goes to the P&P. */
const keepPlaced = (handbook: Handbook, before: ReturnType<typeof homesOf>) => {
  const now = homesOf(handbook)
  for (const id of before.keys()) {
    if (now.has(id) || !Object.hasOwn(handbook.policies, id)) continue
    const used = Object.values(handbook.procedures).some(({ steps }) => steps.some((step) => step.policies.some((turn) => turn.policy === id)))
    if (used && handbook.pnp.chapters.length > 0) movePolicy(handbook, id, 'pnp', handbook.pnp.chapters[0].title)
    else removePolicy(handbook, id)
  }
}

export async function saveOutline(place: Place, draft: string, _state: ActionState, form: FormData): Promise<ActionState> {
  return act(place, async ({ tenant, sub }) => {
    const [fields, intent] = [fieldsOf(form), intentOf(form)]
    await drafts.editDraft(tenant, draft, sub, (handbook) => {
      // A parent's chapters are not on the form either, and come after one's own.
      const theirs = handbook.pnp.chapters.filter(({ id }) => holderOf(handbook, { kind: 'chapters', id }))
      handbook.pnp.chapters = handbook.pnp.chapters.filter((chapter) => !theirs.includes(chapter))
      readOutline(handbook, fields, intent)
      handbook.pnp.chapters.push(...theirs)
    }, seenIn(form, 'pnp/chapters.json'))
  })
}

export async function saveStructure(place: Place, draft: string, _state: ActionState, form: FormData): Promise<ActionState> {
  return act(place, async ({ tenant, sub }) => {
    const [fields, intent] = [fieldsOf(form), intentOf(form)]
    await drafts.editDraft(tenant, draft, sub, (handbook) => readStructure(handbook, fields, intent))
  })
}

/** More than any organization's documents, as a file. */
const MOST_SENT = 900 * 1024

/** Bring in another organization's documents, to have or to follow; or stop following them. */
export async function bringIn(place: Place, draft: string, _state: ActionState, form: FormData): Promise<ActionState> {
  return act(place, async ({ tenant, sub }) => {
    const { verb, path } = intentOf(form)
    if (verb === 'stop') return drafts.editDraft(tenant, draft, sub, (handbook) => stopFollowing(handbook, path[0] ?? ''))
    const file = form.get('file')
    const kind = form.get('kind')
    if (!(file instanceof File) || file.size === 0 || (kind !== 'previous' && kind !== 'parent')) throw new IncompleteError()
    if (file.size > MOST_SENT) throw new UnreadableError()
    const sent = readSent(await file.text())
    await drafts.editDraft(tenant, draft, sub, (handbook) => (kind === 'parent' ? follow(handbook, sent) : takeOver(handbook, sent)))
  })
}

/** Put bylaws that were on paper in, in their own words. */
export async function pasteBylaws(place: Place, draft: string, _state: ActionState, form: FormData): Promise<ActionState> {
  return act(place, async ({ tenant, sub }) => {
    const pasted = String(form.get('text') ?? '').slice(0, MOST_SENT)
    const found = await drafts.editDraft(tenant, draft, sub, (handbook) => {
      const articles = readPasted(pasted, handbook.bylaws.articles.map(({ id }) => id))
      handbook.bylaws.articles.push(...articles)
      return articles.length
    })
    if (!found) throw new IncompleteError()
    return { to: `/drafts/${draft}/bylaws` }
  })
}

/** Read what an AI agent gave back, for whoever pasted it to look over: nothing is in the draft yet. */
export async function pasteReply(place: Place, draft: string, _state: ActionState, form: FormData): Promise<ActionState> {
  return act(place, async ({ tenant, sub }) => {
    const pasted = String(form.get('reply') ?? '')
    needed(text(pasted))
    if (pasted.length > MOST_SENT) throw new ReplyError(['It is too long. Give only the files that change, and nothing that stays as it is.'])
    await keepReply(tenant, draft, sub, readReply(pasted))
    return { to: `/drafts/${draft}/agent/changes` }
  })
}

/** Put it in the draft, as they have seen it beside it, or throw it away. */
export async function takeReply(place: Place, draft: string, state: string, _state: ActionState, form: FormData): Promise<ActionState> {
  return act(place, async ({ tenant, sub }) => {
    if (intentOf(form).verb === 'drop') {
      await dropReply(tenant, draft, sub)
      return { to: `/drafts/${draft}/agent` }
    }
    await putIn(tenant, draft, sub, state)
    return { to: `/drafts/${draft}` }
  })
}

/** What checking an item off does to the documents. Answers the procedure to go on in, where there is one. */
const settle = (handbook: Handbook, id: string, form: FormData): Id | undefined => {
  const { verb, path } = intentOf(form)
  const fields = fieldsOf(form)
  const item = itemIn(handbook, id)
  if (!item) throw new DraftError('not_found')
  switch (verb) {
    case 'open':
      return
    case 'write':
      return writeItem(handbook, item)
    case 'skip':
    case 'take':
      return void setUnneeded(handbook, id, verb === 'skip', verb === 'skip' ? text(fields.because) : '')
    case 'theirs':
      return void copyTheirs(handbook, item)
    case 'have':
      needed(text(fields.have))
      return void settleWith(handbook, item, text(fields.have))
    case 'example':
      if (!item.starters.some((example) => example.id === path[0])) throw new DraftError('not_found')
      setUnneeded(handbook, id, false)
      return void addStarter(handbook, path[0])
  }
  if (!item.form) throw new DraftError('not_found')
  item.form.build(handbook, answersIn(item.form.questions, form))
}

/**
 * Check an item off, by whichever way: the answers to its questions, an
 * example, the parent's own, something that is there already, or an empty
 * place to write it. Or put it aside. With no draft yet it starts one, named
 * for the item.
 */
export async function settleItem(place: Place, draft: string | null, id: string, _state: ActionState, form: FormData): Promise<ActionState> {
  return act(place, async ({ tenant, sub }) => {
    const { verb } = intentOf(form)
    let into = draft
    if (into === null) {
      const { handbook } = await drafts.inForce(tenant)
      const title = itemIn(handbook, id)?.title ?? ''
      // Tried first, so that a form with something missing leaves no empty draft behind.
      settle(handbook, id, form)
      into = (await drafts.createDraft(tenant, sub, { title, kind: 'checklist' })).id
    }
    const made = await drafts.editDraft(tenant, into, sub, (handbook) => settle(handbook, id, form))
    if (verb === 'write') return { to: made ? `/drafts/${into}/procedures/${made}?from=new` : `/drafts/${into}/bylaws` }
    if (verb === 'skip') return { to: `/drafts/${into}/checklist` }
    return draft === null ? { to: `/drafts/${into}/checklist/${id}` } : undefined
  })
}

/**
 * Where the documents disagree with themselves. `start`, from what is in
 * force, starts a draft to settle it in, named for it; in a draft, `settle`
 * takes it off the list, once the words agree, and `reopen` puts it back as
 * the draft's base has it.
 */
export async function settleInconsistency(place: Place, draft: string | null, id: string, _state: ActionState, form: FormData): Promise<ActionState> {
  return act(place, async ({ tenant, sub }) => {
    const { verb } = intentOf(form)
    if (draft === null) {
      if (verb !== 'start') throw new DraftError('not_found')
      const { handbook } = await drafts.inForce(tenant)
      const noted = inconsistencyIn(handbook, id)
      if (!noted) throw new DraftError('changed_meanwhile')
      return { to: `/drafts/${(await drafts.createDraft(tenant, sub, { title: noted.title })).id}/inconsistencies` }
    }
    if (verb === 'settle') {
      await drafts.editDraft(tenant, draft, sub, (handbook) => {
        if (!inconsistencyIn(handbook, id)) throw new DraftError('changed_meanwhile')
        settleIt(handbook, id)
      })
      return
    }
    if (verb !== 'reopen') throw new DraftError('not_found')
    const found = await drafts.findDraft(tenant, draft)
    if (!found) throw new DraftError('not_found')
    const base = await drafts.baseHandbook(found)
    await drafts.editDraft(tenant, draft, sub, (handbook) => reopenInconsistency(handbook, id, base))
  })
}

/**
 * A suggestion to move a section of the bylaws into the P&P. `move` moves it,
 * in the draft being written, or else in a new one called `title`; `aside`
 * puts it aside, and `all-aside` every one there is, for the site, since that
 * changes no rule. `key` is the suggestion's, as `moveKey` makes it.
 */
export async function actOnSuggestion(place: Place, draft: string | null, key: string, title: string, _state: ActionState, form: FormData): Promise<ActionState> {
  return act(place, async ({ tenant, sub }) => {
    const { verb } = intentOf(form)
    const found = draft === null ? undefined : await drafts.findDraft(tenant, draft)
    if (draft !== null && !found) throw new DraftError('not_found')
    const handbook = found ? await drafts.draftHandbook(found) : (await drafts.inForce(tenant)).handbook
    const kept = await keptIn(tenant)
    const offered = suggestionsIn(handbook, kept)
    if (verb === 'all-aside' || verb === 'aside') {
      if (!(await standingOf(tenant, sub)).drafts) throw new DraftError('not_allowed')
      const keys = verb === 'all-aside' ? offered.map((suggestion) => suggestion.key) : offered.filter((suggestion) => suggestion.key === key).map((suggestion) => suggestion.key)
      if (keys.length === 0) throw new DraftError('changed_meanwhile')
      await keep(tenant, sub, keys)
      return
    }
    if (verb !== 'move') throw new DraftError('not_found')
    const suggestion = offered.find((each) => each.key === key)
    if (!suggestion) throw new DraftError('changed_meanwhile')
    const into = draft ?? (await drafts.createDraft(tenant, sub, { title })).id
    await drafts.editDraft(tenant, into, sub, (writing) => {
      if (!moveToPnp(writing, suggestion.article, suggestion.section)) throw new DraftError('changed_meanwhile')
    })
    return draft === null ? { to: `/drafts/${into}` } : undefined
  })
}

/**
 * Keeping one policy or procedure in force up to date. `change` starts a draft
 * called `title`, at the questions it was written from where it was, or else
 * at the thing itself; `right` says that it is right as it is, which changes
 * no rule, and is kept for the site.
 */
export async function keepUp(place: Place, kind: KeptKind, thing: string, title: string, seen: string, _state: ActionState, form: FormData): Promise<ActionState> {
  return act(place, async ({ tenant, sub }) => {
    const [kept, id] = [oneOf(kind, ['policies', 'procedures'] as const, 'policies'), Id.parse(thing)]
    const { handbook } = await drafts.inForce(tenant)
    if (!Object.hasOwn(handbook[kept], id)) throw new DraftError('changed_meanwhile')
    if (intentOf(form).verb === 'right') {
      if (!(await standingOf(tenant, sub)).drafts) throw new DraftError('not_allowed')
      // Only what they read is right as it is: not what somebody adopted while they did.
      if (!(await lookOver(tenant, sub, kept, id, seen))) throw new DraftError('changed_meanwhile')
      return
    }
    if (holderOf(handbook, { kind: kept, id })) throw new HeldError()
    const draft = await drafts.createDraft(tenant, sub, { title: title.slice(0, 200) })
    return { to: `/drafts/${draft.id}/${askedFor(handbook, kept, id) ?? `${kept}/${id}`}` }
  })
}

/** What the group does, or has: what is on its checklist follows, and no rule does. */
export async function saveAbout(place: Place, _state: ActionState, form: FormData): Promise<ActionState> {
  return act(place, async ({ tenant, sub }) => {
    if (!(await standingOf(tenant, sub)).drafts) throw new DraftError('not_allowed')
    const picked = new Set(form.getAll('about').map(String))
    await keepAbout(tenant, sub, ABOUT.filter((each) => picked.has(each)))
  })
}

/** A draft, called `title`, to find where what is in force disagrees with itself, with an AI agent. */
export async function startReviewing(place: Place, title: string, _state: ActionState, _form: FormData): Promise<ActionState> {
  return act(place, async ({ tenant, sub }) => ({ to: `/drafts/${(await drafts.createDraft(tenant, sub, { title })).id}/agent/review` }))
}

/** What this organization asks of its local groups. */
export async function saveLocal(place: Place, draft: string, _state: ActionState, form: FormData): Promise<ActionState> {
  return act(place, async ({ tenant, sub }) => {
    const [fields, intent] = [fieldsOf(form), intentOf(form)]
    await drafts.editDraft(tenant, draft, sub, (handbook) => readLocal(handbook, fields, intent))
  })
}

/** Take up examples of what other groups have written. */
export async function takeStarter(place: Place, draft: string, _state: ActionState, form: FormData): Promise<ActionState> {
  return act(place, async ({ tenant, sub }) => {
    const { verb, path } = intentOf(form)
    if (verb !== 'add' || !Id.safeParse(path[0]).success) throw new DraftError('not_found')
    await drafts.editDraft(tenant, draft, sub, (handbook) => addStarter(handbook, path[0]))
  })
}

/** Write an example the way a group does it, or fill in one of the blank ones. */
export async function writeStarter(place: Place, draft: string, id: string, _state: ActionState, form: FormData): Promise<ActionState> {
  return act(place, async ({ tenant, sub }) => {
    const blank = BLANKS.find((candidate) => candidate.id === id)
    if (blank) {
      const answers = answersIn(blank.questions, form)
      return { to: `/drafts/${draft}/${await drafts.editDraft(tenant, draft, sub, (handbook) => addBlank(handbook, blank, answers))}` }
    }
    const starter = STARTERS.find((candidate) => candidate.id === id)
    const questions = starter && formFor(starter)
    if (!questions) throw new DraftError('not_found')
    const answers = answersIn(questions.questions, form)
    await drafts.editDraft(tenant, draft, sub, (handbook) => questions.build(handbook, answers))
  })
}

/**
 * Look over what has been improved in a basic of the bylaws or an example.
 * `take <path>` puts it in the draft, as any change. `keep <path>`, and
 * `usual <source>` for the new questions of one, keep what there is: no
 * change to any rule, and so for the site and without a draft. `draft` is null
 * on the page of what is in force, where there is only keeping.
 */
export async function settleUpdate(place: Place, draft: string | null, _state: ActionState, form: FormData): Promise<ActionState> {
  return act(place, async ({ tenant, sub }) => {
    const words = String(form.get('intent') ?? '').split(' ')
    if (words[0] === 'take') {
      if (draft === null) throw new DraftError('not_found')
      await drafts.editDraft(tenant, draft, sub, (handbook) => {
        if (!takeUpdate(handbook, words[1] ?? '')) throw new DraftError('changed_meanwhile')
      })
      return
    }
    const standing = await standingOf(tenant, sub)
    if (!standing.drafts) throw new DraftError('not_allowed')
    const found = draft === null ? undefined : await drafts.findDraft(tenant, draft)
    if (draft !== null && !found) throw new DraftError('not_found')
    const handbook = found ? await drafts.draftHandbook(found) : (await updatesNow(tenant, standing)).handbook
    // Only what is offered now: what somebody else kept, or took, meanwhile is not.
    const keys = keysToKeep(updatesIn(handbook, await keptIn(tenant)), words)
    if (keys.length === 0) throw new DraftError('changed_meanwhile')
    await keep(tenant, sub, keys)
  })
}

/** The draft to look over what has been improved in, for what is in force: the one open for that, or a new one called `title`. */
export async function startUpdating(place: Place, title: string, _state: ActionState, _form: FormData): Promise<ActionState> {
  return act(place, async ({ tenant, sub }) => {
    const open = updatingOf(await drafts.draftsOf(tenant))
    const draft = open ?? (await drafts.createDraft(tenant, sub, { title, kind: 'updates' }))
    return { to: `/drafts/${draft.id}/updates` }
  })
}

/** Put a draft into force without anybody's leave: only while developing, which `promote` sees to. */
export async function promoteDraft(place: Place, draft: string, _state: ActionState, _form: FormData): Promise<ActionState> {
  return act(place, async ({ tenant, sub }) => {
    await drafts.promote(tenant, draft, sub)
  })
}
