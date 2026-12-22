import { describe, expect, it } from 'vitest'
import type { Layer } from '@fairgarden/policy'
import { folderOf } from '../lib/handbook/folder.ts'
import { addChapter } from '../lib/forms/outline.ts'
import { emptyHandbook, type PermissionPolicy } from '../lib/handbook/model.ts'
import { manifestWithDocuments, withDocuments } from '../lib/service-policy.ts'

/** The documents in force, put into the policy a service was deployed with. */

const LAYERS: Layer[] = [
  { path: 'apps/id/policies', role: 'base' },
  { path: 'policies', role: 'organization' },
]
const quiet: PermissionPolicy = {
  id: 'quiet-hours',
  title: 'Quiet hours',
  topic: 'spaces',
  kind: 'permission',
  subject: 'Anyone',
  action: 'play music',
  facts: [{ id: 'late', type: 'yes-no', label: 'it is late', negative: 'it is not late' }],
  requirements: [{ id: 'early', condition: { match: 'all', tests: [{ fact: 'late', is: false }] } }],
  examples: [
    { id: 'early', title: 'Early', facts: { late: false }, expect: { allow: true } },
    { id: 'late', title: 'Late', facts: { late: true }, expect: { allow: false, because: ['early'] } },
  ],
}

const documents = (...policies: PermissionPolicy[]) => {
  const handbook = emptyHandbook()
  handbook.organization.name = '11th Street Garden'
  handbook.organization.namespace = '11th.garden'
  const chapter = addChapter(handbook, 'The garden')
  for (const policy of policies) {
    handbook.policies[policy.id] = structuredClone(policy)
    chapter.policies.push(policy.id)
  }
  return handbook
}
const kept = (at: string, ...policies: PermissionPolicy[]): [string, string][] => [...folderOf(documents(...policies))].flatMap(([file, text]) => (file.endsWith('.rego') || file.endsWith('page.md') ? [[`${at}/${file}`, text]] : []))

const others: [string, string][] = [
  ['apps/id/policies/id.rego', 'package fairgarden.id\n'],
  ['policies/membership.rego', 'package org.fairgarden.membership\n'],
]

describe('the documents in force in what a service was deployed with', () => {
  it('are put in place of the ones the repository had, with everything written by hand beside them kept', () => {
    const loud = { ...quiet, id: 'loud-hours', title: 'Loud hours' }
    const byHand: [string, string] = ['policies/garden/by-hand.rego', 'package garden.hand\n']
    const was = new Map([...others, ...kept('policies/garden', loud), byHand])
    const now = withDocuments({ sources: was, layers: LAYERS }, documents(quiet)).sources
    expect([...now.keys()].filter((file) => file.includes('loud'))).toEqual([])
    expect([...now.keys()].some((file) => file.startsWith('policies/garden/') && file.endsWith('quiet-hours.rego'))).toBe(true)
    for (const [file, text] of [...others, byHand]) expect(now.get(file)).toBe(text)
    // Tests are the repository's to run, and no service's.
    expect([...now.keys()].filter((file) => file.endsWith('_test.rego'))).toEqual([])
  })

  it('come out as they were where nothing changed', () => {
    const was = new Map([...others, ...kept('policies/garden', quiet)].filter(([file]) => !file.endsWith('_test.rego')))
    const { sources: now, layers } = withDocuments({ sources: was, layers: LAYERS }, documents(quiet))
    expect(layers).toEqual(LAYERS)
    expect(new Map([...now].sort())).toEqual(new Map([...was].sort()))
  })

  it('have the pages they are read from, laid out as they were', () => {
    const was = new Map([...others, ...kept('policies/garden', quiet)].filter(([file]) => !file.endsWith('_test.rego')))
    const page = [...was.keys()].find((file) => file.endsWith('quiet-hours/page.md'))!
    const byHand = was.get(page)!.replace('play music ', 'play\nmusic ')
    expect(byHand).not.toBe(was.get(page))
    const { sources: now } = withDocuments({ sources: new Map([...was, [page, byHand]]), layers: LAYERS }, documents(quiet))
    expect(now.get(page)).toBe(byHand)
    // What is said of them to nobody else stays where they are kept.
    expect([...now.keys()].filter((file) => file.endsWith('comments.md'))).toEqual([])
    const renamed = withDocuments({ sources: now, layers: LAYERS }, documents({ ...quiet, title: 'Peace' })).sources
    expect(renamed.get(page)).toMatch(/^# .*Peace$/m)
  })

  it('go in a folder of their own where the repository has none, which nothing else is in', () => {
    const now = withDocuments({ sources: new Map([...others, ['policies/11th-garden/other.rego', 'package other\n']]), layers: LAYERS }, documents(quiet)).sources
    expect([...now.keys()]).toContain('policies/11th-garden-2/organization.rego')
    expect(now.get('policies/11th-garden/other.rego')).toBe('package other\n')
  })

  it('go in a layer of their own, before the organization’s, where they are a parent’s that the repository does not have', () => {
    const { sources, layers } = withDocuments({ sources: new Map(others), layers: LAYERS }, documents(quiet), { parent: true })
    expect(layers).toEqual([LAYERS[0], { path: 'parents/11th-garden', role: 'parent' }, LAYERS[1]])
    expect([...sources.keys()]).toContain('parents/11th-garden/organization.rego')
    // Next time, they are where they were put.
    expect(withDocuments({ sources, layers }, documents(quiet), { parent: true }).layers).toEqual(layers)
  })

  it('are said to be there, and for this site alone where each organization has its own', () => {
    const handbook = documents(quiet)
    expect(manifestWithDocuments({ roots: ['fairgarden'], metadata: { tenants: { 'handbook/elm': ['elm.test'] } } }, handbook, 'garden.test')).toEqual({
      roots: ['fairgarden', 'handbook/11th.garden'],
      metadata: { tenants: { 'handbook/elm': ['elm.test'], 'handbook/11th.garden': ['garden.test'] } },
    })
    // One that takes everything, or has these, says nothing new.
    for (const manifest of [{ roots: [''] }, { roots: ['handbook'] }, {}, { roots: ['handbook/11th.garden'] }]) expect(manifestWithDocuments(manifest, handbook, 'garden.test')).toEqual(manifest)
    // A parent's are for whoever follows it.
    expect(manifestWithDocuments({ roots: ['fairgarden'], metadata: { tenants: {} } }, handbook)).toEqual({ roots: ['fairgarden', 'handbook/11th.garden'], metadata: { tenants: {} } })
  })
})
