import type { Listed } from './checklist-page.ts'
import { PROGRAM_ID_LENGTH } from './handbook/blanks.ts'
import { committeeListIn } from './handbook/committee-list.ts'
import { LISTS_OF } from './handbook/committee-names.ts'
import { changesTold } from './handbook/changes.ts'
import { canonical, filesOf, HOW_THEY_CHANGE, type ChangeKind } from './handbook/files.ts'
import { digestOfThing, thingAt } from './handbook/written.ts'
import { emptyHandbook, FIRST_ADOPTION, idFrom, policiesIn, type Chapter, type Handbook, type Id, type Section } from './handbook/model.ts'

/**
 * What a draft has in it, for its own page: whatever it checks off of the
 * list, each thing once, and then whatever else it writes or changes.
 *
 * An item that is checked off is listed by its name, with all it wrote under
 * it. Listing the same again as files ("New", "New", "The articles of the
 * bylaws: Changed") says nothing, so what an item accounts for is left out of
 * what comes after it.
 *
 * Whether an item accounts for something goes by who wrote it, and never by
 * what goes by it or sits beside it. A rule or a procedure somebody wrote by
 * hand is theirs, and listed: whichever step of an item's procedure turns on
 * it, whichever chapter it was put in, and however much it is like something
 * on the list. And only what is new is ever left out. A rule that was in
 * force and reads another way now is a change of its own: a quorum that an
 * item's procedure turns on is still a quorum that changed.
 */

type Drafted = readonly Pick<Listed, 'item'>[]

const fileOf = (kind: 'policies' | 'procedures' | 'committees' | 'positions', id: Id) => `${kind}/${id}.json`

/** What a program of a group's own writes, by the chapter it is: see `OWN_PROGRAM` in `blanks.ts`, which cuts a long name short, and counts on from one that is taken. */
const ofAProgram = (chapter: Id): RegExp => new RegExp(`^(coming-to|leading|holding)-${idFrom(chapter.slice(0, PROGRAM_ID_LENGTH))}(-\\d+)?$`)

/**
 * The files that the items a draft checks off wrote:
 *
 * - what `written` notes as written by an item's questions or by its example,
 *   while it is as they wrote it;
 * - a section, rule or procedure somebody said settles the item, or wrote for
 *   it (`covers`), and the positions its answers made;
 * - the committees there are, for the item that is the list of them, with the
 *   heads that are not officers or directors: who those are is the bylaws';
 * - a program it started, with what an example wrote for it or it wrote for
 *   itself.
 */
export const accountedFor = (handbook: Handbook, drafted: Drafted): Set<string> => {
  const files = new Set<string>()
  const items = new Set(drafted.map(({ item }) => item.id))
  const sources = new Set(drafted.flatMap(({ item }) => [...(item.basic ? [`basic:${item.basic.id}`] : []), ...item.starters.map(({ id }) => `starter:${id}`)]))
  const notes = Object.entries(handbook.written ?? {})
  // As it was written: one somebody has changed by hand since is theirs as much as the item's, and listed for it.
  const asWritten = (path: string, digest: string) => {
    const [, kind, id] = /^(policies|procedures)\/(.+)\.json$/.exec(path) ?? []
    const thing = kind === 'policies' || kind === 'procedures' ? thingAt(handbook, kind, id) : undefined
    return thing !== undefined && digestOfThing(thing) === digest
  }
  for (const [path, { by, digest }] of notes) if (sources.has(by) && asWritten(path, digest)) files.add(path)
  for (const kind of ['policies', 'procedures', 'positions'] as const) {
    for (const { id, covers } of Object.values(handbook[kind])) if (covers !== undefined && items.has(covers)) files.add(fileOf(kind, id))
  }
  if (drafted.some(({ item }) => item.makes === 'committees')) {
    for (const committee of Object.values(handbook.committees)) {
      files.add(fileOf('committees', committee.id))
      for (const position of [committee.head, committee.secretary]) {
        if (position && Object.hasOwn(handbook.positions, position) && !handbook.positions[position].on.some((body) => body === 'officers' || body === 'board')) files.add(fileOf('positions', position))
      }
    }
    // Each list of them there is: the task forces have one beside the committees', which its questions write as well.
    for (const list of LISTS_OF) {
      const found = committeeListIn(handbook, list)
      if (found) files.add(fileOf('policies', found.policy.id))
    }
  }
  if (drafted.some(({ item }) => item.makes === 'programs')) {
    // An example's, while it is as the example wrote it; and a program of the group's own leaves no note, so what it wrote goes by its name.
    const noted = new Set(notes.map(([path]) => path))
    const byExample = new Set(notes.flatMap(([path, { by, digest }]) => (by.startsWith('starter:') && asWritten(path, digest) ? [path] : [])))
    for (const chapter of handbook.pnp.chapters) {
      if (!chapter.program) continue
      const own = ofAProgram(chapter.id)
      for (const kind of ['policies', 'procedures'] as const) {
        for (const id of chapter[kind]) if (byExample.has(fileOf(kind, id)) || (!noted.has(fileOf(kind, id)) && own.test(id))) files.add(fileOf(kind, id))
      }
    }
  }
  return files
}

/** Whether some things are those there were, as they were and in their order, with any number of new ones among them. */
const onlyGained = <Thing extends { id: Id }>(before: readonly Thing[], after: readonly Thing[], same: (one: Thing, other: Thing) => boolean): boolean => {
  const had = new Set(before.map(({ id }) => id))
  const kept = after.filter(({ id }) => had.has(id))
  return kept.length === before.length && kept.every((thing, index) => before[index].id === thing.id && same(before[index], thing))
}

/**
 * Whether the bylaws' articles differ from what they were only by sections
 * that hold what is accounted for: one that settles an item, or one with a new
 * rule of an item's and no words of its own, which would be somebody's.
 */
const articlesOnlyHold = (before: Handbook, after: Handbook, accounted: ReadonlySet<string>, items: ReadonlySet<Id>): boolean => {
  const fresh = (id: Id) => accounted.has(fileOf('policies', id)) && !Object.hasOwn(before.policies, id)
  const theirs = (section: Section) => (section.covers !== undefined && items.has(section.covers)) || (section.text === undefined && policiesIn(section).length > 0 && policiesIn(section).every(fresh))
  const was = new Map(before.bylaws.articles.map((article) => [article.id, article]))
  if (!onlyGained(before.bylaws.articles, after.bylaws.articles, ({ sections: _had, ...one }, { sections: _has, ...other }) => canonical(one) === canonical(other))) return false
  return after.bylaws.articles.every((article) => {
    const old = was.get(article.id)
    if (!old) return article.sections.length > 0 && article.sections.every(theirs)
    const had = new Set(old.sections.map(({ id }) => id))
    return onlyGained(old.sections, article.sections, (one, other) => canonical(one) === canonical(other)) && article.sections.filter(({ id }) => !had.has(id)).every(theirs)
  })
}

/**
 * The same of the chapters: those there were, each with what it had, and new
 * procedures and rules of an item's in them; a program an item started; or a
 * chapter that is new, with something in it and nothing but what an item
 * wrote.
 */
const chaptersOnlyHold = (before: Handbook, after: Handbook, accounted: ReadonlySet<string>, startsPrograms: boolean): boolean => {
  const fresh = (kind: 'policies' | 'procedures') => (id: Id) => accounted.has(fileOf(kind, id)) && !Object.hasOwn(before[kind], id)
  const gained = (kind: 'policies' | 'procedures', had: readonly Id[], has: readonly Id[]) =>
    onlyGained(had.map((id) => ({ id })), has.map((id) => ({ id })), () => true) && has.filter((id) => !had.includes(id)).every(fresh(kind))
  const rest = ({ procedures: _procedures, policies: _policies, ...chapter }: Chapter) => canonical(chapter)
  const was = new Map(before.pnp.chapters.map((chapter) => [chapter.id, chapter]))
  if (!onlyGained(before.pnp.chapters, after.pnp.chapters, (one, other) => rest(one) === rest(other))) return false
  return after.pnp.chapters.every((chapter) => {
    const old = was.get(chapter.id)
    if (old) return gained('procedures', old.procedures, chapter.procedures) && gained('policies', old.policies, chapter.policies)
    // A program says what it is, and whose, where its item wrote it and shows it. Any other new chapter has nothing of its own to read: words somebody put over it, or whose approval they said a change to it takes, are theirs.
    const bare = chapter.program ? startsPrograms : chapter.intro === undefined && chapter.parts === undefined && chapter.closing === undefined && chapter.owner === undefined
    return bare && chapter.procedures.length + chapter.policies.length > 0 && gained('procedures', [], chapter.procedures) && gained('policies', [], chapter.policies)
  })
}

/** What every organization's documents have before anything is written in them. */
const BLANK = filesOf(emptyHandbook())

/** Whether the checklist differs only by what the group said it does: that is what its own list goes by, and changes nothing in its documents. */
const onlyAbout = (before: Handbook, after: Handbook): boolean => {
  const rest = ({ about: _about, ...checklist }: NonNullable<Handbook['checklist']> = {}) => canonical(checklist)
  return rest(before.checklist) === rest(after.checklist)
}

/**
 * What a draft changes of what it started from, beside what it checks off:
 * every change but those an item accounts for.
 *
 * Before anything is in force, the files every organization has from the
 * start are as good as new: what the group is called is its name and purpose
 * item's, and what changing the bylaws takes is that item's, also where they
 * say of it what the first adoption takes, as a blank slate said once.
 */
export const changesBeside = (before: Handbook, after: Handbook, shown: Handbook, drafted: Drafted): { path: string; change: ChangeKind }[] => {
  const changes = changesTold(before, after).filter(({ path }) => path !== 'checklist.json' || !onlyAbout(before, after))
  if (drafted.length === 0) return changes
  const accounted = accountedFor(shown, drafted)
  const items = new Set(drafted.map(({ item }) => item.id))
  const startsPrograms = drafted.some(({ item }) => item.makes === 'programs')
  const had = filesOf(before)
  const blank = (path: string) => canonical(had[path]) === canonical(BLANK[path]) || (path === HOW_THEY_CHANGE && canonical(had[path]) === canonical(FIRST_ADOPTION))
  return changes.filter(({ path, change }) => {
    if (path === HOW_THEY_CHANGE && change !== 'removed') return !(items.has('changing-the-bylaws') && (change === 'added' || blank(path)))
    if (change === 'added') return !accounted.has(path)
    if (change !== 'changed') return true
    if (path === 'bylaws/articles.json') return !articlesOnlyHold(before, after, accounted, items)
    if (path === 'pnp/chapters.json') return !chaptersOnlyHold(before, after, accounted, startsPrograms)
    // Its name is its name and purpose's; and who votes in it, or who leads it, is said there too by the items that ask, before it has a name at all.
    if (path === 'organization.json') return !(blank(path) && (items.has('name-and-purpose') || (!after.organization.name && (items.has('who-belongs') || items.has('leading')))))
    return true
  })
}
