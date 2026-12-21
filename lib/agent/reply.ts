import { z } from 'zod'
import { removePolicy, removeProcedure } from '../forms/outline.ts'
import { canonical } from '../handbook/files.ts'
import { holderOf } from '../handbook/inherit.ts'
import { keepInStep, stepOf } from '../handbook/in-step.ts'
import { Handbook, type Id } from '../handbook/model.ts'
import { MANY, ONE, partAt, partsOf, thingAt, type Many } from './parts.ts'

/**
 * What an agent gives back: whole files to put in a draft, and ones to take
 * out. It is read as anything from outside is. Nothing in it is kept that the
 * documents could not have held anyway, and whatever will not do is said the
 * way an agent can act on: which file, where in it, and what would.
 */

/** It will not do, and this is why, a line for each thing: for the agent, in English. */
export class ReplyError extends Error {
  readonly findings: string[]

  constructor(findings: string[]) {
    super(`The reply cannot be used: ${findings[0]}`)
    this.name = 'ReplyError'
    this.findings = findings
  }
}

export const Reply = z.object({
  /** Which state of the draft it was written from, as the prompt had it: see `keepSeen`. */
  base: z.string().max(64).optional(),
  /** What it changes, and why, in the agent's words. */
  summary: z.string().trim().max(4000).optional(),
  put: z.record(z.string().max(200), z.unknown()).default({}),
  remove: z.array(z.string().max(200)).max(500).default([]),
})
export type Reply = z.infer<typeof Reply>

/*
 * Finding it in what was pasted.
 */

type Given = Record<string, unknown>

const asObject = (text: string): Given | undefined => {
  try {
    const value: unknown = JSON.parse(text)
    return value && typeof value === 'object' && !Array.isArray(value) ? (value as Given) : undefined
  } catch {
    return undefined
  }
}

const FENCED = /^[ \t]*(`{3,}|~{3,})[^\n]*\n([\s\S]*?)\n[ \t]*\1[ \t]*$/gm

/**
 * The JSON in what somebody copied, which may be a whole message: by itself,
 * in a code block, the last of them first, or with something said around it.
 */
export const readReply = (pasted: string): Reply => {
  const text = pasted.replace(/^﻿/, '').replace(/\r\n?/g, '\n').trim()
  const blocks = [...text.matchAll(FENCED)].map(([, , inside]) => inside).reverse()
  const [from, to] = [text.indexOf('{'), text.lastIndexOf('}')]
  const found = [text, ...blocks, ...(from >= 0 && to > from ? [text.slice(from, to + 1)] : [])].flatMap((candidate): Given[] => {
    const object = asObject(candidate)
    return object ? [object] : []
  })
  const given = found.find((candidate) => Object.hasOwn(candidate, 'put') || Object.hasOwn(candidate, 'remove'))
  if (!given) {
    throw new ReplyError([
      found.length > 0
        ? 'There is JSON in it, but with neither "put" nor "remove". Give one object, as described under "What to give back".'
        : 'There was no JSON in it that can be read. Give one whole JSON object in one code block, with nothing left out and no comments in it.',
    ])
  }
  const read = Reply.safeParse(given)
  if (!read.success) throw new ReplyError(explain(read.error.issues))
  return read.data
}

/*
 * Saying what will not do.
 */

const placeOf = (path: readonly PropertyKey[]): string => path.reduce<string>((at, key) => (typeof key === 'number' ? `${at}[${key}]` : at ? `${at}.${String(key)}` : String(key)), '')

/** How far something is from a form it could take: a part that is missing says more than one that is wrong. */
const distance = (issues: readonly z.core.$ZodIssue[]): number =>
  issues.reduce((sum, issue) => sum + (issue.code === 'invalid_union' && issue.errors.length > 0 ? Math.min(...issue.errors.map(distance)) : / received undefined$/.test(issue.message) ? 3 : 1), 0)

/** Where something can take one of several forms, what is wrong is what keeps it from the one it is nearest to. */
const explain = (issues: readonly z.core.$ZodIssue[], under: readonly PropertyKey[] = []): string[] =>
  issues.flatMap((issue) => {
    const path = [...under, ...issue.path]
    if (issue.code === 'invalid_union' && issue.errors.length > 0) {
      return explain(issue.errors.reduce((nearest, way) => (distance(way) < distance(nearest) ? way : nearest)), path)
    }
    const at = placeOf(path)
    return [at ? `${at}: ${issue.message}` : issue.message]
  })

/** What was given and is not in what was read of it: a word that means nothing here, which would be lost without anybody knowing. */
const strays = (given: unknown, read: unknown, path: readonly PropertyKey[] = []): string[] => {
  if (Array.isArray(given) && Array.isArray(read)) return given.flatMap((item, index) => strays(item, read[index], [...path, index]))
  if (!given || typeof given !== 'object' || !read || typeof read !== 'object') return []
  return Object.entries(given).flatMap(([key, value]) =>
    Object.hasOwn(read, key) ? strays(value, (read as Record<string, unknown>)[key], [...path, key]) : [`${placeOf([...path, key])}: there is no such thing here. Leave it out, or use one of the names in the types.`]
  )
}

/*
 * Putting it in.
 */

const HELD = { policies: 'policies', procedures: 'procedures', articles: 'articles', chapters: 'chapters' } as const

/** The parent organization whose it is, and not this group's to change. */
const heldBy = (handbook: Handbook, many: Many, id: Id): string | undefined =>
  Object.hasOwn(HELD, many) ? holderOf(handbook, { kind: HELD[many as keyof typeof HELD], id })?.name : undefined

const PATHS = `A path is one of ${Object.keys(ONE).map((path) => `"${path}"`).join(', ')}, or ${Object.values(MANY).map(({ at }) => `"${at}/{id}.json"`).join(', ')}, where an id is small letters, digits and underscores, and starts with a letter.`

/** These in the order that was given, and any it leaves out after them. */
const inOrder = <T extends { id: Id }>(things: readonly T[], order: readonly Id[]): T[] => {
  const at = new Map(order.map((id, index) => [id, index]))
  return [...things].sort((a, b) => (at.get(a.id) ?? order.length) - (at.get(b.id) ?? order.length))
}

const set = <T extends { id: Id }>(things: T[], thing: T) => {
  const index = things.findIndex(({ id }) => id === thing.id)
  if (index < 0) things.push(thing)
  else things[index] = thing
}

/**
 * The documents with a reply put in them. Throws `ReplyError` with everything
 * in it that will not do, rather than the first. What it says may still be
 * wanting, which the checks are for.
 */
export const withReply = (handbook: Handbook, { put, remove }: Reply): Handbook => {
  const findings: string[] = []
  const now = partsOf(handbook)
  const after = structuredClone(handbook)

  for (const path of new Set(remove)) {
    const part = partAt(path)
    if (!part) findings.push(`remove: there is no "${path}". ${PATHS}`)
    else if ('one' in part) findings.push(`remove: "${path}" is always there. Put it as it should be instead.`)
    else if (Object.hasOwn(put, path)) findings.push(`"${path}" is both in "put" and in "remove".`)
    else {
      const { many, id } = part
      const held = heldBy(handbook, many, id)
      if (held) findings.push(`remove: "${path}" is ${held}'s, which this group follows, and cannot be taken out here.`)
      // Gone already is as good as taken out.
      else if (!thingAt(after, part)) continue
      else if (many === 'policies') removePolicy(after, id)
      else if (many === 'procedures') removeProcedure(after, id)
      else if (many === 'articles') after.bylaws.articles = after.bylaws.articles.filter((article) => article.id !== id)
      else if (many === 'chapters') after.pnp.chapters = after.pnp.chapters.filter((chapter) => chapter.id !== id)
      else delete after[many][id]
    }
  }

  const orders: Partial<Record<'articles' | 'chapters', Id[]>> = {}
  for (const [path, given] of Object.entries(put)) {
    const part = partAt(path)
    if (!part) {
      findings.push(`put: there is no "${path}". ${PATHS}`)
      continue
    }
    const many = 'many' in part ? part : undefined
    // The path says which it is, so it is no matter when the file does not.
    const whole = many && given && typeof given === 'object' && !Array.isArray(given) && !Object.hasOwn(given, 'id') ? { id: many.id, ...given } : given
    const read = ('many' in part ? MANY[part.many].schema : ONE[part.one]).safeParse(whole)
    if (!read.success) {
      findings.push(...explain(read.error.issues).map((finding) => `${path}: ${finding}`))
      continue
    }
    findings.push(...strays(whole, read.data).map((finding) => `${path}: ${finding}`))
    // Given back as it was.
    if (Object.hasOwn(now, path) && canonical(now[path]) === canonical(read.data)) continue
    if (many) {
      const thing = read.data as { id: Id }
      const held = heldBy(handbook, many.many, many.id)
      if (held) findings.push(`${path}: it is ${held}'s, which this group follows, and cannot be changed here. Write one of the group's own beside it.`)
      else if (thing.id !== many.id) findings.push(`${path}: its id is "${thing.id}", and has to be "${many.id}", as in its path.`)
      else if (many.many === 'articles') set(after.bylaws.articles, thing as Handbook['bylaws']['articles'][number])
      else if (many.many === 'chapters') set(after.pnp.chapters, thing as Handbook['pnp']['chapters'][number])
      else Object.assign(after[many.many], { [many.id]: thing })
      continue
    }
    if (path === 'organization.json') after.organization = read.data as Handbook['organization']
    if (path === 'bylaws/changes.json') after.bylaws.changes = read.data as Handbook['bylaws']['changes']
    if (path === 'pnp/changes.json') after.pnp.changes = read.data as Handbook['pnp']['changes']
    if (path === 'checklist.json') after.checklist = read.data as Handbook['checklist']
    // An empty list is none: everything on it is settled.
    if (path === 'inconsistencies.json') {
      const list = read.data as NonNullable<Handbook['inconsistencies']>
      if (list.length > 0) after.inconsistencies = list
      else delete after.inconsistencies
    }
    if (path === 'bylaws/order.json') orders.articles = read.data as Id[]
    if (path === 'pnp/order.json') orders.chapters = read.data as Id[]
  }
  if (findings.length > 0) throw new ReplyError(findings)

  // A parent's articles come first, and its chapters after one's own, however they are told to go.
  const theirs = (kind: 'articles' | 'chapters') => (thing: { id: Id }) => heldBy(handbook, kind, thing.id) !== undefined
  const split = <T extends { id: Id }>(things: T[], kind: 'articles' | 'chapters'): [T[], T[]] => {
    const is = theirs(kind)
    const own = things.filter((thing) => !is(thing))
    return [things.filter(is), orders[kind] ? inOrder(own, orders[kind]) : own]
  }
  const [theirArticles, articles] = split(after.bylaws.articles, 'articles')
  const [theirChapters, chapters] = split(after.pnp.chapters, 'chapters')
  after.bylaws.articles = [...theirArticles, ...articles]
  after.pnp.chapters = [...chapters, ...theirChapters]

  keepInStep(after, stepOf(handbook))
  // Each is right by itself: what is left is how many there can be.
  const read = Handbook.safeParse(after)
  if (!read.success) throw new ReplyError(explain(read.error.issues))
  return read.data
}

/** The files that a reply changes, and that somebody has changed since it was written: it would put its own over theirs. Not the order things are in, which loses nothing. */
export const overwritten = (seen: Handbook, now: Handbook, after: Handbook): { path: string; title: string }[] => {
  const [was, is, will] = [seen, now, after].map(partsOf)
  const differ = (a: unknown, b: unknown) => canonical(a ?? null) !== canonical(b ?? null)
  return [...new Set([...Object.keys(is), ...Object.keys(will)])]
    .filter((path) => !path.endsWith('/order.json') && differ(was[path], is[path]) && differ(is[path], will[path]))
    .map((path) => {
      const { title, name } = (is[path] ?? will[path]) as { title?: string; name?: string }
      return { path, title: title ?? name ?? path }
    })
}
