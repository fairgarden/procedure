import { describe, expect, it } from 'vitest'
import { checklistOf } from '@fairgarden/procedure/lib/handbook/checklist'
import { FIRST_QUESTIONS, writeFirst } from '@fairgarden/procedure/lib/handbook/first'
import { folderOf } from '@fairgarden/procedure/lib/handbook/folder'
import { emptyHandbook, type Handbook, type PermissionPolicy } from '@fairgarden/procedure/lib/handbook/model'
import { policyToRego, regoOptions } from '@fairgarden/procedure/lib/handbook/rego'
import { AGREEMENTS, agreementsIn, packageOfStandard, STANDARDS, standardNamed, standardsIn } from '@fairgarden/procedure/lib/handbook/standards'
import { compileHandbook } from '@fairgarden/procedure/lib/handbook/compile'
import { openBundle } from '@fairgarden/procedure/lib/handbook/evaluate'
import { problemsIn } from '@fairgarden/procedure/lib/handbook/structure'
import { tryWith } from '@fairgarden/procedure/lib/handbook/trial'
import { policiesOf } from '@fairgarden/procedure/lib/handbook/authority'
import { linkedRego, standardPackage } from '@fairgarden/policy/build'

const policiesOfHandbook = (handbook: Handbook) => ({ policies: policiesOf(handbook) })
import { answering } from './helpers/answering'

/** Standard policies: what the services ask, by the same names everywhere, whichever of an organization's policies answers. */

const written = (): Handbook => {
  const handbook = emptyHandbook()
  writeFirst(handbook, answering(FIRST_QUESTIONS, { name: 'Maple Street Garden', purpose: 'To look after a garden' }))
  for (const { form } of checklistOf(handbook)) form!.build(handbook, answering(form!.questions))
  return handbook
}
const MEMBERSHIP = standardNamed('membership.fairgarden.org/policies/joining')!
const standardProblems = (handbook: Handbook) => problemsIn(handbook).filter(({ code }) => code.startsWith('standard-'))
/** What the build writes for each standard a folder's policies answer, by its package. */
const linked = (folder: ReadonlyMap<string, string>) =>
  new Map(
    linkedRego([...folder].filter(([file]) => file.endsWith('.rego') && !file.endsWith('_test.rego')).map(([file, text]) => ({ layer: 0, file, text }))).map(({ pkg, text }) => [pkg, text])
  )

describe('a standard policy', () => {
  it('is asked at the package fg-policy writes for it', () => {
    for (const { name } of [...STANDARDS, ...AGREEMENTS]) expect(packageOfStandard(name)).toBe(standardPackage(name))
  })

  it('is named the same everywhere, and filled by what the checklist’s templates write', () => {
    expect(STANDARDS.map(({ name }) => name)).toContain('membership.fairgarden.org/policies/good-standing')
    // Each module's, as the service that asks it.
    expect(new Set(STANDARDS.map(({ name }) => name.split('.')[0]))).toEqual(new Set(['membership', 'growth', 'documents', 'www', 'procedure', 'finances', 'donations', 'meetings', 'events', 'operations', 'projects', 'authorities']))
    const filled = standardsIn(written())
    expect(Object.fromEntries([...filled].map(([standard, policy]) => [standard, policy.id]))).toMatchObject({
      'membership.fairgarden.org/policies/joining': 'becoming-a-member',
      'membership.fairgarden.org/policies/good-standing': 'member-in-good-standing',
      'membership.fairgarden.org/policies/voting': 'who-may-vote',
      'membership.fairgarden.org/policies/holding-office': 'who-may-serve',
      'meetings.fairgarden.org/policies/elections': 'electing-an-officer',
      'procedure.fairgarden.org/policies/amending-the-bylaws': 'changing-the-bylaws',
    })
    expect(standardProblems(written())).toEqual([])
  })

  it('is filled by a policy of the organization’s own that says so, in place of the template’s', () => {
    const handbook = written()
    const own: PermissionPolicy = { ...(handbook.policies['becoming-a-member'] as PermissionPolicy), id: 'joining-our-garden', title: 'Joining our garden', standard: MEMBERSHIP.name }
    handbook.policies['joining-our-garden'] = own
    expect(standardsIn(handbook).get(MEMBERSHIP.name)?.id).toBe('joining-our-garden')
  })

  it('cannot be filled twice, by the wrong kind of policy, or by one the services cannot tell what it reads', () => {
    const twice = written()
    twice.policies.another = { ...twice.policies['becoming-a-member'], id: 'another', standard: MEMBERSHIP.name }
    twice.policies['becoming-a-member'] = { ...twice.policies['becoming-a-member'], standard: MEMBERSHIP.name }
    expect(standardProblems(twice).map(({ code }) => code)).toEqual(['standard-twice', 'standard-twice'])
    expect(standardsIn(twice).has(MEMBERSHIP.name)).toBe(false)

    const wrong = written()
    wrong.policies['who-approves-spending'] = { ...wrong.policies['who-approves-spending'], standard: MEMBERSHIP.name }
    expect(standardProblems(wrong)).toEqual(expect.arrayContaining([expect.objectContaining({ code: 'standard-kind', level: 'error' })]))

    const unknown = written()
    unknown.policies['becoming-a-member'] = { ...unknown.policies['becoming-a-member'], standard: 'membership.fairgarden.org/policies/nothing-of-the-kind' }
    expect(standardProblems(unknown)).toEqual([expect.objectContaining({ code: 'standard-unknown', level: 'error' })])

    // Held to the standard's facts once it says it fills it.
    const untold = written()
    const joining = untold.policies['becoming-a-member'] as PermissionPolicy
    joining.standard = MEMBERSHIP.name
    joining.facts.push({ id: 'shoe-size', type: 'number', label: 'the applicant’s shoe size' })
    expect(standardProblems(untold)).toEqual([expect.objectContaining({ code: 'standard-untold', level: 'advice', what: 'shoe-size' })])
  })

  it('is written by the build, from what the policy that fills it says: the folder keeps no package of its own for it', () => {
    const files = folderOf(written())
    expect([...files.keys()].filter((file) => file.endsWith('_standard.rego'))).toEqual([])
    expect(files.get('bylaws/membership/becoming-a-member/becoming-a-member.rego')).toContain('#   standard: "membership.fairgarden.org/policies/joining"')
    const rego = linked(files).get('org.fairgarden.membership.policies.joining')!
    expect(rego).toContain('import data.handbook["maple-street-garden"].policies["becoming-a-member"] as answer_1')
    expect(rego).toContain('# entrypoint: true')
    expect(rego).toContain('decision := answer if answer := answer_1.decision with input as told')
    // The organization's own namespace is its root; the build adds the standards'.
    expect(JSON.parse(files.get('.manifest')!).roots).toEqual(['handbook/maple-street-garden'])
  })

  it('is said in the decision of the policy that fills it, so any version answers by its name', async () => {
    const handbook = written()
    expect(policyToRego(handbook.policies['becoming-a-member'], regoOptions(handbook))).toContain('#   standard: "membership.fairgarden.org/policies/joining"')
    const evaluator = await tryWith(handbook, 'who-may-vote')
    expect(evaluator.standards.get('membership.fairgarden.org/policies/voting')).toBe('who-may-vote')
    // Whose each responsibility is, which the app works out, fills its standard too; in the policy every service runs, procedure's own policies answer it.
    expect(standardsIn(policiesOfHandbook(handbook)).get('authorities.fairgarden.org/policies/responsibilities')?.id).toBe('who-does-what')
    expect([...folderOf(handbook).values()].some((text) => text.includes('package org.fairgarden.authorities.'))).toBe(false)
  })
})

describe('a standard agreement', () => {
  const NAME = 'finances.fairgarden.org/policies/fiscal-sponsorship-agreement'
  const withAgreement = (): Handbook => {
    const handbook = written()
    handbook.policies['checks-payable'] = {
      id: 'checks-payable',
      title: 'Donations by check',
      topic: 'money',
      kind: 'permission',
      subject: 'A check donated for a member',
      verb: 'is',
      action: 'made out right',
      standard: 'donations.fairgarden.org/policies/checks',
      facts: [
        { id: 'payable-to-sponsor', type: 'yes-no', label: 'it is payable to the sponsor', negative: 'it is payable to someone else' },
        { id: 'notes-the-member', type: 'yes-no', label: 'it notes the member it is for', negative: 'it does not say who it is for' },
      ],
      requirements: [
        { id: 'payable', condition: { match: 'all', tests: [{ fact: 'payable-to-sponsor', is: true }] } },
        { id: 'noted', condition: { match: 'all', tests: [{ fact: 'notes-the-member', is: true }] } },
      ],
      examples: [{ id: 'right', title: 'Made out right', facts: { 'payable-to-sponsor': true, 'notes-the-member': true }, expect: { allow: true } }],
    }
    handbook.pnp.chapters.push({
      id: 'sponsorship',
      title: 'Fiscal Sponsorship Agreement',
      standard: NAME,
      parts: [{ id: 'checks', title: '§ 2.2.1 Checks', text: 'All donation checks must be made payable to the sponsor.', policy: 'checks-payable' }],
      procedures: [],
      policies: [],
    })
    return handbook
  }

  it('is a document in the P&P that says so, asked clause by clause: by the standard a clause fills, or its own id', async () => {
    const handbook = withAgreement()
    expect(agreementsIn(handbook).get(NAME)?.clauses).toEqual(
      new Map([
        ['donations.fairgarden.org/policies/checks', 'checks-payable'],
        ['checks-payable', 'checks-payable'],
      ])
    )
    // In the policy every service runs, a package the build writes from what each clause says.
    const folder = folderOf(handbook)
    expect([...folder.keys()].filter((file) => file.endsWith('_standard.rego'))).toEqual([])
    const rego = linked(folder).get('org.fairgarden.finances.policies["fiscal-sponsorship-agreement"]')!
    expect(rego).toContain('decision := clause_1.decision if input.facts.clause == "donations.fairgarden.org/policies/checks"')
    expect(rego).toContain('decision := clause_1.decision if input.facts.clause == "checks-payable"')
    // And this service answers by it too.
    const { archive } = await compileHandbook(handbook)
    const evaluator = await openBundle(archive!)
    expect(evaluator.agreements.get(NAME)?.get('donations.fairgarden.org/policies/checks')).toBe('checks-payable')
    expect(evaluator.agreements.get(NAME)?.get('checks-payable')).toBe('checks-payable')
  })

  it('is one the services know, and one chapter at most', () => {
    const handbook = withAgreement()
    const codes = (given: Handbook) => problemsIn(given).filter(({ code }) => code.startsWith('agreement-')).map(({ code }) => code)
    expect(codes(handbook)).toEqual([])
    handbook.pnp.chapters.push({ ...handbook.pnp.chapters.at(-1)!, id: 'again', parts: [] })
    expect(codes(handbook)).toEqual(['agreement-twice', 'agreement-twice'])
    handbook.pnp.chapters.at(-1)!.standard = 'finances.fairgarden.org/policies/no-such-agreement'
    expect(codes(handbook)).toEqual(['agreement-unknown'])
  })
})
