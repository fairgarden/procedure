import { describe, expect, it } from 'vitest'
import { emptyHandbook, titleKey, type Handbook } from '@fairgarden/procedure/lib/handbook/model'
import { bodiesOf, positionsHeld, positionsOn, rolesThereAre, titledAlike } from '@fairgarden/procedure/lib/handbook/positions'
import { proceduresText } from '@fairgarden/procedure/lib/handbook/document'
import { headAsWas } from '@fairgarden/procedure/lib/handbook/committee-names'

const handbook: Handbook = {
  ...emptyHandbook('Maple'),
  committees: { 'tool-committee': { id: 'tool-committee', name: 'Tool Committee' } },
  positions: {
    secretary: { id: 'secretary', title: 'Recording Secretary', on: ['officers'] },
    head: { id: 'head', title: 'Head of Tools', on: ['committee:tool-committee', 'executive'] },
  },
}
const bodies = (roles: string[], rest: Partial<Parameters<typeof bodiesOf>[2]> = {}) =>
  bodiesOf(handbook, [{ id: 'compost', createdBy: 'lee' }], { sub: 'ana', roles, member: false, ...rest }).sort()

describe('roles another service assigns', () => {
  it('are positions by their id or their title, however they are written', () => {
    for (const role of ['secretary', 'Recording Secretary', 'the recording secretary']) expect(positionsHeld(handbook, [role]).map(({ id }) => id)).toEqual(['secretary'])
    expect(positionsHeld(handbook, ['admin', 'constructor', '__proto__', ''])).toEqual([])
  })
  it('are a committee by its name, where it is kept under another', () => {
    const named: Handbook = { ...handbook, committees: { tools: { id: 'tools', name: 'The Tool Committee' } } }
    for (const role of ['tools', 'Tool Committee', 'the tool committee']) expect(bodiesOf(named, [], { sub: 'ana', roles: [role], member: false })).toEqual(['committee:tools'])
  })
  it('are what is called that now, once a committee or a position took another name and a new one has its old one', () => {
    // As policies/roles.rego has it: see roles_test.rego.
    const since: Handbook = {
      ...emptyHandbook('Maple'),
      committees: {
        'garden-committee': { id: 'garden-committee', name: 'Records Committee' },
        'garden-committee-2': { id: 'garden-committee-2', name: 'Garden Committee' },
        welcome: { id: 'welcome', name: 'Greeters' },
      },
      positions: {
        secretary: { id: 'secretary', title: 'Recording Clerk', on: ['officers', 'executive'] },
        'secretary-2': { id: 'secretary-2', title: 'Secretary', on: [] },
        treasurer: { id: 'treasurer', title: 'Bookkeeper', on: ['officers'] },
      },
    }
    const theirs = (...roles: string[]) => bodiesOf(since, [], { sub: 'ana', roles, member: false }).sort()
    expect(theirs('Garden Committee')).toEqual(['committee:garden-committee-2'])
    expect(theirs('Records Committee')).toEqual(['committee:garden-committee'])
    expect(theirs('garden')).toEqual([])
    const held = (...roles: string[]) => positionsHeld(since, roles).map(({ id }) => id)
    expect(held('Secretary')).toEqual(['secretary-2'])
    expect(theirs('Secretary')).toEqual([])
    expect(held('Recording Clerk')).toEqual(['secretary'])
    expect(theirs('Recording Clerk')).toEqual(['executive', 'officers'])
    // By an id that nothing else goes by, as before.
    expect(held('treasurer')).toEqual(['treasurer'])
    expect(theirs('welcome')).toEqual(['committee:welcome'])
    // As it was, where that is asked for.
    expect(positionsHeld(since, ['Secretary'], { loosely: true }).map(({ id }) => id)).toEqual(['secretary', 'secretary-2'])
    expect(bodiesOf(since, [], { sub: 'ana', roles: ['Garden Committee'], member: false }, { loosely: true }).sort()).toEqual(['committee:garden-committee', 'committee:garden-committee-2'])
  })
  it('are the title with the same words, in letters that no id has as in those one has', () => {
    const written: Handbook = {
      ...emptyHandbook('枫树街'),
      organization: { ...emptyHandbook('枫树街').organization, leads: 'board', board: '理事会' },
      committees: { committee: { id: 'committee', name: '活动委员会' }, 'committee-2': { id: 'committee-2', name: '财务委员会' } },
      positions: {
        position: { id: 'position', title: '理事', on: ['board'] },
        'position-2': { id: 'position-2', title: '会计', on: ['officers'] },
        head: { id: 'head', title: '活动委员会 Head', on: ['committee:committee'] },
        'head-2': { id: 'head-2', title: '财务委员会 Head', on: ['committee:committee-2'] },
        nothing: { id: 'nothing', title: '★', on: ['board', 'officers'] },
      },
    }
    const theirs = (...roles: string[]) => bodiesOf(written, [], { sub: 'ana', roles, member: false }).sort()
    expect(theirs('理事')).toEqual(['board'])
    expect(theirs('会计')).toEqual(['officers'])
    expect(theirs('活动委员会 Head')).toEqual(['committee:committee'])
    expect(theirs('The 财务委员会  head')).toEqual(['committee:committee-2'])
    expect(theirs('财务委员会')).toEqual(['committee:committee-2'])
    expect(theirs('理事会')).toEqual(['board'])
    // Neither what is called something else, nor what has no word in it, nor what those come to as an id.
    for (const role of ['志愿者', 'Секретарь', '★', '☆', '', 'untitled']) expect(theirs(role)).toEqual([])
    expect(titledAlike(written)).toEqual([])
    // By its id still, as an app may have it.
    expect(theirs('position-2')).toEqual(['officers'])
    // What nothing is called may be what any of these was called before; and what something is, is that alone.
    const held = (role: string) => positionsHeld(written, [role], { loosely: true }).map(({ id }) => id)
    expect(held('志愿者')).toEqual(['position', 'position-2', 'nothing'])
    expect(held('音乐委员会 Head')).toEqual(['head', 'head-2'])
    expect(held('会计')).toEqual(['position-2'])
    expect(held('Volunteer')).toEqual([])
  })
  it('are told apart as people type them, and not by how', () => {
    const one = (...titles: string[]) => new Set(titles.map(titleKey)).size === 1
    // Whole letters or a letter and its mark, wide or narrow, in capitals, with whatever is between the words.
    expect(one('Секретарь-казначей', 'секретарь  казначей', 'СЕКРЕТАРЬ (КАЗНАЧЕЙ)'.normalize('NFD'))).toBe(true)
    expect(one('カイケイ', 'ｶｲｹｲ')).toBe(true)
    // Arabic is mostly written without its vowels, or its words stretched: it is the same word with them.
    expect(one('رئيس', 'رَئِيس', 'رئيـــس')).toBe(true)
    expect(one('رئيس', 'رئيسة')).toBe(false)
    // Elsewhere a mark makes another letter, or another vowel that is always written.
    expect(one('मंत्री', 'मंत्र')).toBe(false)
    expect(one('かき', 'がき')).toBe(false)
    // In Latin letters, as an id has them: accents and all.
    for (const [title, key] of [['Trésorier', 'tresorier'], ['TRE\u0301SORIER', 'tresorier'], ['Vice-Chair', 'vice-chair'], ['Vice  chair.', 'vice-chair'], ['Skarbnik główny', 'skarbnik-g-owny'], ['Members’ Chair', 'members-chair']]) expect(titleKey(title)).toBe(key)
    expect(['', ' – ', '★', '\u200f'].map(titleKey)).toEqual(['', '', '', ''])
    const french: Handbook = { ...handbook, positions: { treasurer: { id: 'treasurer', title: 'Trésorier', on: ['officers'] } } }
    for (const role of ['Trésorier', 'tresorier', 'The TRÉSORIER', 'treasurer']) expect(positionsHeld(french, [role]).map(({ id }) => id)).toEqual(['treasurer'])
  })
  it('are told apart by the number they start with, which an id leaves out', () => {
    const german: Handbook = {
      ...emptyHandbook('Ahorn'),
      positions: {
        vorsitzender: { id: 'vorsitzender', title: '1. Vorsitzender', on: ['officers', 'committee:nd-street-committee'] },
        'vorsitzender-2': { id: 'vorsitzender-2', title: '2. Vorsitzender', on: ['officers'] },
      },
      committees: { 'nd-street-committee': { id: 'nd-street-committee', name: 'Records Committee', head: 'nd-street-committee-head' } },
    }
    const held = (...roles: string[]) => positionsHeld(german, roles).map(({ id }) => id)
    expect(held('1. Vorsitzender')).toEqual(['vorsitzender'])
    expect(held('the 2 vorsitzender')).toEqual(['vorsitzender-2'])
    expect(held('3. Vorsitzender')).toEqual([])
    // By its id still: the second is not called that either.
    expect(held('vorsitzender')).toEqual(['vorsitzender'])
    expect(titledAlike(german)).toEqual([])
    // One further on is in the id.
    expect(titleKey('Vorsitzender 2')).toBe('vorsitzender-2')
    // And a head still has the title it was made with, once its committee is called something else.
    german.positions['nd-street-committee-head'] = { id: 'nd-street-committee-head', title: '2nd Street Committee Head', on: ['committee:nd-street-committee'] }
    expect(headAsWas(german, german.committees['nd-street-committee'])?.id).toBe('nd-street-committee-head')
  })
  it('are given to whoever assigns them by name alone, and by an id only for a group whose name makes another', () => {
    const since: Handbook = {
      ...emptyHandbook('Maple'),
      committees: { 'garden-committee': { id: 'garden-committee', name: 'Records Committee' }, 'garden-committee-2': { id: 'garden-committee-2', name: 'Garden Committee' } },
      positions: { secretary: { id: 'secretary', title: 'Secretary', on: ['officers'] }, 'secretary-2': { id: 'secretary-2', title: 'Secretary', on: ['committee:garden-committee'] } },
    }
    const groups = [{ id: 'seed-swap-2', name: 'Seed Swap', createdBy: 'lee' }, { id: 'open-day', name: 'Open day', createdBy: 'lee' }]
    const given = rolesThereAre(since, groups)
    expect(given.map(({ name, as }) => [name, as])).toEqual([['Secretary', undefined], ['Secretary', undefined], ['Records Committee', undefined], ['Garden Committee', undefined], ['Seed Swap', 'seed-swap-2'], ['Open day', undefined]])
    // Whichever it is, it comes to what it is the name of.
    for (const { name, as } of given.slice(2)) expect(bodiesOf(since, groups, { sub: 'ana', roles: [as ?? name], member: false })).toHaveLength(1)
    // For an agent, which writes ids, one that names something else by now is said for what it is.
    const text = proceduresText(since)
    expect(text).toContain('Records Committee\nKnown as [committee:garden-committee], from a name it had before. “Garden Committee” is another.')
    expect(text).toContain('Garden Committee [committee:garden-committee-2]')
    expect(text).toContain('Secretary [position:secretary]')
  })
  it('put somebody on what the position sits on, and an officer on the executive committee', () => {
    expect(bodies(['secretary'])).toEqual(['executive', 'officers'])
    expect(bodies(['Head of Tools'])).toEqual(['committee:tool-committee', 'executive'])
    expect(bodies(['Tool Committee'], { member: true })).toEqual(['committee:tool-committee', 'membership'])
    expect(bodies([])).toEqual([])
    expect(positionsOn(handbook, 'executive').map(({ id }) => id)).toEqual(['secretary', 'head'])
  })
  it('are the officers’ where the documents put nobody among those, and somebody on the executive committee', () => {
    const led: Handbook = { ...handbook, positions: { chair: { id: 'chair', title: 'Chair', on: ['executive'] }, head: handbook.positions.head } }
    expect(bodiesOf(led, [], { sub: 'ana', roles: ['Chair'], member: false }).sort()).toEqual(['executive', 'officers'])
    expect(bodies(['Head of Tools'])).not.toContain('officers')
  })
  it('name a body outright, as the first officers are before there are positions', () => {
    for (const role of ['officers', 'Officer', 'the officers']) expect(bodies([role])).toEqual(['executive', 'officers'])
    expect(bodies(['executive'])).toEqual(['executive'])
    expect(bodies(['Executive Committee'])).toEqual(['executive'])
    // Only one there is: this organization has no board.
    expect(bodies(['board'])).toEqual([])
    const boarded: Handbook = { ...handbook, organization: { ...handbook.organization, leads: 'board', board: 'Board of Trustees' } }
    expect(bodiesOf(boarded, [], { sub: 'ana', roles: ['Board of Trustees'], member: false })).toEqual(['board'])
    expect(bodiesOf(boarded, [], { sub: 'ana', roles: ['board'], member: false })).toEqual(['board'])
  })

  it('never make somebody one of the membership: only the members service says who is', () => {
    expect(bodies(['membership', 'members'])).toEqual([])
  })
  it('put somebody in a group, as starting it does', () => {
    expect(bodies(['Compost'])).toEqual(['group:compost'])
    expect(bodies([], { sub: 'lee' })).toEqual(['group:compost'])
  })
})
