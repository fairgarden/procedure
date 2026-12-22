import {
  BodyRef,
  CHOSEN,
  Id,
  idFrom,
  isTimeZone,
  type Article,
  type Ask,
  type Chapter,
  type Handbook,
  type Policy,
  type PolicyKind,
  type Position,
  type Procedure,
  type StepPolicy,
  type Topic,
} from '../handbook/model.ts'
import { boardAs, directorsAsLed } from '../handbook/basics.ts'
import { answerAsLed } from '../handbook/basics/board.ts'
import { hasBoard, headsSit, isElected, LEADS, officerSeats, seatDirectors, setLeads } from '../handbook/bodies.ts'
import { LONGEST_NAME } from '../handbook/limits.ts'
import { chapterOf, homesOf, type Place } from '../handbook/placement.ts'
import { MEMBERS_ADOPT } from '../handbook/limits.ts'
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

/** Take a policy out of every place it is printed. */
const displace = (handbook: Handbook, policy: Id): void => {
  for (const chapter of handbook.pnp.chapters) chapter.policies = chapter.policies.filter((id) => id !== policy)
  for (const article of handbook.bylaws.articles) {
    article.sections = article.sections.flatMap((section) => {
      if (section.policy !== policy) return [section]
      // A section with words of its own keeps them.
      const { policy: _gone, ...rest } = section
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

export const readBylaws = (before: Handbook['bylaws'], fields: Fields, { verb, path }: Intent): Handbook['bylaws'] => {
  const changes = row(fields.changes)
  // Which of the basics a section settles is not on the form, and is not for it to lose.
  const covering = new Map(
    before.articles.flatMap(({ sections }) => sections.flatMap(({ id, covers }) => (covers ? [[id, { covers }] as const] : [])))
  )
  const sources = new Map(before.articles.flatMap(({ id, from }) => (from ? [[id, { from }] as const] : [])))
  const bylaws: Handbook['bylaws'] = {
    articles: rows(fields.articles).map((article, a) => ({
      ...sources.get(text(article.id)),
      id: text(article.id) || `article-${a + 1}`,
      title: text(article.title),
      sections: rows(article.sections).map((section, s) => ({
        ...covering.get(text(section.id)),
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

  const before = handbook.pnp.chapters
  let chapters: Chapter[] = rows(fields.chapters).flatMap((chapter) => {
    const was = before.find(({ id }) => id === text(chapter.id))
    if (!was) return []
    const owner = optional(chapter.owner)
    return [
      {
        ...was,
        title: text(chapter.title),
        intro: optional(chapter.intro),
        // The members' to adopt, whichever committee looks after it otherwise.
        ...(owner === MEMBERS_ADOPT ? {} : { owner: owner && handbook.committees[owner] ? owner : undefined }),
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
  const members = new Set(rows(fields.chapters).flatMap(({ id, owner }) => (text(owner) === MEMBERS_ADOPT ? [text(id)] : [])))
  for (const chapter of chapters.filter(({ id }) => !isFixed(handbook, { kind: 'chapters', id }))) adoptedAs(handbook, chapter, members.has(chapter.id) ? 'membership' : undefined)

  const wanted = row(fields.wanted)
  if (verb === 'add' && path[0] === 'chapters' && text(wanted.chapter)) addChapter(handbook, text(wanted.chapter))
}

/*
 * Positions and committees.
 */

/**
 * Changes `handbook`: a chapter is the members' to adopt, or is not. Those that
 * are come first, where the documents keep them: see `chaptersInOrder`.
 */
export const adoptedAs = (handbook: Handbook, chapter: Chapter, by: Chapter['adoptedBy']): Chapter => {
  if (chapter.adoptedBy === by) return chapter
  if (by) chapter.adoptedBy = by
  else delete chapter.adoptedBy
  const { chapters } = handbook.pnp
  chapters.splice(chapters.indexOf(chapter), 1)
  // Never among the repository's, whose own words name one another by number.
  chapters.splice(chapters.findLastIndex((other) => other.adoptedBy === 'membership' || inRepository(handbook, { kind: 'chapters', id: other.id })) + 1, 0, chapter)
  return chapter
}

/**
 * A committee, and a head for it, who chairs its meetings and keeps its
 * minutes, and sits on the executive committee too where that is all there
 * is, unless their bylaws say otherwise: the way most groups have it, to change.
 */
export const addCommittee = (handbook: Handbook, name: string): void => {
  const id = idFrom(name, [...Object.keys(handbook.committees), ...Object.keys(handbook.positions)], 'committee')
  handbook.committees[id] = { id, name }
  const head = addPosition(handbook, `${name} Head`, [`committee:${id}`, ...(hasBoard(handbook.organization) || !headsSit(handbook) ? [] : (['executive'] as const))])
  handbook.committees[id].head = head
}

export const addPosition = (handbook: Handbook, title: string, on: BodyRef[]): Id => {
  // One name for one thing: the service that assigns people knows positions and committees by these alone.
  const id = idFrom(title, [...Object.keys(handbook.positions), ...Object.keys(handbook.committees)], 'position')
  handbook.positions[id] = { id, title, on }
  return id
}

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

/** Changes `handbook`: the positions there are and what each sits on, and the committees. Who holds one is nowhere in it. */
export const readStructure = (handbook: Handbook, fields: Fields, { verb, path }: Intent): void => {
  // Those the repository has are not on the form, and stay as they are.
  const fixed = <T>(kind: 'committees' | 'positions', things: Record<Id, T>) => Object.fromEntries(Object.entries(things).filter(([id]) => isFixed(handbook, { kind, id })))
  const changeable = (kind: 'committees' | 'positions') => Object.keys(handbook[kind]).filter((id) => !isFixed(handbook, { kind, id }))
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
                of: committee.of === 'board' && hasBoard(handbook.organization) ? ('board' as const) : undefined,
                purpose: optional(committee.purpose),
                handles: handles.length > 0 ? handles : undefined,
                head,
                secretary: secretary === head ? undefined : secretary,
              },
            ],
          ]
        : []
    })
  )
  const headed = headsOf(handbook)
  handbook.committees = { ...fixed('committees', handbook.committees), ...committees }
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
    if (gone) {
      const { head } = handbook.committees[gone]
      delete handbook.committees[gone]
      for (const chapter of handbook.pnp.chapters) if (chapter.owner === gone) delete chapter.owner
      for (const position of Object.values(handbook.positions)) {
        if (!position.on.includes(`committee:${gone}`)) continue
        position.on = position.on.filter((body) => body !== `committee:${gone}`)
        // A head of nothing sits nowhere; anybody else who was on it keeps whatever other seat they have.
        const onlyHeaded = position.id === head && headsSit(handbook) && !isElected(position) && position.on.every((body) => body === 'executive')
        if (position.on.length === 0 || onlyHeaded) delete handbook.positions[position.id]
      }
    }
  }
  passSeats(handbook, headed)
  const wanted = row(fields.wanted)
  if (verb === 'add' && path[0] === 'committees' && text(wanted.committee)) addCommittee(handbook, text(wanted.committee))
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

/*
 * What is asked of local groups.
 */

/** An example, as the form has it: `starter:tools`, `procedure:lending`, `policy:borrowing`. */
const exampleIn = (handbook: Handbook, value: string): Pick<Ask, 'starter' | 'procedure' | 'policy'> => {
  const [kind, id = ''] = value.split(':')
  if (kind === 'starter' && Id.safeParse(id).success) return { starter: id }
  if (kind === 'procedure' && Object.hasOwn(handbook.procedures, id)) return { procedure: id }
  if (kind === 'policy' && Object.hasOwn(handbook.policies, id)) return { policy: id }
  return {}
}

/** Changes `handbook`: the checklist of the groups that follow it. */
export const readLocal = (handbook: Handbook, fields: Fields, { verb, path }: Intent): void => {
  const before = handbook.checklist?.local ?? []
  let local: Ask[] = rows(fields.local).flatMap((ask) => {
    if (!before.some(({ id }) => id === text(ask.id))) return []
    return [
      {
        id: text(ask.id),
        title: text(ask.title),
        asks: optional(ask.asks),
        place: ask.place === 'bylaws' ? 'bylaws' : 'pnp',
        ...exampleIn(handbook, text(ask.example)),
      } satisfies Ask,
    ]
  })
  if (path[0] === 'local' && path.length > 1) local = rearrange(local, verb, Number(path[1]))
  const title = text(row(fields.wanted).local)
  if (verb === 'add' && title) local.push({ id: idFrom(title, local.map(({ id }) => id), 'item'), title, place: 'pnp' })
  const { local: _was, ...rest } = handbook.checklist ?? {}
  const checklist = { ...rest, ...(local.length > 0 ? { local } : {}) }
  if (Object.keys(checklist).length > 0) handbook.checklist = checklist
  else delete handbook.checklist
}
