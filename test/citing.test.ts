import { describe, expect, it } from 'vitest'
import { gist, gistOf } from '@fairgarden/procedure/lib/handbook/citing'
import { emptyHandbook, type Handbook, type Policy } from '@fairgarden/procedure/lib/handbook/model'
import { homesOf } from '@fairgarden/procedure/lib/handbook/placement'

/** What the card beside a link to a rule says of it. */

describe('the gist of some words', () => {
  it('is the first sentence or two, on one line, without the mark it is listed by', () => {
    expect(gist('Dues are twenty dollars.\nThey are due in March. Nobody is turned away.')).toBe('Dues are twenty dollars. They are due in March.')
    expect(gist('2. Harvesting any plot but your own is prohibited,\n   unless its gardener says yes.')).toBe('Harvesting any plot but your own is prohibited, unless its gardener says yes.')
    expect(gist('')).toBe('')
  })

  it('is one sentence where two have no room, and is cut between words where one has none', () => {
    expect(gist('One is short. Two is quite a lot longer than that.', 20)).toBe('One is short.')
    expect(gist('Everybody who gardens here, and their guests, shuts the gate.', 30)).toBe('Everybody who gardens here…')
  })
})

describe('what is cited', () => {
  const statement = (id: string, text: string): Policy => ({ id, title: id, topic: 'conduct', kind: 'statement', text })
  const garden = (): Handbook => {
    const handbook = emptyHandbook('Maple')
    handbook.policies = { gate: statement('gate', 'The gate is kept shut.'), water: statement('water', 'Water is shared.') }
    handbook.bylaws.articles = [{ id: 'conduct', title: 'Conduct', sections: [{ id: 'rules', title: 'Rules', text: 'Whoever is last out shuts the gate.', policy: 'gate' }] }]
    handbook.procedures = {
      opening: { id: 'opening', title: 'Opening', purpose: 'So that somebody is there.', steps: [] },
      closing: { id: 'closing', title: 'Closing', steps: [{ id: 'one', actor: 'The last out', action: 'shuts the gate', policies: [] }] },
    } as unknown as Handbook['procedures']
    return handbook
  }

  it('is a rule’s own words as they were adopted, and how it is read only where it has none, or is asked for that', () => {
    const handbook = garden()
    const homes = homesOf(handbook)
    expect(gistOf(handbook, 'policies', 'gate', homes.get('gate'))).toBe('Whoever is last out shuts the gate.')
    expect(gistOf(handbook, 'policies', 'gate', homes.get('gate'), true)).toBe('The gate is kept shut.')
    expect(gistOf(handbook, 'policies', 'water', homes.get('water'))).toBe('Water is shared.')
  })

  it('is what a procedure is for, or what is done first', () => {
    const handbook = garden()
    expect(gistOf(handbook, 'procedures', 'opening')).toBe('So that somebody is there.')
    expect(gistOf(handbook, 'procedures', 'closing')).toBe('The last out shuts the gate.')
  })
})
