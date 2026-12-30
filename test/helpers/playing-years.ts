import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'
import type { Handbook } from '@fairgarden/procedure/lib/handbook/model'
import { buildStarter, STARTERS } from '@fairgarden/procedure/lib/handbook/starters'
import { answering } from '@fairgarden/procedure/test/helpers/answering'
import { useDatabase } from '@fairgarden/procedure/test/helpers/database'
import { meetingsOf } from '@fairgarden/procedure/test/helpers/meetings'
import { justNow } from '@fairgarden/procedure/test/helpers/signing-in'
import { ABOUT, daysOf, dice, lessOf, START, VALUES, yearOf, type About, type Act, type Motion, type Telling, type Year } from '@fairgarden/procedure/test/helpers/years'

/**
 * Whole years, each made up at random, and after every step the same three
 * questions: do the documents say what the members decided, or is somebody
 * asked, and told why? Can nobody put anything into force that they did not
 * decide? Does every state have its reason?
 *
 * `YEARS` says how many, and `SEED` which is the first. One that goes wrong is
 * said with as little in it as still goes wrong, and as `YEAR` it is played
 * alone. A year takes a few seconds, so four files play them side by side,
 * each its share.
 */

// What a policy compiles to is tried elsewhere, and takes a second each time.
vi.mock('@fairgarden/procedure/lib/handbook/checks', () => ({
  check: async (_handbook: unknown, { conflicts = [] }: { conflicts?: string[] } = {}) => ({ report: { problems: [], examples: [], compiler: null, conflicts, bundle: null, revision: null, holds: true, passed: conflicts.length === 0 } }),
}))

// eslint-disable-next-line react-hooks/rules-of-hooks -- no hook of React’s
const database = useDatabase()

const YEARS = Number(process.env.YEARS ?? 200)
/** Files that play them: `years-1.test.ts`, and so on. */
const FILES = 4
const SEED = Number(process.env.SEED ?? 1)
const HOUR = 3_600_000
const DAY = 24 * HOUR
/** Each begins after the one before it: the clock never goes back, which a database does not expect. */
let begins = Date.UTC(2026, 0, 1)

let drafts: typeof import('@fairgarden/procedure/lib/drafts')
let decisions: typeof import('@fairgarden/procedure/lib/meeting-decisions')
let people: typeof import('@fairgarden/procedure/lib/people')
let amendments: typeof import('@fairgarden/procedure/lib/amendments')
let model: typeof import('@fairgarden/procedure/lib/handbook/model')

/** What is said where nothing better can be: a state for which there should be a reason of its own. */
const NO_REASON = ['Somebody has to look at its draft', 'and it has no draft yet that would change them']

const VOTES = {
  enough: { method: 'counted', adopted: true, present: 12, entitled: 20, inFavor: 9, against: 2, abstained: 1 },
  weak: { method: 'counted', adopted: true, present: 12, entitled: 20, inFavor: 2, against: 9, abstained: 1 },
  lost: { method: 'counted', adopted: false, present: 12, entitled: 20, inFavor: 2, against: 9, abstained: 1 },
}

/** Something that is not as it should be, on some day of a year. */
class Wrong extends Error {}

/** The policy that a number is in. */
const policyOf = (about: About): string => ABOUT[about].split('/')[0]
const POLICIES = [...new Set((Object.keys(ABOUT) as About[]).map(policyOf))]
/** Which case of the rule for spending has it. */
const CASES: Partial<Record<About, string>> = { small: 'small-and-planned', planned: 'planned' }
/** Where a number is, whatever goes by which name by then. */
const placeOf = ({ policies }: Handbook, about: About): { value: number } => {
  const policy = policies[policyOf(about)] as any
  if (CASES[about] === undefined) return policy.terms[0]
  const { to } = policy.cases.find(({ id }: { id: string }) => id === CASES[about]).condition.tests[0]
  return { get value() { return to.number }, set value(value: number) { to.number = value } }
}
/** What follows the number in a policy, where anything does: one sentence, that takes the place of the one before it. */
const sentenceIn = (handbook: Handbook, about: About): string | undefined => ((handbook.policies[policyOf(about)] as any)?.text as string | undefined)?.split('\n\n')[1]
const withSentence = (policy: any, sentence: string): void => void (policy.text = [policy.text.split('\n\n')[0], sentence].join('\n\n'))
/** All that is said in them besides the numbers. */
const wordsIn = ({ policies }: Handbook): string => JSON.stringify(POLICIES.map((id) => policies[id] && ['title', 'notes', 'text'].map((key) => (policies[id] as any)[key] ?? null)))

const firstDocuments = (handbook: Handbook, { spending }: Year): void => {
  const number = (id: string, title: string, term: string) => ({ id, title, topic: 'spaces', kind: 'statement', text: `It is {${term}}.`, terms: [{ id: term, type: 'number', label: title, value: 8, unit: term }] }) as const
  Object.assign(handbook, model.emptyHandbook('Elm Street Garden'))
  handbook.committees['tool-committee'] = { id: 'tool-committee', name: 'Tool Committee' }
  handbook.pnp.chapters.push({ id: 'house', title: 'House rules', adoptedBy: 'membership', procedures: [], policies: ['quiet-hours'] }, { id: 'tools', title: 'Tools', owner: 'tool-committee', procedures: [], policies: ['tool-hours'] })
  handbook.policies['quiet-hours'] = { ...number('quiet-hours', 'Quiet hours', 'hours'), terms: [...number('quiet-hours', 'Quiet hours', 'hours').terms] }
  handbook.policies['tool-hours'] = { ...number('tool-hours', 'How long a tool is lent', 'days'), terms: [...number('tool-hours', 'How long a tool is lent', 'days').terms] }
  if (!spending) return
  const rule = STARTERS.find(({ id }) => id === 'spending-money')!
  buildStarter(handbook, rule, answering(rule.questions!))
  if (spending === 'places') handbook.policies[policyOf('small')].notes = 'Ask before you buy.'
}
/** What a number goes by, while its rule is as its questions wrote it, and after that. */
const settingOf = (about: About, isReworded: boolean): string => (isReworded && CASES[about] !== undefined ? `${policyOf(about)}/${CASES[about]}/condition/0` : ABOUT[about])

/** What is known of a motion, as the year goes by: by what was told and taken, and by what officers did about it. */
interface Known {
  motion: Motion
  uid: string
  /** The last telling that was taken. */
  last?: Telling
  /** What it was when it came into force, while that is being put right. */
  stood?: number
  /** Its draft was given up, or something else was chosen over it, by somebody who can. */
  up?: boolean
  /** Its minutes were approved. */
  approved?: boolean
  /** What its number went by at the meeting: everybody who told it since says the same. */
  setting?: string
  /** The draft that it was written as, and the sentence that has. */
  written?: { name: string; version: string; value: number; sentence: string }
  status?: any
}

let nth = 0

/** Play it through. What goes wrong is thrown, with all that happened until then. */
const play = async (year: Year): Promise<void> => {
  const tenant = `y${(nth += 1)}.example`
  const { there, ask } = meetingsOf(tenant)
  there({ storage: false })
  const log: string[] = []
  const shuffled = dice(year.seed ^ 0x5bd1e995)

  const newYear = begins
  begins += (daysOf(year).at(-1)! + 2) * DAY
  const dayAt = (day: number) => new Date(newYear + day * DAY).toISOString().slice(0, 10)
  let now = newYear
  /** Every moment comes after the one before it, for the database as well. */
  const goTo = async (moment: number) => {
    now = moment
    vi.setSystemTime(now)
    await database.pool.query('update the_time set now = $1', [new Date(now).toISOString()])
  }
  const moveOn = () => goTo(now + 60_000)
  let today = 0
  const wrong = (what: string): never => {
    throw new Wrong(`${what}\n${log.join('\n')}`)
  }

  await goTo(newYear)
  for (const [sub, roles] of Object.entries({ ana: ['officers'], tom: ['tool-committee'] })) await people.rememberSignIn(tenant, { sub, email: `${sub}@example.com`, ...justNow(), name: sub, member: true, roles })
  const { id } = await drafts.createDraft(tenant, 'ana', { title: 'Our first documents' })
  await drafts.editDraft(tenant, id, 'ana', (handbook) => firstDocuments(handbook, year))
  await drafts.promote(tenant, id, 'ana')

  const all: Known[] = year.motions.map((motion, index) => ({ motion, uid: `d-${index}` }))
  const ofDraft = (name: string) => all.find(({ status }) => status?.draft?.name === name || status?.corrections?.at(-1)?.draft?.name === name)
  const valueIn = (handbook: Handbook, about: About) => placeOf(handbook, about).value
  const inForce = async () => (await drafts.inForce(tenant)).handbook
  const abouts = (Object.keys(ABOUT) as About[]).filter((about) => year.spending || CASES[about] === undefined)
  const documents = async () => {
    const handbook = await inForce()
    return Object.fromEntries(abouts.map((about) => [about, valueIn(handbook, about)])) as Record<About, number>
  }
  /** Somebody gave the rule for spending other words, so that it no longer goes by its questions, nor its numbers by the names of those. */
  let isReworded = year.spending === 'places'

  /** Nothing goes by what its number was called at the meeting any more. */
  const hasNoName = ({ setting, motion: { about } }: Known): boolean => isReworded && CASES[about] !== undefined && setting === ABOUT[about]

  /** Which comes first: by the days they are from, and of one day by the meetings that they were decided at. */
  const when = ({ motion: { at, on = 0 } }: Known): [number, number] => {
    const { day, hour } = year.meetings[at]
    return [Math.max(on, day), day * 24 + hour]
  }
  const isAfter = (one: Known, other: Known) => {
    const [[day, moment], [its, theirs]] = [when(one), when(other)]
    return day > its || (day === its && moment > theirs)
  }
  const byTurn = (one: Known, other: Known) => (isAfter(one, other) ? 1 : -1)

  /** What the members decided, of one that counts: nothing, where it was not enough, or somebody gave it up. */
  const decided = ({ last, stood, up }: Known): number | undefined => {
    if (!last) return undefined
    if (up || last.corrected?.agreed === false) return stood
    return last.vote === 'enough' ? last.value : undefined
  }
  const hasCome = (one: Known) => when(one)[0] <= today
  /** What the documents should say, once officers have seen to all there is to see to. */
  const wanted = (about: About): number => {
    const last = all.filter((one) => one.motion.about === about && hasCome(one) && decided(one) !== undefined).toSorted(byTurn).at(-1)
    return last ? decided(last)! : START[about]
  }

  const read = async (one: Known) => {
    const { code, body } = await ask(`decisions/${one.uid}`)
    if (code !== 200) wrong(`${one.motion.name} can’t be read: ${code} ${body.message}`)
    one.status = body.status
    return body.status
  }
  /** What its last telling comes to, where minutes put it right. */
  const lastOf = (status: any) => status.corrections?.at(-1) ?? status

  const vote = ({ motion }: Known, telling: Telling) => (telling.corrected ? (motion.tellings.findLast((other) => !other.corrected && other.revision < telling.revision)?.vote ?? 'enough') : telling.vote)
  const heldAt = (at: number) => {
    const { id, day, hour } = year.meetings[at]
    return { heldOn: dayAt(day), meeting: { id, startedAt: new Date(newYear + day * DAY + hour * HOUR).toISOString() }, minutes: `https://meetings.${tenant}/meetings/${id}/minutes` }
  }

  /** Somebody writes a draft of it: with another number than there is by then, and with a sentence of its own. */
  const write = async ({ motion: { name: title, about, on } }: Known, value: number): Promise<NonNullable<Known['written']>> => {
    const is = (await documents())[about]
    const other = [value, ...VALUES[about]].find((one) => one !== is)!
    const sentence = `So it was moved as ${title}.`
    const { id: name } = await drafts.createDraft(tenant, 'ana', { title, effectiveOn: on === undefined ? undefined : dayAt(on) })
    await drafts.editDraft(tenant, name, 'ana', (handbook) => {
      placeOf(handbook, about).value = other
      withSentence(handbook.policies[policyOf(about)], sentence)
    })
    await moveOn()
    await drafts.sendForReview(tenant, name, 'ana', title)
    log.push(`${today} written: ${title}, to be ${other}`)
    return { name, version: (await amendments.amendingOf((await drafts.findDraft(tenant, name))!)).version, value: other, sentence }
  }

  const tell = async (one: Known, sent: Telling) => {
    const { motion, uid, last } = one
    const its = motion.written ? (one.written ??= await write(one, sent.value)) : undefined
    const { revision, corrected } = sent
    const value = its?.value ?? sent.value
    const setting = (one.setting ??= settingOf(motion.about, isReworded))
    const telling = { ...sent, value, vote: vote(one, sent) }
    const before = one.last ? await read(one) : undefined
    const spec = {
      uid,
      revision,
      body: 'membership',
      ...heldAt(motion.at),
      noticedOn: dayAt(year.meetings[motion.at].day - 20),
      motion: { title: motion.name, text: `That it be ${value}.` },
      applies: its ? { kind: 'draft', name: its.name, version: its.version } : { kind: 'setting', setting, value },
      ...(motion.on === undefined || its ? {} : { effectiveOn: dayAt(motion.on) }),
      vote: VOTES[telling.vote],
      ...(corrected ? { corrected: { ...heldAt(corrected.at), vote: corrected.agreed ? VOTES.enough : VOTES.lost } } : {}),
    }
    let answer = await ask('decisions', { apiVersion: 'procedure.fairgarden.org/v1alpha1', kind: 'Decision', spec })
    for (let times = 0; answer.code === 409 && times < 3; times += 1) answer = await ask('decisions', { apiVersion: 'procedure.fairgarden.org/v1alpha1', kind: 'Decision', spec })
    const { code, body } = answer
    log.push(`${today} told: ${motion.name} #${revision} is ${value}, ${telling.vote}${corrected ? `, put right at ${corrected.at}${corrected.agreed ? '' : ', which did not agree'}` : ''} → ${code} ${body.status?.state ?? `${body.reason}: ${body.message}`}`)
    if (code === 201) {
      if (last && last.revision >= revision) wrong(`#${revision} took the place of #${last.revision}`)
      if (!corrected || before?.state !== 'in-force') one.stood = undefined
      else if (lastOf(before).state === 'in-force') one.stood = last!.value
      // It was in force, for whatever reason: how it was counted is no matter by then, and what puts it right has votes of its own.
      one.last = before?.state === 'in-force' ? { ...telling, vote: 'enough' } : telling
      one.up = false
      return
    }
    if (code === 200) {
      if (!last || last.revision < revision) wrong('What was told is not written down')
      return
    }
    const isInForce = before?.state === 'in-force' || before?.state === 'something-else'
    const isAllowed =
      (body.reason === 'Finished' && ((isInForce && (!corrected || telling.vote !== 'enough')) || (corrected && last?.corrected && last.corrected.at > corrected.at))) ||
      // What officers adopted in its place is theirs, and minutes that are put right don't change that.
      (body.reason === 'Finished' && before?.state === 'something-else') ||
      (body.reason === 'NotInForce' && corrected?.agreed === false && !isInForce) ||
      (body.reason === 'MinutesApproved' && one.approved) ||
      (body.reason === 'UnknownSetting' && hasNoName(one))
    if (!isAllowed) wrong(`What was told of ${motion.name} is refused`)
  }

  const approve = async (one: Known) => {
    if (!one.last) return
    const { at } = one.motion.approved!
    const { code, body } = await ask(`decisions/${one.uid}/approval`, { apiVersion: 'procedure.fairgarden.org/v1alpha1', kind: 'DecisionApproval', spec: { ...heldAt(at), revision: 1 } })
    log.push(`${today} the minutes with ${one.motion.name} are approved at ${at} → ${code} ${body.status?.state ?? body.message}`)
    if (code !== 200) wrong('An approval is refused')
    one.approved = true
  }

  const sidesOf = async (name: string, side: 'mine' | 'theirs') => {
    const { conflicts } = await drafts.progressOf((await drafts.findDraft(tenant, name))!)
    return Object.fromEntries(conflicts.map(({ at }) => [at, side]))
  }
  const send = async (name: string) => {
    await drafts.sendForReview(tenant, name, 'ana', 'Sent')
    await decisions.tellVotesOn(tenant, name)
  }
  /** What an officer does: whether that could be done. What is refused changes nothing. */
  const does = async (what: string, doing: () => Promise<unknown>): Promise<boolean> => {
    await moveOn()
    try {
      await doing()
      log.push(`${today} ${what}`)
      return true
    } catch (error) {
      if (!(error instanceof drafts.DraftError)) throw error
      log.push(`${today} ${what}: refused, ${error.code}`)
      return false
    }
  }

  /** Whether something that was to come after it is in force, and nothing has taken the place of that since: its turn is over. */
  const isPast = (one: Known) => all.some((other) => other !== one && other.motion.about === one.motion.about && isAfter(other, one) && other.status?.state === 'in-force' && (!other.status.replaced || (other.written !== undefined && isNow[other.motion.about] === other.written.value)))

  /** The numbers, as they were last looked at. */
  let isNow: Partial<Record<About, number>> = {}

  const adopt = async (name: string) => {
    const one = ofDraft(name)
    const [before, words] = [(isNow = await documents()), wordsIn(await inForce())]
    // Which telling of it that is the draft of: one that is in force by now has nothing left to adopt.
    const { corrections = [], ...first } = one ? await read(one) : {}
    const status = [first, ...corrections].findLast((stands) => stands.draft?.name === name) ?? first
    const theirs = one && (await byThemselves(one, name))
    const wasPast = one !== undefined && isPast(one)
    const done = await does(`adopt ${one?.motion.name ?? name}`, () => drafts.adopt(tenant, name, 'ana'))
    if (!one) return done
    const { about } = one.motion
    const after = await documents()
    for (const other of abouts) if (other !== about && after[other] !== before[other]) wrong(`It changed something else: ${other} is ${after[other]}`)
    if (!one.written && wordsIn(await inForce()) !== words) wrong(`It changed something else: ${words} is ${wordsIn(await inForce())}`)
    if (!done) {
      if (status.state === 'ready') wrong(`${one.motion.name} is ready, and can’t be adopted`)
      return false
    }
    if (status.state !== 'ready' && theirs === undefined) wrong(`${one.motion.name} was adopted, and it was ${status.state}: ${status.missing.join(' ')}`)
    if (after[about] !== (theirs ?? decided(one))) wrong(`${one.motion.name} is ${after[about]}, which nobody decided`)
    // Whoever puts it into force all the same was told what came after it, and it is theirs to say which of the two counts.
    if (wasPast && after[about] !== before[about]) {
      if (!(status.decidedSince?.length > 0)) wrong(`${one.motion.name} was adopted, and nobody was told that something came after it`)
      apart.add(about)
    }
    if (theirs !== undefined && theirs !== decided(one)) {
      if (theirs === one.last!.value && !one.last!.corrected) one.last = { ...one.last!, vote: 'enough' }
      else {
        one.up = true
        apart.add(about)
      }
    }
    return true
  }
  /** Versions that the committee approved: what it looks after, it can change by itself. */
  const approvedByIt = new Set<string>()
  /** Changes that somebody wrote down as voted for, whatever a meeting told of them. */
  const votedByHand = new Set<string>()
  const versionOf = async (name: string) => (await amendments.amendingOf((await drafts.findDraft(tenant, name))!)).version
  const byThemselves = async ({ motion: { about } }: Known, name: string): Promise<number | undefined> => {
    const draft = (await drafts.findDraft(tenant, name))!
    return (about === 'lent' && approvedByIt.has(draft.head!)) || votedByHand.has(await versionOf(name)) ? valueIn((await drafts.progressOf(draft)).merged, about) : undefined
  }
  /** What a committee, or an officer, has said something of by themselves, which no meeting did. */
  const apart = new Set<About>()

  /** Other words for a policy that is in force, and no other number. */
  const reword = async (which: number, side: number) => {
    const policies = Object.keys((await inForce()).policies).filter((id) => POLICIES.includes(id))
    const policy = policies[Math.floor(which * policies.length)]
    const how = (['title', 'notes', 'text'] as const)[Math.floor(side * (policy === policyOf('small') ? 2 : 3))]
    const words = `Reworded on day ${today}, ${Math.floor(which * 1e6)}`
    const before = await documents()
    const isDone = await does(`reword the ${how} of ${policy}`, async () => {
      const { id: name } = await drafts.createDraft(tenant, 'ana', { title: words })
      await drafts.editDraft(tenant, name, 'ana', (handbook) => {
        if (how === 'text') withSentence(handbook.policies[policy], `${words}.`)
        else Object.assign(handbook.policies[policy], { [how]: words })
      })
      await drafts.promote(tenant, name, 'ana')
    })
    if (!isDone) wrong(`Nobody can reword ${policy}`)
    if (policy === policyOf('small')) isReworded = true
    const after = await documents()
    for (const about of abouts) if (after[about] !== before[about]) wrong(`Other words for ${policy} changed a number: ${about} is ${after[about]}`)
  }

  const act = async ({ does: what, which, side }: Act) => {
    if (what === 'reword') return reword(which, side)
    for (const one of all) if (one.last) await read(one)
    const names = [...new Set(all.flatMap(({ status }) => [status?.draft?.name, status && lastOf(status).draft?.name]).filter((name): name is string => name !== undefined))]
    const name = names[Math.floor(which * names.length)]
    if (name === undefined) return
    const one = ofDraft(name)!
    const chosen = side < 0.5 ? 'mine' : 'theirs'
    const about = one.motion.name
    switch (what) {
      case 'adopt':
        await adopt(name)
        break
      case 'give up':
        if (await does(`give up ${about}`, () => drafts.setState(tenant, name, 'ana', 'closed'))) one.up = true
        break
      case 'catch up': {
        const sides = await sidesOf(name, chosen)
        if ((await does(`catch up ${about}, ${chosen}`, () => drafts.catchUp(tenant, name, 'ana', sides))) && chosen === 'theirs' && Object.keys(sides).length > 0) one.up = true
        break
      }
      case 'send':
        await does(`send ${about}`, () => send(name))
        break
      case 'take back':
        await does(`take ${about} out of review`, () => drafts.setState(tenant, name, 'ana', 'open'))
        break
      case 'check':
        await does(`check ${about}`, () => drafts.runChecks(tenant, name))
        break
      case 'approve':
      case 'object': {
        const seen = (await drafts.findDraft(tenant, name))!.head!
        const verdict = what === 'approve' ? 'approve' : 'changes'
        const done = await does(`${what} of ${about}`, () => drafts.review(tenant, name, 'tom', { verdict, body: 'Because.', seen }))
        if (done && what === 'approve') approvedByIt.add(seen)
        break
      }
      case 'put back':
        if (await does(`put back ${about}`, () => drafts.putBackDecided(tenant, name, 'ana', one.uid))) one.up = false
        break
      case 'change': {
        const value = 20 + Math.floor(side * 5)
        await does(`change ${about} to ${value}`, async () => {
          await drafts.editDraft(tenant, name, 'ana', (handbook) => void (placeOf(handbook, one.motion.about).value = value))
          await send(name)
        })
        break
      }
      case 'vote': {
        const { head } = (await drafts.findDraft(tenant, name))!
        // Of the same day as the meeting that decided it, or of today; for it, or against it; and whether or not they know of the other.
        const [heldOn, carried, another] = [side < 0.5 ? dayAt(year.meetings[one.motion.at].day) : dayAt(today), (side * 4) % 2 < 1, (which * 10) % 1 < 0.5]
        const votes = carried ? { inFavor: 9, against: 2 } : { inFavor: 2, against: 9 }
        const done = await does(`write down a vote on ${about} of ${heldOn}, ${carried ? 'for' : 'against'} it`, () => drafts.recordVote(tenant, name, 'ana', { ...votes, heldOn, abstained: 1, entitled: 20, minutes: null, seen: head!, another }))
        if (!done) break
        // What they say of it is theirs, and nothing that a meeting told.
        apart.add(one.motion.about)
        if (carried) votedByHand.add(await versionOf(name))
        break
      }
    }
  }

  /** What officers do who see to everything: each in its turn, until there is nothing left that they can do. */
  const look = async () => {
    const tried = new Set<string>()
    for (let more = true; more; ) {
      more = false
      const told = all.filter(({ last }) => last).toSorted(byTurn)
      for (const one of told) await read(one)
      for (const one of told) {
        const status = lastOf(one.status)
        const name = status.draft?.name
        if (name === undefined || ['adopted', 'closed'].includes(status.draft.state) || one.up) continue
        // Its number has no name any more: somebody has to write what was decided, and does so by themselves.
        if (status.state === 'to-write') {
          if (!hasNoName(one)) wrong(`${one.motion.name} is somebody’s to write, and its number is there`)
          apart.add(one.motion.about)
          continue
        }
        const once = (what: string): boolean => !tried.has(`${what} ${name}`) && Boolean(tried.add(`${what} ${name}`))
        const isOver = isPast(one)
        if (status.state === 'ready') {
          if (!once('adopt')) wrong(`${one.motion.name} is ready again and again`)
          if (isOver) {
            if ((await documents())[one.motion.about] !== decided(one) && !(status.decidedSince?.length > 0)) wrong(`${one.motion.name} can be put into force, and nobody is told that something came after it`)
            await does(`give up ${one.motion.name}, whose turn is over`, () => drafts.setState(tenant, name, 'ana', 'closed'))
            one.up = true
          } else await adopt(name)
          more = true
          break
        }
        const draft = (await drafts.findDraft(tenant, name))!
        // What is not saved is seen to first, as its page says: nothing catches up with that in it.
        if (draft.working && once('save')) {
          await does(`save ${one.motion.name}`, () => drafts.saveVersion(tenant, name, 'ana', { message: 'Saved' }))
          more = true
          break
        }
        const { conflicts } = await drafts.progressOf(draft)
        if (conflicts.length > 0 && once('catch up')) {
          const side = isOver ? 'theirs' : 'mine'
          await does(`go on with ${one.motion.name}, ${side}`, async () => {
            await drafts.catchUp(tenant, name, 'ana', await sidesOf(name, side))
            if (side === 'mine') await send(name)
          })
          if (isOver) one.up = true
          more = true
          break
        }
        if (status.missing.some((reason: string) => reason.includes('by hand as well')) && once('settle')) {
          const { vote } = await drafts.progressOf(draft)
          await does(`say of ${one.motion.name} that they are one vote`, () => drafts.settleVotes(tenant, name, 'ana', { seen: draft.head!, beside: { meeting: vote!.meeting!.id, revision: vote!.revision ?? 0 }, counts: 'told' }))
          more = true
          break
        }
        const isOther = status.missing.some((reason: string) => reason.startsWith('The draft says something else'))
        if (isOther && once('put back')) {
          await does(`put back ${one.motion.name}`, async () => {
            await drafts.putBackDecided(tenant, name, 'ana', one.uid)
            await send(name)
          })
          more = true
          break
        }
        if (status.draft.state === 'open' && once('send')) {
          await does(`send ${one.motion.name}`, () => send(name))
          more = true
          break
        }
        if (status.missing.some((reason: string) => reason.startsWith('The checks')) && once('check')) {
          await does(`check ${one.motion.name}`, () => drafts.runChecks(tenant, name))
          more = true
          break
        }
      }
    }
  }

  /** What has to be so, whoever did what. */
  const verify = async () => {
    const [is, now] = [(isNow = await documents()), await inForce()]
    for (const one of all) {
      if (!one.last) continue
      const { name, about } = one.motion
      const status = await read(one)
      const last = lastOf(status)
      const says = is[about]
      log.push(`${today} ${name}: ${[status, ...(status.corrections ?? [])].map(({ state, missing, replaced }: any) => [state, replaced && `replaced by ${replaced.title}`, ...missing].filter(Boolean).join(' ')).join(' / ')}`)
      for (const { state, missing } of [status, ...(status.corrections ?? [])]) {
        if (state !== 'in-force' && state !== 'ready' && missing.length === 0) wrong(`${name} is ${state}, and nobody is told why`)
        if (missing.some((reason: string) => NO_REASON.some((none) => reason.includes(none)))) wrong(`${name} has no better reason than that`)
      }
      if (status.state === 'in-force') {
        const value = last.state === 'in-force' && last !== status ? one.last.value : (one.stood ?? one.last.value)
        // Whatever it changed, one by one, and what is told of all that together.
        const holds = [says === value, ...(one.written ? [sentenceIn(now, about) === one.written.sentence] : [])]
        const so = holds.every(Boolean) ? 'all' : holds.some(Boolean) ? 'in part' : 'not'
        const said = !status.replaced ? 'all' : status.replaced.partly ? 'in part' : 'not'
        if (!status.differs && so !== said) wrong(`${name} is said to be ${said} in force, as ${value}, and it is ${so}: ${says}${one.written ? `, “${sentenceIn(now, about)}”` : ''}`)
      }
      const value = decided(one)
      if (last.state === 'ready') {
        if (value === undefined && (await byThemselves(one, last.draft.name)) === undefined) wrong(`${name} is ready, and was not decided`)
        if (!hasCome(one)) wrong(`${name} is ready before its day`)
        const { merged } = await drafts.progressOf((await drafts.findDraft(tenant, last.draft.name))!)
        if (valueIn(merged, about) !== one.last.value) wrong(`${name} is ready, and would make it ${valueIn(merged, about)}`)
      }
      if (value !== undefined && !one.up && last.state === 'given-up' && last === status) wrong(`${name} was decided, and is given up by nobody`)
    }
  }

  const days = daysOf(year)
  for (const day of days) {
    today = day
    await goTo(newYear + day * DAY + 22 * HOUR)
    const due = all.flatMap((one) => one.motion.tellings.filter((telling) => telling.days.includes(day)).map((telling) => ({ one, telling, turn: shuffled() })))
    for (const { one, telling } of due.toSorted((left, right) => left.turn - right.turn)) {
      await moveOn()
      await tell(one, telling)
    }
    for (const one of all) if (one.motion.approved?.day === day) await approve(one)
    for (const does of year.acts.filter((one) => one.day === day)) await act(does)
    const isLast = day === days.at(-1)
    const areThere = year.officers === 'diligent' || (year.officers === 'late' && isLast)
    if (areThere) await look()
    await verify()
    if (!areThere) continue
    const is = await documents()
    for (const about of abouts) if (!apart.has(about) && is[about] !== wanted(about)) wrong(`${about} is ${is[about]}, and they decided ${wanted(about)}`)
  }
}

/** What goes wrong in it, if anything does. */
const wrongIn = async (year: Year): Promise<string | undefined> => {
  try {
    await play(year)
    return undefined
  } catch (error) {
    if (error instanceof Wrong) return error.message
    return `${(error as Error).stack ?? String(error)}`
  }
}

/** The same with as little in it as still goes wrong. */
const least = async (year: Year, found: string): Promise<{ year: Year; found: string }> => {
  for (const less of lessOf(year)) {
    const still = await wrongIn(less)
    if (still !== undefined) return least(less, still)
  }
  return { year, found }
}

beforeAll(async () => {
  await database.pool.query("create table the_time (now timestamptz not null); insert into the_time values (now()); create function its_now() returns timestamptz language sql stable as 'select now from the_time'")
  const { rows } = await database.pool.query("select table_name, column_name from information_schema.columns where table_name like 'procedure_%' and column_default = 'now()'")
  for (const { table_name, column_name } of rows) await database.pool.query(`alter table ${table_name} alter column ${column_name} set default its_now()`)
  vi.useFakeTimers({ toFake: ['Date'], now: begins })
  drafts = await import('@fairgarden/procedure/lib/drafts')
  decisions = await import('@fairgarden/procedure/lib/meeting-decisions')
  people = await import('@fairgarden/procedure/lib/people')
  amendments = await import('@fairgarden/procedure/lib/amendments')
  model = await import('@fairgarden/procedure/lib/handbook/model')
}, 60_000)

afterAll(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
  vi.unstubAllEnvs()
})

/** The share of one of those files. */
export const playYears = (file: 1 | 2 | 3 | 4): void => {
  const alone = process.env.YEAR ? (JSON.parse(process.env.YEAR) as Year) : undefined
  describe.skipIf(alone && file !== 1)('whatever happens in a year', () => {
    it('has the documents say what was decided, or somebody be asked, and told why', { timeout: 1_800_000 + YEARS * 10_000 }, async () => {
      const seeds = Array.from({ length: YEARS }, (_, nth) => SEED + nth).filter((_, nth) => nth % FILES === file - 1)
      for (const year of alone ? [alone] : seeds.map(yearOf)) {
        const found = await wrongIn(year)
        if (found === undefined) continue
        const smallest = await least(year, found)
        expect.fail(`The year of ${year.seed}: ${smallest.found}\n${JSON.stringify(smallest.year)}`)
      }
    })
  })
}
