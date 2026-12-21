import { describe, expect, it } from 'vitest'
import { alsoTakes, alsoWhen } from '../lib/handbook/additions.ts'
import { BASICS, buildBasic } from '../lib/handbook/basics.ts'
import { formFor } from '../lib/handbook/checklist.ts'
import { emptyHandbook, type ChoicePolicy, type Handbook, type PermissionPolicy } from '../lib/handbook/model.ts'
import { leftOut } from '../lib/handbook/readback.ts'
import { buildStarter, STARTERS } from '../lib/handbook/starters.ts'
import { adoptable, answering, type Given } from './helpers/answering.ts'
import './handbook/fixtures.ts'

/** Adding to a rule in a line, and keeping what was added when its questions are answered again. */

const answer = (handbook: Handbook, id: string, given: Given = {}) => {
  const starter = STARTERS.find((each) => each.id === id)!
  buildStarter(handbook, starter, answering(starter.questions!, given))
  return handbook
}
const permission = (handbook: Handbook, id: string) => handbook.policies[id] as PermissionPolicy
const choice = (handbook: Handbook, id: string) => handbook.policies[id] as ChoicePolicy

describe('adding to a rule', () => {
  it('has what it also takes, what somebody is told, and a situation that shows it', async () => {
    const handbook = answer(emptyHandbook('Test'), 'who-gets-help')
    handbook.policies['getting-help'] = alsoTakes(permission(handbook, 'getting-help'), 'They have a bag with them.', 'Bring a bag, or ask for one.')
    const { requirements, examples } = permission(handbook, 'getting-help')
    expect(requirements.at(-1)).toMatchObject({ id: 'also-they-have-a-bag-with-them', reason: 'Bring a bag, or ask for one.' })
    expect(examples.at(-1)).toMatchObject({ expect: { allow: false, because: ['also-they-have-a-bag-with-them'] } })
    await adoptable(handbook, 'one thing more')
  }, 60_000)

  it('starts a rule where nothing was asked before', async () => {
    const handbook = answer(emptyHandbook('Test'), 'who-gets-help', { who: '', need: 'asks', times: '0' })
    expect(permission(handbook, 'getting-help').always).toBe(true)
    handbook.policies['getting-help'] = alsoTakes(permission(handbook, 'getting-help'), 'there is some left')
    expect(permission(handbook, 'getting-help')).toMatchObject({ requirements: [{ id: 'also-there-is-some-left' }], examples: [{ expect: { allow: true } }, { expect: { allow: false } }] })
    await adoptable(handbook, 'the first thing it takes')
  }, 60_000)

  it('has a case before the others, decided by somebody new or somebody there already', async () => {
    const handbook = answer(emptyHandbook('Test'), 'signing-a-contract')
    const before = choice(handbook, 'who-signs-a-contract')
    handbook.policies['who-signs-a-contract'] = alsoWhen(before, 'it is with a relative of an officer', 'The members, at a meeting')
    handbook.policies['who-signs-a-contract'] = alsoWhen(choice(handbook, 'who-signs-a-contract'), 'it is a renewal on the same terms', 'any one officer')
    const { cases, outcomes } = choice(handbook, 'who-signs-a-contract')
    expect(cases.map(({ id, outcome }) => [id, outcome]).slice(0, 2)).toEqual([['also-it-is-a-renewal-on-the-same-terms', 'one'], ['also-it-is-with-a-relative-of-an-officer', 'the-members-at-a-meeting']])
    expect(outcomes).toHaveLength(before.outcomes.length + 1)
    await adoptable(handbook, 'two more cases')
  }, 60_000)

  it('keeps what was added when the questions are answered again, in an example or the bylaws', async () => {
    const handbook = answer(emptyHandbook('Test'), 'who-gets-help')
    handbook.policies['getting-help'] = alsoTakes(permission(handbook, 'getting-help'), 'they have a bag with them')
    const form = formFor(STARTERS.find(({ id }) => id === 'who-gets-help')!)!
    // Nothing to warn of: it is not left out.
    expect(leftOut(handbook, form.questions, form.build)).toEqual([])
    answer(handbook, 'who-gets-help', { times: '2', need: 'shows' })
    const rule = permission(handbook, 'getting-help')
    expect(rule.requirements.map(({ id }) => id)).toEqual(['who-it-is-for', 'need', 'how-often', 'also-they-have-a-bag-with-them'])
    await adoptable(handbook, 'answered again, with what was added')
    // Even where the template then asks nothing at all.
    answer(handbook, 'who-gets-help', { who: '', need: 'asks', times: '0' })
    expect(permission(handbook, 'getting-help').requirements.map(({ id }) => id)).toEqual(['also-they-have-a-bag-with-them'])
    await adoptable(handbook, 'only what was added')

    answer(handbook, 'signing-a-contract')
    handbook.policies['who-signs-a-contract'] = alsoWhen(choice(handbook, 'who-signs-a-contract'), 'it is with a relative of an officer', 'the members, at a meeting')
    answer(handbook, 'signing-a-contract', { alone: '0', two: '500' })
    expect(choice(handbook, 'who-signs-a-contract').cases.map(({ id }) => id)).toEqual(['also-it-is-with-a-relative-of-an-officer', 'middling'])
    await adoptable(handbook, 'a case kept, answered again')

    const belongs = BASICS.find(({ id }) => id === 'who-belongs')!
    buildBasic(handbook, belongs, answering(belongs.questions, {}))
    handbook.policies['becoming-a-member'] = alsoTakes(permission(handbook, 'becoming-a-member'), 'they live on the block')
    buildBasic(handbook, belongs, answering(belongs.questions, { hours: '4' }))
    expect(permission(handbook, 'becoming-a-member').requirements.at(-1)?.id).toBe('also-they-live-on-the-block')
    await adoptable(handbook, 'the bylaws, answered again')
  }, 120_000)
})
