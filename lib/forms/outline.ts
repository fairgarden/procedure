import {
  JOINING,
  BodyRef,
  CHOSEN,
  CommitteeDay,
  Day,
  decides,
  Id,
  idFrom,
  isTimeZone,
  MONTHS,
  policiesHeld,
  policiesIn,
  TimeOfDay,
  type Article,
  type Chapter,
  type Committee,
  type Handbook,
  type Month,
  type Policy,
  type PolicyKind,
  type Position,
  type Procedure,
  type Section,
  type StepPolicy,
  type Topic,
} from '../handbook/model.ts'
import { isBinding } from '../handbook/bindings.ts'
import { boardAs, directorsAsLed } from '../handbook/basics.ts'
import { answerAsLed } from '../handbook/basics/board.ts'
import { hasBoard, headsSit, isElected, LEADS, officerSeats, seatDirectors, setLeads } from '../handbook/bodies.ts'
import { committeesNow, createCommittee, makeBy, relist } from '../handbook/committee-list.ts'
import { headingTitles } from '../handbook/headings.ts'
import { headAsWas, headTitle, listOf, LISTS_OF, madeByOn, onList } from '../handbook/committee-names.ts'
import { BOARD_ADOPTS, LONGEST_NAME, MEMBERS_ADOPT, ON_LIST } from '../handbook/limits.ts'
import { sessionOf } from '../handbook/library/our-programs.ts'
import { startingDay } from '../handbook/meeting-days.ts'
import { everywhere } from '../handbook/naming.ts'
import { chapterOf, homesOf, type Place } from '../handbook/placement.ts'
import { carried } from '../handbook/passages.ts'
import { isInASeason, minutesOn, monthsFrom, OFTEN_PICKED, OFTENER_PICKED, stepOf, USUAL_SEASON } from '../handbook/regular-days.ts'
import { inRepository, isFixed } from '../handbook/repository.ts'
import { list, nextId, number, optional, rearrange, row, rows, text, type Fields, type Intent, readShare } from './fields.ts'
import { newPolicy } from './policy.ts'

/**
 * The other editors' forms: a procedure's steps, the bylaws' articles, and
 * the P&P's chapters. And putting a thing in its place, wherever one is made.
 */

/*
 * Making and placing.
 */

/** Where a new policy goes: into a chapter of the P&P, or as a section of an article of the bylaws. */
export type Where = { place: 'pnp'; chapter: Id } | { place: 'bylaws'; article: Id }

const policyIds = (handbook: Handbook) => Object.keys(handbook.policies)

/** Some words without one of the policies read from them, or from a passage of them. */
const without = <T extends Pick<Section, 'policy' | 'also' | 'passages'>>(words: T, policy: Id): T => {
  const { policy: own, also, passages, ...rest } = words
  const left = also?.filter((id) => id !== policy)
  return {
    ...rest,
    ...(own && own !== policy ? { policy: own } : {}),
    ...(left?.length ? { also: left } : {}),
    ...(passages ? { passages: passages.map((passage) => without({ ...passage, passages: undefined }, policy)).map(({ passages: _none, ...passage }) => passage) } : {}),
  } as T
}

/** Take a policy out of every place it is printed. */
const displace = (handbook: Handbook, policy: Id): void => {
  for (const chapter of handbook.pnp.chapters) chapter.policies = chapter.policies.filter((id) => id !== policy)
  for (const article of handbook.bylaws.articles) {
    article.sections = article.sections.flatMap((section) => {
      if (!policiesIn(section).includes(policy)) return [section]
      // A section with words of its own keeps them, and whatever else is read from them.
      const rest = without(section, policy)
      return rest.text ? [rest] : []
    })
  }
}

export const placePolicy = (handbook: Handbook, policy: Id, where: Where): void => {
  displace(handbook, policy)
  if (where.place === 'pnp') {
    handbook.pnp.chapters.find(({ id }) => id === where.chapter)?.policies.push(policy)
    return
  }
  const article = handbook.bylaws.articles.find(({ id }) => id === where.article)
  if (!article) return
  const { title } = handbook.policies[policy]
  article.sections.push({ id: idFrom(title, article.sections.map(({ id }) => id), 'section'), title, policy })
}

export const addArticle = (handbook: Handbook, title: string): Article => {
  const { articles } = handbook.bylaws
  const article = { id: idFrom(title, articles.map(({ id }) => id), 'article'), title, sections: [] }
  articles.push(article)
  return article
}

export const addChapter = (handbook: Handbook, title: string): Chapter => {
  const { chapters } = handbook.pnp
  const chapter: Chapter = { id: idFrom(title, chapters.map(({ id }) => id), 'chapter'), title, procedures: [], policies: [] }
  chapters.push(chapter)
  return chapter
}

export const addPolicy = (
  handbook: Handbook,
  { title, kind, topic, where }: { title: string; kind: PolicyKind; topic?: Topic; where: Where }
): Policy => {
  const policy = newPolicy(idFrom(title, policyIds(handbook), 'policy'), title, kind, topic)
  handbook.policies[policy.id] = policy
  placePolicy(handbook, policy.id, where)
  return policy
}

export const removePolicy = (handbook: Handbook, policy: Id): void => {
  displace(handbook, policy)
  for (const procedure of Object.values(handbook.procedures)) {
    for (const step of procedure.steps) step.policies = step.policies.filter((used) => used.policy !== policy)
  }
  delete handbook.policies[policy]
}

export const addProcedure = (handbook: Handbook, { title, chapter }: { title: string; chapter: Id }): Procedure => {
  const id = idFrom(title, Object.keys(handbook.procedures), 'procedure')
  const procedure: Procedure = { id, title, steps: [] }
  handbook.procedures[id] = procedure
  handbook.pnp.chapters.find((candidate) => candidate.id === chapter)?.procedures.push(id)
  return procedure
}

export const removeProcedure = (handbook: Handbook, procedure: Id): void => {
  for (const chapter of handbook.pnp.chapters) chapter.procedures = chapter.procedures.filter((id) => id !== procedure)
  delete handbook.procedures[procedure]
}

/** Changes `handbook`: what a program is called, what it is, and which committee runs it. */
export const readProgram = (handbook: Handbook, program: Id, fields: Fields): void => {
  const chapter = handbook.pnp.chapters.find(({ id }) => id === program)
  if (!chapter) return
  const [title, intro, owner] = [text(fields.title), optional(fields.intro), text(fields.owner)]
  // What it runs by goes by the name as well, where nobody said what one of them is called.
  if (title && title !== chapter.title) {
    const change = (text: string) => text.replaceAll(sessionOf(chapter.title), () => sessionOf(title))
    for (const id of policiesHeld(chapter)) if (!isFixed(handbook, { kind: 'policies', id })) handbook.policies[id] = everywhere(handbook.policies[id], change)
    for (const id of chapter.procedures) if (!isFixed(handbook, { kind: 'procedures', id })) handbook.procedures[id] = everywhere(handbook.procedures[id], change)
    chapter.title = title
  }
  if (intro) chapter.intro = intro
  else delete chapter.intro
  if (Object.hasOwn(handbook.committees, owner)) chapter.owner = owner
  else delete chapter.owner
}

/** Whether a policy goes by another, or holds somebody to it. */
const goesBy = (policy: Policy, other: Id): boolean =>
  (decides(policy) && policy.facts.some((fact) => fact.type === 'yes-no' && fact.policy === other)) ||
  (policy.kind === 'choice' && policy.outcomes.some(({ authority }) => authority === `policy:${other}`)) ||
  (isBinding(policy) && policy.binds.to.includes(`policies/${other}`))

/** What is on a program's form. */
export const programIn = ({ pnp }: Pick<Handbook, 'pnp'>, program: Id) => {
  const chapter = pnp.chapters.find(({ id }) => id === program)
  return chapter && { title: chapter.title, intro: chapter.intro, owner: chapter.owner }
}

/**
 * Changes `handbook`: a program is over, and what it ran by goes with it. A
 * policy that something else goes by stays, with what goes by it.
 */
export const endProgram = (handbook: Handbook, program: Id): void => {
  const chapter = handbook.pnp.chapters.find(({ id }) => id === program)
  if (!chapter) return
  for (const id of chapter.procedures) removeProcedure(handbook, id)
  const held = policiesHeld(chapter)
  const homes = homesOf(handbook)
  // Where each that stays goes: with a procedure that goes by it, or another policy; and one that stays keeps what it goes by itself.
  const stays = new Map<Id, Id>()
  const homeOf = (id: Id): Id | undefined => {
    const procedure = Object.values(handbook.procedures).find(({ steps, carriesOut }) => carriesOut?.policy === id || steps.some(({ policies }) => policies.some(({ policy }) => policy === id)))
    const its = procedure && handbook.pnp.chapters.find(({ procedures }) => procedures.includes(procedure.id))
    if (its) return its.id
    for (const user of Object.values(handbook.policies)) {
      if (user.id === id || !goesBy(user, id)) continue
      if (held.includes(user.id)) {
        if (stays.has(user.id)) return stays.get(user.id)
        continue
      }
      // What the bylaws go by is no change to them: it is kept where it was, and that is no program any more.
      return homes.get(user.id)?.place === 'pnp' ? homes.get(user.id)!.part : program
    }
    return undefined
  }
  for (let left = [...held], more = true; more; left = left.filter((id) => !stays.has(id))) {
    more = false
    for (const id of left) {
      const home = homeOf(id)
      if (home === undefined) continue
      stays.set(id, home)
      more = true
    }
  }
  for (const id of held) if (!stays.has(id)) removePolicy(handbook, id)
  const own = held.filter((id) => stays.get(id) === program)
  for (const id of held) if (stays.has(id) && !own.includes(id)) placePolicy(handbook, id, { place: 'pnp', chapter: stays.get(id)! })
  if (own.length > 0) {
    const { id, title, owner } = chapter
    handbook.pnp.chapters = handbook.pnp.chapters.map((one) => (one === chapter ? { id, title, ...(owner ? { owner } : {}), procedures: [], policies: own } : one))
    return
  }
  handbook.pnp.chapters = handbook.pnp.chapters.filter(({ id }) => id !== program)
}

/**
 * Move a policy to the bylaws, or out of them, by the place alone: into the
 * first article about its topic, or a new one named for it; or into a chapter
 * that uses it.
 */
export const movePolicy = (handbook: Handbook, policy: Id, to: Place, title: string): void => {
  const moving = handbook.policies[policy]
  if (!moving) return
  const ours = <T extends { id: Id }>(kind: 'articles' | 'chapters', things: readonly T[]) => things.filter(({ id }) => !isFixed(handbook, { kind, id }))
  if (to === 'bylaws') {
    const homes = homesOf(handbook)
    const fellow = Object.values(handbook.policies).find(
      ({ id, topic }) => id !== policy && topic === moving.topic && homes.get(id)?.place === 'bylaws'
    )
    const article =
      ours('articles', handbook.bylaws.articles).find(({ id }) => fellow && id === homes.get(fellow.id)!.part) ??
      ours('articles', handbook.bylaws.articles).find((candidate) => candidate.title === title) ??
      addArticle(handbook, title)
    placePolicy(handbook, policy, { place: 'bylaws', article: article.id })
    return
  }
  const user = Object.values(handbook.procedures).find(({ steps }) => steps.some((step) => step.policies.some((used) => used.policy === policy)))
  const chapter =
    ours('chapters', handbook.pnp.chapters).find(({ id }) => user && id === chapterOf(handbook, user.id)?.id) ??
    ours('chapters', handbook.pnp.chapters).find((candidate) => candidate.title === title) ??
    addChapter(handbook, title)
  placePolicy(handbook, policy, { place: 'pnp', chapter: chapter.id })
}

/*
 * Procedures.
 */

/**
 * The procedure the form describes, after what its button does. A step's new
 * policy is made, and placed in the procedure's chapter, by the caller, which
 * has the rest of the documents: see `wantedPolicy`.
 */
export const readProcedure = (before: Procedure, fields: Fields, { verb, path }: Intent): Procedure => {
  const procedure: Procedure = {
    id: before.id,
    title: text(fields.title),
    purpose: optional(fields.purpose),
    trigger: optional(fields.trigger),
    outcome: optional(fields.outcome),
    // What is not on the form is not for it to lose.
    ...(before.covers ? { covers: before.covers } : {}),
    ...(before.from ? { from: before.from } : {}),
    steps: rows(fields.steps).map((step, index) => ({
      id: text(step.id) || `step-${index + 1}`,
      actor: text(step.actor),
      // A line of its own, however many it was typed on.
      action: text(step.action).replace(/\s*\n\s*/g, ' '),
      details: optional(step.details),
      policies: rows(step.policies).map(
        (used): StepPolicy => ({ policy: text(used.policy), otherwise: optional(used.otherwise), goTo: optional(used.goTo) })
      ),
    })),
  }
  const [name, index, inner, at] = [path[0], Number(path[1]), path[2], Number(path[3])]
  if (name !== 'steps') return procedure
  const step = procedure.steps[index]
  if (verb === 'add' && path.length === 1) {
    // Whoever did the last thing most often does the next.
    procedure.steps.push({ id: nextId('step', before.steps.concat(procedure.steps)), actor: procedure.steps.at(-1)?.actor ?? '', action: '', policies: [] })
  } else if (step && inner === 'policies') {
    if (verb === 'remove') step.policies = rearrange(step.policies, verb, at)
    if (verb === 'use') {
      const policy = text(row(rows(fields.steps)[index]?.use).policy)
      if (policy && !step.policies.some((used) => used.policy === policy)) step.policies.push({ policy })
    }
  } else if (step) {
    procedure.steps = rearrange(procedure.steps, verb, index)
    if (verb === 'remove') {
      for (const { policies } of procedure.steps) for (const used of policies) if (used.goTo === step.id) delete used.goTo
    }
  }
  return procedure
}

/** The policy a step was given a title for: `write:steps.2`. */
export const wantedPolicy = (fields: Fields, { verb, path }: Intent): { step: number; title: string; kind: PolicyKind } | undefined => {
  if (verb !== 'write' || path[0] !== 'steps') return undefined
  const step = Number(path[1])
  const wanted = row(rows(fields.steps)[step]?.write)
  const title = text(wanted.title)
  const kind = text(wanted.kind)
  return title ? { step, title, kind: kind === 'choice' || kind === 'statement' ? kind : 'permission' } : undefined
}

/*
 * The bylaws.
 */

const A_TENTH = { numerator: 1, denominator: 10 }
const HALF = { numerator: 1, denominator: 2 }
const AT_MEETING = new Set(['as-sent', 'within'])

export const readBylaws = (before: Handbook['bylaws'], fields: Fields, { verb, path }: Intent): Handbook['bylaws'] => {
  const changes = row(fields.changes)
  // Which of the basics a section settles, and what more is read from its words, is not on the form, and is not for it to lose.
  const sectionsBefore = new Map<string, Section>(before.articles.flatMap(({ id, sections }) => sections.map((section) => [`${id}/${section.id}`, section] as const)))
  const kept = (id: string, words: string | undefined): Partial<Section> => {
    const was = sectionsBefore.get(id)
    if (!was) return {}
    const { passages, loose } = carried(was.text, words, was.passages)
    // Without words, only its own policy is left to print: the others are in no place, which the checks say.
    const also = words === undefined ? [] : [...(was.also ?? []), ...loose]
    return { ...(was.covers ? { covers: was.covers } : {}), ...(also.length > 0 ? { also } : {}), ...(passages.length > 0 ? { passages } : {}) }
  }
  const sources = new Map(before.articles.flatMap(({ id, from }) => (from ? [[id, { from }] as const] : [])))
  const bylaws: Handbook['bylaws'] = {
    articles: rows(fields.articles).map((article, a) => ({
      ...sources.get(text(article.id)),
      id: text(article.id) || `article-${a + 1}`,
      title: text(article.title),
      sections: rows(article.sections).map((section, s) => ({
        ...kept(`${text(article.id)}/${text(section.id)}`, optional(section.text)),
        id: text(section.id) || `section-${s + 1}`,
        title: text(section.title),
        text: optional(section.text),
        policy: optional(section.policy),
      })),
    })),
    changes: {
      noticeDays: Math.min(365, Math.max(0, Math.round(number(changes.noticeDays) ?? before.changes.noticeDays))),
      votes: {
        ...(readShare(row(changes.votes), before.changes.votes) ?? { numerator: before.changes.votes.numerator, denominator: before.changes.votes.denominator }),
        atLeast: text(row(changes.votes).rule) === 'at-least',
        // Of whom, as it was: the editor does not ask.
        ...(before.changes.votes.of ? { of: before.changes.votes.of } : {}),
      },
      ...(text(changes.quorate) === 'yes'
        ? { quorum: readShare(row(changes.quorum), before.changes.quorum ?? A_TENTH) ?? before.changes.quorum ?? A_TENTH }
        : {}),
      ...(text(changes.unannounced) === 'yes' ? { withoutNotice: readShare(row(changes.withoutNotice), before.changes.withoutNotice ?? HALF) ?? before.changes.withoutNotice ?? HALF } : {}),
      // Which of their sections sets it is not on the form either.
      ...(before.changes.setIn ? { setIn: before.changes.setIn } : {}),
      // Left as it is, where nobody has answered it, and nothing is said for them.
      ...(AT_MEETING.has(text(changes.atMeeting)) ? { atMeeting: text(changes.atMeeting) as 'as-sent' | 'within' } : before.changes.atMeeting ? { atMeeting: before.changes.atMeeting } : {}),
      ...(optional(changes.consent) ? { consent: optional(changes.consent)!.replace(/\s+/g, ' ').slice(0, LONGEST_NAME).trim() } : {}),
    },
  }
  if (path[0] !== 'articles') return bylaws
  const [index, inner, at] = [Number(path[1]), path[2], Number(path[3])]
  const article = bylaws.articles[index]
  if (path.length === 1 && verb === 'add') bylaws.articles.push({ id: nextId('article', before.articles.concat(bylaws.articles)), title: '', sections: [] })
  else if (article && inner === 'sections') {
    if (verb === 'add') article.sections.push({ id: nextId('section', article.sections), title: '' })
    else article.sections = rearrange(article.sections, verb, at)
  } else if (article) bylaws.articles = rearrange(bylaws.articles, verb, index)
  return bylaws
}

/*
 * The P&P's outline.
 */

/** Changes `handbook`: what the organization is called, its chapters, what is in which, and which committee looks after each. */
export const readOutline = (handbook: Handbook, fields: Fields, { verb, path }: Intent): void => {
  const organization = row(fields.organization)
  handbook.organization = {
    ...handbook.organization,
    name: text(organization.name),
    currency: /^[A-Z]{3}$/.test(text(organization.currency)) ? text(organization.currency) : handbook.organization.currency,
  }
  const zone = text(organization.timeZone)
  if (zone && isTimeZone(zone)) handbook.organization.timeZone = zone
  const approvals = number(row(fields.changes).approvals)
  if (approvals !== undefined) handbook.pnp.changes = { ...handbook.pnp.changes, approvals: Math.min(20, Math.max(1, Math.round(approvals))) }
  const referred = text(row(fields.changes).referred)
  if (referred) {
    const { referredDecide: _before, ...changes } = handbook.pnp.changes
    handbook.pnp.changes = referred === 'decide' ? { ...changes, referredDecide: true } : changes
  }

  const before = handbook.pnp.chapters
  let chapters: Chapter[] = rows(fields.chapters).flatMap((chapter) => {
    const was = before.find(({ id }) => id === text(chapter.id))
    if (!was) return []
    const owner = optional(chapter.owner)
    const { program: _program, ...is } = was
    return [
      {
        ...is,
        ...(text(chapter.program) === 'yes' ? { program: true as const } : {}),
        title: text(chapter.title),
        intro: optional(chapter.intro),
        // The members' or the board's to adopt, whichever committee looks after it otherwise.
        ...(owner === MEMBERS_ADOPT || owner === BOARD_ADOPTS ? {} : { owner: owner && handbook.committees[owner] ? owner : undefined }),
      },
    ]
  })

  const [index, inner, at] = [Number(path[1]), path[2], Number(path[3])]
  if (path[0] === 'chapters') {
    const chapter = chapters[index]
    if (chapter && (inner === 'procedures' || inner === 'policies')) {
      if (verb === 'up' || verb === 'down') chapter[inner] = rearrange(chapter[inner], verb, at)
    } else if (chapter && verb === 'remove') {
      // Only an empty one: what is in it has to go somewhere first.
      if (chapter.procedures.length === 0 && chapter.policies.length === 0 && !chapter.parts?.length) chapters = rearrange(chapters, verb, index)
    } else chapters = rearrange(chapters, verb, index)
  }
  // What was moved to another chapter goes to the end of it.
  const moves = row(fields.moves)
  for (const kind of ['procedures', 'policies'] as const) {
    for (const [id, to] of Object.entries(row(moves[kind]))) {
      const from = chapters.find((chapter) => chapter[kind].includes(id))
      const into = chapters.find((chapter) => chapter.id === to)
      if (!from || !into || from === into) continue
      from[kind] = from[kind].filter((item) => item !== id)
      into[kind].push(id)
    }
  }
  handbook.pnp.chapters = chapters
  const adopts = new Map<string, Chapter['adoptedBy']>(rows(fields.chapters).map(({ id, owner }) => [text(id), text(owner) === MEMBERS_ADOPT ? 'membership' : text(owner) === BOARD_ADOPTS && hasBoard(handbook.organization) ? 'board' : undefined]))
  for (const chapter of chapters.filter(({ id }) => !isFixed(handbook, { kind: 'chapters', id }))) adoptedAs(handbook, chapter, adopts.get(chapter.id))

  const wanted = row(fields.wanted)
  if (verb === 'add' && path[0] === 'chapters' && text(wanted.chapter)) addChapter(handbook, text(wanted.chapter))
}

/*
 * Positions and committees.
 */

/**
 * Changes `handbook`: a chapter is the members' to adopt, or the board's, or
 * neither's. The members' come first, where the documents keep them: see `chaptersInOrder`.
 */
export const adoptedAs = (handbook: Handbook, chapter: Chapter, by: Chapter['adoptedBy']): Chapter => {
  const was = chapter.adoptedBy
  if (was === by) return chapter
  if (by) chapter.adoptedBy = by
  else delete chapter.adoptedBy
  // The board's are among those that nobody in particular adopts.
  if (was !== 'membership' && by !== 'membership') return chapter
  const { chapters } = handbook.pnp
  chapters.splice(chapters.indexOf(chapter), 1)
  // Never among the repository's, whose own words name one another by number.
  chapters.splice(chapters.findLastIndex((other) => other.adoptedBy === 'membership' || inRepository(handbook, { kind: 'chapters', id: other.id })) + 1, 0, chapter)
  return chapter
}

/**
 * A committee, and a head for it, who chairs its meetings and keeps its
 * minutes. What makes it, and any seat its head has besides, is said where it
 * is: see `committee-list.ts`.
 */
export const addCommittee = (handbook: Handbook, name: string): Committee => {
  const id = idFrom(name, [...Object.keys(handbook.committees), ...Object.keys(handbook.positions)], 'committee')
  handbook.committees[id] = { id, name }
  const head = addPosition(handbook, headTitle(name), [`committee:${id}`])
  handbook.committees[id].head = head
  return handbook.committees[id]
}

/** Changes `handbook`: there is no such committee any more, and no position whose only seat was on it. */
export const removeCommittee = (handbook: Handbook, id: Id): void => {
  const { head } = handbook.committees[id]
  delete handbook.committees[id]
  for (const chapter of handbook.pnp.chapters) if (chapter.owner === id) delete chapter.owner
  for (const position of Object.values(handbook.positions)) {
    if (!position.on.includes(`committee:${id}`)) continue
    position.on = position.on.filter((body) => body !== `committee:${id}`)
    // A head of nothing sits nowhere; anybody else who was on it keeps whatever other seat they have.
    const onlyHeaded = position.id === head && headsSit(handbook) && !isElected(position) && position.on.every((body) => body === 'executive')
    if (position.on.length === 0 || onlyHeaded) delete handbook.positions[position.id]
  }
}

export const addPosition = (handbook: Handbook, title: string, on: BodyRef[]): Id => {
  // One name for one thing: the service that assigns people knows positions and committees by these alone.
  const id = idFrom(title, [...Object.keys(handbook.positions), ...Object.keys(handbook.committees)], 'position')
  handbook.positions[id] = { id, title, on }
  return id
}

/** What is on the form of positions and committees: see `seen` in `drafts.ts`. */
export const structureIn = ({ positions, committees, organization: { leads, board, executive } }: Handbook) => ({ positions, committees, leads, board, executive })

/** The head of each committee, and whether they have a seat on the executive committee. */
const headsOf = ({ committees, positions }: Handbook): { id: Id; head?: Id; seated: boolean }[] =>
  Object.values(committees).map(({ id, head }) => ({ id, head, seated: Boolean(head && positions[head]?.on.includes('executive')) }))

/**
 * Changes `handbook`, where the head of each committee sits on the executive
 * committee: that is whoever heads it now, and not who did. An officer sits on
 * it whatever they head, and so does somebody elected to it.
 */
const passSeats = (handbook: Handbook, before: ReturnType<typeof headsOf>): void => {
  if (!headsSit(handbook)) return
  const heads = new Set(Object.values(handbook.committees).map(({ head }) => head))
  const changeable = (id: Id | undefined): Position | undefined => (id && Object.hasOwn(handbook.positions, id) && !isFixed(handbook, { kind: 'positions', id }) ? handbook.positions[id] : undefined)
  for (const { id, head: was, seated } of before) {
    const head = Object.hasOwn(handbook.committees, id) ? handbook.committees[id].head : undefined
    if (!was || !seated || was === head) continue
    const [left, next] = [changeable(was), changeable(head)]
    if (left && !heads.has(was) && !isElected(left) && !left.on.includes('officers')) left.on = left.on.filter((body) => body !== 'executive')
    if (next && !next.on.some((body) => body === 'executive' || body === 'officers')) next.on.push('executive')
  }
}

const OFTEN = Object.keys({ ...OFTENER_PICKED, ...OFTEN_PICKED }) as CommitteeDay['often'][]

/** The months a committee meets in, as the form says them: none, where it is all year. Those it has stay where the form says nothing of them, or that they were picked by hand. */
const readMonths = (fields: Fields, often: CommitteeDay['often'], now: CommitteeDay['months']): Month[] | undefined => {
  if (fields.year === 'all') return undefined
  if (fields.year !== 'some' || !isInASeason(often)) return now
  const [first, last] = [fields['first-month'], fields['last-month']].map((month) => MONTHS.find((each) => each === month))
  // Which two are asked once it is said that there are some: with the next save, starting from the usual ones.
  const months = monthsFrom(first ?? USUAL_SEASON[0], last ?? USUAL_SEASON[1], stepOf(often))
  return months.length === MONTHS.length ? undefined : months
}

/**
 * When a committee meets, as the form says it: on no regular day, or as often
 * as was picked. The day comes with the next save, once there is one: it
 * starts from what was typed, or else from a day that is free.
 */
const readMeets = (handbook: Handbook, fields: Fields, was: Committee['meets']): Committee['meets'] => {
  const often = OFTEN.find((each) => each === fields.often)
  if (!often) return undefined
  if (fields.day === undefined) return startingDay(handbook, often, was)
  const [starts, lasts] = [text(fields.starts), Number(text(fields.lasts))]
  const typed = { ...(was ?? { often }), week: fields.week, day: fields.day, starts: starts || undefined, ends: TimeOfDay.safeParse(starts).success && lasts > 0 ? minutesOn(starts, lasts) : undefined }
  const { months: now, ...day } = startingDay(handbook, often, CommitteeDay.safeParse(typed).data ?? was)
  const months = readMonths(fields, often, now)
  return months ? { ...day, months } : day
}

/** Changes `handbook`: the positions there are and what each sits on, and the committees. Who holds one is nowhere in it. */
export const readStructure = (handbook: Handbook, fields: Fields, { verb, path }: Intent): void => {
  // Those the repository has are not on the form, and stay as they are.
  const fixed = <T>(kind: 'committees' | 'positions', things: Record<Id, T>) => Object.fromEntries(Object.entries(things).filter(([id]) => isFixed(handbook, { kind, id })))
  const changeable = (kind: 'committees' | 'positions') => Object.keys(handbook[kind]).filter((id) => !isFixed(handbook, { kind, id }))
  const sections = headingTitles(handbook)
  // Whose it is, and whether it is for one job: by the list it is said to be on. One the bylaws make now is the organization's.
  const made = ({ madeBy }: Fields, was: Committee): Pick<Committee, 'of' | 'taskForce'> => {
    const wanted = text(madeBy)
    if (!wanted || wanted === was.setIn || (wanted.startsWith('bylaws/') && !sections.has(wanted))) return { of: was.of, taskForce: was.taskForce }
    const { of, taskForce } = onList(LISTS_OF.find((each) => ON_LIST[each] === wanted) ?? 'members')
    return { of: of && hasBoard(handbook.organization) ? of : undefined, taskForce }
  }
  const committees = Object.fromEntries(
    rows(fields.committees).filter(({ id }) => !isFixed(handbook, { kind: 'committees', id: text(id) })).flatMap((committee) => {
      const id = text(committee.id)
      const handles = text(committee.handles)
        .split('\n')
        .map((line) => line.replace(/^\s*[-*•]\s*/, '').trim())
        .filter(Boolean)
      // Kept as they were, where the form has no field for them.
      const was = handbook.committees[id]
      const [head, secretary] = (['head', 'secretary'] as const).map((role) => (committee[role] === undefined ? was?.[role] : optional(committee[role])))
      return was
        ? [
            [
              id,
              {
                ...was,
                id,
                name: text(committee.name),
                of: made(committee, was).of,
                taskForce: made(committee, was).taskForce,
                reportsBy: made(committee, was).taskForce ? Day.safeParse(committee.reportsBy ?? was.reportsBy).data : undefined,
                purpose: optional(committee.purpose),
                handles: handles.length > 0 ? handles : undefined,
                head,
                secretary: secretary === head ? undefined : secretary,
                joining: committee.joining === undefined ? was.joining : JOINING.find((way) => way === committee.joining),
                meets: committee.meets === undefined ? was.meets : readMeets(handbook, row(committee.meets), was.meets),
              },
            ],
          ]
        : []
    })
  )
  const [headed, before] = [headsOf(handbook), committeesNow(handbook)]
  handbook.committees = { ...fixed('committees', handbook.committees), ...committees }
  const makers = new Map(rows(fields.committees).map(({ id, madeBy }) => [text(id), text(madeBy)]))
  for (const { id } of Object.values(committees)) {
    const wanted = makers.get(id)!
    const section = wanted.startsWith('bylaws/')
    if (!section && listOf(handbook.committees[id]) !== listOf(before[id])) relist(handbook, id, before)
    // As it was on the form: nothing was said of it.
    if (wanted === madeByOn(before[id])) continue
    if (section ? sections.has(wanted) : wanted) makeBy(handbook, id, section ? (wanted as Committee['setIn']) : undefined, before)
  }
  const positions = Object.fromEntries(
    rows(fields.positions).filter(({ id }) => !isFixed(handbook, { kind: 'positions', id: text(id) })).flatMap((position) => {
      const was = Object.hasOwn(handbook.positions, text(position.id)) ? handbook.positions[text(position.id)] : undefined
      if (!was) return []
      const chosen = CHOSEN.find((way) => way === position.chosen)
      return [
        [
          was.id,
          {
            ...was,
            title: text(position.title),
            duties: optional(position.duties),
            chosen,
            on: list(position.on).flatMap((body) => BodyRef.safeParse(body).data ?? []),
            signs: list(position.signs).includes('yes') || undefined,
          },
        ],
      ]
    })
  )
  handbook.positions = { ...fixed('positions', handbook.positions), ...positions }

  const index = Number(path[1])
  // Its head goes by the name it has now, where somebody took that up.
  if (path[0] === 'committees' && verb === 'retitle') {
    const id = changeable('committees')[index]
    const head = id ? headAsWas(handbook, handbook.committees[id]) : undefined
    if (head && !isFixed(handbook, { kind: 'positions', id: head.id })) head.title = headTitle(handbook.committees[id].name)
  }
  if (path[0] === 'positions' && verb === 'remove') {
    const gone = changeable('positions')[index]
    if (gone) delete handbook.positions[gone]
  }
  // A head or a secretary is a position on the committee, and goes with it.
  for (const committee of changeable('committees').map((id) => handbook.committees[id])) {
    const on = (id: Id | undefined) => id !== undefined && Object.hasOwn(handbook.positions, id) && handbook.positions[id].on.includes(`committee:${committee.id}`)
    if (!on(committee.head)) delete committee.head
    if (!on(committee.secretary)) delete committee.secretary
  }
  if (path[0] === 'committees' && verb === 'remove') {
    const gone = changeable('committees')[index]
    if (gone) removeCommittee(handbook, gone)
  }
  passSeats(handbook, headed)
  const wanted = row(fields.wanted)
  if (verb === 'add' && path[0] === 'committees' && text(wanted.committee)) createCommittee(handbook, text(wanted.committee))
  if (verb === 'add' && path[0] === 'positions' && text(wanted.position)) {
    addPosition(handbook, text(wanted.position), officerSeats(handbook.organization))
  }
  // Last, so that what was typed is read by the bodies there were when it was.
  const organization = row(fields.organization)
  const leads = LEADS.find((way) => way === organization.leads)
  if (!leads) return
  const board = boardAs(handbook)
  setLeads(handbook, {
    leads,
    // A name not asked for yet is kept, or the usual one.
    board: optional(organization.board) ?? handbook.organization.board,
    executive: organization.executive === undefined ? handbook.organization.executive : optional(organization.executive),
    officersApart: handbook.organization.officersApart,
  })
  answerAsLed(handbook)
  directorsAsLed(handbook, board)
  seatDirectors(handbook)
}
