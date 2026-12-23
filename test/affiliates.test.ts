import { once } from 'node:events'
import { createServer } from 'node:http'
import type { AddressInfo } from 'node:net'
import { execFileSync } from 'node:child_process'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { exportHandbook } from '@fairgarden/procedure/lib/export'
import { fieldsOf, intentOf } from '@fairgarden/procedure/lib/forms/fields'
import { AddressError, readAffiliates } from '@fairgarden/procedure/lib/forms/affiliates'
import { affiliateAt, affiliatesIn, affiliationsOf, asToldTo } from '@fairgarden/procedure/lib/handbook/affiliates'
import { headingTitles, hrefOfHeading } from '@fairgarden/procedure/lib/handbook/headings'
import { touchedBy } from '@fairgarden/procedure/lib/handbook/changes'
import { checklistOf } from '@fairgarden/procedure/lib/handbook/checklist'
import { proceduresText } from '@fairgarden/procedure/lib/handbook/document'
import { FIRST_QUESTIONS, writeFirst } from '@fairgarden/procedure/lib/handbook/first'
import { folderOf, handbookFromFolder, staleIn } from '@fairgarden/procedure/lib/handbook/folder'
import { Affiliate, emptyHandbook, isServiceUrl, type Handbook } from '@fairgarden/procedure/lib/handbook/model'
import { opaPath } from '@fairgarden/procedure/lib/handbook/opa'
import { asRepository, isFixed, repositoryDigest, withRepository } from '@fairgarden/procedure/lib/handbook/repository'
import { problemsIn } from '@fairgarden/procedure/lib/handbook/structure'
import { fetchOutside, lookupOutside } from '@fairgarden/procedure/lib/outside'
import { reaching } from '@fairgarden/procedure/lib/services'
import { answering } from './helpers/answering'

/** Who is affiliated with an organization is a matter of its policy: what one can be is set by its own words, and who is one is adopted beside them. */

afterEach(() => {
  vi.unstubAllEnvs()
})

/** A land trust, whose bylaws say who a member is, and whose gardens each sign a license. */
const trust = (): Handbook => {
  const handbook = emptyHandbook()
  writeFirst(handbook, answering(FIRST_QUESTIONS, { name: 'Maple Land Trust', purpose: 'To look after gardens' }))
  for (const { form } of checklistOf(handbook)) form!.build(handbook, answering(form!.questions))
  handbook.pnp.chapters.push({ id: 'license-agreement', title: 'License Agreement', intro: 'The garden may use the land.', procedures: [], policies: [], parts: [{ id: 'use-fee', title: 'Use Fee', text: 'It is $100 a year.' }] })
  const article = handbook.bylaws.articles[0]
  handbook.affiliations = {
    member: { id: 'member', name: 'Member Garden', setIn: `bylaws/${article.id}/${article.sections[0].id}` },
    licensee: { id: 'licensee', name: 'Licensee', setIn: 'pnp/license-agreement' },
  }
  handbook.affiliates = {
    serenity: { id: 'serenity', name: 'Serenity Gardens', affiliations: ['member', 'licensee'], url: 'https://serenity.example/procedure' },
    carver: { id: 'carver', name: 'Carver Community Garden', affiliations: ['licensee'] },
  }
  return handbook
}

const send = (handbook: Handbook, fields: Record<string, string | string[]>, intent = 'save') => {
  const form = new FormData()
  for (const [name, value] of Object.entries(fields)) for (const one of [value].flat()) form.append(name, one)
  form.append('intent', intent)
  readAffiliates(handbook, fieldsOf(form), intentOf(form))
}

describe('an affiliate, among the documents', () => {
  it('is kept in a file of its own, and what makes it one beside the words that do', () => {
    const handbook = trust()
    const folder = folderOf(handbook)
    const { member } = handbook.affiliations
    const lead = [...folder.keys()].find((file) => file.endsWith('/license-agreement/page.md'))!.replace('/page.md', '')
    expect(folder.has(`${lead}/licensee.affiliation.rego`)).toBe(true)
    expect(folder.has(`${member.setIn}/member.affiliation.rego`)).toBe(true)
    expect(folder.get('affiliates/serenity.affiliate.rego')).toContain('package handbook["maple-land-trust"].affiliates.serenity')
    const read = handbookFromFolder(folder)
    expect(read.affiliates).toEqual(handbook.affiliates)
    expect(read.affiliations).toEqual(handbook.affiliations)
    expect(staleIn(folder)).toEqual([])
  })

  it('is something a rule can turn on', async () => {
    const dir = mkdtempSync(path.join(tmpdir(), 'fg-affiliates-'))
    try {
      exportHandbook(trust(), dir)
      const query = 'x := {id: is | is := data.handbook["maple-land-trust"].affiliates[id].affiliations}'
      const said = JSON.parse(execFileSync(await opaPath(), ['eval', '--bundle', dir, '--format', 'json', query], { encoding: 'utf8' })) as { result: { bindings: { x: unknown } }[] }
      expect(said.result[0].bindings.x).toEqual({ serenity: ['member', 'licensee'], carver: ['licensee'] })
    } finally {
      rmSync(dir, { recursive: true, force: true })
    }
  }, 30_000)

  it('is adopted by whoever leads, is printed, and cannot be what the documents have no more', () => {
    const [before, after] = [trust(), trust()]
    delete after.affiliates.carver
    expect(touchedBy(before, after)).toMatchObject({ lead: true, bylaws: false, committees: [] })
    expect(proceduresText(before)).toContain('AFFILIATED ORGANIZATIONS\n- Carver Community Garden: Licensee [affiliate:carver]\n- Serenity Gardens: Member Garden, Licensee [affiliate:serenity]')
    delete after.affiliations.member
    after.affiliations.licensee.setIn = 'pnp/no-such-agreement'
    after.affiliates.oak = { id: 'oak', name: '', affiliations: [] }
    expect(problemsIn(after).filter(({ about }) => about.kind === 'affiliate' || about.kind === 'affiliation').map(({ code, what }) => [code, what])).toEqual([
      ['affiliate-unknown-affiliation', 'member'],
      ['affiliate-unnamed', undefined],
      ['affiliate-is-nothing', undefined],
      ['set-in-unknown', 'pnp/no-such-agreement'],
    ])
  })

  it('may be adopted on the dashboard, beside those the repository has', () => {
    const given = trust()
    const from = { digest: repositoryDigest(given), builtAt: '2026-12-21T00:00:00.000Z', handbook: given }
    const now = asRepository(from)
    now.affiliates.oak = { id: 'oak', name: 'Oak Street Garden', affiliations: ['licensee'] }
    expect([isFixed(now, { kind: 'affiliates', id: 'serenity' }), isFixed(now, { kind: 'affiliates', id: 'oak' })]).toEqual([true, false])
    // The next deployment has one fewer, and leaves the site's own where it is.
    const next = trust()
    delete next.affiliates.carver
    const merged = withRepository(now, { digest: repositoryDigest(next), builtAt: '2026-12-22T00:00:00.000Z', handbook: next })
    expect(affiliatesIn(merged).map(({ name }) => name)).toEqual(['Oak Street Garden', 'Serenity Gardens'])
  })

  it('is given the documents with itself in them, and nobody else', () => {
    const handbook = trust()
    const told = asToldTo(handbook, 'https://serenity.example/procedure/')
    expect(Object.keys(told.affiliates)).toEqual(['serenity'])
    expect(affiliationsOf(told, told.affiliates.serenity)).toEqual(['Member Garden', 'Licensee'])
    expect(asToldTo(handbook, 'https://elsewhere.example').affiliates).toEqual({})
    expect(headingTitles(handbook).get('pnp/license-agreement/use-fee')).toBe('License Agreement: Use Fee')
    expect(hrefOfHeading('pnp/license-agreement/use-fee')).toBe('/procedures#chapter-license-agreement-use-fee')
  })
})

describe('the form for them', () => {
  it('adds what a group can be, and one that is it', () => {
    const handbook = trust()
    handbook.affiliations = {}
    handbook.affiliates = {}
    send(handbook, { 'wanted.affiliation': 'Licensee' }, 'add:affiliations')
    send(handbook, { 'affiliations.0.id': 'licensee', 'affiliations.0.name': 'Licensed garden', 'affiliations.0.setIn': 'pnp/license-agreement', 'wanted.affiliate': 'Maple Street Garden' }, 'add:affiliates')
    expect(handbook.affiliations).toEqual({ licensee: { id: 'licensee', name: 'Licensed garden', setIn: 'pnp/license-agreement' } })
    expect(handbook.affiliates).toEqual({ 'maple-street-garden': { id: 'maple-street-garden', name: 'Maple Street Garden', affiliations: ['licensee'] } })
    const saved = { 'affiliates.0.id': 'maple-street-garden', 'affiliates.0.name': 'Maple Street Garden', 'affiliates.0.affiliations': ['licensee', 'no-such-thing'] }
    send(handbook, { ...saved, 'affiliates.0.url': 'maple.example/procedure/', 'changes.affiliatesWithin': '60' })
    expect(handbook.affiliates['maple-street-garden']).toEqual({ id: 'maple-street-garden', name: 'Maple Street Garden', affiliations: ['licensee'], url: 'https://maple.example/procedure' })
    expect(handbook.pnp.changes.affiliatesWithin).toBe(60)
    expect(() => send(handbook, { ...saved, 'affiliates.0.url': 'http://maple.example' })).toThrow(AddressError)
  })

  it('makes those already there the first thing a group can be, and leaves the second to be said', () => {
    const handbook = trust()
    handbook.affiliations = {}
    handbook.affiliates = {}
    send(handbook, { 'wanted.affiliate': 'Maple Street Garden' }, 'add:affiliates')
    expect(handbook.affiliates['maple-street-garden'].affiliations).toEqual([])
    const row = { 'affiliates.0.id': 'maple-street-garden', 'affiliates.0.name': 'Maple Street Garden' }
    send(handbook, { ...row, 'wanted.affiliation': 'Partner' }, 'add:affiliations')
    expect(handbook.affiliates['maple-street-garden'].affiliations).toEqual(['partner'])
    send(handbook, { ...row, 'affiliates.0.affiliations': ['partner'], 'affiliations.0.id': 'partner', 'affiliations.0.name': 'Partner', 'wanted.affiliation': 'Licensee' }, 'add:affiliations')
    expect(handbook.affiliates['maple-street-garden'].affiliations).toEqual(['partner'])
  })

  it('takes one away, and what nobody can be any longer from everybody who was', () => {
    const handbook = trust()
    // As the form has them: the member, then the licensee.
    send(handbook, {}, 'remove:affiliations.1')
    expect(affiliatesIn(handbook).map(({ id, affiliations }) => [id, affiliations])).toEqual([['carver', []], ['serenity', ['member']]])
    send(handbook, {}, 'remove:affiliates.1')
    expect(Object.keys(handbook.affiliates)).toEqual(['serenity'])
  })
})

describe('the address of one', () => {
  it('is over TLS, with nothing in it that is anybody’s secret', () => {
    expect(['https://maple.example', 'https://maple.example/procedure', 'http://localhost:3040', 'http://maple.localhost'].every(isServiceUrl)).toBe(true)
    expect(['http://maple.example', 'https://ana:secret@maple.example', 'https://maple.example?a=b', 'https://maple.example#a', 'ftp://maple.example', 'maple.example'].some(isServiceUrl)).toBe(false)
    expect(Affiliate.safeParse({ id: 'maple', name: 'Maple', affiliations: [], url: 'http://maple.example' }).success).toBe(false)
  })

  it('is the same however it is typed, and one affiliate’s alone', () => {
    const handbook = trust()
    const [id] = Object.keys(handbook.affiliates)
send(handbook, { 'affiliates.0.id': id, 'affiliates.0.name': 'Serenity Gardens', 'affiliates.0.affiliations': ['member'], 'affiliates.0.url': 'Maple.Example:443/procedure//' })
    expect(handbook.affiliates[id].url).toBe('https://maple.example/procedure')
    for (const url of ['https://maple.example/procedure', 'https://MAPLE.example/procedure/']) expect(affiliateAt(handbook, url)?.id).toBe(id)
    expect(affiliateAt(handbook, 'https://maple.example/Procedure')).toBeUndefined()

    // Written by hand in a file, too.
    expect(Affiliate.parse({ id, name: 'Serenity', affiliations: [], url: 'https://Maple.example/procedure/' }).url).toBe('https://maple.example/procedure')

    handbook.affiliates.twin = { id: 'twin', name: 'Twin', affiliations: [], url: 'https://maple.example/procedure' }
    expect(problemsIn(handbook).filter(({ code }) => code === 'affiliate-same-address')).toMatchObject([{ about: { kind: 'affiliate', id: 'twin' }, what: handbook.affiliates[id].name }])
  })

  it('is never one inside the network of a deployment that serves many organizations', async () => {
    // Something is there, and would answer.
    const server = createServer((_request, response) => response.end('secret')).listen(0, '127.0.0.1')
    await once(server, 'listening')
    const { port } = server.address() as AddressInfo
    const reach = (url: string, single = false, follows = true) => reaching({ single }, { follows })(url).then((response) => response.text(), () => undefined)
    expect(await reach(`http://127.0.0.1:${port}`)).toBe('secret')
    vi.stubEnv('NODE_ENV', 'production')
    const inside = ['https://127.0.0.1', 'https://10.1.2.3', 'https://169.254.169.254/procedure', 'https://172.20.0.1', 'https://192.168.1.1', 'https://[::1]', 'https://[fd00::1]', 'https://[::ffff:10.0.0.1]', 'https://localhost', `http://127.0.0.1:${port}`, `http://localhost:${port}`]
    for (const url of inside) await expect(fetchOutside(url), url).rejects.toThrow('nothing at that address')
    expect(await reach(`http://localhost:${port}`)).toBeUndefined()
    // Looked up as it is connected to, and not before.
    const found = (hostname: string) => new Promise((resolve) => lookupOutside(hostname, {}, (error, address) => resolve(error?.message ?? address)))
    expect(await found('localhost')).toMatch('nothing at that address')
    expect(await found('93.184.215.14')).toBe('93.184.215.14')
    // Where it serves one, that is whoever runs it; and a service of its own is named by a setting.
    expect(await reach(`http://127.0.0.1:${port}`, true)).toBe('secret')
    expect(await reach(`http://127.0.0.1:${port}`, false, false)).toBe('secret')
    server.close()
  })
})
