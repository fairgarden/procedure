import { describe, expect, it } from 'vitest'
import { emptyHandbook, type Handbook } from '@fairgarden/procedure/lib/handbook/model'
import { bodiesOf, positionsHeld, positionsOn } from '@fairgarden/procedure/lib/handbook/positions'

const handbook: Handbook = {
  ...emptyHandbook('Maple'),
  committees: { 'tool-committee': { id: 'tool-committee', name: 'Tool Committee' } },
  positions: {
    secretary: { id: 'secretary', title: 'Recording Secretary', on: ['officers'] },
    head: { id: 'head', title: 'Head of Tools', on: ['committee:tool-committee', 'executive'] },
  },
}
const bodies = (roles: string[], rest: Partial<Parameters<typeof bodiesOf>[2]> = {}) =>
  bodiesOf(handbook, [{ id: 'compost', createdBy: 'lee' }], { sub: 'ana', roles, member: false, ...rest }).sort()

describe('roles another service assigns', () => {
  it('are positions by their id or their title, however they are written', () => {
    for (const role of ['secretary', 'Recording Secretary', 'the recording secretary']) expect(positionsHeld(handbook, [role]).map(({ id }) => id)).toEqual(['secretary'])
    expect(positionsHeld(handbook, ['admin', 'constructor', '__proto__', ''])).toEqual([])
  })
  it('are a committee by its name, where it is kept under another', () => {
    const named: Handbook = { ...handbook, committees: { tools: { id: 'tools', name: 'The Tool Committee' } } }
    for (const role of ['tools', 'Tool Committee', 'the tool committee']) expect(bodiesOf(named, [], { sub: 'ana', roles: [role], member: false })).toEqual(['committee:tools'])
  })
  it('put somebody on what the position sits on, and an officer on the executive committee', () => {
    expect(bodies(['secretary'])).toEqual(['executive', 'officers'])
    expect(bodies(['Head of Tools'])).toEqual(['committee:tool-committee', 'executive'])
    expect(bodies(['Tool Committee'], { member: true })).toEqual(['committee:tool-committee', 'membership'])
    expect(bodies([])).toEqual([])
    expect(positionsOn(handbook, 'executive').map(({ id }) => id)).toEqual(['secretary', 'head'])
  })
  it('are the officers’ where the documents put nobody among those, and somebody on the executive committee', () => {
    const led: Handbook = { ...handbook, positions: { chair: { id: 'chair', title: 'Chair', on: ['executive'] }, head: handbook.positions.head } }
    expect(bodiesOf(led, [], { sub: 'ana', roles: ['Chair'], member: false }).sort()).toEqual(['executive', 'officers'])
    expect(bodies(['Head of Tools'])).not.toContain('officers')
  })
  it('name a body outright, as the first officers are before there are positions', () => {
    for (const role of ['officers', 'Officer', 'the officers']) expect(bodies([role])).toEqual(['executive', 'officers'])
    expect(bodies(['executive'])).toEqual(['executive'])
    expect(bodies(['Executive Committee'])).toEqual(['executive'])
    // Only one there is: this organization has no board.
    expect(bodies(['board'])).toEqual([])
    const boarded: Handbook = { ...handbook, organization: { ...handbook.organization, leads: 'board', board: 'Board of Trustees' } }
    expect(bodiesOf(boarded, [], { sub: 'ana', roles: ['Board of Trustees'], member: false })).toEqual(['board'])
    expect(bodiesOf(boarded, [], { sub: 'ana', roles: ['board'], member: false })).toEqual(['board'])
  })

  it('never make somebody one of the membership: only the members service says who is', () => {
    expect(bodies(['membership', 'members'])).toEqual([])
  })
  it('put somebody in a group, as starting it does', () => {
    expect(bodies(['Compost'])).toEqual(['group:compost'])
    expect(bodies([], { sub: 'lee' })).toEqual(['group:compost'])
  })
})
