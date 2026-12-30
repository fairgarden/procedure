import { describe, expect, it } from 'vitest'
import { addCommittee, readStructure } from '../lib/forms/outline.ts'
import { proceduresText } from '../lib/handbook/document.ts'
import { FIRST_QUESTIONS, writeFirst } from '../lib/handbook/first.ts'
import { folderOf, handbookFromFolder, staleIn } from '../lib/handbook/folder.ts'
import { clashesIn } from '../lib/handbook/meeting-days.ts'
import { Handbook as HandbookSchema, emptyHandbook, type Committee, type Handbook, type Id } from '../lib/handbook/model.ts'
import { textOf } from '../lib/handbook/text.ts'
import { answering, type Given } from './helpers/answering.ts'

/** When a committee meets: asked of each, beside how somebody joins it, and said nowhere until somebody has said it. */

/** A garden whose members meet on the first Tuesday, and its board, where `given` has it elect one, on the third. */
const garden = (given: Given = {}): { handbook: Handbook; id: Id } => {
  const handbook = emptyHandbook()
  writeFirst(handbook, answering(FIRST_QUESTIONS, { name: 'Maple Street Garden', purpose: 'To look after a garden', ...given }))
  return { handbook, id: addCommittee(handbook, 'Tool Committee').id }
}

/** The page of positions and committees, saved as the form sends it. */
const saved = (handbook: Handbook, id: Id, meets?: Record<string, string>): Committee['meets'] => {
  const { name } = handbook.committees[id]
  readStructure(handbook, { positions: Object.values(handbook.positions), committees: [{ id, name, ...(meets ? { meets } : {}) }] } as never, { verb: 'save', path: [] })
  return handbook.committees[id].meets
}

const EVENING = { starts: '18:30', ends: '19:30' }

describe('when a committee meets', () => {
  it('is in nothing that is written of one with no regular day', () => {
    const { handbook, id } = garden()
    const before = [...folderOf(handbook)]
    expect(before.map(([, text]) => text).join('\n')).not.toMatch(/^meets := |When it meets/m)
    // Nor once the page is saved with nothing chosen, or by a page that does not ask.
    expect(saved(handbook, id, { often: '' })).toBeUndefined()
    expect(saved(handbook, id)).toBeUndefined()
    expect([...folderOf(handbook)]).toEqual(before)
  })

  it('starts from a day that neither the members nor the board meet on', () => {
    expect(saved(...as(garden()), { often: 'monthly' })).toEqual({ often: 'monthly', week: 'first', day: 'monday', ...EVENING })
    // Both of them on a Monday: another week of it, where that is free, and else another day.
    const mondays = { votes: 'elect', day: 'monday', 'board-day': 'monday' }
    expect(saved(...as(garden(mondays)), { often: 'monthly' })).toMatchObject({ week: 'second', day: 'monday' })
    expect(saved(...as(garden(mondays)), { often: 'twice-a-month' })).toMatchObject({ week: 'second-and-fourth', day: 'monday' })
    expect(saved(...as(garden({ ...mondays, 'board-week': 'fourth' })), { often: 'twice-a-month' })).toMatchObject({ week: 'first-and-third', day: 'tuesday' })
    expect(saved(...as(garden(mondays)), { often: 'weekly' })).toEqual({ often: 'weekly', day: 'tuesday', ...EVENING })
  })

  it('is kept as it was answered', () => {
    const { handbook, id } = garden()
    const day = { week: 'last', day: 'thursday', starts: '17:00', lasts: '90' }
    saved(handbook, id, { often: 'monthly' })
    expect(saved(handbook, id, { often: 'monthly', ...day })).toEqual({ often: 'monthly', week: 'last', day: 'thursday', starts: '17:00', ends: '18:30' })
    // How often it is changes the week alone, where that has to be another: what else was typed with it stays.
    expect(saved(handbook, id, { often: 'twice-a-month', ...day, day: 'friday' })).toEqual({ often: 'twice-a-month', week: 'first-and-third', day: 'friday', starts: '17:00', ends: '18:30' })
    expect(saved(handbook, id, { often: 'weekly', ...day, week: 'second-and-fourth' })).toEqual({ often: 'weekly', day: 'thursday', starts: '17:00', ends: '18:30' })
    expect(saved(handbook, id, { often: 'quarterly', ...day, week: '' })).toMatchObject({ often: 'quarterly', week: 'first', day: 'thursday' })
    // It need not say for how long, or at what time.
    expect(saved(handbook, id, { often: 'quarterly', ...day, lasts: '' })).toEqual({ often: 'quarterly', week: 'last', day: 'thursday', starts: '17:00' })
    expect(saved(handbook, id, { often: 'quarterly', ...day, starts: '' })).toEqual({ often: 'quarterly', week: 'last', day: 'thursday' })
    // What is no day, or no time, leaves what there was.
    expect(saved(handbook, id, { often: 'quarterly', ...day, day: 'someday' })).toEqual({ often: 'quarterly', week: 'last', day: 'thursday' })
    expect(saved(handbook, id, { often: 'quarterly', ...day, starts: 'at noon' })).toEqual({ often: 'quarterly', week: 'last', day: 'thursday' })
    // A form that does not ask leaves it be, and one that takes it back does.
    expect(saved(handbook, id)).toMatchObject({ often: 'quarterly' })
    expect(saved(handbook, id, { often: '', ...day })).toBeUndefined()
  })

  it('is all year, or from one month to another', () => {
    const { handbook, id } = garden()
    const day = { week: 'last', day: 'thursday', starts: '17:00', lasts: '90' }
    const months = (given: Record<string, string>) => saved(handbook, id, { ...day, ...given })?.months
    saved(handbook, id, { often: 'monthly' })
    expect(months({ often: 'monthly', year: 'all' })).toBeUndefined()
    // Which months is asked once there are some, and starts from the usual ones.
    expect(months({ often: 'monthly', year: 'some' })).toEqual(['march', 'april', 'may', 'june', 'july', 'august', 'september', 'october'])
    expect(months({ often: 'monthly', year: 'some', 'first-month': 'november', 'last-month': 'february' })).toEqual(['november', 'december', 'january', 'february'])
    // Every second one of the same season, once it is that; which stays when nothing is said of it.
    expect(months({ often: 'every-two-months', year: 'some', 'first-month': 'march', 'last-month': 'october' })).toEqual(['march', 'may', 'july', 'september'])
    expect(months({ often: 'every-two-months' })).toEqual(['march', 'may', 'july', 'september'])
    expect(months({ often: 'weekly' })).toEqual(['march', 'april', 'may', 'june', 'july', 'august', 'september'])
    // Every month there is, from the first to the last, is all year. Four times a year is in months of its own.
    expect(months({ often: 'weekly', year: 'some', 'first-month': 'may', 'last-month': 'april' })).toBeUndefined()
    months({ often: 'monthly', year: 'some' })
    expect(months({ often: 'quarterly', year: 'some', 'first-month': 'march', 'last-month': 'october' })).toBeUndefined()
  })

  it('leaves months that somebody picked by hand, until all year or a season is picked', () => {
    const { handbook, id } = garden()
    handbook.committees[id].meets = { often: 'quarterly', months: ['march', 'june', 'november'], week: 'first', day: 'monday', ...EVENING }
    const day = { week: 'first', day: 'monday', starts: '18:30', lasts: '60' }
    const months = (given: Record<string, string>) => saved(handbook, id, { ...day, ...given })?.months
    expect(months({ often: 'quarterly' })).toEqual(['march', 'june', 'november'])
    expect(months({ often: 'quarterly', year: 'by-hand' })).toEqual(['march', 'june', 'november'])
    expect(months({ often: 'monthly', year: 'by-hand' })).toEqual(['march', 'june', 'november'])
    expect(months({ often: 'monthly', year: 'some' })).toHaveLength(8)
    expect(months({ often: 'monthly', year: 'all' })).toBeUndefined()
  })

  it.each([
    [{ often: 'monthly', week: 'first', day: 'monday', ...EVENING }, 'It meets on the first Monday of every month, from 6:30 p.m. to 7:30 p.m.'],
    [{ often: 'twice-a-month', week: 'second-and-fourth', day: 'friday', starts: '12:00' }, 'It meets on the second and fourth Friday of every month, at noon.'],
    [{ often: 'weekly', day: 'wednesday' }, 'It meets on Wednesday every week.'],
    [{ often: 'every-two-months', week: 'last', day: 'sunday' }, 'It meets on the last Sunday of every other month, starting in January.'],
    [{ often: 'yearly', week: 'third', day: 'saturday' }, 'It meets on the third Saturday of January, once a year.'],
  ] as const)('is said in words, and in what the apps go by: $often', (meets, words) => {
    const { handbook, id } = garden()
    handbook.committees[id].meets = meets
    expect(HandbookSchema.safeParse(handbook).success).toBe(true)
    const said = `${words} Whoever is on it comes to its meetings.`
    const folder = folderOf(handbook)
    const page = `committees/${id}/page.md`
    const [written] = folder.get(page)!.split('## When it meets\n\n')[1].split('\n\n')
    expect(written.replaceAll('\n', ' ')).toBe(said)
    expect(written.split('\n').filter((line) => line.length > 80)).toEqual([])
    expect(staleIn(folder)).toEqual([])
    // On one line, as it was written at first, it says the same, and nothing is to be written again until it says something else.
    const before = new Map(folder).set(page, folder.get(page)!.replace(written, said))
    expect(staleIn(before)).toEqual([])
    const later = handbookFromFolder(before)
    later.committees[id].meets = { ...meets, day: 'tuesday' } as typeof later.committees[string]['meets']
    expect(folderOf(later, { existing: before }).get(page)!.split('\n').filter((line) => line.length > 80)).toEqual([])
    const [, rego] = [...folder].find(([file]) => file.endsWith('.committee.rego') && file.includes(id))!
    expect(rego).toContain('meets := record.meets')
    expect(rego).toMatch(new RegExp(`often: "${meets.often}"`))
    expect(handbookFromFolder(folder).committees[id].meets).toEqual(meets)
    expect(textOf(handbook, `committees/${id}.json`)).toContain(said)
    expect(proceduresText(handbook)).toContain(said)
  })
})

describe('a committee that meets when somebody on it has to be elsewhere', () => {
  const clashes = (meets: Committee['meets'], given: Given = {}) => {
    const { handbook, id } = garden({ votes: 'elect', ...given })
    handbook.committees[id].meets = meets
    return clashesIn(handbook)
  }

  it('is said, of the members’ meeting and of the board’s', () => {
    expect(clashes({ often: 'monthly', week: 'first', day: 'tuesday', ...EVENING })).toMatchObject([{ ours: { committee: 'tool-committee' }, theirs: { who: 'members' }, title: 'Tool Committee', other: 'When the members meet' }])
    expect(clashes({ often: 'quarterly', week: 'third', day: 'tuesday', starts: '19:00' })).toMatchObject([{ theirs: { who: 'board' }, title: 'Tool Committee', other: 'When the Board of Directors meets' }])
    // Every week is every one of them, and so is every other week of some.
    expect(clashes({ often: 'weekly', day: 'tuesday' }).map(({ theirs }) => theirs)).toMatchObject([{ who: 'members' }, { who: 'board' }])
    expect(clashes({ often: 'twice-a-month', week: 'first-and-third', day: 'tuesday' })).toHaveLength(2)
    // The last of a month is often its fourth.
    expect(clashes({ often: 'twice-a-month', week: 'second-and-fourth', day: 'tuesday' }, { 'board-week': 'last' })).toHaveLength(1)
  })

  it('is no clash on another day, or at another time of the same one', () => {
    for (const meets of [undefined, { often: 'monthly', week: 'second', day: 'tuesday' }, { often: 'weekly', day: 'monday' }, { often: 'monthly', week: 'first', day: 'tuesday', starts: '17:30', ends: '18:30' }] as const) expect(clashes(meets)).toEqual([])
  })

  it('is no clash with another committee, nor with an organization it is a part of', () => {
    const { handbook, id } = garden()
    const day = { often: 'monthly', week: 'second', day: 'friday', ...EVENING } as const
    handbook.committees[id].meets = day
    handbook.committees[addCommittee(handbook, 'Events Committee').id].meets = day
    handbook.origins.trust = { id: 'trust', name: 'Land Trust', kind: 'parent', meetings: [{ who: 'board', policy: 'when-the-board-meets', ...day }] }
    expect(clashesIn(handbook)).toEqual([])
    // Nor is a committee of theirs that is copied in with their rules.
    handbook.committees[id].meets = { often: 'monthly', week: 'first', day: 'tuesday' }
    expect(clashesIn(handbook)).toHaveLength(1)
    handbook.origins.trust.holds = { [`committees/${id}`]: 'as-it-came' }
    expect(clashesIn(handbook)).toEqual([])
  })
})

const as = ({ handbook, id }: { handbook: Handbook; id: Id }) => [handbook, id] as const
