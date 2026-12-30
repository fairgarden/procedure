import { describe, expect, it } from 'vitest'
import { needsOf } from '../lib/handbook/approval.ts'
import { changesSaidBy } from '../lib/handbook/amending.ts'
import { BASICS, buildBasic } from '../lib/handbook/basics.ts'
import { touchedBy } from '../lib/handbook/changes.ts'
import { checklistOf, itemIn, questionsIn, standingOfItem, writtenFor } from '../lib/handbook/checklist.ts'
import { FIRST_QUESTIONS, writeFirst } from '../lib/handbook/first.ts'
import { folderOf, handbookFromFolder, staleIn } from '../lib/handbook/folder.ts'
import { keepInStep, stepOf } from '../lib/handbook/in-step.ts'
import { problemsIn } from '../lib/handbook/structure.ts'
import { emptyHandbook, Handbook as HandbookSchema, type Handbook } from '../lib/handbook/model.ts'
import { isAsked, unanswered, type Question } from '../lib/handbook/questions.ts'
import { textOf } from '../lib/handbook/text.ts'
import { addChapter, addCommittee, addPosition, placePolicy, readStructure, removePolicy } from '../lib/forms/outline.ts'
import { updatesIn } from '../lib/handbook/updates.ts'
import { adoptable, ALLOWED_ADVICE, answering, variations, type Given } from './helpers/answering.ts'
import './handbook/fixtures.ts'

/**
 * A non-profit is not always an association of people. One supports another, which
 * appoints its board; one is a federation of others; and one has nobody but
 * its directors. What each is asked, and what comes of it.
 */

const basic = (id: string) => BASICS.find((each) => each.id === id)!
const first = (given: Given): Handbook => {
  const handbook = emptyHandbook('Test')
  writeFirst(handbook, answering(FIRST_QUESTIONS, { name: 'Harbor Fund', purpose: 'To support gardens', ...given }))
  return handbook
}
const say = (handbook: Handbook, id: string, given: Given) => {
  buildBasic(handbook, basic(id), answering(itemIn(handbook, id)!.form!.questions, given))
  return handbook
}
const said = (handbook: Handbook, id: string) => textOf(handbook, `policies/${id}.json`) ?? ''
const shown = (questions: readonly Question[]) => questions.filter((question) => isAsked(questions, question, ({ value }) => value)).map(({ id }) => id)
const TRUST = 'The Members First Land Trust'

it('is kept as files, and read back as it was', () => {
  for (const given of [{ votes: 'delegates' }, { votes: 'both', appointed: 'most', appoints: TRUST }, { votes: 'board', appointed: 'all', appoints: TRUST }]) {
    const handbook = say(first(given), 'changing-the-bylaws', { agrees: 'yes', 'agrees-who': TRUST })
    const folder = folderOf(handbook)
    const back = handbookFromFolder(folder)
    expect(back.organization).toEqual(handbook.organization)
    expect(back.bylaws).toEqual(handbook.bylaws)
    expect(back.policies).toEqual(handbook.policies)
    expect(staleIn(folder, back)).toEqual([])
  }
})

describe('who has a vote', () => {
  it('is the bylaws’ to say, however it is changed', () => {
    const handbook = say(first({ votes: 'members' }), 'changing-the-bylaws', { agrees: 'yes', 'agrees-who': TRUST })
    for (const change of [{ board: 'Gardener' }, { executive: 'Gardener' }, { boardRun: true }, { sends: { one: 'garden', many: 'gardens' } }, { member: { one: 'owner', many: 'owners' } }, { officersApart: true }] as Partial<Handbook['organization']>[]) {
      const after = structuredClone(handbook)
      Object.assign(after.organization, change)
      const touched = touchedBy(handbook, after)
      expect(touched.bylaws, JSON.stringify(change)).toBe(true)
      expect(needsOf({ inForce: handbook, touched, authors: new Set(['ana']), roster: { lead: new Set(), seats: new Map() }, reviews: [], vote: null, noticeFrom: null, effectiveOn: null, now: new Date() } as never).map(({ kind }) => kind)).toEqual(expect.arrayContaining(['vote', 'consent']))
    }
  })
})

describe('who acts for whoever votes', () => {
  it('is on that body by what the bylaws say, and by no one approval', () => {
    const handbook = first({ votes: 'members' })
    const sits = structuredClone(handbook)
    addPosition(sits, 'Gardener', ['executive'])
    expect(touchedBy(handbook, sits)).toMatchObject({ bylaws: true })
    // Their first bylaws have the officers alone on it, and a committee's head is not.
    const without = structuredClone(handbook)
    addCommittee(without, 'Garden')
    expect(without.positions['garden-head'].on).toEqual(['committee:garden'])
    expect(touchedBy(handbook, without)).toMatchObject({ bylaws: false, lead: true })
    // With the heads of some on it, those are the bylaws' to name, and a new committee's head is not on it, nor can be put there.
    say(handbook, 'leading', { seated: ['heads'] })
    expect(Object.values(handbook.committees).map(({ name, setIn }) => [name, setIn])).toEqual([
      ['Membership Committee', 'bylaws/between-the-members-meetings/acting-between-meetings'],
      ['Events Committee', 'bylaws/between-the-members-meetings/acting-between-meetings'],
    ])
    expect(handbook.positions['events-committee-head']).toMatchObject({ on: ['committee:events-committee', 'executive'], chosen: 'elected' })
    // From here on, a group whose own documents say no more than that: a head sits there, and was not elected to it.
    const alone = (one: Handbook) => {
      for (const id of ['membership-committee', 'events-committee']) {
        delete one.committees[id]
        delete one.positions[`${id}-head`]
      }
      return one
    }
    alone(handbook)
    const committee = structuredClone(handbook)
    addCommittee(committee, 'Garden')
    expect(committee.positions['garden-head'].on).toEqual(['committee:garden'])
    expect(touchedBy(handbook, committee)).toMatchObject({ bylaws: false, lead: true })
    committee.positions['garden-head'].on.push('executive')
    expect(touchedBy(handbook, committee)).toMatchObject({ bylaws: true })

    // Another head has that seat, and whoever had it before does not: left there, they would sit on it for nothing.
    addPosition(committee, 'Gardener', ['committee:garden'])
    const left = structuredClone(committee)
    left.committees.garden.head = 'gardener'
    expect(touchedBy(committee, left)).toMatchObject({ bylaws: true })
    const passed = structuredClone(committee)
    const [form, positions] = [{ ...passed.committees.garden, head: 'gardener' }, Object.values(passed.positions)]
    readStructure(passed, { committees: [form], positions } as never, { verb: 'save', path: [] } as never)
    expect([passed.positions['garden-head'].on, passed.positions.gardener.on]).toEqual([['committee:garden'], ['committee:garden', 'executive']])
    expect(touchedBy(committee, passed)).toMatchObject({ bylaws: false, lead: true })

    // One who heads nothing once their committee is gone sits there no more, on another committee or not.
    const ended = structuredClone(committee)
    ended.committees.benches = { id: 'benches', name: 'Benches' }
    ended.positions['garden-head'].on.push('committee:benches')
    const [two, held] = [structuredClone(ended), Object.values(ended.positions)]
    readStructure(ended, { committees: Object.values(ended.committees), positions: held } as never, { verb: 'remove', path: ['committees', '0'] } as never)
    expect(ended.positions['garden-head'].on).toEqual(['committee:benches'])
    expect(touchedBy(two, ended)).toMatchObject({ bylaws: false, lead: true })

    // Somebody elected to it at large is there for that, whatever else they head: only the members take them off.
    alone(say(handbook, 'leading', { seated: ['heads', 'at-large'] }))
    const elected = structuredClone(handbook)
    addCommittee(elected, 'Garden')
    elected.positions['member-at-large'].on.push('committee:garden')
    elected.committees.garden.head = 'member-at-large'
    const off = structuredClone(elected)
    off.positions['member-at-large'].on = ['committee:garden']
    expect(touchedBy(elected, off)).toMatchObject({ bylaws: true })
    const other = structuredClone(elected)
    readStructure(other, { committees: [{ ...other.committees.garden, head: 'garden-head' }], positions: Object.values(other.positions) } as never, { verb: 'save', path: [] } as never)
    expect(other.positions['member-at-large'].on).toContain('executive')

    // So is anybody who is elected to it, whoever wrote the position; and nobody is made one of them on the way.
    const byHand = structuredClone(committee)
    byHand.positions.elder = { id: 'elder', title: 'Elder', chosen: 'elected', on: ['executive', 'committee:garden'] }
    const heading = structuredClone(byHand)
    heading.committees.garden.head = 'elder'
    const passing = structuredClone(heading)
    readStructure(passing, { committees: [{ ...passing.committees.garden, head: 'garden-head' }], positions: Object.values(passing.positions) } as never, { verb: 'save', path: [] } as never)
    expect(passing.positions.elder.on).toContain('executive')
    const unseated = structuredClone(heading)
    unseated.positions.elder.on = ['committee:garden']
    expect(touchedBy(heading, unseated)).toMatchObject({ bylaws: true })
    const marked = structuredClone(committee)
    marked.positions['garden-head'].chosen = 'elected'
    expect(touchedBy(committee, marked)).toMatchObject({ bylaws: true })
    // Nobody but its head goes with a committee.
    readStructure(byHand, { committees: Object.values(byHand.committees), positions: Object.values(byHand.positions) } as never, { verb: 'remove', path: ['committees', '0'] } as never)
    expect([byHand.positions.elder.on, byHand.positions['garden-head']]).toEqual([['executive'], undefined])
    // And whoever is on one is on it still once the answers that wrote their position are given again.
    const kept = structuredClone(elected)
    say(kept, 'leading', { seated: ['heads', 'at-large'] })
    expect([kept.positions['member-at-large'].on, kept.committees.garden.head]).toEqual([['executive', 'committee:garden'], 'member-at-large'])

    // Whether they sit at all is the bylaws' to say, however it is said.
    const said = structuredClone(without)
    said.answers!.leading = { ...said.answers!.leading, seated: ['heads'] }
    expect(touchedBy(without, said)).toMatchObject({ bylaws: true })
  })
})

describe('what the group changed by hand', () => {
  it('stays when it becomes a federation, and is listed for it to look over', () => {
    const handbook = say(say(say(first({ votes: 'members' }), 'name-and-purpose', { name: 'Harbor Fund' }), 'membership-ends', {}), 'good-standing', {})
    const about = handbook.policies['name-and-purpose']
    if (about.kind !== 'statement') throw new Error('It is words')
    about.text += '\n\nIt was founded in 1987.'
    say(handbook, 'who-belongs', { votes: 'delegates', organizations: 'gardens' })
    expect(said(handbook, 'name-and-purpose')).toContain('It was founded in 1987.')
    // What nobody touched is said of the gardens; and it is the other that is listed, and no more.
    expect(said(handbook, 'leaving')).toContain('garden')
    expect(handbook.inconsistencies?.find(({ id }) => id === 'what-an-organization-does-itself')).toMatchObject({ title: 'What a garden does itself', says: 'The group changed it itself, so it was not written again: “Name and purpose”.' })
    // Another name for them is no reason to write over it either.
    say(handbook, 'who-belongs', { votes: 'delegates', organizations: 'chapters' })
    expect(said(handbook, 'name-and-purpose')).toContain('It was founded in 1987.')
    expect(said(handbook, 'leaving')).toContain('chapter')
  })

  it('is not put back once it was taken out, and the name it goes by now stays', () => {
    const handbook = say(say(say(first({ votes: 'members' }), 'name-and-purpose', { name: 'Harbor Fund' }), 'membership-ends', {}), 'good-standing', {})
    const gone = ['who-sets-the-dues', 'a-fair-hearing']
    for (const id of gone) {
      expect(handbook.policies).toHaveProperty(id)
      removePolicy(handbook, id)
    }
    const asked = () => questionsIn(handbook, itemIn(handbook, 'name-and-purpose')!.form!).find(({ id }) => id === 'name')
    // For short: what the bylaws have it called is as it was.
    handbook.organization.name = 'Oak Fund'
    expect(asked()).toMatchObject({ value: 'Harbor Fund' })
    say(handbook, 'who-belongs', { votes: 'delegates', organizations: 'gardens' })
    for (const id of gone) expect(handbook.policies).not.toHaveProperty(id)
    expect(handbook.organization.name).toBe('Oak Fund')
    expect(said(handbook, 'name-and-purpose')).toContain('is called Harbor Fund')
    expect(handbook.inconsistencies).toBeUndefined()
    // Changed there as well, by hand: asked again, it is asked by that name.
    const about = handbook.policies['name-and-purpose']
    if (about.kind !== 'statement') throw new Error('It is words')
    about.terms = about.terms!.map((term) => (term.id === 'name' ? { ...term, value: 'Oak Fund' } : term)) as typeof about.terms
    expect(asked()).toMatchObject({ value: 'Oak Fund' })
    say(handbook, 'who-belongs', { votes: 'members' })
    expect(handbook.organization.name).toBe('Oak Fund')
    expect(said(handbook, 'name-and-purpose')).toContain('is called Oak Fund')
    // One that has the old one in it is another name all the same, and so it is with the purpose.
    const longer = first({ votes: 'members', name: 'Maple Fund', purpose: 'To look after the Maple Fund garden.' })
    const rule = longer.policies['name-and-purpose']
    if (rule.kind !== 'statement') throw new Error('It is words')
    rule.terms = rule.terms!.map((term) => (term.id === 'name' ? { ...term, value: 'Maple Fund of Harbor County' } : term)) as typeof rule.terms
    longer.organization.name = 'Maple Fund of Harbor County'
    buildBasic(longer, basic('name-and-purpose'), answering(questionsIn(longer, itemIn(longer, 'name-and-purpose')!.form!), { purpose: 'To grow food.' }))
    expect([longer.organization.name, said(longer, 'name-and-purpose')]).toEqual(['Maple Fund of Harbor County', expect.stringContaining('is called Maple Fund of Harbor County')])
    // Called something else in its settings only, it still is once the rest is said again.
    expect(longer.answers?.['name-and-purpose'].name).toBe('Maple Fund of Harbor County')
    longer.organization.name = 'Maple'
    buildBasic(longer, basic('name-and-purpose'), answering(questionsIn(longer, itemIn(longer, 'name-and-purpose')!.form!), { purpose: 'To grow flowers.' }))
    expect(longer.organization.name).toBe('Maple')
    // Asked about again itself, it is all there.
    say(handbook, 'good-standing', {})
    expect(handbook.policies).toHaveProperty('who-sets-the-dues')
  })

  it('says how many decide in the group’s own words, there and back', () => {
    const handbook = first({ votes: 'members' })
    const deciding = handbook.policies['deciding-at-a-meeting']
    if (deciding.kind !== 'permission') throw new Error('It is a permission')
    deciding.purpose = 'Ours.'
    const was = said(handbook, 'deciding-at-a-meeting')
    say(say(handbook, 'who-belongs', { votes: 'board' }), 'who-belongs', { votes: 'members' })
    expect(said(handbook, 'deciding-at-a-meeting')).toBe(was)
  })

  it('lets nobody send in a ballot once its board alone votes, and the members again after that', () => {
    const handbook = say(first({ votes: 'members' }), 'from-elsewhere', { absent: 'beforehand', matters: ['election'] })
    const [was, rule] = [said(handbook, 'meeting-from-elsewhere'), structuredClone(handbook.policies['voting-before-a-meeting'])]
    expect(was).toContain('One who cannot come can send in a ballot before it instead, but only for an election.')
    say(handbook, 'who-belongs', { votes: 'board' })
    expect(said(handbook, 'meeting-from-elsewhere')).toContain('A director has to be at the meeting to vote.')
    expect(handbook.policies).not.toHaveProperty('voting-before-a-meeting')
    expect(handbook.bylaws.articles.flatMap(({ sections }) => sections).map(({ policy }) => policy)).not.toContain('voting-before-a-meeting')
    expect(handbook.inconsistencies).toBeUndefined()
    expect(problemsIn(handbook).filter(({ level }) => level === 'error')).toEqual([])
    say(handbook, 'who-belongs', { votes: 'members' })
    expect(said(handbook, 'meeting-from-elsewhere')).toBe(was)
    expect(handbook.policies['voting-before-a-meeting']).toEqual(rule)
  })

  it('points out a ballot that the group wrote about itself, once its board alone votes', () => {
    const handbook = say(first({ votes: 'members' }), 'from-elsewhere', { absent: 'beforehand', matters: ['election'] })
    handbook.policies['voting-before-a-meeting'].notes = 'It goes in the box by the shed.'
    say(handbook, 'who-belongs', { votes: 'board' })
    expect(handbook.policies['voting-before-a-meeting'].notes).toContain('the box by the shed')
    expect(handbook.inconsistencies).toMatchObject([{ id: 'ballots-beforehand-of-a-board', policies: ['meeting-from-elsewhere', 'voting-before-a-meeting'] }])
    // Until that very thing is answered, or the members vote again.
    const members = say(structuredClone(handbook), 'who-belongs', { votes: 'members' })
    expect(members.inconsistencies).toBeUndefined()
    expect(members.policies['voting-before-a-meeting'].notes).toContain('the box by the shed')
    say(handbook, 'from-elsewhere', {})
    expect(handbook.policies).not.toHaveProperty('voting-before-a-meeting')
    expect(handbook.inconsistencies).toBeUndefined()
  })

  it('has one word for whoever votes, there and back', () => {
    const handbook = say(first({ votes: 'members' }), 'good-standing', {})
    handbook.policies['member-in-good-standing'].notes = 'Ours.'
    const was = said(handbook, 'member-in-good-standing')
    say(say(handbook, 'who-belongs', { votes: 'delegates', organizations: 'gardens' }), 'who-belongs', { votes: 'members' })
    expect(said(handbook, 'member-in-good-standing')).toBe(was)
  })

  it('stays where the board that acted between meetings is the only one there is', () => {
    const handbook = first({ votes: 'elect' })
    const acting = handbook.policies['acting-between-meetings']
    if (acting.kind !== 'statement') throw new Error('It is words')
    acting.text += '\n\nIt keeps the keys to the shed.'
    say(handbook, 'who-belongs', { votes: 'board' })
    expect(said(handbook, 'acting-between-meetings')).toContain('It keeps the keys to the shed.')
    expect(handbook.inconsistencies?.find(({ id }) => id === 'who-acts-beside-the-board')).toMatchObject({ policies: ['acting-between-meetings'] })
    // Until that very thing is answered.
    say(handbook, 'leading', {})
    expect(said(handbook, 'acting-between-meetings')).not.toContain('shed')
    expect(handbook.inconsistencies?.some(({ id }) => id === 'who-acts-beside-the-board') ?? false).toBe(false)
  })

  it('stays in the policies and procedures, once it was moved there', () => {
    const handbook = say(first({ votes: 'members' }), 'membership-ends', {})
    placePolicy(handbook, 'leaving', { place: 'pnp', chapter: addChapter(handbook, 'How we part').id })
    for (const change of [() => say(handbook, 'who-belongs', { votes: 'delegates', organizations: 'gardens' }), () => say(handbook, 'membership-ends', {})]) {
      change()
      expect(problemsIn(handbook).filter(({ level }) => level === 'error')).toEqual([])
      expect(handbook.pnp.chapters.find(({ title }) => title === 'How we part')?.policies).toEqual(['leaving'])
      expect(said(handbook, 'leaving')).toContain('garden')
    }
    // It is written down, wherever that is.
    removePolicy(handbook, 'ending-a-membership')
    expect(standingOfItem(handbook, itemIn(handbook, 'membership-ends')!)).toBe('settled')
    placePolicy(handbook, 'leaving', { place: 'pnp', chapter: addChapter(handbook, 'Ours').id })
    expect(writtenFor(handbook, itemIn(handbook, 'membership-ends')!).policies.map(({ policy }) => policy.id)).toContain('leaving')
  })

  it('is as it was once there is a board again, where nobody changed it', () => {
    const handbook = say(first({ votes: 'board' }), 'directors', { term: 2 })
    const was = structuredClone(handbook)
    say(handbook, 'who-belongs', { votes: 'members' })
    expect(handbook.policies).not.toHaveProperty('the-directors')
    expect(said(handbook, 'deciding-at-a-meeting')).toContain('With 14 members')
    expect(updatesIn(handbook)).toEqual([])
    say(handbook, 'who-belongs', { votes: 'board' })
    for (const id of ['the-directors', 'deciding-at-a-meeting']) expect(handbook.policies[id]).toEqual(was.policies[id])
    expect(handbook.inconsistencies).toBeUndefined()
  })

  it('goes with the board it was about, and is said to have', () => {
    const handbook = first({ votes: 'board' })
    const directors = handbook.policies['the-directors']
    if (directors.kind !== 'statement') throw new Error('It is words')
    directors.text += '\n\nA director who misses three meetings loses the seat.'
    say(handbook, 'who-belongs', { votes: 'members' })
    expect(handbook.policies).not.toHaveProperty('the-directors')
    expect(handbook.inconsistencies).toMatchObject([{ id: 'the-directors-of-no-board', says: expect.stringContaining('“The directors and their terms” was taken out') }])
    say(say(handbook, 'who-belongs', { votes: 'board' }), 'directors', {})
    expect(handbook.inconsistencies).toBeUndefined()
  })

  it('stays when its board is another one', () => {
    const handbook = first({ votes: 'elect', directors: '7' })
    const directors = handbook.policies['the-directors']
    if (directors.kind !== 'statement') throw new Error('It is words')
    directors.text += ' Three missed meetings, and the seat is empty.'
    say(handbook, 'who-belongs', { votes: 'board' })
    expect(said(handbook, 'the-directors')).toContain('Three missed meetings')
    expect(handbook.inconsistencies?.map(({ id }) => id)).toContain('the-directors-of-another-board')
    // Asked again, it starts from as many as there are.
    expect(handbook.answers?.directors).toMatchObject({ fewest: '7', most: '7' })
  })
})

describe('words that have a value in them', () => {
  it('have it whatever whoever votes is called', async () => {
    for (const given of [{ votes: 'members', called: 'residents' }, { votes: 'board' }, { votes: 'delegates' }]) {
      const handbook = say(first(given), 'from-elsewhere', {})
      expect(said(handbook, 'meeting-from-elsewhere')).not.toMatch(/[{}]/)
      expect(problemsIn(handbook).map(({ code }) => code)).not.toContain('value-missing')
    }
    const handbook = first({ votes: 'members' })
    const about = handbook.policies['name-and-purpose']
    if (about.kind === 'statement') about.text += ' {motto}'
    expect(problemsIn(handbook)).toContainEqual(expect.objectContaining({ code: 'value-missing', level: 'advice', what: '{motto}' }))
  })
})

describe('an organization another one appoints the board of', () => {
  it('appoints fewer than there are, or all of them', () => {
    const codes = (handbook: Handbook) => problemsIn(handbook).map(({ code }) => code)
    const elected = (seats: string) => say(first({ votes: 'elect', directors: '5' }), 'leading', { leads: 'board', directors: '5', appointed: 'some', appoints: TRUST, 'appointed-seats': seats })
    const alone = (seats: string) => first({ votes: 'board', fewest: '3', most: '5', appointed: 'some', appoints: TRUST, 'appointed-seats': seats })
    for (const made of [elected, alone]) {
      expect(codes(made('4'))).not.toContain('more-appointed-than-directors')
      expect(codes(made('5'))).toContain('more-appointed-than-directors')
    }
    expect(codes(first({ votes: 'board', fewest: '1', most: '1', appointed: 'some', appoints: TRUST, 'appointed-seats': '1' }))).toContain('more-appointed-than-directors')
  })

  it('is called what it is, whatever whoever votes is', () => {
    for (const votes of ['board', 'delegates']) {
      const handbook = first({ votes })
      const before = stepOf(handbook)
      // As the bylaws editor has it, rather than the questions.
      handbook.bylaws.changes.consent = 'the Members First Land Trust'
      keepInStep(handbook, before)
      expect(said(handbook, 'changing-the-bylaws')).toContain('the Members First Land Trust has agreed to it in writing')
      expect(problemsIn(handbook).map(({ code }) => code)).not.toContain('bylaws-changes-differ')
      // And with that there, another notice is still said in both; and taking it out takes it out of both.
      const then = stepOf(handbook)
      handbook.bylaws.changes.noticeDays = 45
      keepInStep(handbook, then)
      expect(said(handbook, 'changing-the-bylaws')).toContain('45 days')
      const last = stepOf(handbook)
      delete handbook.bylaws.changes.consent
      keepInStep(handbook, last)
      expect(said(handbook, 'changing-the-bylaws')).not.toContain('Land Trust')
      expect(problemsIn(handbook).map(({ code }) => code)).not.toContain('bylaws-changes-differ')
    }
  })

  it('decides, and calls a meeting, by numbers a board has', async () => {
    const board = first({ votes: 'board' })
    expect(said(board, 'deciding-at-a-meeting')).toContain('With 8 directors, 5 have to be there.')
    expect(said(board, 'monthly-meeting-day')).toContain('20% of the directors together')
    expect(itemIn(emptyHandbook('Test'), 'meetings')!.form!.questions.find(({ id }) => id === 'special')).toMatchObject({ value: 10 })
    // Asked again later on the checklist, it starts from the same.
    expect(itemIn({ ...board, answers: {} }, 'meetings')!.form!.questions.find(({ id }) => id === 'special')).toMatchObject({ value: 20 })
    await adoptable(board, 'a board')
    const members = first({ votes: 'members' })
    expect(said(members, 'deciding-at-a-meeting')).toContain('With 14 members, 8 have to be there.')
    expect(said(members, 'monthly-meeting-day')).toContain('10% of the members together')
    expect(shown(FIRST_QUESTIONS.map((question) => (question.id === 'votes' ? ({ ...question, value: 'board' } as Question) : question))).filter((id) => id.includes('special'))).toEqual(['board-special'])
  })

  it('says so from its first draft, whether that is some of the directors, most or all', async () => {
    const all = first({ votes: 'board', appointed: 'all', appoints: TRUST })
    expect(said(all, 'becoming-a-member')).toContain('only if the Members First Land Trust has appointed the applicant')
    expect(said(all, 'appointed-directors')).toContain('Every director is appointed by the Members First Land Trust. It tells the secretary in writing whom')
    await adoptable(all, 'all of them')

    const most = first({ votes: 'board', appointed: 'most', appoints: TRUST })
    expect(said(most, 'becoming-a-member')).toContain('unless the Members First Land Trust has appointed the applicant')
    expect(said(most, 'appointed-directors')).toContain('More than half of the directors are appointed by')
    await adoptable(most, 'most of them')

    const some = first({ votes: 'board', appointed: 'some', appoints: TRUST, 'appointed-seats': '3' })
    expect(said(some, 'appointed-directors')).toContain('3 directors are appointed by the Members First Land Trust.')
    await adoptable(some, 'some of them')
    expect(first({ votes: 'board' }).policies).not.toHaveProperty('appointed-directors')
  })

  it('asks which organization only where there is one, and once', () => {
    expect(unanswered(FIRST_QUESTIONS, answering(FIRST_QUESTIONS, { name: 'A', purpose: 'B', votes: 'board', appointed: 'all' }))).toEqual(['appoints'])
    // Left as it was, on a question that was put away again with the one it hangs on.
    expect(unanswered(FIRST_QUESTIONS, answering(FIRST_QUESTIONS, { name: 'A', purpose: 'B', votes: 'members', appointed: 'all' }))).toEqual([])
    const handbook = first({ votes: 'board', appointed: 'all', appoints: TRUST })
    const asked = questionsIn(handbook, itemIn(handbook, 'changing-the-bylaws')!.form!)
    expect(asked.find(({ id }) => id === 'agrees-who')).toMatchObject({ value: TRUST })
    // Nobody is asked who says yes to a director where another organization appoints every one.
    const who = questionsIn(handbook, itemIn(handbook, 'who-belongs')!.form!)
    expect(shown(who)).not.toContain('decides')
    expect(shown(questionsIn(first({ votes: 'board' }), itemIn(first({ votes: 'board' }), 'who-belongs')!.form!))).toContain('decides')
  })

  it('starts from its parent, where it has one', () => {
    const handbook = first({ votes: 'board' })
    handbook.origins = { trust: { id: 'trust', name: 'Harbor Land Trust', kind: 'parent' } as never }
    expect(questionsIn(handbook, itemIn(handbook, 'who-belongs')!.form!).find(({ id }) => id === 'appoints')).toMatchObject({ value: 'Harbor Land Trust' })
  })

  it('can be one whose members elect the rest', async () => {
    const handbook = say(first({ votes: 'elect' }), 'leading', { leads: 'board', directors: '7', appointed: 'some', appoints: TRUST, 'appointed-seats': '2' })
    expect(said(handbook, 'acting-between-meetings')).toContain('The Board of Directors has 7 directors, the officers among them. 2 directors are appointed by the Members First Land Trust.')
    expect(said(handbook, 'acting-between-meetings')).toContain('The members elect the others.')
    await adoptable(handbook, 'an elected board with two appointed')
  })
})

describe('the directors, and how long each serves', () => {
  it('are asked about only where there is a board', () => {
    const listed = (handbook: Handbook) => checklistOf(handbook).some(({ id }) => id === 'directors')
    expect(listed(first({}))).toBe(false)
    expect(listed(first({ votes: 'board' }))).toBe(true)
    expect(listed(first({ votes: 'elect' }))).toBe(true)
    expect(listed(first({ votes: 'delegates' }))).toBe(false)
  })

  it('are as few and as many as it says, in whatever order the two were typed', async () => {
    const handbook = say(first({ votes: 'board' }), 'directors', { fewest: '12', most: '5', term: '2', 'in-a-row': '3', apart: 'half' })
    expect(said(handbook, 'the-directors')).toContain('no fewer than 5 and no more than 12 directors')
    expect(said(handbook, 'the-directors')).toContain('After 3 terms in a row')
    expect(said(handbook, 'the-directors')).toContain('Fewer than half of the directors are paid')
    await adoptable(handbook, 'a board of five to twelve')
    expect(handbook.bylaws.articles.find(({ sections }) => sections.some(({ policy }) => policy === 'the-directors'))?.title).toBe('Directors')
  })

  it('are not counted twice where the members elect them', () => {
    const handbook = first({ votes: 'elect', directors: '7' })
    expect(said(handbook, 'the-directors')).not.toMatch(/fewer than/)
    expect(said(handbook, 'the-directors')).toContain('The members elect directors the way they elect officers. An officer is a director for as long as they are in office. Any other director serves')
    expect(questionsIn(handbook, itemIn(handbook, 'directors')!.form!).map(({ id }) => id)).not.toContain('fewest')
    // So neither is sent, when it is answered again.
    say(handbook, 'directors', { term: '2', 'in-a-row': '3' })
    expect(said(handbook, 'the-directors')).toContain('Any other director serves 2 years')
    expect(said(handbook, 'the-directors')).toContain('After 3 terms in a row, such a director is away')
    // Officers who are not on it are not spoken of as directors, whichever is said first.
    say(handbook, 'leading', { leads: 'board', directors: '7', 'officers-direct': 'no' })
    expect(said(handbook, 'the-directors')).toContain('A director serves 2 years')
    expect(said(handbook, 'the-directors')).not.toContain('An officer is a director')
  })

  it('are never asked about where nobody could answer', () => {
    for (const given of [{ votes: 'elect', directors: '7' }, { votes: 'board' }] as Record<string, string>[]) {
      const handbook = first(given)
      expect(updatesIn(handbook)).toEqual([])
      say(handbook, 'directors', { term: '2' })
      expect(updatesIn(handbook)).toEqual([])
    }
  })

  it('are as many as somebody said, through whatever board there was, and otherwise not said', () => {
    const size = (handbook: Handbook) => /The board has [^.]*\./.exec(said(handbook, 'the-directors'))?.[0]
    const to = (handbook: Handbook, votes: string) => say(handbook, 'who-belongs', { votes })
    // A number it had while its members elected them.
    expect(size(to(to(first({ votes: 'elect', directors: '7' }), 'members'), 'board'))).toBe('The board has 7 directors.')
    // A range of its own, that the board in between was in, or was not.
    const own = first({ votes: 'board', fewest: '4', most: '6' })
    const through = (directors: string) => to(say(to(structuredClone(own), 'members'), 'leading', { leads: 'board', directors }), 'board')
    expect(size(through('5'))).toBe('The board has no fewer than 4 and no more than 6 directors.')
    expect(size(through('7'))).toBe('The board has 7 directors.')
    expect(size(to(to(structuredClone(own), 'members'), 'board'))).toBe('The board has no fewer than 4 and no more than 6 directors.')
  })

  it('go with the board, when there is another or none', () => {
    const handbook = first({ votes: 'elect', directors: '7' })
    say(handbook, 'who-belongs', { votes: 'board' })
    // As many as there were, and no fewest or most that nobody gave.
    expect(said(handbook, 'the-directors')).toContain('The board has 7 directors.')
    expect(handbook.bylaws.articles.flatMap(({ sections }) => sections).filter(({ policy }) => policy === 'the-directors')).toHaveLength(1)
    say(handbook, 'who-belongs', { votes: 'members' })
    expect(handbook.policies).not.toHaveProperty('the-directors')
    expect(checklistOf(handbook).map(({ id }) => id)).not.toContain('directors')

    const led = say(first({ votes: 'elect' }), 'leading', { leads: 'executive' })
    expect(led.policies).not.toHaveProperty('the-directors')
  })
})

describe('a change to the bylaws another organization has to agree to', () => {
  const inForce = say(first({ votes: 'board' }), 'changing-the-bylaws', { notice: '14', agrees: 'yes', 'agrees-who': TRUST })

  it('is said in the bylaws, and in what a change is held to', async () => {
    expect(inForce.bylaws.changes.consent).toBe('the Members First Land Trust')
    expect(changesSaidBy(inForce.policies['changing-the-bylaws'])).toEqual(inForce.bylaws.changes)
    expect(said(inForce, 'changing-the-bylaws')).toContain('the Members First Land Trust has agreed to it in writing')
    await adoptable(inForce, 'with another’s agreement')
  })

  it('waits until it has, whatever the vote was', () => {
    const next = structuredClone(inForce)
    next.bylaws.articles[0].sections[0].title = 'What it is called, and for'
    const vote = { heldOn: '2026-06-20', inFavor: 9, against: 0, abstained: 0, entitled: 9 }
    const needs = (agreedOn: string | null) =>
      needsOf({
        inForce,
        touched: touchedBy(inForce, next),
        authors: new Set(),
        roster: { lead: new Set(['bo']), seats: new Map() },
        reviews: [],
        vote: { ...vote, agreedOn },
        noticeFrom: new Date('2026-06-01T12:00:00Z'),
        now: new Date('2026-06-21T12:00:00Z'),
      })
    expect(needs(null).find(({ kind }) => kind === 'vote')).toMatchObject({ met: true })
    expect(needs(null).find(({ kind }) => kind === 'consent')).toEqual({ kind: 'consent', by: 'the Members First Land Trust', on: null, met: false })
    expect(needs('2026-06-20').find(({ kind }) => kind === 'consent')).toMatchObject({ met: true })
    // A day that is still to come is a slip of somebody's pen.
    expect(needs('2027-06-20').find(({ kind }) => kind === 'consent')).toMatchObject({ met: false })
  })
})

describe('an organization that comes to an end', () => {
  it('can leave what it has to one it names, with that one’s agreement, and never divides where its board alone runs it', async () => {
    const handbook = first({ votes: 'board' })
    expect(itemIn(handbook, 'ending-or-dividing')?.title).toBe('Ending the organization')
    say(handbook, 'ending-or-dividing', { assets: 'named', 'assets-to': TRUST, agrees: 'yes', 'agrees-who': TRUST })
    expect(handbook.policies).not.toHaveProperty('dividing-into-local-groups')
    expect(said(handbook, 'ending-the-group')).toContain('What is left goes to the Members First Land Trust, as long as it is a non-profit then')
    expect(said(handbook, 'ending-the-group')).toContain('has agreed to it in writing')
    await adoptable(handbook, 'left to another')
  })
})

describe('a federation', () => {
  const gardens = first({ votes: 'delegates', organizations: 'Our Member Gardens', be: 'it is a garden in the county' })

  it('is of organizations, each of which sends delegates', async () => {
    expect(gardens.organization).toMatchObject({ sends: { one: 'garden', many: 'gardens' }, member: { one: 'delegate', many: 'delegates' } })
    expect(HandbookSchema.safeParse(gardens).success).toBe(true)
    expect(said(gardens, 'joining-as-an-organization')).toContain('A garden may join only if all of these are true')
    expect(said(gardens, 'sending-delegates')).toContain('Each garden sends 2 delegates.')
    expect(said(gardens, 'becoming-a-member')).toContain('a garden that belongs here has named them to the secretary in writing')
    // A delegate pays nothing: whoever sent them does.
    expect(said(gardens, 'member-in-good-standing')).toContain('the garden that sent the delegate has paid')
    await adoptable(gardens, 'gardens')
    const plain = first({ votes: 'delegates', sends: 'size', per: '100', 'most-delegates': '4', 'joining-organizations': 'anyone' })
    expect(said(plain, 'sending-delegates')).toContain('Each organization sends one delegate for every 100 people who belong to it, and at least one, but no more than 4 delegates')
    expect(said(plain, 'joining-as-an-organization')).toContain('Any organization that asks may join')
    await adoptable(plain, 'organizations')
  })

  it('has gardens that leave, rather than delegates', async () => {
    const handbook = structuredClone(gardens)
    const item = itemIn(handbook, 'membership-ends')!
    expect(item.title).toBe('When a garden leaves')
    expect(questionsIn(handbook, item.form!).map(({ label }) => label)).toContain('Is the garden offered a hearing first?')
    say(handbook, 'membership-ends', {})
    expect(said(handbook, 'ending-a-membership')).toContain('The delegates may end a garden’s membership')
    expect(said(handbook, 'leaving')).toContain('A garden is still part of the group only if')
    await adoptable(handbook, 'a garden leaving')
  })

  it('holds whatever is answered, and says nothing the way another group would', async () => {
    for (const id of ['who-belongs', 'good-standing', 'membership-ends']) {
      const { questions } = itemIn(gardens, id)!.form!
      for (const question of questions) {
        // Who votes is what makes it a federation.
        if (question.id === 'votes') continue
        for (const value of variations(question)) {
          const handbook = say(structuredClone(gardens), id, { [question.id]: value })
          await adoptable(handbook, `${id}.${question.id} = ${JSON.stringify(value)}`, new Set([...ALLOWED_ADVICE, 'who-is-nobody']))
          expect(updatesIn(handbook), `${id}.${question.id}`).toEqual([])
        }
      }
    }
    expect(JSON.stringify(Object.values(gardens.policies).map(({ id }) => said(gardens, id)))).not.toMatch(/\bmembers?\b/i)
  }, 180_000)

  it('is a group of people again, when that is what it says, and the other way around', () => {
    const handbook = say(structuredClone(gardens), 'who-belongs', { votes: 'members' })
    expect(handbook.organization).not.toHaveProperty('sends')
    expect(handbook.policies).not.toHaveProperty('sending-delegates')
    expect(said(handbook, 'member-in-good-standing')).toContain('the member has paid')
    say(handbook, 'who-belongs', { votes: 'delegates', organizations: 'chapters' })
    expect(said(handbook, 'member-in-good-standing')).toContain('the chapter that sent the delegate has paid')
    expect(handbook.inconsistencies).toBeUndefined()
  })
})
