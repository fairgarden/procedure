import { policyText } from '../lib/handbook/english.ts'
import { describe, expect, it } from 'vitest'
import { readStructure } from '../lib/forms/outline.ts'
import { knownIn, groupName } from '../lib/groups.ts'
import { BASICS, buildBasic, readAnswers, type Basic } from '../lib/handbook/basics.ts'
import { leadOf, seatDirectors, setLeads } from '../lib/handbook/bodies.ts'
import { touchedBy } from '../lib/handbook/changes.ts'
import { emptyHandbook, Handbook } from '../lib/handbook/model.ts'
import { bodiesOf } from '../lib/handbook/positions.ts'
import { problemsIn } from '../lib/handbook/structure.ts'

const [officers, leading] = ['officers', 'leading'].map((id) => BASICS.find((basic) => basic.id === id)!)
const answered = (basic: Basic, given: Record<string, unknown> = {}) =>
  readAnswers(basic.questions, (id) => {
    if (id in given) return given[id]
    const question = basic.questions.find((candidate) => candidate.id === id)!
    return question.kind === 'number' ? String(question.value) : question.value
  })
const garden = (leads: 'executive' | 'board' | 'both', given: Record<string, unknown> = {}) => {
  const handbook = emptyHandbook()
  handbook.organization.name = 'Maple'
  buildBasic(handbook, officers, answered(officers))
  buildBasic(handbook, leading, answered(leading, { leads, ...given }))
  return handbook
}
const on = (handbook: Handbook, role: string) => bodiesOf(handbook, [], { sub: 'a', roles: [role], member: false }).sort()
const says = (handbook: Handbook) => policyText(handbook.policies['acting-between-meetings'], { currency: 'USD' })

describe('a board, and an executive committee', () => {
  it('are two bodies, and an organization has either or both', () => {
    const small = garden('executive')
    expect(small.organization).not.toHaveProperty('leads')
    expect(on(small, 'Secretary')).toEqual(['executive', 'officers'])
    expect(says(small)).not.toMatch(/board/i)
    expect(says(small)).toContain('nothing it does can go against what the members have decided')
    // An officer added since sits where the others do.
    buildBasic(small, officers, answered(officers, { offices: [{ title: 'Scribe', duties: '' }] }))
    expect(small.positions.scribe.on).toEqual(['officers', 'executive'])

    const board = garden('board')
    expect(board.organization).toMatchObject({ leads: 'board', board: 'Board of Directors' })
    expect(on(board, 'Director')).toEqual(['board'])
    expect(on(board, 'Secretary')).toEqual(['board', 'officers'])
    expect(says(board)).not.toMatch(/executive committee/i)
    expect(says(board)).toContain('The members elect the Board of Directors, of 5 directors, the officers among them.')

    const both = garden('both', { board: 'Board of Trustees', 'officers-direct': 'no', seated: [] })
    expect(on(both, 'Director')).toEqual(['board'])
    expect(on(both, 'Secretary')).toEqual(['executive', 'officers'])
    expect(says(both)).toContain('which acts for the Board of Trustees between the board’s own meetings')
    for (const handbook of [small, board, both]) {
      expect(Handbook.parse(handbook)).toEqual(handbook)
      expect(problemsIn(handbook).filter(({ level }) => level === 'error')).toEqual([])
    }
  })

  it('the board looks after what no committee does, where there is one', () => {
    expect(leadOf(garden('executive').organization)).toBe('executive')
    expect(leadOf(garden('board').organization)).toBe('board')
    expect(leadOf(garden('both').organization)).toBe('board')
    expect(groupName('board', knownIn(garden('both', { board: 'Trustees' }), []))).toBe('Trustees')
    expect(knownIn(garden('board'), []).executive).toBeUndefined()
  })

  it('changing which there is, or who may be on the board, is the members’ to decide', () => {
    const before = emptyHandbook()
    const after = emptyHandbook()
    setLeads(after, { leads: 'board' })
    expect(touchedBy(before, after).bylaws).toBe(true)
    const seated = structuredClone(after)
    seatDirectors(seated)
    expect(seated.positions.director).toMatchObject({ on: ['board'], chosen: 'elected' })
    expect(touchedBy(after, seated).bylaws).toBe(true)
    // Asked twice, there is one.
    seatDirectors(seated)
    expect(Object.keys(seated.positions)).toEqual(['director'])
  })

  it('a board that is gone takes its directors and its committees’ being its own with it', () => {
    const handbook = garden('both')
    handbook.committees.audit = { id: 'audit', name: 'Audit Committee', of: 'board' }
    setLeads(handbook, { leads: 'executive' })
    expect(handbook.committees.audit).not.toHaveProperty('of')
    expect(handbook.positions).not.toHaveProperty('director')
    expect(Object.values(handbook.positions).flatMap((position) => position.on)).not.toContain('board')
  })

  it('a form says which, whose each committee is, and keeps a name it did not ask for', () => {
    const handbook = garden('executive')
    readStructure(handbook, { positions: Object.values(handbook.positions).map(({ id, title, on }) => ({ id, title, on })), organization: { leads: 'both' } }, { verb: 'save', path: [] })
    expect(handbook.organization).toMatchObject({ leads: 'both', board: 'Board of Directors' })
    expect(handbook.positions.director.on).toEqual(['board'])
    const positions = () => Object.values(handbook.positions).map(({ id, title, on }) => ({ id, title, on }))
    readStructure(handbook, { positions: positions(), organization: { leads: 'both', board: 'Trustees', executive: 'Steering Committee' }, wanted: { committee: 'Audit Committee' } }, { verb: 'add', path: ['committees'] })
    expect(handbook.organization).toMatchObject({ board: 'Trustees', executive: 'Steering Committee' })
    // Its head is not on the executive committee for that alone, which here is the board's.
    expect(handbook.positions['audit-committee-head'].on).toEqual(['committee:audit-committee'])
    readStructure(handbook, { positions: positions(), committees: [{ id: 'audit-committee', name: 'Audit Committee', madeBy: '(board)' }], organization: { leads: 'both' } }, { verb: 'save', path: [] })
    expect(handbook.committees['audit-committee']).toMatchObject({ of: 'board', setIn: 'pnp/board-committees' })
    expect(handbook.organization).toMatchObject({ board: 'Trustees', executive: 'Steering Committee' })
  })
})
