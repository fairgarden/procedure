import { describe, expect, it } from 'vitest'
import { authorityIn, committeeRoles } from '@fairgarden/procedure/lib/handbook/authority'
import { checklistOf } from '@fairgarden/procedure/lib/handbook/checklist'
import { fillIn } from '@fairgarden/procedure/lib/handbook/english'
import { FIRST_QUESTIONS, writeFirst } from '@fairgarden/procedure/lib/handbook/first'
import { canonical, filesOf } from '@fairgarden/procedure/lib/handbook/files'
import { folderOf, handbookFromFolder } from '@fairgarden/procedure/lib/handbook/folder'
import { emptyHandbook, type Handbook } from '@fairgarden/procedure/lib/handbook/model'
import { problemsIn } from '@fairgarden/procedure/lib/handbook/structure'
import { tryWith } from '@fairgarden/procedure/lib/handbook/trial'
import { addCommittee } from '@fairgarden/procedure/lib/forms/outline'
import { answering } from './helpers/answering'

/** A committee's head: chairs its meetings and keeps its minutes, unless a large committee names a secretary to keep them. */

const garden = (): Handbook => {
  const handbook = emptyHandbook()
  writeFirst(handbook, answering(FIRST_QUESTIONS, { name: 'Maple Street Garden', purpose: 'To look after a garden' }))
  addCommittee(handbook, 'Grounds Committee')
  return handbook
}

const codes = (handbook: Handbook) => problemsIn(handbook).filter(({ code }) => code.startsWith('committee-')).map(({ code, what }) => (what ? `${code}: ${what}` : code))

describe('a committee’s head', () => {
  it('is the position made with it, which chairs it and keeps its minutes', async () => {
    const handbook = garden()
    expect(handbook.committees['grounds-committee'].head).toBe('grounds-committee-head')
    expect(codes(handbook)).toEqual([])
    const ask = async (task: string) => (await tryWith(handbook, 'who-does-what')).evaluate('who-does-what', { task })
    expect(await ask('grounds-committee-chair')).toMatchObject({ authority: 'position:grounds-committee-head', label: 'the Grounds Committee Head' })
    expect(await ask('grounds-committee-minutes')).toMatchObject({ authority: 'position:grounds-committee-head' })
  })

  it('leaves the minutes to a secretary of its own, where a large committee names one', async () => {
    const handbook = garden()
    handbook.positions['grounds-secretary'] = { id: 'grounds-secretary', title: 'Grounds Committee Secretary', on: ['committee:grounds-committee'] }
    handbook.committees['grounds-committee'].secretary = 'grounds-secretary'
    const ask = async (task: string) => (await tryWith(handbook, 'who-does-what')).evaluate('who-does-what', { task })
    expect(await ask('grounds-committee-chair')).toMatchObject({ authority: 'position:grounds-committee-head' })
    expect(await ask('grounds-committee-minutes')).toMatchObject({ authority: 'position:grounds-secretary' })
    // Kept in its files, and read back as it was.
    const folder = folderOf(handbook)
    expect(canonical(filesOf(handbookFromFolder(folder)))).toBe(canonical(filesOf(handbook)))
    const [record] = [...folder].filter(([file]) => file.endsWith('grounds-committee.committee.rego'))
    expect(record[1]).toMatch(/head: "grounds-committee-head"[\s\S]*secretary: "grounds-secretary"/)
  })

  it('is whoever the documents mean by its chair, its head or its secretary', () => {
    const handbook = garden()
    expect(authorityIn(handbook, 'The chair of the Grounds Committee')).toBe('position:grounds-committee-head')
    expect(authorityIn(handbook, 'the Grounds Committee’s secretary')).toBe('position:grounds-committee-head')
    expect(authorityIn(handbook, 'the head of Grounds Committee')).toBe('position:grounds-committee-head')
    expect(authorityIn(handbook, 'the chair of the Tool Committee')).toBeUndefined()
    // A committee with no head acts for itself.
    delete handbook.committees['grounds-committee'].head
    expect(authorityIn(handbook, 'The chair of the Grounds Committee')).toBe('committee:grounds-committee')
  })

  it('is checked: one is advised, and it and a secretary are two positions on it', () => {
    const handbook = garden()
    delete handbook.committees['grounds-committee'].head
    expect(codes(handbook)).toEqual(['committee-without-head'])
    handbook.committees['grounds-committee'].head = 'secretary'
    expect(codes(handbook)).toEqual(['committee-head-unknown: secretary'])
    handbook.committees['grounds-committee'].head = 'grounds-committee-head'
    handbook.committees['grounds-committee'].secretary = 'grounds-committee-head'
    expect(committeeRoles(handbook, handbook.committees['grounds-committee'])).not.toHaveProperty('secretary')
    expect(codes(handbook)).toEqual(['committee-head-unknown: grounds-committee-head, grounds-committee-head'])
  })

  it('is in the rules committees go by, as Robert’s Rules has it, and a large committee can name a secretary', () => {
    const handbook = emptyHandbook()
    writeFirst(handbook, answering(FIRST_QUESTIONS, { name: 'Maple Street Garden', purpose: 'To look after a garden' }))
    const item = checklistOf(handbook).find(({ id }) => id === 'committees')!
    item.form!.build(handbook, answering(item.form!.questions))
    const decides = handbook.policies['what-committees-decide']
    expect(fillIn(decides.notes!, decides.terms, { currency: 'USD' })).toContain(
      'It has a head, chosen by the people on it, or by the members if they wish, who chairs its meetings and keeps its minutes. Where these bylaws give the head of one a seat between the members’ meetings, the members elect that head. A large committee can name one of the people on it its secretary, to keep the minutes instead.'
    )
    const again = emptyHandbook()
    writeFirst(again, answering(FIRST_QUESTIONS, { name: 'Maple Street Garden', purpose: 'To look after a garden' }))
    item.form!.build(again, answering(item.form!.questions, { 'own-secretary': 'no' }))
    const notes = fillIn(again.policies['what-committees-decide'].notes!, again.policies['what-committees-decide'].terms, { currency: 'USD' })
    expect(notes).toContain('the members elect that head. When it changes')
  })
})
