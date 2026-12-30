import { describe, expect, it } from 'vitest'
import { setTerms, unreadIn } from '../lib/handbook/adjust.ts'
import { withAsks } from '../lib/handbook/asks.ts'
import { itemIn, questionsIn } from '../lib/handbook/checklist.ts'
import { bylawsText, proceduresText } from '../lib/handbook/document.ts'
import { fillIn, timeInEnglish } from '../lib/handbook/english.ts'
import { filesOf, handbookOf } from '../lib/handbook/files.ts'
import { timeOf } from '../lib/handbook/library/terms.ts'
import { wholeTimes } from '../lib/ui/whole-times.ts'
import { FIRST_QUESTIONS, firstQuestions, writeFirst } from '../lib/handbook/first.ts'
import { follow } from '../lib/handbook/inherit.ts'
import { clashesIn, freeDay, onTheSameDay, regularMeetingsOf } from '../lib/handbook/meeting-days.ts'
import { emptyHandbook, Handbook as HandbookSchema, termValue, type Handbook, type RegularMeeting } from '../lib/handbook/model.ts'
import { readAnswers, type Question } from '../lib/handbook/questions.ts'
import { minutesOn } from '../lib/handbook/regular-days.ts'
import { standardsIn } from '../lib/handbook/standards.ts'
import { textOf } from '../lib/handbook/text.ts'
import { takeUpdate, updatesIn } from '../lib/handbook/updates.ts'
import { digestOfThing } from '../lib/handbook/written.ts'
import { adoptable, answering, type Given } from './helpers/answering.ts'

const NAMED = { name: 'Maple Street Garden', purpose: 'To look after a garden' }

const first = (given: Given = {}, questions: readonly Question[] = FIRST_QUESTIONS, handbook = emptyHandbook()): Handbook => {
  writeFirst(handbook, answering(questions, { ...NAMED, ...given }))
  return handbook
}

const said = (handbook: Handbook, id: string) => textOf(handbook, `policies/${id}.json`) ?? ''
const valueOf = (questions: readonly Question[], id: string) => questions.find((question) => question.id === id)?.value
const noteOf = (questions: readonly Question[], id: string) => questions.find((question) => question.id === id)?.note
const asked = (handbook: Handbook, item: string) => questionsIn(handbook, itemIn(handbook, item)!.form!)

/** A land trust whose members elect a board, which meets when `given` says. */
const TRUST = 'Maple Land Trust'
const trust = (given: Given = {}) => first({ name: TRUST, votes: 'elect', ...given })
const above = (parent: Handbook, handbook = emptyHandbook()) =>
  withAsks(handbook, [{ id: 'maple.trust', name: TRUST, asks: [], meetings: regularMeetingsOf(parent), handbook: parent }])

describe('when a group meets', () => {
  it('is said with a time, from 6:30 p.m. to 7:30 p.m. where nobody says otherwise', async () => {
    const handbook = first()
    expect(said(handbook, 'monthly-meeting-day')).toContain('meet on the first Tuesday of every month, from 6:30 p.m. to 7:30 p.m., at the place that the notice gives')
    expect(regularMeetingsOf(handbook)).toEqual([{ who: 'members', policy: 'monthly-meeting-day', often: 'monthly', week: 'first', day: 'tuesday', starts: '18:30', ends: '19:30' }])
    expect(standardsIn(handbook).get('meetings.fairgarden.org/policies/when-the-members-meet')?.id).toBe('monthly-meeting-day')
    await adoptable(handbook, 'as usually answered')
  })

  it('is said with the time and the length they gave', () => {
    const handbook = first({ often: 'quarterly', week: 'last', day: 'saturday', starts: '09:00', lasts: '90' })
    expect(said(handbook, 'monthly-meeting-day')).toContain('on the last Saturday of January, April, July, and October, from 9 a.m. to 10:30 a.m.')
    // One that is no time leaves the usual one.
    expect(said(first({ starts: 'half past six' }), 'monthly-meeting-day')).toContain('from 6:30 p.m.')
  })

  it('is the board’s own, in a group its board directs', async () => {
    const handbook = first({ votes: 'board' })
    expect(said(handbook, 'monthly-meeting-day')).toContain('The directors meet on the first Tuesday of every month, from 6:30 p.m. to 7:30 p.m.')
    expect(regularMeetingsOf(handbook)).toMatchObject([{ who: 'board', week: 'first', day: 'tuesday' }])
    await adoptable(handbook, 'directed by its board')
  })

  it('is said of a board that members elect as well, in a section of its own', async () => {
    const handbook = trust()
    expect(said(handbook, 'when-the-board-meets')).toContain('has its regular meeting on the third Tuesday of every month, from 6:30 p.m. to 7:30 p.m.')
    expect(said(handbook, 'acting-between-meetings')).toContain('It meets on its regular day, and whenever two of the people on it')
    expect(handbook.bylaws.articles.flatMap(({ sections }) => sections).map(({ policy }) => policy)).toContain('when-the-board-meets')
    expect(regularMeetingsOf(handbook).map(({ who, week }) => [who, week])).toEqual([['members', 'first'], ['board', 'third']])
    await adoptable(handbook, 'with a board')

    // One that only meets when it is called together has no regular day, and nor do the officers.
    const called = trust({ 'board-meets': 'called' })
    expect(called.policies['when-the-board-meets']).toBeUndefined()
    expect(said(called, 'acting-between-meetings')).toContain('It meets whenever two of the people on it')
    expect(first().policies['when-the-board-meets']).toBeUndefined()
  })

  it('has its times changed like any other value, and only to a time', () => {
    const policy = first().policies['monthly-meeting-day']
    expect(setTerms(policy, new Map([['starts', '19:00']])).terms).toContainEqual(expect.objectContaining({ id: 'starts', value: '19:00' }))
    expect(setTerms(policy, new Map([['starts', '25:00']]))).toEqual(policy)
    expect(unreadIn(policy, new Map(), new Map([['starts', '25:00'], ['ends', '20:00']]))).toEqual(['When it starts'])
  })

  it('reads as a time does', () => {
    expect(['00:00', '00:15', '09:00', '12:00', '12:30', '18:30', '23:45'].map(timeInEnglish)).toEqual(['midnight', '12:15 a.m.', '9 a.m.', 'noon', '12:30 p.m.', '6:30 p.m.', '11:45 p.m.'])
    expect([minutesOn('18:30', 60), minutesOn('09:45', 30), minutesOn('23:30', 60)]).toEqual(['19:30', '10:15', '00:30'])
    const [question] = [{ id: 'at', kind: 'time', label: 'When?', value: '18:30' }] as const
    expect(['07:05', '7:05', '24:00', undefined].map((at) => readAnswers([question], () => at).time('at'))).toEqual(['07:05', '18:30', '18:30', '18:30'])
  })

  it('ends a sentence in one point, and stays on one line where it is shown', () => {
    const ends = timeOf('ends', 'When it ends', '19:30')
    expect(fillIn('It is over by {ends}. A meeting ends at {ends}, or before.', [ends], { currency: 'USD' })).toBe('It is over by 7:30 p.m. A meeting ends at 7:30 p.m., or before.')
    // Somebody's own words are theirs, however they write one: only the space in it is another.
    expect(wholeTimes(['From 6:30 p.m. to 8 pm', 'at 9 AM', 'plot 9 among 12', undefined])).toEqual(['From 6:30\u00a0p.m. to 8\u00a0pm', 'at 9\u00a0AM', 'plot 9 among 12', undefined])
  })
})

describe('a group that is a part of another organization', () => {
  it('starts from a day that the other’s board and members do not meet on, and is told which those are', () => {
    // Its members meet on the usual day, and its board a fortnight later.
    const handbook = above(trust())
    const questions = asked(handbook, 'meetings')
    expect([valueOf(questions, 'week'), valueOf(questions, 'day')]).toEqual(['second', 'tuesday'])
    expect(noteOf(questions, 'day')).toContain(`At ${TRUST}, its board meets on the third Tuesday of every month, from 6:30 p.m. to 7:30 p.m.`)
    expect(noteOf(questions, 'day')).toContain(`At ${TRUST}, its members meet on the first Tuesday of every month`)
    // On its own, it starts from the usual day, and is told nothing.
    expect(valueOf(asked(emptyHandbook(), 'meetings'), 'week')).toBe('first')
    expect(noteOf(asked(emptyHandbook(), 'meetings'), 'day')).toBeUndefined()
  })

  it('has its own board keep clear of those, and of when its members meet', () => {
    const handbook = above(trust(), first({ votes: 'elect', week: 'fourth' }))
    handbook.answers = {}
    expect([valueOf(asked(handbook, 'leading'), 'week'), valueOf(asked(handbook, 'leading'), 'day')]).toEqual(['second', 'tuesday'])
  })

  it('starts its first draft from a free day too', () => {
    const questions = firstQuestions(above(trust()))
    expect(['week', 'day', 'board-week', 'board-day'].map((id) => valueOf(questions, id))).toEqual(['second', 'tuesday', 'fourth', 'tuesday'])
    expect(noteOf(questions, 'day')).toContain('In the second week of the month')
    expect(noteOf(questions, 'day')).toContain('its board meets on the third Tuesday')
    expect(clashesIn(above(trust(), first({ votes: 'elect' }, questions)))).toEqual([])
    expect(firstQuestions(emptyHandbook())).toEqual(FIRST_QUESTIONS)
  })

  it('keeps the day it answered, and is told where that is taken', () => {
    const handbook = above(trust(), first({ week: 'third' }))
    expect(valueOf(asked(handbook, 'meetings'), 'week')).toBe('third')
    expect(clashesIn(handbook)).toMatchObject([{ ours: { who: 'members', week: 'third' }, theirs: { who: 'board' }, of: { name: TRUST }, title: 'When the members meet' }])
    // At another time of that day it is the same evening gone.
    expect(clashesIn(above(trust(), first({ week: 'third', starts: '09:00' })))).toHaveLength(1)
    expect(clashesIn(above(trust(), first({ week: 'second' })))).toEqual([])
  })

  it('keeps clear of a parent whose rules it copied in, whose meetings are not its own', () => {
    const handbook = emptyHandbook()
    follow(handbook, { name: TRUST, handbook: trust() })
    expect(regularMeetingsOf(handbook)).toEqual([])
    const [origin] = Object.values(handbook.origins)
    expect(origin.meetings?.map(({ who, week }) => [who, week])).toEqual([['members', 'first'], ['board', 'third']])
    expect(HandbookSchema.safeParse(handbook).success).toBe(true)
    expect(valueOf(asked(handbook, 'meetings'), 'week')).toBe('second')
    const { origins } = handbook
    expect(clashesIn({ ...first({ week: 'third' }), origins })).toHaveLength(1)
  })
})

describe('a document from before the place was said in the notice', () => {
  const BEFORE = { members: 'at a place the last meeting chose', board: 'at a place it chose at the last one' }
  const NOW = 'at the place that the notice gives'
  /** As the release before wrote both, and as it noted that it had. */
  const adopted = (): Handbook => {
    const handbook = trust()
    for (const [id, words] of [['monthly-meeting-day', BEFORE.members], ['when-the-board-meets', BEFORE.board]] as const) {
      const policy = handbook.policies[id]
      if (policy.kind !== 'statement') throw new Error(id)
      expect(policy.text).toContain(NOW)
      policy.text = policy.text.replace(NOW, words)
      const path = `policies/${id}.json`
      handbook.written = { ...handbook.written, [path]: { by: handbook.written![path].by, digest: digestOfThing(policy), of: 'an earlier release' } }
    }
    return handbookOf(filesOf(handbook))
  }

  it('keeps its words, and its rules answer as they did', async () => {
    const [handbook, today] = [adopted(), trust()]
    expect(said(handbook, 'monthly-meeting-day')).toContain(`from 6:30 p.m. to 7:30 p.m., ${BEFORE.members}.`)
    expect(said(handbook, 'when-the-board-meets')).toContain(`from 6:30 p.m. to 7:30 p.m., ${BEFORE.board}.`)
    expect(`${bylawsText(handbook)}${proceduresText(handbook)}`).not.toContain(NOW)
    expect(regularMeetingsOf(handbook)).toEqual(regularMeetingsOf(today))
    const [before, now] = [handbook, today].map((each) => ['monthly-meeting-day', 'when-the-board-meets'].map((id) => each.policies[id].terms?.map((term) => [term.id, termValue(term)])))
    expect(before).toEqual(now)
    await adoptable(handbook, 'from before')
  })

  it('is offered the new words, and has them only once it takes them', () => {
    const handbook = adopted()
    const offered = updatesIn(handbook).flatMap(({ things }) => things)
    expect(offered.map(({ id, edited }) => [id, edited]).sort()).toEqual([['monthly-meeting-day', 'no'], ['when-the-board-meets', 'no']])
    expect(said(handbook, 'monthly-meeting-day')).toContain(BEFORE.members)
    takeUpdate(handbook, offered.find(({ id }) => id === 'monthly-meeting-day')!.path)
    expect(said(handbook, 'monthly-meeting-day')).toContain(NOW)
    expect(said(handbook, 'when-the-board-meets')).toContain(BEFORE.board)
  })
})

describe('two regular meetings', () => {
  const on = (week: RegularMeeting['week'], day: RegularMeeting['day']) => ({ week, day })

  it('are on the same day in the same week, and in the last week, which is often the fourth', () => {
    expect(onTheSameDay(on('first', 'monday'), on('first', 'monday'))).toBe(true)
    expect(onTheSameDay(on('fourth', 'monday'), on('last', 'monday'))).toBe(true)
    expect(onTheSameDay(on('first', 'monday'), on('second', 'monday'))).toBe(false)
    expect(onTheSameDay(on('first', 'monday'), on('first', 'tuesday'))).toBe(false)
  })

  it('of one group clash only at the same time', () => {
    const at = (starts: string) => clashesIn(trust({ 'board-week': 'first', 'board-starts': starts }))
    expect(at('18:30')).toMatchObject([{ title: 'When the Board of Directors meets', other: 'When the members meet' }])
    expect(at('18:30')[0].of).toBeUndefined()
    expect(at('17:30')).toEqual([])
    expect(at('17:45')).toHaveLength(1)
  })

  it('leave another week of the same weekday, or else the next day', () => {
    expect(freeDay(on('first', 'monday'), [])).toEqual(on('first', 'monday'))
    expect(freeDay(on('first', 'monday'), [on('first', 'monday'), on('second', 'monday')])).toEqual(on('third', 'monday'))
    expect(freeDay(on('first', 'sunday'), (['first', 'second', 'third', 'last'] as const).map((week) => on(week, 'sunday')))).toEqual(on('first', 'monday'))
  })

  it('are read from a rule in an organization’s own words, where it settles them', () => {
    const handbook = first()
    const day = handbook.policies['monthly-meeting-day']
    delete handbook.policies['monthly-meeting-day']
    handbook.policies['general-meetings'] = { id: 'general-meetings', title: 'The general meetings', topic: 'meetings', kind: 'permission', subject: 'A general meeting', action: 'be held', facts: [], requirements: [], always: true, examples: [], terms: day.terms, standard: 'meetings.fairgarden.org/policies/regular-meetings' } as unknown as Handbook['policies'][string]
    expect(regularMeetingsOf(handbook)).toMatchObject([{ policy: 'general-meetings', week: 'first', day: 'tuesday', starts: '18:30' }])
  })
})
