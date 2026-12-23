import { describe, expect, it } from 'vitest'
import { disclose, forAnyone, pagesIn } from '@fairgarden/policy'
import { linkedRego } from '@fairgarden/policy/build'
import { fieldsOf, intentOf } from '../lib/forms/fields.ts'
import { readPolicy } from '../lib/forms/policy.ts'
import { checklistOf, readersOfItem } from '../lib/handbook/checklist.ts'
import { FIRST_QUESTIONS, writeFirst } from '../lib/handbook/first.ts'
import { folderOf, handbookFromFolder, staleIn } from '../lib/handbook/folder.ts'
import { emptyHandbook, Policy, type Handbook } from '../lib/handbook/model.ts'
import { namesSomebody, readersBetween, readersIn, setReaders, shownBy } from '../lib/handbook/readers.ts'
import { problemsIn } from '../lib/handbook/structure.ts'
import { buildStarter, readersWritten, STARTERS } from '../lib/handbook/starters.ts'
import { sidesOf } from '../lib/handbook/text.ts'
import { answering } from './helpers/answering.ts'
import './handbook/fixtures.ts'

/** Who can read a policy: said while it is written, and so on the pages that id and members show to whoever comes by. */

/** The template that writes this policy. */
const writes = (policy: string) => STARTERS.find(({ policies }) => policies.some(({ id }) => id === policy))!
const written = (given: Record<string, unknown> = {}): Handbook => {
  const handbook = emptyHandbook()
  writeFirst(handbook, answering(FIRST_QUESTIONS, { name: 'Maple Street Garden', purpose: 'To look after a garden', ...given }))
  for (const { form } of checklistOf(handbook)) form!.build(handbook, answering(form!.questions))
  const passing = writes('passing-on-what-we-know')
  buildStarter(handbook, passing, answering(passing.questions ?? []))
  return handbook
}

const bytes = (text: string) => new Uint8Array(Buffer.from(text))
/** What a service shows whoever comes by of these documents, as its own page asks for it. */
const shownAt = (handbook: Handbook, only: string, standards: string[]) => {
  const folder = [...folderOf(handbook)]
  const rules = folder.filter(([file]) => file.endsWith('.rego') && !file.endsWith('_test.rego'))
  const files = new Map([
    ...folder.filter(([file]) => file.endsWith('.rego') || file.endsWith('page.md')).map(([file, text]) => [`sources/policies/${file}${file.endsWith('.rego') ? '.txt' : ''}`, bytes(text)] as const),
    ...linkedRego(rules.map(([file, text]) => ({ layer: 0, file, text }))).map(({ pkg, text }, index) => [`sources/standards/${index}.rego.txt`, bytes(text || pkg)] as const),
  ])
  const shown = forAnyone(disclose({ revision: '1', manifest: { revision: '1', roots: [''], metadata: { layers: [{ path: 'policies', role: 'organization' }] } }, files, data: {} }), [only], { standards })
  return { names: shown.packages.map(({ name }) => name.split('.').at(-1)), pages: pagesIn(shown).map(({ title }) => title), wordless: pagesIn(shown).flatMap(({ title, words }) => (words ? [] : [title])) }
}
const terms = (handbook: Handbook) => shownAt(handbook, 'fairgarden/members', ['membership.fairgarden.org/policies/'])
const privacy = (handbook: Handbook) => shownAt(handbook, 'fairgarden/id', ['accounts.fairgarden.org/policies/', 'documents.fairgarden.org/policies/personal-information', 'documents.fairgarden.org/policies/membership-list'])

describe('who can read a policy', () => {
  it('is anyone for how somebody belongs and what is known of them, and only its own people for the rest', () => {
    const readers = readersIn(written())
    expect(readers.get('becoming-a-member')).toBe('terms')
    expect(readers.get('passing-on-what-we-know')).toBe('privacy')
    expect(readers.get('who-approves-spending')).toBe('members')
  })

  it('is what id and members then show, whatever somebody chose', () => {
    const handbook = written()
    const usual = [...readersIn(handbook)]
    const named = (which: string) => usual.flatMap(([id, readers]) => (readers === which ? [id] : [])).sort()
    expect(terms(handbook).names.sort()).toEqual(named('terms'))
    expect(privacy(handbook).names.sort()).toEqual(named('privacy'))
    // In the words that were adopted, each of them.
    expect([...terms(handbook).wordless, ...privacy(handbook).wordless]).toEqual([])
    // Without its number, which says where it is in the bylaws and nothing here.
    expect(terms(handbook).pages).toContain('The officers')

    setReaders(handbook, 'becoming-a-member', 'members')
    setReaders(handbook, 'who-approves-spending', 'terms')
    setReaders(handbook, 'who-may-vote', 'privacy')
    const now = terms(handbook)
    expect(now.names).not.toContain('becoming-a-member')
    expect(now.names).toContain('who-approves-spending')
    expect(now.names).not.toContain('who-may-vote')
    expect(privacy(handbook).names).toContain('who-may-vote')
    // Its words go with it, or stay behind with it.
    expect(now.pages.some((title) => title.endsWith(handbook.policies['becoming-a-member'].title))).toBe(false)
    expect(problemsIn(handbook).filter(({ level }) => level === 'error')).toEqual([])
  })

  it.each(['members', 'elect', 'board', 'delegates'])('is anyone, in the words that were adopted, whoever votes: %s', (votes) => {
    const handbook = written({ votes })
    const readers = [...readersIn(handbook)]
    for (const [which, shown] of [['terms', terms(handbook)], ['privacy', privacy(handbook)]] as const) {
      expect(shown.names.sort()).toEqual(readers.flatMap(([id, who]) => (who === which ? [id] : [])).sort())
      expect(shown.wordless).toEqual([])
    }
  })

  it('is kept only where it is not who would anyway, and in its file', () => {
    const handbook = written()
    setReaders(handbook, 'who-approves-spending', 'terms')
    setReaders(handbook, 'becoming-a-member', 'members')
    setReaders(handbook, 'who-may-vote', 'terms')
    expect(handbook.policies['who-may-vote']).not.toHaveProperty('readers')
    const folder = folderOf(handbook)
    const file = (id: string) => [...folder].find(([name]) => name.endsWith(`/${id}.rego`))![1]
    expect(file('who-approves-spending')).toContain(`\n#   shown_by: ${shownBy('terms')}\n`)
    expect(file('becoming-a-member')).toContain('\n#   withheld: true\n')
    expect(staleIn(folder)).toEqual([])
    expect(handbookFromFolder(folder).policies).toMatchObject({ 'who-approves-spending': { readers: 'terms' }, 'becoming-a-member': { readers: 'members' } })
    setReaders(handbook, 'who-approves-spending', 'members')
    expect(handbook.policies['who-approves-spending']).not.toHaveProperty('readers')
  })

  it('stays as they chose when the policy is changed by hand, or written again from its questions', () => {
    const handbook = written()
    setReaders(handbook, 'who-may-vote', 'members')
    const form = new FormData()
    form.set('title', 'Who votes')
    expect(readPolicy(handbook.policies['who-may-vote'], fieldsOf(form), intentOf(form))).toMatchObject({ title: 'Who votes', readers: 'members' })
    for (const { form: asked } of checklistOf(handbook)) asked!.build(handbook, answering(asked!.questions))
    expect(handbook.policies['who-may-vote']).toMatchObject({ readers: 'members' })
  })

  it('is never everybody for what was agreed with one other organization', () => {
    const agreed = Policy.parse({ id: 'our-license', title: 'Our license', topic: 'other', kind: 'statement', text: 'Maple is bound.', binds: { who: 'affiliate:maple', to: ['pnp/license'] }, readers: 'terms' })
    expect(namesSomebody(agreed)).toBe(true)
    expect(readersIn({ policies: { 'our-license': agreed } }).get('our-license')).toBe('members')
  })

  it('is said of what a draft opens to everybody, and what it closes', () => {
    const [before, after] = [written(), written()]
    expect(readersBetween(before, after)).toEqual({ open: [], closed: [] })
    expect(readersBetween(emptyHandbook(), after).open.map(({ id }) => id)).toContain('becoming-a-member')
    after.policies['becoming-a-member'].title = 'Joining'
    after.policies['who-approves-spending'].title = 'Spending'
    setReaders(after, 'who-may-vote', 'members')
    expect(readersBetween(before, after)).toEqual({ open: [{ id: 'becoming-a-member', readers: 'terms' }], closed: ['who-may-vote'] })
    // It is a change like any other, to read beside what it was.
    expect(sidesOf(before, after, 'policies/who-may-vote.json').after).toContain('Only people in this organization can read this.')
  })

  it('is said before a template is answered', () => {
    const handbook = emptyHandbook()
    const settling = (policy: string) => checklistOf(handbook).find(({ basic, starters }) => basic?.policies.includes(policy) || starters.some(({ policies }) => policies.some(({ id }) => id === policy)))!
    expect([...readersOfItem(handbook, settling('becoming-a-member'))]).toContain('terms')
    expect([...readersOfItem(handbook, settling('who-approves-spending'))]).toEqual(['members'])
    expect([...readersWritten(writes('passing-on-what-we-know').policies)]).toContain('privacy')
  })
})
