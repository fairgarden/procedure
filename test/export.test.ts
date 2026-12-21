import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { exportHandbook, readFolder } from '@fairgarden/procedure/lib/export'
import { handbookFromFolder, staleIn } from '@fairgarden/procedure/lib/handbook/folder'
import { emptyHandbook, type Handbook } from '@fairgarden/procedure/lib/handbook/model'

let out: string
beforeEach(() => void (out = mkdtempSync(path.join(tmpdir(), 'fg-procedure-export-'))))
afterEach(() => rmSync(out, { recursive: true, force: true }))

const read = (file: string) => readFileSync(path.join(out, file), 'utf8')
const saying = (...ids: string[]): Handbook => ({
  ...emptyHandbook('Maple Street Garden'),
  policies: Object.fromEntries(ids.map((id) => [id, { id, title: id, topic: 'other', kind: 'statement', text: 'As it says.' }])),
})

describe('exporting', () => {
  it('writes the same files for the same documents, and takes away what is gone from them', () => {
    const files = exportHandbook(saying('gates', 'compost'), out)
    expect(files).toEqual(expect.arrayContaining(['executive/compost/page.md', 'executive/compost/compost.rego', '.manifest']))
    const before = read('executive/compost/compost.rego')
    exportHandbook(saying('compost'), out)
    expect(existsSync(path.join(out, 'executive/gates/page.md'))).toBe(false)
    expect(existsSync(path.join(out, 'executive/gates/gates.rego'))).toBe(false)
    expect(read('executive/compost/compost.rego')).toBe(before)
    // Nothing kept as JSON, and no list of what was written: what is the documents' own is told from the folder.
    expect(existsSync(path.join(out, 'handbook.json'))).toBe(false)
  })

  it('touches nothing it did not write', () => {
    mkdirSync(path.join(out, 'executive'))
    writeFileSync(path.join(out, 'executive/ours.rego'), 'package ours')
    exportHandbook(saying('compost'), out)
    exportHandbook(emptyHandbook('Maple Street Garden'), out)
    expect(read('executive/ours.rego')).toBe('package ours')

    // Rules of somebody else's where a policy would go are never written over.
    mkdirSync(path.join(out, 'executive/gates'), { recursive: true })
    writeFileSync(path.join(out, 'executive/gates/gates.rego'), 'package fairgarden.gates')
    expect(() => exportHandbook(saying('gates'), out)).toThrow('executive/gates/gates.rego is there already')
    expect(read('executive/gates/gates.rego')).toBe('package fairgarden.gates')
  })

  it('keeps each tenant’s documents in a folder of their own, their roots and tenants in the distribution’s manifest', () => {
    // A distribution's policies/ that serves two gardens, each a tenant of its own.
    writeFileSync(path.join(out, '.manifest'), `${JSON.stringify({ roots: ['fairgarden'], metadata: { organization: 'MLT gardens' } }, null, 2)}\n`)
    const garden = (name: string, namespace: string): Handbook => {
      const handbook = saying('compost')
      return { ...handbook, organization: { ...handbook.organization, name, namespace, tenants: [`${namespace}.example`] } }
    }
    exportHandbook(garden('Carver Community Garden', 'carver'), path.join(out, 'carver'))
    exportHandbook(garden('Serenity Gardens', 'serenity'), path.join(out, 'serenity'))
    expect(existsSync(path.join(out, 'carver/.manifest'))).toBe(false)
    expect(JSON.parse(read('.manifest'))).toEqual({
      roots: ['fairgarden', 'handbook/carver', 'handbook/serenity'],
      metadata: { organization: 'MLT gardens', tenants: { 'handbook/carver': ['carver.example'], 'handbook/serenity': ['serenity.example'] } },
    })
    // Each reads back as it was, its folder saying what it should, the distribution's manifest and all.
    const carver = readFolder(path.join(out, 'carver'))
    expect(handbookFromFolder(carver).organization).toMatchObject({ name: 'Carver Community Garden', tenants: ['carver.example'] })
    expect(staleIn(carver)).toEqual([])
  })
})
