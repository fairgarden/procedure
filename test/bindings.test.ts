import { execFileSync } from 'node:child_process'
import { cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { describe, expect, it } from 'vitest'
import { BUILTINS, readBundle } from '@fairgarden/policy'
import { loadPolicy } from '@open-policy-agent/opa-wasm'
import { exportHandbook } from '@fairgarden/procedure/lib/export'
import { readAffiliates } from '@fairgarden/procedure/lib/forms/affiliates'
import { readBinding, startBinding } from '@fairgarden/procedure/lib/forms/binding'
import { fieldsOf, intentOf } from '@fairgarden/procedure/lib/forms/fields'
import { readPolicy } from '@fairgarden/procedure/lib/forms/policy'
import { asToldTo } from '@fairgarden/procedure/lib/handbook/affiliates'
import { sha256Of } from '@fairgarden/procedure/lib/handbook/files'
import { agreedChanges, agreedDigest, agreedPieces, signedOnto, toSign, waitsFor } from '@fairgarden/procedure/lib/handbook/agreed'
import { bindingsOn, bindingsTo, inEffect, isBinding, policiesBoundBy, settledFor, signatoriesOf, signedAsIn, type BindingPolicy } from '@fairgarden/procedure/lib/handbook/bindings'
import { check } from '@fairgarden/procedure/lib/handbook/checks'
import { memoryFor } from '@fairgarden/procedure/lib/handbook/evaluate'
import { FIRST_QUESTIONS, writeFirst } from '@fairgarden/procedure/lib/handbook/first'
import { folderOf, handbookFromFolder, staleIn } from '@fairgarden/procedure/lib/handbook/folder'
import { emptyHandbook, type Handbook, type PermissionPolicy, type Policy, type Signing, type Term } from '@fairgarden/procedure/lib/handbook/model'
import { opaPath } from '@fairgarden/procedure/lib/handbook/opa'
import { problemsIn } from '@fairgarden/procedure/lib/handbook/structure'
import { textOf } from '@fairgarden/procedure/lib/handbook/text'
import { answering } from './helpers/answering'

/** What an affiliate is bound to is said in a policy of its own, and never in the agreement, which stays as it was adopted for everybody who signs it. */

const spending: PermissionPolicy = {
  id: 'spending-alone',
  title: 'What a garden spends without asking',
  topic: 'money',
  kind: 'permission',
  subject: 'A garden',
  action: 'spend from its account without asking',
  facts: [
    { id: 'cost', type: 'money', label: 'the cost' },
    { id: 'threshold', type: 'money', label: 'what the garden may spend by itself' },
    { id: 'budgeted', type: 'yes-no', label: 'it is in the budget', negative: 'it is not in the budget' },
  ],
  requirements: [{ id: 'within', condition: { match: 'all', tests: [{ fact: 'cost', compare: 'at-most', to: { fact: 'threshold' } }, { fact: 'budgeted', is: true }] }, reason: 'It is more than the garden may spend by itself.' }],
  examples: [
    { id: 'little', title: 'A bag of soil', facts: { cost: 20, threshold: 100, budgeted: true }, expect: { allow: true } },
    { id: 'much', title: 'A shed', facts: { cost: 900, threshold: 100, budgeted: true }, expect: { allow: false, because: ['within'] } },
  ],
}

/** A land trust with a license every garden signs, and a form for what each may spend. */
const trust = (): Handbook => {
  const handbook = emptyHandbook()
  writeFirst(handbook, answering(FIRST_QUESTIONS, { name: 'Maple Land Trust', purpose: 'To look after gardens' }))
  handbook.pnp.chapters.push(
    { id: 'license-agreement', title: 'License Agreement', intro: 'The garden may use the land.', procedures: [], policies: [], parts: [{ id: 'use-fee', title: 'Use Fee', text: 'It is $100 a year.' }, { id: 'hours', title: 'Hours', text: 'It is open on Sundays.' }] },
    { id: 'financial-controls', title: 'Financial Controls', procedures: [], policies: ['spending-alone'] }
  )
  handbook.policies['spending-alone'] = structuredClone(spending)
  handbook.affiliations = { licensee: { id: 'licensee', name: 'Licensee', setIn: 'pnp/license-agreement' } }
  handbook.affiliates = {
    serenity: { id: 'serenity', name: 'Serenity Gardens', affiliations: ['licensee'], url: 'https://serenity.example/procedure' },
    carver: { id: 'carver', name: 'Carver Community Garden', affiliations: ['licensee'] },
  }
  return handbook
}

const formOf = (fields: Record<string, string>, intent = 'save') => {
  const form = new FormData()
  for (const [name, value] of Object.entries(fields)) form.append(name, value)
  form.append('intent', intent)
  return [fieldsOf(form), intentOf(form)] as const
}
const chapterIn = (handbook: Handbook) => () => {
  const found = handbook.pnp.chapters.find(({ id }) => id === 'affiliated')
  if (found) return found
  const chapter = { id: 'affiliated', title: 'Affiliated organizations', procedures: [], policies: [] }
  handbook.pnp.chapters.push(chapter)
  return chapter
}
const bind = (handbook: Handbook, who: string, to: string, signed = 'yes'): BindingPolicy => startBinding(handbook, { who, to, signed }, chapterIn(handbook))!
/** The form as it is on the page, with something changed in it. */
const send = (handbook: Handbook, id: string, changed: Record<string, string>, intent = 'save') => {
  const before = handbook.policies[id] as BindingPolicy
  const [fields, meant] = formOf(
    { title: before.title, who: before.binds.who, text: before.text, ...(before.binds.signings ? { signed: 'yes' } : {}), ...Object.fromEntries(before.binds.to.map((to, index) => [`to.${index}.at`, to])), ...Object.fromEntries((before.terms ?? []).flatMap((term) => ('value' in term ? [[`terms.${term.id}`, String(term.value)]] : []))), ...changed },
    intent
  )
  return (handbook.policies[id] = readBinding(handbook, before, fields, meant)) as BindingPolicy
}
const signedBy = (handbook: Handbook, binding: BindingPolicy, ...sides: ('us' | 'them')[]): Signing => ({
  asOf: '2026-12-01T00:00:00.000Z',
  digest: agreedDigest(handbook, binding),
  to: binding.binds.to,
  policies: policiesBoundBy(handbook, binding),
  ...(binding.terms ? { terms: binding.terms } : {}),
  ...(sides.includes('us') ? { us: { on: '2026-12-02', name: 'Ana Ortiz', as: 'President' } } : {}),
  ...(sides.includes('them') ? { them: { on: '2026-12-05', seal: true } } : {}),
})
const sign = (handbook: Handbook, id: string, ...sides: ('us' | 'them')[]) => {
  const binding = handbook.policies[id] as BindingPolicy
  handbook.policies[id] = { ...binding, binds: { ...binding.binds, signings: [...(binding.binds.signings ?? []), signedBy(handbook, binding, ...sides)] } }
  return handbook.policies[id] as BindingPolicy
}

describe('a policy that binds an affiliate', () => {
  it('says whom it binds and to what, for as long as nobody has put it another way', () => {
    const handbook = trust()
    const binding = bind(handbook, 'affiliate:serenity', 'pnp/financial-controls')
    expect(binding).toMatchObject({ kind: 'statement', title: 'Serenity Gardens: Financial Controls', topic: 'money', text: 'Serenity Gardens is bound by “Financial Controls”.', binds: { who: 'affiliate:serenity', to: ['pnp/financial-controls'], signings: [] } })
    expect(handbook.pnp.chapters.at(-1)!.policies).toEqual([binding.id])
    send(handbook, binding.id, { 'wanted.document': 'pnp/license-agreement' }, 'add:to.document')
    expect(handbook.policies[binding.id]).toMatchObject({ title: 'Serenity Gardens: Financial Controls and License Agreement', text: 'Serenity Gardens is bound by “Financial Controls” and “License Agreement”.' })
    const worded = send(handbook, binding.id, { title: 'What Serenity Gardens signed', text: `${(handbook.policies[binding.id] as BindingPolicy).text} It has a sub-account.` })
    send(handbook, binding.id, {}, 'remove:to.1')
    expect(handbook.policies[binding.id]).toMatchObject({ title: worded.title, text: 'Serenity Gardens is bound by “Financial Controls”. It has a sub-account.' })
    // Nobody is bound to what there is none of, nor somebody who is not there.
    expect(startBinding(handbook, { who: 'affiliate:nobody', to: 'bylaws' }, chapterIn(handbook))).toBeUndefined()
    expect(startBinding(handbook, { who: 'affiliate:serenity', to: 'pnp/nothing' }, chapterIn(handbook))).toBeUndefined()
  })

  it('settles what those policies ask, with a line of its words for each', () => {
    const handbook = trust()
    const { id } = bind(handbook, 'affiliate:serenity', 'pnp/financial-controls', '')
    const settled = send(handbook, id, { 'terms.threshold': '500', 'terms.budgeted': 'yes' })
    expect(settled.terms).toEqual([
      { id: 'threshold', label: 'what the garden may spend by itself', type: 'money', value: 500 },
      { id: 'budgeted', label: 'it is in the budget', type: 'yes-no', value: true, yes: 'it is in the budget', no: 'it is not in the budget' },
    ])
    expect(textOf(handbook, `policies/${id}.json`)).toContain('On these terms:\n- what the garden may spend by itself: $500\n- it is in the budget')
    expect(settledFor(handbook, handbook.affiliates.serenity, ['spending-alone'])).toEqual({ threshold: 500, budgeted: true })
    expect(settledFor(handbook, handbook.affiliates.carver, ['spending-alone'])).toEqual({})
    expect(send(handbook, id, { 'terms.budgeted': 'yes' }, 'clear:budgeted').terms!.map((term) => term.id)).toEqual(['threshold'])
    expect((handbook.policies[id] as BindingPolicy).text).not.toContain('budget')
  })

  it('binds everyone that is something, whose terms give way to one’s own', () => {
    const handbook = trust()
    const all = bind(handbook, 'affiliation:licensee', 'pnp/financial-controls')
    // Each of them would have to sign for itself.
    expect(all.binds.signings).toBeUndefined()
    expect(all.text).toBe('Each Licensee is bound by “Financial Controls”.')
    send(handbook, all.id, { 'terms.threshold': '50', 'terms.budgeted': 'yes' })
    const own = bind(handbook, 'affiliate:serenity', 'policies/spending-alone', '')
    send(handbook, own.id, { 'terms.threshold': '500' })
    expect(settledFor(handbook, handbook.affiliates.serenity, ['spending-alone'])).toEqual({ threshold: 500, budgeted: true })
    expect(settledFor(handbook, handbook.affiliates.carver, ['spending-alone'])).toEqual({ threshold: 50, budgeted: true })
    expect(bindingsTo(handbook, 'spending-alone').map(({ id }) => id).sort()).toEqual([all.id, own.id].sort())
    expect(problemsIn(handbook).filter(({ code }) => code.startsWith('binding'))).toEqual([])
  })

  it('is told to whom it binds, and to nobody else', () => {
    const handbook = trust()
    const [all, serenitys, carvers] = [bind(handbook, 'affiliation:licensee', 'pnp/license-agreement'), bind(handbook, 'affiliate:serenity', 'pnp/financial-controls'), bind(handbook, 'affiliate:carver', 'pnp/financial-controls')]
    const told = asToldTo(handbook, 'https://serenity.example/procedure')
    expect([all, serenitys, carvers].map(({ id }) => Object.hasOwn(told.policies, id))).toEqual([true, true, false])
    expect(told.pnp.chapters.at(-1)!.policies).toEqual([all.id, serenitys.id])
    expect(bindingsOn(told, told.affiliates.serenity).map(({ id }) => id)).toEqual([all.id, serenitys.id])
    // What it was told comes to the same there.
    expect(agreedDigest(JSON.parse(JSON.stringify(told)) as Handbook, told.policies[serenitys.id] as BindingPolicy)).toBe(agreedDigest(handbook, serenitys))
  })

  it('comes to the same on both sites, though what it binds them to is beside what is another’s', () => {
    const handbook = trust()
    // Carver's has words of its own in the chapter, and Serenity is bound to all of that.
    const carvers = bind(handbook, 'affiliate:carver', 'pnp/financial-controls')
    const own: Policy = { ...structuredClone(handbook.policies[carvers.id]), id: 'carver-agrees', agrees: { with: 'carver', to: 'license', digest: 'a'.repeat(64) } } as never
    delete (own as { binds?: unknown }).binds
    handbook.policies['carver-agrees'] = own
    const serenitys = bind(handbook, 'affiliate:serenity', 'pnp/affiliated')
    const told = asToldTo(handbook, 'https://serenity.example/procedure')
    expect(Object.hasOwn(told.policies, carvers.id)).toBe(false)
    expect(agreedDigest(told, told.policies[serenitys.id] as BindingPolicy)).toBe(agreedDigest(handbook, serenitys))
  })

  it('comes to the same however its words are kept: as one, or with a page of their own for some of them', () => {
    const handbook = trust()
    const [license] = handbook.pnp.chapters.filter(({ id }) => id === 'license-agreement')
    const say = (id: string): Policy => ({ id, title: id, topic: 'conduct', kind: 'statement', text: 'As it says.' })
    Object.assign(handbook.policies, { gates: say('gates'), dogs: say('dogs') })
    const [text, gates, dogs] = ['1. Close the gate.\n2. Dogs are on a leash.', '1. Close the gate.', '2. Dogs are on a leash.']
    const use = { id: 'garden-use', title: 'Garden Use', text }
    license.parts = [...license.parts!, { ...use, policy: 'gates', also: ['dogs'] }]
    const binding = bind(handbook, 'affiliation:licensee', 'pnp/license-agreement')
    const whole = agreedDigest(handbook, binding)
    license.parts = [...license.parts.slice(0, -1), { ...use, passages: [{ id: 'dogs-here', title: 'Dogs', text: dogs, policy: 'dogs' }, { id: 'the-gate', title: 'The gate', text: gates, policy: 'gates' }] }]
    expect(agreedDigest(handbook, binding)).toBe(whole)

    // One of them can be all that somebody is bound to.
    const one = { ...binding, binds: { ...binding.binds, to: ['pnp/license-agreement/garden-use/dogs-here'] } } as BindingPolicy
    expect(agreedPieces(handbook, one).map(({ key, text: said }) => [key, said])).toEqual([['binding', expect.any(String)], ['pnp/license-agreement/garden-use/dogs-here', dogs], ['policies/dogs', expect.any(String)]])
  })

  it('goes with nothing that a group keeps for itself', () => {
    const handbook = trust()
    handbook.checklist = { unneeded: ['hours'], because: { hours: 'Nobody could agree.' }, local: { asked: [] } } as never
    handbook.inconsistencies = [{ id: 'fees', title: 'Two fees', note: 'We charge twice.', policies: ['spending-alone'], where: [] }] as never
    handbook.answers = { name: 'Maple' } as never
    handbook.written = { first: 'x' } as never
    handbook.repository = { digest: 'd', builtAt: '2026-12-01T00:00:00.000Z', url: 'https://github.com/maple/private', holds: { organization: 'x' } }
    const told = asToldTo(handbook, 'https://serenity.example/procedure')
    expect(told.checklist).toEqual({ local: { asked: [] } })
    for (const kept of ['inconsistencies', 'answers', 'written', 'repository']) expect(told).not.toHaveProperty(kept)
  })

  it('is marked in its file as nobody else’s to read, as an affiliate is, and a rule is not', () => {
    const handbook = trust()
    const one = bind(handbook, 'affiliate:serenity', 'pnp/financial-controls')
    const all = bind(handbook, 'affiliation:licensee', 'pnp/license-agreement', '')
    const folder = folderOf(handbook)
    const marked = [...folder].flatMap(([file, text]) => (text.includes('\n#   withheld: true\n') ? [file.split('/').at(-1)] : [])).sort()
    expect(marked).toEqual(['carver.affiliate.rego', 'serenity.affiliate.rego', `${one.id}.rego`].sort())
    expect(marked).not.toContain(`${all.id}.rego`)
    expect(staleIn(folder)).toEqual([])
    // One written by hand without it is not as it should be, which the check says.
    const [file, text] = [...folder].find(([name]) => name.endsWith('/carver.affiliate.rego'))!
    expect(staleIn(new Map(folder).set(file, text.replace('#   withheld: true\n', '')))).toEqual([file])
  })

  it('is kept in a file like any other, and read back from it', () => {
    const handbook = trust()
    const { id } = bind(handbook, 'affiliate:serenity', 'pnp/financial-controls')
    send(handbook, id, { 'terms.threshold': '500' })
    sign(handbook, id, 'us', 'them')
    const folder = folderOf(handbook)
    const read = handbookFromFolder(folder)
    expect(read.policies[id]).toEqual(handbook.policies[id])
    expect(staleIn(folder)).toEqual([])
    const beside = folder.get('affiliates/serenity.affiliate.rego')!
    expect(beside).toMatch(/bound_to := \{"serenity-gardens-financial-controls": \["spending-alone"\]\}/)
    expect(beside).not.toContain('signed_terms')
    expect(folder.get('affiliates/carver.affiliate.rego')).not.toContain('bound_to')
  })

  it('says what is wrong with it', () => {
    const handbook = trust()
    const { id } = bind(handbook, 'affiliate:serenity', 'pnp/financial-controls')
    const wrong = (change: (binding: BindingPolicy) => void) => {
      const copy = structuredClone(handbook)
      change(copy.policies[id] as BindingPolicy)
      return problemsIn(copy).flatMap(({ code, what }) => (code.startsWith('binding') ? [[code, what]] : []))
    }
    expect(wrong(() => {})).toEqual([])
    expect(wrong(({ binds }) => void (binds.who = 'affiliate:gone'))).toEqual([['binding-unknown-who', 'gone']])
    expect(wrong(({ binds }) => void (binds.to = ['pnp/gone']))).toEqual([['binding-unknown-policy', 'pnp/gone']])
    expect(wrong(({ binds }) => void (binds.to = []))).toEqual([['binding-to-nothing', undefined]])
    expect(wrong(({ binds }) => void (binds.who = 'affiliation:licensee'))).toEqual([['binding-signed-by-many', undefined]])
    expect(wrong((binding) => void (binding.terms = [{ id: 'threshold', type: 'text', label: 'The threshold', value: 'a lot' } as Term]))).toEqual([['binding-term-misfit', 'The threshold']])
  })

  it('goes with whoever it bound, and is not lost by the usual editor', () => {
    const handbook = trust()
    const { id } = bind(handbook, 'affiliate:serenity', 'pnp/financial-controls')
    const [fields, intent] = formOf({ title: 'Renamed', text: 'Words' })
    expect(readPolicy({ ...handbook.policies[id], bindsFollowers: true }, fields, intent)).toMatchObject({ title: 'Renamed', bindsFollowers: true, binds: { who: 'affiliate:serenity' } })
    const [none, removing] = formOf({}, 'remove:affiliates.0')
    readAffiliates(handbook, none, removing)
    expect(Object.values(handbook.policies).filter(isBinding)).toEqual([])
    expect(Object.keys(handbook.affiliates)).toEqual(['carver'])
  })
})

describe('signing it', () => {
  it('takes both sides, and nothing it settles is gone by until then', () => {
    const handbook = trust()
    const { id } = bind(handbook, 'affiliate:serenity', 'pnp/financial-controls')
    send(handbook, id, { 'terms.threshold': '500' })
    const now = () => handbook.policies[id] as BindingPolicy
    expect(inEffect(now())).toBeUndefined()
    expect(toSign(handbook, now())).toEqual({ digest: agreedDigest(handbook, now()), signed: {} })
    expect(settledFor(handbook, handbook.affiliates.serenity, ['spending-alone'])).toEqual({})
    expect(folderOf(handbook).get('affiliates/serenity.affiliate.rego')).toMatch(/authorized_to := \{/)
    sign(handbook, id, 'us')
    expect([waitsFor(handbook, now(), 'us'), waitsFor(handbook, now(), 'them')]).toEqual([false, true])
    expect(settledFor(handbook, handbook.affiliates.serenity, ['spending-alone'])).toEqual({})
    now().binds.signings![0].them = { on: '2026-12-05', seal: true }
    expect(toSign(handbook, now())).toBeUndefined()
    expect(settledFor(handbook, handbook.affiliates.serenity, ['spending-alone'])).toEqual({ threshold: 500 })
    expect(textOf(handbook, `policies/${id}.json`)).toContain('Signed by this organization: Ana Ortiz, President, 2026-12-02; by them: Seal, 2026-12-05')
  })

  it('is what was signed, where it was counted in the order it is read, as it was up to 0.1.0-alpha.4', () => {
    const handbook = trust()
    const { id } = bind(handbook, 'affiliate:serenity', 'pnp/financial-controls')
    send(handbook, id, { 'wanted.document': 'pnp/license-agreement' }, 'add:to.document')
    const now = () => handbook.policies[id] as BindingPolicy
    const inOrder = sha256Of(agreedPieces(handbook, now()).map(({ key, of }) => [key, of]))
    const sorted = agreedDigest(handbook, now())
    expect(inOrder).not.toBe(sorted)
    sign(handbook, id, 'us')
    now().binds.signings![0].digest = inOrder
    expect(toSign(handbook, now())).toMatchObject({ digest: inOrder, signed: { us: {} } })
    sign(handbook, id, 'them')
    now().binds.signings = [{ ...now().binds.signings![0], them: { on: '2026-12-05', seal: true } }]
    expect(toSign(handbook, now())).toBeUndefined()
    // Another word of it is still something to sign, counted as it is now.
    handbook.pnp.chapters.find((chapter) => chapter.id === 'license-agreement')!.parts![0].text = 'It is $120 a year.'
    expect(toSign(handbook, now())).toMatchObject({ digest: agreedDigest(handbook, { ...now(), binds: { ...now().binds, signings: [] } }), signed: {} })
  })

  it('is of what changed, once all of it has been signed, and goes by what was signed until then', () => {
    const handbook = trust()
    const { id } = bind(handbook, 'affiliate:serenity', 'pnp/license-agreement')
    send(handbook, id, { 'wanted.document': 'pnp/financial-controls' }, 'add:to.document')
    send(handbook, id, { 'terms.threshold': '500' })
    sign(handbook, id, 'us', 'them')
    const signed = structuredClone(handbook)
    const now = () => handbook.policies[id] as BindingPolicy
    const changed = () => agreedChanges(agreedPieces(signed, signed.policies[id] as BindingPolicy), agreedPieces(handbook, now()))

    // What is only said about it is no change to it, nor is anything else in the documents.
    handbook.policies['spending-alone'].purpose = 'So that nobody waits for a bag of soil.'
    handbook.bylaws.articles[0].title = 'Another name'
    expect(toSign(handbook, now())).toBeUndefined()

    handbook.pnp.chapters.find((chapter) => chapter.id === 'license-agreement')!.parts![0].text = 'It is $120 a year.'
    expect(changed()).toEqual([{ key: 'pnp/license-agreement/use-fee', title: 'License Agreement: Use Fee', before: 'It is $100 a year.', after: 'It is $120 a year.' }])
    expect(toSign(handbook, now())).toMatchObject({ since: { asOf: '2026-12-01T00:00:00.000Z' }, signed: {} })

    // A heading that is another is seen to change as its words do.
    const chapters = handbook.pnp.chapters
    const fee = chapters.find((chapter) => chapter.id === 'license-agreement')!.parts![0]
    fee.title = 'Annual Fee'
    expect(changed()).toMatchObject([{ title: 'License Agreement: Annual Fee', before: 'License Agreement: Use Fee\n\nIt is $100 a year.', after: 'License Agreement: Annual Fee\n\nIt is $120 a year.' }])
    fee.title = 'Use Fee'

    // Terms of its own are changed the same way: by both.
    send(handbook, id, { 'terms.threshold': '900' })
    expect(changed().map(({ key }) => key)).toEqual(['binding', 'pnp/license-agreement/use-fee'])
    expect(settledFor(handbook, handbook.affiliates.serenity, ['spending-alone'])).toEqual({ threshold: 500 })
    expect(folderOf(handbook).get('affiliates/serenity.affiliate.rego')).toMatch(/signed_terms := \{"[a-z-]+": \{"threshold": 500\}\}/)
    sign(handbook, id, 'us', 'them')
    expect(settledFor(handbook, handbook.affiliates.serenity, ['spending-alone'])).toEqual({ threshold: 900 })
    expect(toSign(handbook, now())).toBeUndefined()

    // A rule put under the same heading since is one that nobody has signed.
    const added = { ...structuredClone(spending), id: 'borrowing-alone', title: 'What a garden borrows' }
    handbook.policies['borrowing-alone'] = added
    chapters.find((chapter) => chapter.id === 'financial-controls')!.policies.push('borrowing-alone')
    expect(settledFor(handbook, handbook.affiliates.serenity, ['borrowing-alone'])).toEqual({})
    expect(folderOf(handbook).get('affiliates/serenity.affiliate.rego')).not.toMatch(/bound_to := .*borrowing-alone/)
    expect(waitsFor(handbook, now(), 'them')).toBe(true)
    delete handbook.policies['borrowing-alone']
    chapters.find((chapter) => chapter.id === 'financial-controls')!.policies.pop()

    // Bound to less, they are bound to all of it until both have signed that too.
    send(handbook, id, {}, 'remove:to.1')
    expect(settledFor(handbook, handbook.affiliates.serenity, ['spending-alone'])).toEqual({ threshold: 900 })
  })

  it('is nothing that a draft can do, and is not lost by one', () => {
    const inForce = trust()
    const { id } = bind(inForce, 'affiliate:serenity', 'pnp/financial-controls')
    const draft = structuredClone(inForce)
    send(draft, id, { 'terms.threshold': '900' })
    sign(draft, id, 'us', 'them')
    expect((signedAsIn(draft, inForce).policies[id] as BindingPolicy).binds.signings).toEqual([])
    const signings = sign(inForce, id, 'us', 'them').binds.signings
    expect((signedAsIn(draft, inForce).policies[id] as BindingPolicy).binds.signings).toEqual(signings)
    // Nobody has signed for somebody else.
    ;(draft.policies[id] as BindingPolicy).binds.who = 'affiliate:carver'
    expect((signedAsIn(draft, inForce).policies[id] as BindingPolicy).binds.signings).toEqual([])
  })

  it('goes onto whatever is in force by the time it gets there, as long as that says what was signed and nobody has signed since', () => {
    const base = trust()
    const { id } = bind(base, 'affiliate:serenity', 'pnp/financial-controls')
    const mine = structuredClone(base)
    sign(mine, id, 'us')
    const signings = (handbook: Handbook) => (handbook.policies[id] as BindingPolicy).binds.signings

    const elsewhere = structuredClone(base)
    elsewhere.organization.name = base.organization.name
    elsewhere.policies.sheds = { ...structuredClone(spending), id: 'sheds', title: 'The sheds' }
    expect(signings(signedOnto(base, mine, elsewhere))).toEqual(signings(mine))
    expect(signedOnto(base, mine, elsewhere).policies.sheds).toEqual(elsewhere.policies.sheds)

    const changed = structuredClone(base)
    changed.policies['spending-alone'].title = 'Spending without asking'
    expect(signings(signedOnto(base, mine, changed))).toEqual([])
    const theirs = structuredClone(base)
    sign(theirs, id, 'them')
    expect(signings(signedOnto(base, mine, theirs))).toEqual(signings(theirs))
    const gone = structuredClone(base)
    delete gone.policies[id]
    expect(signedOnto(base, mine, gone)).toBe(gone)

    // One written down by mistake is taken out of whatever it says now; and is no signature of it.
    const without = structuredClone(mine)
    ;(without.policies[id] as BindingPolicy).binds.signings = []
    const since = structuredClone(mine)
    since.policies['spending-alone'].title = 'Spending without asking'
    expect(signings(signedOnto(mine, without, since))).toEqual([])
  })

  it('is for a position that signs, or the president, or any officer', () => {
    const handbook = trust()
    handbook.positions = {}
    expect(signatoriesOf(handbook)).toEqual([])
    handbook.positions = { president: { id: 'president', title: 'President', on: ['officers'] }, secretary: { id: 'secretary', title: 'Secretary', on: ['officers'] } }
    expect(signatoriesOf(handbook).map(({ id }) => id)).toEqual(['president'])
    handbook.positions.secretary.signs = true
    expect(signatoriesOf(handbook).map(({ id }) => id)).toEqual(['secretary'])
  })
})

describe('any service', () => {
  it('can ask whether somebody is bound by a policy, and on what terms', async () => {
    const root = mkdtempSync(path.join(tmpdir(), 'fg-bindings-'))
    try {
      const handbook = trust()
      const { id } = bind(handbook, 'affiliate:serenity', 'pnp/financial-controls')
      send(handbook, id, { 'terms.threshold': '500' })
      sign(handbook, id, 'us', 'them')
      send(handbook, id, { 'terms.threshold': '900' })
      const waiting = bind(handbook, 'affiliate:carver', 'pnp/financial-controls')
      expect((await check(handbook)).report.holds).toBe(true)
      exportHandbook(handbook, path.join(root, 'policies'))
      mkdirSync(path.join(root, 'procedure'))
      cpSync(new URL('../policies', import.meta.url).pathname, path.join(root, 'procedure'), { recursive: true })
      const asked = 'org/fairgarden/procedure/policies/binding/decision'
      const opa = await opaPath()
      execFileSync(opa, ['build', '-t', 'wasm', '-e', asked, '-o', 'bundle.tar.gz', 'policies', 'procedure'], { cwd: root, stdio: 'pipe' })
      const { wasm } = await readBundle(readFileSync(path.join(root, 'bundle.tar.gz')), { allowUnsigned: true })
      const policy = await loadPolicy(wasm, memoryFor(wasm), BUILTINS)
      const answer = (affiliate: string) => (policy.evaluate({ facts: { affiliate, policy: 'spending-alone' } }, asked) as { result: Record<string, unknown> }[])[0].result
      expect(answer('serenity')).toEqual({ allow: true, reasons: {}, missing: [], terms: { threshold: 500 }, bindings: [id] })
      expect(answer('carver')).toMatchObject({ allow: false, reasons: { 'not-in-effect': expect.any(String) }, terms: {} })
      expect(waiting.binds.signings).toEqual([])
      expect(answer('nobody')).toMatchObject({ allow: false, reasons: { 'not-bound': expect.any(String) } })
    } finally {
      rmSync(root, { recursive: true, force: true })
    }
  }, 60_000)
})
