import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'
import type { BindingPolicy } from '@fairgarden/procedure/lib/handbook/bindings'
import type { Handbook, PermissionPolicy } from '@fairgarden/procedure/lib/handbook/model'
import { useDatabase } from './helpers/database'
import { justNow } from './helpers/signing-in'

/** What an affiliate is asked and answered goes by what both sides last signed, whatever has been adopted since: on the site it is adopted on, and on its own. */

// eslint-disable-next-line react-hooks/rules-of-hooks -- no hook of React’s
useDatabase()
const TENANT = 'trust.example'
const CONTROLS = 'garden-controls'

/** What a garden may spend by itself: with one test more of it later. */
const spending = (most: number, asks: 'cost' | 'price' = 'cost'): PermissionPolicy => ({
  id: 'spending-alone',
  title: 'What a garden spends without asking',
  topic: 'money',
  kind: 'permission',
  subject: 'A garden',
  action: 'spend without asking',
  facts: [{ id: asks, type: 'money', label: `the ${asks}` }],
  requirements: [{ id: 'within', condition: { match: 'all', tests: [{ fact: asks, compare: 'at-most', to: { number: most } }] } }],
  examples: [
    { id: 'little', title: 'Soil', facts: { [asks]: 1 }, expect: { allow: true } },
    { id: 'much', title: 'A shed', facts: { [asks]: 100_000 }, expect: { allow: false, because: ['within'] } },
  ],
})

let on: {
  decisions: typeof import('@fairgarden/procedure/lib/decisions')
  drafts: typeof import('@fairgarden/procedure/lib/drafts')
  signatures: typeof import('@fairgarden/procedure/lib/signatures')
  affiliates: typeof import('@fairgarden/procedure/lib/handbook/affiliates')
  api: typeof import('@fairgarden/procedure/lib/api')
  bundles: typeof import('@fairgarden/procedure/lib/bundles')
  compile: typeof import('@fairgarden/procedure/lib/handbook/compile')
  evaluate: typeof import('@fairgarden/procedure/lib/handbook/evaluate')
}

beforeAll(async () => {
  for (const name of ['BLOB_READ_WRITE_TOKEN', 'BLOB_STORE_ID', 'FG_PROCEDURE_S3_BUCKET', 'VERCEL']) vi.stubEnv(name, '')
  vi.stubEnv('FG_PROCEDURE_EMBEDDED_S3_PORT', String(23000 + (process.pid % 1000)))
  on = {
    decisions: await import('@fairgarden/procedure/lib/decisions'),
    drafts: await import('@fairgarden/procedure/lib/drafts'),
    signatures: await import('@fairgarden/procedure/lib/signatures'),
    affiliates: await import('@fairgarden/procedure/lib/handbook/affiliates'),
    api: await import('@fairgarden/procedure/lib/api'),
    bundles: await import('@fairgarden/procedure/lib/bundles'),
    compile: await import('@fairgarden/procedure/lib/handbook/compile'),
    evaluate: await import('@fairgarden/procedure/lib/handbook/evaluate'),
  }
  await (await import('@fairgarden/procedure/lib/people')).rememberSignIn(TENANT, { sub: 'ana', email: 'ana@example.com', ...justNow(), name: 'Ana', member: true, roles: ['officers'] })
}, 60_000)
afterAll(() => {
  vi.unstubAllEnvs()
})

const adopt = async (title: string, change: (handbook: Handbook) => void) => {
  const draft = await on.drafts.createDraft(TENANT, 'ana', { title })
  await on.drafts.editDraft(TENANT, draft.id, 'ana', change)
  await on.drafts.promote(TENANT, draft.id, 'ana')
}
const signed = async (day: string) => {
  for (const side of ['us', 'them'] as const) await on.signatures.writeDown(TENANT, CONTROLS, 'ana', side, { on: day, name: 'Somebody' })
}
const inForce = async () => (await on.drafts.inForce(TENANT)).handbook
const ask = async (facts: Record<string, number>, affiliate?: string) => on.decisions.ask(TENANT, { policy: 'spending-alone', facts, ...(affiliate ? { affiliate } : {}) })
/** As the garden's own site asks it, of what it was told. */
const askThere = async (facts: Record<string, number>, read = there) => {
  const handbook = on.affiliates.asToldTo(await inForce(), 'https://garden.example')
  const { archive, digest, revision } = await on.compile.compileHandbook(handbook)
  const bundle = { digest: await on.bundles.keepBundle(TENANT, { archive: archive!, digest: digest!, revision }), revision }
  return on.decisions.askFollowed(TENANT, { handbook, bundle }, { policy: 'spending-alone', facts, read })
}
const there: import('@fairgarden/procedure/lib/decisions').ReadThen = async (asOf) => {
  // As its site asks for them, whether or not there was one then.
  const response = await on.api.getHandbook({ tenant: TENANT } as never, 'current', { asOf, affiliate: 'https://garden.example' })
  if (!response.ok) return undefined
  const handbook = ((await response.json()) as { spec: Handbook }).spec
  const opened = on.evaluate.openBundle((await on.compile.compileHandbook(handbook)).archive!)
  return { handbook, open: () => opened }
}

describe('a policy that an affiliate has signed', () => {
  it('is asked of it as anybody, while it is what they signed', async () => {
    await adopt('The controls', (handbook) => {
      handbook.organization.name = 'Maple Land Trust'
      handbook.policies['spending-alone'] = spending(100)
      handbook.pnp.chapters.push({ id: 'controls', title: 'Financial Controls', procedures: [], policies: ['spending-alone'] }, { id: 'affiliated', title: 'Affiliated organizations', procedures: [], policies: [CONTROLS] })
      handbook.affiliations.licensee = { id: 'licensee', name: 'Licensee', setIn: 'pnp/controls' }
      handbook.affiliates.garden = { id: 'garden', name: 'Serenity Gardens', affiliations: ['licensee'] }
      handbook.affiliates.other = { id: 'other', name: 'Carver Community Garden', affiliations: ['licensee'] }
      handbook.policies[CONTROLS] = { id: CONTROLS, title: 'Serenity Gardens: Financial Controls', topic: 'money', kind: 'statement', text: 'Serenity Gardens is bound by “Financial Controls”.', binds: { who: 'affiliate:garden', to: ['pnp/controls'], signings: [] } } satisfies BindingPolicy
    })
    await signed('2026-12-01')
    const answer = await ask({ cost: 80 }, 'garden')
    expect(answer).toMatchObject({ answer: { allow: true } })
    expect(answer.asSigned).toBeUndefined()
  }, 60_000)

  it('is asked of it as it was signed once it has changed, and of everybody else as it is', async () => {
    await adopt('Less', (handbook) => {
      handbook.policies['spending-alone'] = spending(50)
      // It has a site by now.
      handbook.affiliates.garden.url = 'https://garden.example'
    })
    expect(await ask({ cost: 80 })).toMatchObject({ answer: { allow: false } })
    expect(await ask({ cost: 80 }, 'other')).toMatchObject({ answer: { allow: false } })
    const theirs = await ask({ cost: 80 }, 'garden')
    expect(theirs).toMatchObject({ answer: { allow: true }, asSigned: { 'spending-alone': { on: '2026-12-01', asOf: expect.any(String) } } })
    expect((await ask({ cost: 80 }, 'other')).asSigned).toBeUndefined()
    // The same on its own site.
    expect(await askThere({ cost: 80 })).toMatchObject({ answer: { allow: true }, asSigned: { 'spending-alone': { on: '2026-12-01' } } })
  }, 60_000)

  it('asks what it asked then, where that is something else now', async () => {
    await adopt('Another word', (handbook) => void (handbook.policies['spending-alone'] = spending(50, 'price')))
    expect(await ask({ price: 80 })).toMatchObject({ answer: { allow: false } })
    expect(await ask({ cost: 80 }, 'garden')).toMatchObject({ answer: { allow: true } })
    expect((await ask({ price: 80 }, 'garden')).answer.missing).toEqual(['cost'])
    // The form is of the same.
    const handbook = await inForce()
    const held = on.decisions.withHeld(handbook, await on.decisions.heldAsSigned(handbook, 'garden', on.decisions.ownThen(TENANT)))
    expect((held.policies['spending-alone'] as PermissionPolicy).facts.map(({ id }) => id)).toEqual(['cost'])
  }, 60_000)

  it('is not decided for it at all where what it signed cannot be had', async () => {
    await expect(askThere({ cost: 80 }, async () => undefined)).rejects.toMatchObject({ name: 'BundleUnavailableError' })
    await expect(
      askThere({ cost: 80 }, async (asOf) => {
        const then = (await there(asOf))!
        then.handbook.policies['spending-alone'] = spending(1_000_000)
        return then
      })
    ).rejects.toMatchObject({ name: 'BundleUnavailableError' })
    await expect(ask({ cost: 80 }, 'nobody')).rejects.toMatchObject({ what: 'affiliate' })
  }, 60_000)

  it('is what it is now again once both have signed that', async () => {
    await adopt('No site after all', (handbook) => void delete handbook.affiliates.garden.url)
    await signed('2026-12-15')
    const answer = await ask({ price: 80 }, 'garden')
    expect(answer).toMatchObject({ answer: { allow: false } })
    expect(answer.asSigned).toBeUndefined()
  }, 60_000)
})
