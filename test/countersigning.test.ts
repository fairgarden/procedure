import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import type { About } from '@fairgarden/procedure/lib/emails'
import type { BindingPolicy } from '@fairgarden/procedure/lib/handbook/bindings'
import type { Handbook } from '@fairgarden/procedure/lib/handbook/model'
import type { Site } from '@fairgarden/procedure/lib/site'
import { useDatabase } from './helpers/database'
import { justNow } from './helpers/signing-in'

/** A garden signs its land trust's license on its own site, and what changes in it after that, with keys that follow one another. */

// eslint-disable-next-line react-hooks/rules-of-hooks -- no hook of React’s
const database = useDatabase()
const TRUST = 'trust.example'
const GARDEN = 'garden.example'
const LICENSE = 'garden-license'

const load = async () => ({
  agreed: await import('@fairgarden/procedure/lib/handbook/agreed'),
  api: await import('@fairgarden/procedure/lib/api'),
  bindings: await import('@fairgarden/procedure/lib/handbook/bindings'),
  countersigning: await import('@fairgarden/procedure/lib/countersigning'),
  deliveries: await import('@fairgarden/procedure/lib/deliveries'),
  drafts: await import('@fairgarden/procedure/lib/drafts'),
  written: await import('@fairgarden/procedure/lib/emails-written'),
  file: await import('@fairgarden/procedure/lib/agreement-file'),
  keys: await import('@fairgarden/procedure/lib/client-keys'),
  meeting: await import('@fairgarden/procedure/lib/meeting'),
  outline: await import('@fairgarden/procedure/lib/forms/outline'),
  parents: await import('@fairgarden/procedure/lib/parents'),
  proofs: await import('@fairgarden/procedure/lib/proofs'),
  signatures: await import('@fairgarden/procedure/lib/signatures'),
  signed: await import('@fairgarden/procedure/lib/signed'),
})
let on: Awaited<ReturnType<typeof load>>
const sites = {} as Record<string, Site>
/** What the garden's site sent last, to send again another way. */
let sent: Request | undefined

const at = (request: Request, host: string) => new Request(request, { headers: { ...Object.fromEntries(request.headers), host, 'x-forwarded-proto': 'https' } })
const signature = (request: Request) => {
  const here = at(request, TRUST)
  return on.api.answering(here, `host~${TRUST}`, (site, affiliate) => on.countersigning.takeSignature(site, affiliate, here, () => {}), on.api.affiliateAsking)
}

beforeAll(async () => {
  for (const name of ['BLOB_READ_WRITE_TOKEN', 'BLOB_STORE_ID', 'FG_PROCEDURE_S3_BUCKET', 'VERCEL']) vi.stubEnv(name, '')
  vi.stubEnv('FG_PROCEDURE_EMBEDDED_S3_PORT', String(22000 + (process.pid % 1000)))
  vi.stubEnv('FG_PROCEDURE_ID_URL', 'https://{tenant}/id')
  vi.stubEnv('FG_PROCEDURE_PARENT_TRUST_URL', `https://${TRUST}`)
  on = await load()
  const { resolveSite } = await import('@fairgarden/procedure/lib/site')
  const { rememberSignIn } = await import('@fairgarden/procedure/lib/people')
  for (const tenant of [TRUST, GARDEN]) {
    sites[tenant] = resolveSite(`host~${tenant}`, new Headers({ host: tenant }))!
    await rememberSignIn(tenant, { sub: 'ana', email: 'ana@example.com', ...justNow(), name: 'Ana', member: true, roles: ['officers'] })
    await rememberSignIn(tenant, { sub: 'ben', email: 'ben@example.com', ...justNow(), name: 'Ben', member: true, roles: [] })
  }
  const real = globalThis.fetch
  vi.stubGlobal('fetch', async (input: string | URL | Request, init?: RequestInit) => {
    const { hostname: host, pathname, searchParams } = new URL(input instanceof Request ? input.url : input)
    if (host === '127.0.0.1') return real(input, init)
    const request = new Request(input as string, { ...init, ...(init?.body ? { duplex: 'half' } : {}) } as RequestInit)
    if (pathname === '/api/v1alpha1/policydeliveries') return on.deliveries.askedToDeliver(at(request, host), `host~${host}`, () => {})
    if (pathname === '/api/v1alpha1/handbooks/current') {
      return on.api.answering(at(request, host), `host~${host}`, (site, affiliate) => on.api.getHandbook(site, 'current', { asOf: searchParams.get('asOf'), affiliate }), on.api.affiliateAsking)
    }
    if (pathname === '/api/v1alpha1/signatures') {
      sent = request.clone()
      return signature(request)
    }
    if (pathname === '/auth/jwks') return Response.json({ keys: await on.keys.publishedKeys(host) })
    throw new Error(`Nobody is at ${host}${pathname}`)
  })
}, 60_000)
afterAll(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
  vi.unstubAllEnvs()
})
beforeEach(() => {
  sent = undefined
})

const adopt = async (tenant: string, title: string, change: (handbook: Handbook) => void) => {
  const draft = await on.drafts.createDraft(tenant, 'ana', { title })
  await on.drafts.editDraft(tenant, draft.id, 'ana', change)
  await on.drafts.promote(tenant, draft.id, 'ana')
}
const ours = async () => {
  const { handbook } = await on.drafts.inForce(TRUST)
  return { handbook, binding: handbook.policies[LICENSE] as BindingPolicy }
}
/** As the garden's site has it. */
const theirs = async () => {
  const [parent] = (await on.parents.followedBy(sites[GARDEN])).organizations
  const handbook = on.parents.newestOf(parent)
  return { parent, handbook, binding: handbook.policies[LICENSE] as BindingPolicy }
}
const agree = async () => {
  const { handbook, binding } = await theirs()
  await adopt(GARDEN, `Agreeing ${on.agreed.agreedDigest(handbook, binding).slice(0, 8)}`, (own) => {
    own.organization.name = 'Serenity Gardens'
    const chapter = own.pnp.chapters[0] ?? on.outline.addChapter(own, 'What we agreed to')
    if (!own.policies.license) chapter.policies.push('license')
    own.policies.license = {
      id: 'license',
      title: 'The license',
      topic: 'other',
      kind: 'statement',
      text: 'The members agree to it.',
      agrees: { with: handbookNamespace(handbook.organization), to: LICENSE, digest: on.agreed.agreedDigest(handbook, binding) },
    }
  })
}
let handbookNamespace: typeof import('@fairgarden/procedure/lib/handbook/model').namespaceOf
const signOurs = async (as = { name: 'Ana Ortiz', as: 'President' }) => {
  const { handbook, binding } = await ours()
  return on.signatures.sign(sites[TRUST], { [LICENSE]: on.agreed.agreedDigest(handbook, binding) }, 'ana', as)
}
const signTheirs = async (as: { name?: string; seal?: true } = { seal: true }, by = 'ana') => on.countersigning.signTheirs(sites[GARDEN], (await theirs()).parent.id, LICENSE, by, as)
/** What the email about something says on the garden's site, as it goes. */
const says = (about: About) => on.written.emailFor(sites[GARDEN], { tenant: GARDEN, sub: 'ana', about } as never)
/** Who is still to be sent an email about signing on either site, and of what; and nobody is after that. */
const told = async () => {
  const { rows } = await database.pool.query("delete from procedure_emails where about ->> 'what' in ('sign', 'bound') returning tenant, sub, about")
  return (rows as { tenant: string; sub: string; about: Record<string, unknown> }[]).map(({ tenant, sub, about: { what, ...of } }) => [tenant === TRUST ? 'trust' : 'garden', sub, what, of]).sort()
}
const refused = async (work: Promise<unknown>) => work.then(() => undefined, (error: { code?: string }) => error.code)
/** Each site asks another for its keys again when it sees one it has not, but not twice in half a minute. */
const aMinute = () => vi.useFakeTimers({ toFake: ['Date'], now: Date.now() + 60_000, shouldAdvanceTime: true, advanceTimeDelta: 1 })
/** So many days pass for a site's keys, and it makes the next one, as when somebody signs in. */
const later = async (tenant: string, days: number) => {
  aMinute()
  await database.pool.query(`update procedure_client_keys set created_at = created_at - interval '${days} days' where tenant = $1`, [tenant])
  return (await on.keys.signingKey(tenant)).kid
}
const proven = async (side: 'us' | 'them', where: 'trust' | 'garden' = 'trust') => {
  const { handbook, binding } = where === 'trust' ? await ours() : await theirs()
  const confirmed = await on.meeting.confirmedOf(where === 'trust' ? TRUST : GARDEN, `https://${where === 'trust' ? GARDEN : TRUST}`)
  return on.proofs.provenIn(handbook, binding, binding.binds.signings!.at(-1)!, side, confirmed)
}
const fee = (amount: string) => (handbook: Handbook) => void (handbook.pnp.chapters.find(({ id }) => id === 'license-agreement')!.parts![0].text = `It is ${amount} a year.`)

describe('an agreement between two sites', () => {
  it('is authorized by the one, agreed to by the other, and in effect once both have signed', async () => {
    handbookNamespace = (await import('@fairgarden/procedure/lib/handbook/model')).namespaceOf
    await adopt(TRUST, 'The license', (handbook) => {
      handbook.organization.name = 'Maple Land Trust'
      handbook.pnp.chapters.push({ id: 'license-agreement', title: 'License Agreement', intro: 'The garden may use the land.', procedures: [], policies: [], parts: [{ id: 'fee', title: 'Use Fee', text: 'It is $100 a year.' }] })
      handbook.pnp.chapters.push({ id: 'affiliated', title: 'Affiliated organizations', procedures: [], policies: [LICENSE] })
      handbook.affiliations.licensee = { id: 'licensee', name: 'Licensee', setIn: 'pnp/license-agreement' }
      handbook.affiliates.garden = { id: 'garden', name: 'Serenity Gardens', affiliations: ['licensee'], url: `https://${GARDEN}` }
      handbook.policies[LICENSE] = { id: LICENSE, title: 'Serenity Gardens: License Agreement', topic: 'other', kind: 'statement', text: 'Serenity Gardens is bound by “License Agreement”.', binds: { who: 'affiliate:garden', to: ['pnp/license-agreement'], signings: [] } }
    })
    // Ana put it in force, and so knows that it is to be signed; and Ben signs for nobody.
    expect(await told()).toEqual([])
    await on.deliveries.deliver(sites[TRUST])
    // On the garden's site, whoever signs for it, once: its members are to agree to it first.
    const bound = [['garden', 'ana', 'bound', { parent: 'trust', policies: [LICENSE] }]]
    expect(await told()).toEqual(bound)
    await on.parents.takeLatest(sites[GARDEN], (await on.parents.parentsOf(sites[GARDEN]))[0])
    expect(await told()).toEqual([])
    expect(on.bindings.inEffect((await theirs()).binding)).toBeUndefined()
    // Whoever signs for it does so for what its members agreed to, and nobody else does.
    expect(await refused(signTheirs())).toBe('changed_meanwhile')
    const aboutIt: About = { what: 'bound', parent: 'trust', policies: [LICENSE] }
    expect(await says(aboutIt)).toMatchObject({ subject: 'Maple Land Trust asks garden.example to agree to something', tags: ['Agreement'], html: expect.stringContaining(`href="https://${GARDEN}/parents/trust/policies/${LICENSE}"`) })
    await agree()
    // Once they have agreed, it is to be signed, and once it is signed there is nothing left to say.
    const agreed: About = { what: 'sign', ours: [], agreed: ['license'] }
    expect(await says(aboutIt)).toBeUndefined()
    expect(await says(agreed)).toMatchObject({ subject: 'Waiting for your signature: Serenity Gardens: License Agreement', html: expect.stringContaining(`href="https://${GARDEN}/parents/trust/policies/${LICENSE}"`) })
    expect(await refused(signTheirs({ seal: true }, 'ben'))).toBe('not_allowed')
    await signTheirs()
    await on.deliveries.deliver(sites[TRUST])
    expect(await says(agreed)).toBeUndefined()
    expect(await proven('them')).toEqual({ valid: true, host: GARDEN })
    expect(on.bindings.inEffect((await ours()).binding)).toBeUndefined()
    await signOurs()
    const { handbook, binding } = await ours()
    expect(on.bindings.inEffect(binding)).toBeDefined()
    expect(binding.binds.signings).toMatchObject([{ us: { name: 'Ana Ortiz', as: 'President' }, them: { seal: true } }])
    expect(on.agreed.toSign(handbook, binding)).toBeUndefined()
    // The garden's site goes by it as soon as it hears: nothing else is different.
    await on.deliveries.deliver(sites[TRUST])
    expect(on.bindings.inEffect((await theirs()).binding)).toBeDefined()
    expect((await theirs()).parent.waiting).toBeUndefined()
    expect(await proven('us', 'garden')).toEqual({ valid: true, host: TRUST })
    expect(await refused(signTheirs())).toBe('changed_meanwhile')
  }, 60_000)

  it('is signed again only for what changed, with a key that follows from the one before', async () => {
    const first = (await ours()).binding.binds.signings![0]
    const before = JSON.parse(Buffer.from(first.them!.proof!.signed.split('.')[0], 'base64url').toString()).jwk.kid
    expect(await told()).toEqual([])
    await adopt(TRUST, 'The fee', fee('$120'))
    await on.deliveries.deliver(sites[TRUST])
    expect(await told()).toEqual([['garden', 'ana', 'bound', { parent: 'trust', policies: [LICENSE] }]])
    // Signed as it was, it is in effect as it was.
    expect(on.agreed.waitsFor((await ours()).handbook, (await ours()).binding, 'them')).toBe(true)
    expect(on.bindings.inEffect((await ours()).binding)).toBeDefined()
    // On either site, what changed is between the documents then, which are asked for again, and now.
    for (const [read, now] of [[on.signed.ownAt(sites[TRUST]), await ours()], [on.signed.theirsAt(sites[GARDEN], { parent: 'trust' }), await theirs()]] as const) {
      const was = await on.signed.piecesAt(read, first, LICENSE)
      expect(on.agreed.agreedChanges(was!, on.agreed.agreedPieces(now.handbook, now.binding))).toEqual([{ key: 'pnp/license-agreement/fee', title: 'License Agreement: Use Fee', before: 'It is $100 a year.', after: 'It is $120 a year.' }])
    }

    // Four months on: four other keys, and the first is long gone from the site.
    for (let month = 0; month < 4; month += 1) await later(GARDEN, 31)
    const now = await later(GARDEN, 2)
    expect(now).not.toBe(before)
    expect((await on.keys.publishedKeys(GARDEN)).map(({ kid }) => kid)).not.toContain(before)
    expect(await refused(signTheirs())).toBe('changed_meanwhile')
    await agree()
    await signTheirs({ name: 'Bea Lund' })
    expect(await proven('them')).toEqual({ valid: true, host: GARDEN, before: { on: first.them!.on, same: true } })
    await signOurs()
    const { binding } = await ours()
    expect(binding.binds.signings).toHaveLength(2)
    expect(binding.binds.signings![1].them!.proof!.since!.length).toBeGreaterThan(2)
    expect(await proven('us')).toMatchObject({ before: { same: true } })
    await on.deliveries.deliver(sites[TRUST])
    expect(await proven('them', 'garden')).toMatchObject({ valid: true, before: { same: true } })
  }, 60_000)

  it('is refused with a key that nothing vouches for, until an officer of each has met the other', async () => {
    await adopt(TRUST, 'The fee again', fee('$130'))
    await on.deliveries.deliver(sites[TRUST])
    await agree()
    // After a leak: what whoever has it could sign is worth nothing.
    await on.keys.replaceKeys((await import('@fairgarden/procedure/lib/db').then(({ db }) => db())), { tenant: GARDEN, retire: true })
    aMinute()
    expect(await refused(signTheirs())).toBe('unknown_key')

    const [part, thumbprint] = (await on.meeting.codeFor(sites[GARDEN], (await on.meeting.partiesOf(sites[GARDEN])).find(({ url }) => url === `https://${TRUST}`)!)).split('/').slice(-2)
    expect(await on.meeting.partyIn(sites[TRUST], part)).toEqual({ name: 'Serenity Gardens', url: `https://${GARDEN}`, follows: true })
    // Only a key that its site has, and only by an officer.
    expect(await refused(on.meeting.confirmKey(sites[TRUST], part, 'nothing-of-theirs', 'ana'))).toBe('unknown_key')
    expect(await refused(on.meeting.confirmKey(sites[TRUST], part, thumbprint, 'ben'))).toBe('not_allowed')
    expect(await refused(on.meeting.confirmKey(sites[TRUST], on.meeting.partOf('https://nobody.example'), thumbprint, 'ana'))).toBe('unknown_key')
    await on.meeting.confirmKey(sites[TRUST], part, thumbprint, 'ana')
    // It has been the next one's turn since they met: that follows from the one they saw.
    await later(GARDEN, 31)
    await later(GARDEN, 2)
    await signTheirs()
    expect(await proven('them')).toMatchObject({ valid: true, before: { same: false }, met: expect.any(Date) })
    await signOurs()
    await on.deliveries.deliver(sites[TRUST])
    expect((await ours()).binding.binds.signings).toHaveLength(3)
  }, 60_000)

  it('can be checked from its file alone, by anybody', async () => {
    const { handbook, binding } = await ours()
    const signing = binding.binds.signings![2]
    const file = (await on.file.agreementFile({
      site: sites[TRUST],
      handbook,
      binding,
      number: 3,
      parties: on.signed.partiesIn(handbook, binding, sites[TRUST].url),
      first: 'us',
      after: await on.signed.piecesAt(on.signed.ownAt(sites[TRUST]), signing, LICENSE),
      confirmed: { us: [], them: await on.meeting.confirmedOf(TRUST, `https://${GARDEN}`) },
    } as never))!
    const read = async (change?: (copy: typeof file) => void) => {
      const copy = JSON.parse(JSON.stringify(file)) as typeof file
      change?.(copy)
      return on.file.checkAgreement(on.file.SignedAgreement.parse(copy))
    }
    const good = await read()
    expect(good.whole).toBe(true)
    expect(good.signatures).toHaveLength(6)
    expect(good.signatures.map(({ proven: one }) => one?.valid)).toEqual(Array(6).fill(true))
    expect(good.signatures.filter(({ side }) => side === 'us').slice(1).map(({ proven: one }) => one?.valid && one.before?.same)).toEqual([true, true])
    expect(good.signatures.at(-1)!.proven).toMatchObject({ before: { same: false }, met: expect.any(Date) })
    // Who they are is what each signed as, and what it says is put in words from what they signed.
    expect(file.spec.parties).toEqual({ us: { name: 'Maple Land Trust', url: `https://${TRUST}` }, them: { name: 'Serenity Gardens', url: `https://${GARDEN}` } })
    expect(good.signatures.at(-1)).toMatchObject({ side: 'them', who: 'Serenity Gardens', key: expect.stringMatching(/^[\w-]{43}$/) })
    expect(on.file.agreementWords(file)).toContain('It is $130 a year.')
    // Another number in it, another name under it, or a link left out.
    expect((await read((copy) => void ((copy.spec.pieces.find(({ key }) => key.endsWith('/fee'))!.of as { text: string }).text = 'It is $1 a year.'))).whole).toBe(false)
    // Another day, another organization, another address; or that somebody met them, when nobody did.
    expect((await read((copy) => void (copy.spec.signings[0].them.on = '2019-01-01'))).signatures[1].proven).toEqual({ valid: false })
    expect((await read((copy) => void (copy.spec.parties.them.name = 'Carver Community Garden'))).whole).toBe(false)
    expect((await read((copy) => void (copy.spec.parties.them.url = 'https://carver.example'))).whole).toBe(false)
    expect((await read((copy) => void delete copy.spec.seen)).signatures.at(-1)!.proven).not.toHaveProperty('met')
    const forged = await on.proofs.sayWhatWasSeen({ tenant: 'mallory.example', url: `https://${TRUST}` }, `https://${GARDEN}`, await on.meeting.confirmedOf(TRUST, `https://${GARDEN}`), [])
    expect((await read((copy) => void (copy.spec.seen!.them = forged!))).signatures.at(-1)!.proven).not.toHaveProperty('met')
    // Nothing can be written beside it for whoever only reads the file.
    await expect(read((copy) => void Object.assign(copy.spec.pieces[0], { text: 'It is free.' }))).rejects.toThrow(/text/)
    await expect(read((copy) => void Object.assign(copy.metadata, { title: 'Another agreement' }))).rejects.toThrow(/title/)
    expect((await read((copy) => void (copy.spec.signings[1].them.name = 'Somebody Else'))).signatures[3].proven).toEqual({ valid: false })
    expect((await read((copy) => void copy.spec.signings[1].them.proof!.since!.splice(1, 1))).signatures[3].proven).toMatchObject({ before: { same: false } })
    expect((await read((copy) => void (copy.spec.signings[1].digest = copy.spec.signings[0].digest))).signatures[2].proven).toEqual({ valid: false })
  }, 30_000)

  it('is signed by the garden alone, for this one, and just now', async () => {
    await adopt(TRUST, 'The fee once more', fee('$140'))
    await on.deliveries.deliver(sites[TRUST])
    await agree()
    await signTheirs()
    const { headers, ...given } = sent!
    void given
    const body = JSON.parse(await sent!.text()) as { spec: { signed: string; chain: string[] } }
    const post = (change: Partial<{ body: unknown; token: string }>) =>
      signature(new Request(`https://${TRUST}/api/v1alpha1/signatures`, { method: 'POST', headers: { authorization: change.token ?? headers.get('authorization')!, 'content-type': 'application/json' }, body: JSON.stringify(change.body ?? body) }))
    // The same again is nothing new.
    expect((await post({})).status).toBe(409)
    // What it signed for its own members, or before, is no signature here.
    expect((await post({ body: { ...body, spec: { ...body.spec, signed: (await ours()).binding.binds.signings![0].them!.proof!.signed } } })).status).toBe(422)
    // The trust's own key signs for nobody else.
    const forged = await on.proofs.prove({ tenant: TRUST, url: `https://${GARDEN}` }, { policy: LICENSE, digest: on.agreed.agreedDigest((await ours()).handbook, (await ours()).binding), to: `https://${TRUST}`, seal: true })
    expect((await post({ body: { ...body, spec: forged } })).status).toBe(422)
    expect((await post({ token: 'Bearer nothing' })).status).toBe(401)
    expect((await post({ body: { ...body, spec: { ...body.spec, name: 'Extra' } } })).status).toBe(422)
  }, 30_000)

  it('is written down by an officer where it was signed on paper, with nothing to verify, and can be taken out again', async () => {
    await on.signatures.writeDown(TRUST, LICENSE, 'ana', 'us', { on: '2026-12-01', name: 'Ana Ortiz' })
    expect(await refused(on.signatures.writeDown(TRUST, LICENSE, 'ben', 'us', undefined))).toBe('not_allowed')
    expect(await proven('us')).toBeUndefined()
    await on.signatures.writeDown(TRUST, LICENSE, 'ana', 'us', undefined)
    // It signs on its own site, so nobody here says that it signed on paper; and what was signed there is not an officer's to take out.
    expect(await refused(on.signatures.writeDown(TRUST, LICENSE, 'ana', 'them', { on: '2026-12-01', name: 'Bea Lund' }))).toBe('signs_there')
    expect(await refused(on.signatures.writeDown(TRUST, LICENSE, 'ana', 'them', undefined))).toBe('not_allowed')
    expect((await ours()).binding.binds.signings!.at(-1)).toMatchObject({ them: { seal: true } })
    expect((await ours()).binding.binds.signings!.at(-1)!.us).toBeUndefined()
  }, 30_000)

  it('keeps the file that came back', async () => {
    const papers = await import('@fairgarden/procedure/lib/papers')
    const of = { policy: LICENSE, digest: 'a'.repeat(64), side: 'them' as const }
    const pdf = Buffer.from('%PDF-1.7 signed')
    await papers.keepPaper(TRUST, of, pdf, 'ana')
    expect(Buffer.from((await papers.fetchPaper(TRUST, of))!).toString()).toBe('%PDF-1.7 signed')
    expect(await papers.papersOf(TRUST, LICENSE)).toEqual([{ digest: of.digest, side: 'them' }])
    expect(await papers.fetchPaper(GARDEN, of)).toBeUndefined()
    expect([papers.isPdf(pdf), papers.isPdf(Buffer.from('<html>'))]).toEqual([true, false])
  }, 30_000)

  it('is a file of the repository’s that reads back as it was, however long the chain', async () => {
    const { folderOf, handbookFromFolder } = await import('@fairgarden/procedure/lib/handbook/folder')
    const { handbook, binding } = await ours()
    const folder = folderOf(handbook)
    expect(handbookFromFolder(folder).policies[LICENSE]).toEqual(binding)
    const file = [...folder].find(([name]) => name.endsWith(`${LICENSE}.rego`))![1]
    expect(file.split('\n').filter((line) => line.length > 90)).toEqual([])
    // And nothing in it is for an agent to read.
    const { partsOf } = await import('@fairgarden/procedure/lib/agent/parts')
    expect(JSON.stringify(partsOf(handbook))).not.toContain(binding.binds.signings![0].them!.proof!.signed)
  })
})
