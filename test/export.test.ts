import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { exportHandbook } from '@fairgarden/procedure/lib/export'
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
    const files = exportHandbook(saying('gates', 'compost'), 1, out)
    expect(files).toContain('policies/compost.json')
    const before = read('rego/handbook/policies/compost.rego')
    exportHandbook(saying('compost'), 2, out)
    expect(existsSync(path.join(out, 'policies/gates.json'))).toBe(false)
    expect(existsSync(path.join(out, 'rego/handbook/policies/gates.rego'))).toBe(false)
    expect(read('rego/handbook/policies/compost.rego')).toBe(before)
    expect(JSON.parse(read('handbook.json'))).toMatchObject({ version: 2 })
  })

  it('touches nothing it did not write', () => {
    mkdirSync(path.join(out, 'policies'))
    writeFileSync(path.join(out, 'policies/ours.rego'), 'package ours')
    exportHandbook(saying('compost'), 1, out)
    exportHandbook(emptyHandbook('Maple Street Garden'), 2, out)
    expect(read('policies/ours.rego')).toBe('package ours')

    writeFileSync(path.join(out, 'policies/gates.json'), '"mine"')
    expect(() => exportHandbook(saying('gates'), 3, out)).toThrow('policies/gates.json is there already')
    expect(read('policies/gates.json')).toBe('"mine"')
  })

  it('never reaches outside its folder, whatever the list says', () => {
    const elsewhere = mkdtempSync(path.join(tmpdir(), 'fg-procedure-elsewhere-'))
    writeFileSync(path.join(elsewhere, 'kept'), 'kept')
    writeFileSync(path.join(out, 'handbook.json'), JSON.stringify({ files: [`../${path.basename(elsewhere)}/kept`] }))
    exportHandbook(saying('gates'), 1, out)
    expect(readFileSync(path.join(elsewhere, 'kept'), 'utf8')).toBe('kept')
    rmSync(elsewhere, { recursive: true })
  })
})
