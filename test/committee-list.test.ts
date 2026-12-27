import { describe, expect, it } from 'vitest'
import { withAsks } from '@fairgarden/procedure/lib/handbook/asks'
import { setLeads } from '@fairgarden/procedure/lib/handbook/bodies'
import { touchedBy } from '@fairgarden/procedure/lib/handbook/changes'
import { itemIn, standingOfItem } from '@fairgarden/procedure/lib/handbook/checklist'
import { committeesNow, createCommittee, endTaskForce, enlist, keepListed } from '@fairgarden/procedure/lib/handbook/committee-list'
import { fillIn } from '@fairgarden/procedure/lib/handbook/english'
import { canonical, filesOf } from '@fairgarden/procedure/lib/handbook/files'
import { FIRST_QUESTIONS, writeFirst } from '@fairgarden/procedure/lib/handbook/first'
import { folderOf, handbookFromFolder } from '@fairgarden/procedure/lib/handbook/folder'
import { emptyHandbook, type Handbook, type Id } from '@fairgarden/procedure/lib/handbook/model'
import { headAsWas, madeByOn } from '@fairgarden/procedure/lib/handbook/committee-names'
import { positionsHeld, titledAlike } from '@fairgarden/procedure/lib/handbook/positions'
import { problemsIn } from '@fairgarden/procedure/lib/handbook/structure'
import { addCommittee, readStructure } from '@fairgarden/procedure/lib/forms/outline'
import { answering } from './helpers/answering'

/** Which committees there are: the members' to say, by a vote, unless the bylaws give one a power of its own; and a board's, of its own. */

const LIST = 'committees-the-members-created'
const BOARDS = 'the-boards-committees'

const garden = (given: Record<string, unknown> = {}): Handbook => {
  const handbook = emptyHandbook()
  writeFirst(handbook, answering(FIRST_QUESTIONS, { name: 'Maple Street Garden', purpose: 'To look after a garden', ...given }))
  return handbook
}

const settle = (handbook: Handbook, id: Id, given: Record<string, unknown>): Handbook => {
  const { form } = itemIn(handbook, id)!
  form!.build(handbook, answering(form!.questions, given))
  return handbook
}

const said = (handbook: Handbook, id: Id) => {
  const policy = handbook.policies[id]
  return policy.kind === 'statement' ? fillIn(policy.text, policy.terms, { currency: 'USD' }) : ''
}

/** What was changed, by whichever way, as a draft keeps it. */
const changed = (handbook: Handbook, change: (handbook: Handbook) => void): Handbook => {
  const after = structuredClone(handbook)
  change(after)
  keepListed(after, committeesNow(handbook))
  return after
}

const structure = (handbook: Handbook, change: (committees: Record<string, unknown>[]) => void, intent = { verb: 'save', path: [] as string[] }): void => {
  const committees: Record<string, unknown>[] = Object.values(handbook.committees).map(({ handles, ...committee }) => ({ ...committee, handles: handles?.join('\n') }))
  change(committees)
  readStructure(handbook, { committees, positions: Object.values(handbook.positions) } as never, intent as never)
}

describe('a committee that takes another name', () => {
  const alike = (handbook: Handbook) => problemsIn(handbook).filter(({ code }) => code === 'position-titled-alike')
  const titles = (handbook: Handbook) => Object.values(handbook.positions).flatMap(({ title, on }) => (on.some((body) => body.startsWith('committee:')) ? [title] : []))
  const renamed = () => {
    const handbook = emptyHandbook('Maple')
    addCommittee(handbook, 'Garden Committee')
    structure(handbook, ([committee]) => (committee.name = 'Records Committee'))
    return handbook
  }

  it('has a head whose title is still from the old one, which is only offered to be changed', () => {
    const handbook = renamed()
    expect(titles(handbook)).toEqual(['Garden Committee Head'])
    expect(headAsWas(handbook, handbook.committees['garden-committee'])?.id).toBe('garden-committee-head')
    structure(handbook, () => undefined, { verb: 'retitle', path: ['committees', '0'] })
    expect(titles(handbook)).toEqual(['Records Committee Head'])
    // As it was typed, in the same press; and nothing is left to offer.
    expect(headAsWas(handbook, handbook.committees['garden-committee'])).toBeUndefined()
    const typed = renamed()
    structure(typed, ([committee]) => (committee.name = 'Archives'), { verb: 'retitle', path: ['committees', '0'] })
    expect(titles(typed)).toEqual(['Archives Head'])
  })

  it('has nothing to offer for a title somebody gave its head, nor for one that kept its name', () => {
    const handbook = emptyHandbook('Maple')
    addCommittee(handbook, 'Garden Committee')
    expect(headAsWas(handbook, handbook.committees['garden-committee'])).toBeUndefined()
    handbook.positions['garden-committee-head'].title = 'Head Gardener'
    structure(handbook, ([committee]) => (committee.name = 'Records Committee'), { verb: 'retitle', path: ['committees', '0'] })
    expect(titles(handbook)).toEqual(['Head Gardener'])
    // Its id has a number after it, where another had that name first.
    const second = renamed()
    addCommittee(second, 'Garden Committee')
    second.committees['garden-committee-2'].name = 'Seed Committee'
    expect(headAsWas(second, second.committees['garden-committee-2'])?.id).toBe('garden-committee-head-2')
  })

  it('is said to share its head’s title with a new one that has its old name, whose role would be both', () => {
    const handbook = renamed()
    expect(alike(handbook)).toEqual([])
    addCommittee(handbook, 'Garden Committee')
    expect(titles(handbook)).toEqual(['Garden Committee Head', 'Garden Committee Head'])
    expect(positionsHeld(handbook, ['Garden Committee Head'])).toHaveLength(2)
    expect(alike(handbook)).toEqual([{ code: 'position-titled-alike', level: 'advice', about: { kind: 'position', id: 'garden-committee-head' } }])
    structure(handbook, () => undefined, { verb: 'retitle', path: ['committees', '0'] })
    expect(titles(handbook)).toEqual(['Records Committee Head', 'Garden Committee Head'])
    expect(alike(handbook)).toEqual([])
    expect(positionsHeld(handbook, ['Garden Committee Head']).map(({ id }) => id)).toEqual(['garden-committee-head-2'])
  })

  it('is told apart however a title is written, in any letters', () => {
    const called = (...given: string[]) => {
      const handbook = emptyHandbook('Maple')
      for (const [index, title] of given.entries()) handbook.positions[`p${index}`] = { id: `p${index}`, title, on: ['officers'] }
      return titledAlike(handbook).map((each) => each.map(({ id }) => id))
    }
    expect(called('Vice Chair', 'The vice chair', 'Chair')).toEqual([['p0', 'p1']])
    expect(called('Секретарь', 'Казначей')).toEqual([])
    expect(called('活动 Head', '财务 Head', '活动 head', 'Head')).toEqual([['p0', 'p2']])
    expect(called('', '')).toEqual([])
  })
})

describe('the committees the members create', () => {
  it('are in a policy they adopt, which takes a vote of theirs and nothing else', () => {
    const before = garden()
    const after = settle(structuredClone(before), 'your-committees', { which: ['events-committee'], others: [{ name: 'Compost', does: 'Turns it.' }] })
    expect(after.pnp.chapters.find(({ policies }) => policies.includes(LIST))).toMatchObject({ title: 'Member committees', adoptedBy: 'membership' })
    expect(said(after, LIST)).toMatch(/the members have created these committees, each by a vote at a meeting: Events Committee and Compost Committee\. .*Each chooses its own head, unless the members choose to elect one\./)
    expect(Object.values(after.committees).map(({ setIn }) => setIn)).toEqual(['pnp/member-committees', 'pnp/member-committees'])
    // Nobody has a seat anywhere for heading one.
    expect(after.positions['events-committee-head'].on).toEqual(['committee:events-committee'])
    expect(touchedBy(before, after)).toMatchObject({ bylaws: false, lead: false, committees: [], members: 'adopt' })
    // Another is more of the same, and to end one goes back on what they adopted.
    const more = settle(structuredClone(after), 'your-committees', { which: [], others: [{ name: 'Tool crew' }] })
    expect(said(more, LIST)).toContain('Events Committee, Compost Committee, and Tool crew')
    expect(touchedBy(after, more)).toMatchObject({ bylaws: false, lead: false, members: 'adopt' })
    expect(touchedBy(more, after)).toMatchObject({ bylaws: false, members: 'change' })
    expect(problemsIn(more).filter(({ level }) => level !== 'advice')).toEqual([])
    expect(problemsIn(more).filter(({ code }) => code === 'belongs-in-bylaws')).toEqual([])
    // And in its files, as anything else is.
    const files = folderOf(more)
    expect([...files.keys()]).toContain('membership/member-committees/tool-crew.committee.rego')
    expect(canonical(filesOf(handbookFromFolder(files)))).toBe(canonical(filesOf(more)))
  })

  it('cannot be made around them, by a record that no list has', () => {
    const before = settle(garden(), 'your-committees', { which: ['events-committee'] })
    const after = structuredClone(before)
    addCommittee(after, 'Secret Committee')
    after.committees['secret-committee'].setIn = 'pnp/member-committees'
    expect(touchedBy(before, after)).toMatchObject({ members: 'adopt' })
    // One said to be the bylaws' is a change to the bylaws; and one nothing makes is the members' to create, as any other.
    after.committees['secret-committee'].setIn = 'bylaws/officers/the-officers'
    expect(touchedBy(before, after)).toMatchObject({ bylaws: true })
    delete after.committees['secret-committee'].setIn
    expect(touchedBy(before, after)).toMatchObject({ bylaws: false, lead: true, members: 'adopt' })
    after.committees['secret-committee'].of = 'board'
    expect(touchedBy(before, after)).toMatchObject({ board: true })
    // Nor is somebody seated by heading one.
    after.positions['secret-committee-head'].on.push('executive')
    expect(touchedBy(before, after)).toMatchObject({ bylaws: true })
  })

  it('are listed as they are, whatever is changed, and the words around them are the group’s', () => {
    const handbook = settle(garden(), 'your-committees', { which: ['membership-committee', 'events-committee'] })
    const renamed = changed(handbook, (draft) => structure(draft, (committees) => void (committees[1].name = 'Festivals Committee')))
    expect(said(renamed, LIST)).toContain('Membership Committee and Festivals Committee')
    const fewer = changed(renamed, (draft) => structure(draft, () => undefined, { verb: 'remove', path: ['committees', '0'] }))
    expect(said(fewer, LIST)).toContain('at a meeting: Festivals Committee.')
    // With the last of them goes the policy, and the chapter that was for it alone.
    const none = changed(fewer, (draft) => structure(draft, () => undefined, { verb: 'remove', path: ['committees', '0'] }))
    expect([none.policies[LIST], none.pnp.chapters.find(({ id }) => id === 'member-committees')]).toEqual([undefined, undefined])

    const theirs = structuredClone(handbook)
    const policy = theirs.policies[LIST]
    if (policy.kind === 'statement') policy.text = 'We have two committees, and they are lovely.'
    createCommittee(theirs, 'Compost Committee')
    // It named nobody a program could read, so it is let be, and nothing is said in its place.
    expect(said(theirs, LIST)).toBe('We have two committees, and they are lovely.')
    if (policy.kind === 'statement') delete policy.terms
    createCommittee(theirs, 'Tool Committee')
    expect(said(theirs, LIST)).toBe('We have two committees, and they are lovely.\n\nThe members have also created Tool Committee.')
  })
})

describe('a committee the bylaws give a seat', () => {
  it('is the bylaws’ to name, and its head the members’ to elect, in the way they choose', () => {
    const before = settle(garden(), 'your-committees', { which: ['membership-committee', 'events-committee'] })
    const after = settle(structuredClone(before), 'leading', { seated: ['heads'], 'seated-committees': [{ name: 'membership' }, { name: 'Operations' }], 'heads-chosen': 'committee' })
    expect(said(after, 'acting-between-meetings')).toMatch(/The officers and the heads of these committees are the Executive Committee\. The committees with a seat on it are Membership Committee and Operations Committee\. Each names somebody to head it, and the members vote on them\. Any other committee has none\./i)
    // The one there was is the bylaws' now, and off the members' own list, which has the other still.
    expect(Object.keys(after.committees)).toEqual(['membership-committee', 'events-committee', 'operations-committee'])
    expect(after.committees['membership-committee'].setIn).toMatch(/^bylaws\//)
    expect(after.positions['membership-committee-head']).toMatchObject({ on: ['committee:membership-committee', 'executive'], chosen: 'elected' })
    expect(said(after, LIST)).toContain('at a meeting: Events Committee.')
    expect(touchedBy(before, after)).toMatchObject({ bylaws: true })
    // Without a seat again, it is one like any other.
    const again = settle(structuredClone(after), 'leading', { seated: ['heads'], 'seated-committees': [{ name: 'Operations' }], 'heads-chosen': 'shared' })
    expect(again.positions['membership-committee-head'].on).toEqual(['committee:membership-committee'])
    expect(again.positions['membership-committee-head'].chosen).toBeUndefined()
    expect(said(again, LIST)).toContain('Events Committee and Membership Committee')
    expect(problemsIn(again).filter(({ level }) => level === 'error')).toEqual([])
  })
})

describe('the committees a parent suggests', () => {
  const suggesting = (): Handbook => {
    const theirs = emptyHandbook()
    theirs.checklist = {
      local: [
        {
          id: 'your-committees',
          title: 'Your garden’s committees',
          place: 'pnp',
          committees: [
            { name: 'Events Committee', purpose: 'Plans and promotes the garden’s events.', seated: true },
            { name: 'Compost Committee', purpose: 'Runs the compost.' },
          ],
        },
      ],
    }
    return theirs
  }

  it('are the ones the bylaws would name, where it says their heads have a seat, and say what they do', () => {
    const handbook = withAsks(garden(), [{ id: 'trust', name: 'Land Trust', asks: suggesting().checklist!.local!, handbook: suggesting() }])
    const { form } = itemIn(handbook, 'leading')!
    expect(form!.questions.find(({ id }) => id === 'seated-committees')).toMatchObject({ value: [{ name: 'Events Committee' }] })
    form!.build(handbook, answering(form!.questions, { seated: ['heads'], 'seated-committees': [{ name: 'Events' }, { name: 'Kites' }], 'heads-chosen': 'officers' }))
    expect(handbook.committees['events-committee'].purpose).toBe('Plans and promotes the garden’s events.')
    // One nobody suggested says nothing until somebody says it.
    expect(handbook.committees['kites-committee'].purpose).toBeUndefined()
  })
})

it('is made by a section of the bylaws once it is said to be, and by the list again', () => {
  const handbook = settle(garden(), 'your-committees', { which: ['membership-committee', 'events-committee'] })
  const section = `bylaws/${handbook.bylaws.articles[0].id}/${handbook.bylaws.articles[0].sections[0].id}`
  const moved = changed(handbook, (draft) => structure(draft, (committees) => void (committees[0].madeBy = section)))
  expect(moved.committees['membership-committee'].setIn).toBe(section)
  expect(said(moved, LIST)).toContain('at a meeting: Events Committee.')
  // It leaves what the members adopted for the bylaws, which are to be amended for it; and for it to leave those as well.
  expect(touchedBy(handbook, moved)).toMatchObject({ members: 'change', bylaws: true })
  const back = changed(moved, (draft) => structure(draft, (committees) => committees.forEach((committee) => (committee.madeBy = '(list)'))))
  expect(said(back, LIST)).toContain('at a meeting: Events Committee and Membership Committee.')
  expect(touchedBy(moved, back)).toMatchObject({ members: 'adopt', bylaws: true })
  // Nor by the record alone, with no list changed: which would leave it for whoever leads to end.
  const slipped = structuredClone(moved)
  delete slipped.committees['membership-committee'].setIn
  expect(touchedBy(moved, slipped)).toMatchObject({ bylaws: true })
  // Nothing is moved for what was not asked, nor to words there are none of.
  const same = changed(back, (draft) => structure(draft, (committees) => void (committees[0].madeBy = 'bylaws/nowhere/at-all')))
  expect(canonical(filesOf(same))).toBe(canonical(filesOf(back)))
})

describe('a board’s own committees', () => {
  it('are on a list of the board’s, which it approves by itself', () => {
    const before = garden({ votes: 'elect' })
    const item = itemIn(before, 'your-committees')!
    expect(item.form!.questions.map(({ id }) => id)).toEqual(['which', 'boards', 'others'])
    const after = settle(structuredClone(before), 'your-committees', { which: [], boards: ['finance-committee'], others: [{ name: 'Compost', of: 'members' }, { name: 'Buildings', of: 'board' }] })
    expect(said(after, BOARDS)).toMatch(/^The Board of Directors has created these committees, each for a part of its own work: Finance Committee and Buildings Committee\./)
    expect(said(after, LIST)).toContain('at a meeting: Compost Committee.')
    expect(after.committees['finance-committee']).toMatchObject({ of: 'board', setIn: 'pnp/board-committees' })
    const boards = settle(structuredClone(before), 'your-committees', { which: [], boards: ['finance-committee'] })
    // The board adopts it, and nobody that acts for it.
    expect(boards.pnp.chapters.find(({ id }) => id === 'board-committees')).toMatchObject({ title: 'Board committees', adoptedBy: 'board' })
    expect(touchedBy(before, boards)).toMatchObject({ bylaws: false, lead: false, board: true })
    expect(touchedBy(before, boards).members).toBeUndefined()
    // It gives one to the members, and it is on their list and off its own.
    const given = changed(after, (draft) => structure(draft, (committees) => void (committees.find(({ id }) => id === 'buildings-committee')!.madeBy = '(list)')))
    expect(given.committees['buildings-committee']).toMatchObject({ setIn: 'pnp/member-committees' })
    expect(said(given, BOARDS)).toContain('its own work: Finance Committee.')
    expect(said(given, LIST)).toContain('Compost Committee and Buildings Committee')
  })
})

describe('a task force', () => {
  const FORCES = 'task-forces-the-members-created'
  const fence = { which: ['events-committee'], others: [{ name: 'Fence', does: 'Finds out what a new fence costs.', of: 'members-task-forces' }] }

  it('is created by a vote, as a committee is, on a list beside theirs', () => {
    const before = garden()
    const after = settle(structuredClone(before), 'your-committees', fence)
    expect(after.committees['fence-task-force']).toMatchObject({ name: 'Fence Task Force', taskForce: true, setIn: 'pnp/member-committees' })
    expect(said(after, FORCES)).toMatch(/created these task forces, each by a vote at a meeting and for a single job: Fence Task Force\. .*done once it has reported to the members on its job, and comes off this list then\./)
    expect(said(after, LIST)).toContain('at a meeting: Events Committee.')
    expect(after.pnp.chapters.find(({ id }) => id === 'member-committees')!.policies).toEqual([LIST, FORCES])
    expect(touchedBy(before, after)).toMatchObject({ bylaws: false, lead: false, members: 'adopt' })
    expect(problemsIn(after).filter(({ level }) => level !== 'advice')).toEqual([])
    expect(canonical(filesOf(handbookFromFolder(folderOf(after))))).toBe(canonical(filesOf(after)))
    // It is no committee of the group's, which still has to say which those are.
    const alone = settle(garden(), 'your-committees', { which: [], others: fence.others })
    expect(standingOfItem(alone, itemIn(alone, 'your-committees')!)).toBe('open')
  })

  it('is off the list once it has reported, which nobody votes on again', () => {
    const before = settle(garden(), 'your-committees', { ...fence, others: [...fence.others, { name: 'Gate', of: 'members-task-forces' }] })
    const after = structuredClone(before)
    endTaskForce(after, 'fence-task-force')
    expect(said(after, FORCES)).toContain('single job: Gate Task Force.')
    expect(after.positions).not.toHaveProperty('fence-task-force-head')
    expect(touchedBy(before, after)).toMatchObject({ bylaws: false, lead: true })
    expect(touchedBy(before, after).members).toBeUndefined()
    // With the last, the list goes, and the committees stay.
    const none = structuredClone(after)
    endTaskForce(none, 'gate-task-force')
    expect(none.policies).not.toHaveProperty(FORCES)
    expect(said(none, LIST)).toContain('Events Committee')
    expect(touchedBy(after, none)).toMatchObject({ lead: true })
    expect(touchedBy(after, none).members).toBeUndefined()
    // A committee is not ended that way, nor by being called a task force first.
    const kept = structuredClone(before)
    endTaskForce(kept, 'events-committee')
    expect(kept).toEqual(before)
    const turned = changed(before, (draft) => structure(draft, (committees) => void (committees.find(({ id }) => id === 'events-committee')!.madeBy = '(task-force)')))
    expect(turned.committees['events-committee']).toMatchObject({ taskForce: true })
    expect(touchedBy(before, turned)).toMatchObject({ members: 'change' })
    // Nor by the record alone, which says nothing of it on the list.
    const called = structuredClone(before)
    called.committees['events-committee'].taskForce = true
    expect(touchedBy(before, called)).toMatchObject({ members: 'change' })
    // One goes and another comes in the same draft: that takes a vote, for the one that comes.
    const swapped = structuredClone(before)
    endTaskForce(swapped, 'fence-task-force')
    createCommittee(swapped, 'Shed Task Force', { taskForce: true })
    expect(touchedBy(before, swapped)).toMatchObject({ members: 'adopt' })
  })

  it('has a day to report by, where one is set, and only while it is one', () => {
    const handbook = settle(garden(), 'your-committees', fence)
    const by = (day: string, madeBy = '(task-force)') => changed(handbook, (draft) => structure(draft, (committees) => void Object.assign(committees.find(({ id }) => id === 'fence-task-force')!, { reportsBy: day, madeBy }))).committees['fence-task-force']
    expect(by('2027-06-01')).toMatchObject({ reportsBy: '2027-06-01' })
    expect(by('soon').reportsBy).toBeUndefined()
    expect(by('2027-06-01', '(list)')).toMatchObject({ setIn: 'pnp/member-committees' })
    expect(by('2027-06-01', '(list)').reportsBy).toBeUndefined()
  })

  it('is the board’s to create as well, where there is a board, and only there', () => {
    const kinds = (handbook: Handbook) => {
      const others = itemIn(handbook, 'your-committees')!.form!.questions.find(({ id }) => id === 'others')
      return others?.kind === 'rows' ? others.columns.find(({ id }) => id === 'of')?.options?.map(({ label }) => label) : undefined
    }
    expect(kinds(garden())).toEqual(['Committee', 'Task force'])
    const before = garden({ runs: 'members-and-board' })
    setLeads(before, { leads: 'board' })
    expect(kinds(before)).toEqual(['Member committee', 'Member task force', 'Board committee', 'Board task force'])
    const after = settle(structuredClone(before), 'your-committees', { which: [], others: [{ name: 'Roof', of: 'board-task-forces' }] })
    expect(after.committees['roof-task-force']).toMatchObject({ of: 'board', taskForce: true, setIn: 'pnp/board-committees' })
    expect(said(after, 'the-boards-task-forces')).toContain('The Board of Directors has created these task forces, each for a single job: Roof Task Force.')
    expect(touchedBy(before, after)).toMatchObject({ bylaws: false, lead: false, board: true })
    expect(touchedBy(before, after).members).toBeUndefined()
  })
})

it('is not put on a list by saving something else, where nothing says yet what makes it', () => {
  const handbook = garden()
  addCommittee(handbook, 'Grounds Committee')
  const saved = (madeBy: string) => changed(handbook, (draft) => structure(draft, (committees) => void Object.assign(committees[0], { purpose: 'Mows.', madeBy })))
  const same = saved(madeByOn(handbook.committees['grounds-committee']))
  expect(same.committees['grounds-committee']).toMatchObject({ purpose: 'Mows.' })
  expect(same.committees['grounds-committee'].setIn).toBeUndefined()
  expect(touchedBy(handbook, same).members).toBeUndefined()
  expect(saved('(list)').committees['grounds-committee'].setIn).toBe('pnp/member-committees')
})

it('one made by other words is not listed', () => {
  const handbook = garden()
  addCommittee(handbook, 'Grounds Committee')
  handbook.committees['grounds-committee'].setIn = 'bylaws/officers/the-officers'
  enlist(handbook, 'grounds-committee')
  expect(handbook.policies).not.toHaveProperty(LIST)
})
