import { describe, expect, it } from 'vitest'
import { emptyHandbook, type Handbook, type PermissionPolicy } from '../lib/handbook/model.ts'
import { inOrderOf } from '../lib/handbook/order.ts'

/** What documents name, in the order they name it: the database has another. */

const rule = (id: string, facts: Record<string, boolean>): PermissionPolicy => ({
  id,
  title: id,
  topic: 'spaces',
  kind: 'permission',
  subject: 'A member',
  action: 'do it',
  facts: ['asked-first', 'dry'].map((fact) => ({ id: fact, type: 'yes-no', label: fact, negative: `not ${fact}` })),
  requirements: [{ id: 'dry', condition: { match: 'all', tests: [{ fact: 'dry', is: true }] } }],
  examples: [{ id: 'yes', title: 'Yes', facts, expect: { allow: true } }],
})
const documents = (policies: PermissionPolicy[], links: Record<string, string>): Handbook => ({
  ...emptyHandbook('Maple'),
  policies: Object.fromEntries(policies.map((policy) => [policy.id, policy])),
  origins: { trust: { id: 'trust', name: 'The Trust', kind: 'parent', links } },
})
const factsOf = (handbook: Handbook, id: string) => Object.keys((handbook.policies[id] as PermissionPolicy).examples[0].facts)

describe('documents written as files', () => {
  it('name things in the order they did, and what is new after them', () => {
    const before = documents([rule('gates', { dry: true, 'asked-first': true })], { 'the license agreement': 'license', dues: 'dues' })
    const next = documents([rule('hoses', { dry: true, 'asked-first': true }), rule('gates', { 'asked-first': false, dry: true })], { dues: 'fees', bylaws: 'bylaws', 'the license agreement': 'license' })
    const ordered = inOrderOf(before, next)
    expect(ordered).toEqual(next)
    expect(factsOf(ordered, 'gates')).toEqual(['dry', 'asked-first'])
    // As its policy asks for them, where nobody has written them yet.
    expect(factsOf(ordered, 'hoses')).toEqual(['asked-first', 'dry'])
    expect(factsOf(inOrderOf(undefined, next), 'hoses')).toEqual(['asked-first', 'dry'])
    expect(Object.entries(ordered.origins.trust.links!)).toEqual([['the license agreement', 'license'], ['dues', 'fees'], ['bylaws', 'bylaws']])
  })

  it('keep a list as it is now, whatever was in it before', () => {
    const lists = (...ids: string[]): Handbook => ({ ...emptyHandbook('Maple'), pnp: { ...emptyHandbook('Maple').pnp, chapters: ids.map((id) => ({ id, title: id, procedures: [], policies: [] })) } })
    expect(inOrderOf(lists('a', 'b', 'c'), lists('c', 'd', 'a')).pnp.chapters.map(({ id }) => id)).toEqual(['c', 'd', 'a'])
  })
})
