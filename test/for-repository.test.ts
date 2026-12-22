import { describe, expect, it } from 'vitest'
import { forRepository } from '../lib/handbook/for-repository.ts'
import { emptyHandbook, type Handbook, type PermissionPolicy } from '../lib/handbook/model.ts'
import { problemsIn } from '../lib/handbook/structure.ts'

/** What of a site's documents is proposed to its repository, which anybody may be able to read. */

const policy = (id: string, title: string): PermissionPolicy => ({
  id,
  title,
  topic: 'spaces',
  kind: 'permission',
  subject: 'A member',
  action: 'do it',
  facts: [{ id: 'asked', type: 'yes-no', label: 'they asked', negative: 'they did not ask' }],
  requirements: [{ id: 'asked', condition: { match: 'all', tests: [{ fact: 'asked', is: true }] } }],
  examples: [
    { id: 'yes', title: 'Asked', facts: { asked: true }, expect: { allow: true } },
    { id: 'no', title: 'Did not ask', facts: { asked: false }, expect: { allow: false, because: ['asked'] } },
  ],
})

/** The repository's one rule. */
const given = (): Handbook => {
  const handbook = emptyHandbook('Maple Street Garden')
  handbook.policies = { gates: policy('gates', 'Closing the gates') }
  handbook.pnp.chapters = [{ id: 'spaces', title: 'Spaces', procedures: [], policies: ['gates'] }]
  return handbook
}
/** With what was adopted on the site besides: rules that go by one another, among others that nobody has asked about. */
const inForce = (): Handbook => {
  const handbook = given()
  Object.assign(handbook.policies, { hoses: { ...policy('hoses', 'Using the hoses'), setBy: ['trained'] }, trained: policy('trained', 'Being trained'), dues: policy('dues', 'Who is behind on dues'), benches: policy('benches', 'Using the benches') })
  handbook.pnp.chapters.push({ id: 'own', title: 'Our own ways', intro: 'What only we need to know.', owner: 'water', procedures: [], policies: ['hoses', 'dues'] }, { id: 'more', title: 'More of them', procedures: [], policies: ['trained', 'benches'] })
  handbook.committees = { water: { id: 'water', name: 'Water' }, gates: { id: 'gates', name: 'Gates' } }
  handbook.inconsistencies = [{ id: 'when', title: 'Who said what', question: 'Which is it?', says: 'Both.', policies: ['dues'] }]
  return handbook
}
const errorsIn = (handbook: Handbook) => problemsIn(handbook).filter(({ level }) => level === 'error')
const drafted = (change: (handbook: Handbook) => void) => {
  const mine = inForce()
  change(mine)
  return forRepository({ base: inForce(), mine, given: given() })
}

describe('what goes to the repository', () => {
  it('is what the draft changes, and nothing that was adopted here', () => {
    const { handbook, needs } = drafted((mine) => {
      mine.policies.gates.title = 'Closing them'
      mine.policies.plots = policy('plots', 'Having a plot')
      mine.pnp.chapters[0].policies.push('plots')
    })
    expect(needs).toEqual([])
    expect(Object.keys(handbook.policies).sort()).toEqual(['gates', 'plots'])
    expect(handbook.pnp.chapters.map(({ id }) => id)).toEqual(['spaces'])
    expect(handbook.committees).toEqual({})
    expect(handbook.inconsistencies ?? []).toEqual([])
  })

  it('needs what something there goes by from now on, and what that goes by, and no more of where they are', () => {
    const { handbook, needs } = drafted((mine) => {
      mine.procedures.closing = { id: 'closing', title: 'Closing up', steps: [{ id: 'water', actor: 'A member', action: 'turns off the water', policies: [{ policy: 'hoses' }] }] }
      mine.pnp.chapters[0].procedures.push('closing')
    })
    expect(needs.map(({ key }) => key).sort()).toEqual(['chapters/more', 'chapters/own', 'committees/water', 'policies/hoses', 'policies/trained'])
    expect(needs.map(({ title }) => title).sort()).toEqual(['Being trained', 'More of them', 'Our own ways', 'Using the hoses', 'Water'])
    expect(errorsIn(handbook)).toEqual([])
    expect(handbook.pnp.chapters.map(({ policies }) => policies)).toEqual([['gates'], ['hoses'], ['trained']])
    // The committee that has the name of a rule there is not needed for that.
    expect(Object.keys(handbook.committees)).toEqual(['water'])
    expect(JSON.stringify(handbook)).not.toMatch(/dues|benches|Who said what/i)
  })

  it('needs no words for what is wrong with the draft itself', () => {
    const { needs } = drafted((mine) => {
      mine.policies.gates = { ...policy('gates', ''), examples: [] }
    })
    expect(needs).toEqual([])
  })
})
