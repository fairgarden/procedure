import { describe, expect, it } from 'vitest'
import { BY_THE_NUMBERS, byTheNumbers } from '@fairgarden/procedure/lib/handbook/by-the-numbers'
import { folderOf, handbookFromFolder } from '@fairgarden/procedure/lib/handbook/folder'
import type { BylawsChanges } from '@fairgarden/procedure/lib/handbook/model'
import { asker } from './helpers/asking'
import { VOTING } from './helpers/voting'

/** What it takes to change the bylaws, answered from the numbers that are kept with them where no policy says it for a program. */

const AMENDING = 'procedure.fairgarden.org/policies/amending-the-bylaws'
const CHANGES: BylawsChanges = { noticeDays: 21, votes: { numerator: 3, denominator: 4, atLeast: true } }

/** An organization whose words on changing the bylaws are its own, with no policy behind them. */
const inWordsAlone = () => {
  const handbook = VOTING.board()
  delete handbook.policies['changing-the-bylaws']
  for (const article of handbook.bylaws.articles)
    article.sections = article.sections.map((section) => {
      const { policy, ...rest } = section
      return policy === 'changing-the-bylaws' ? { ...rest, text: 'These bylaws change by a vote of three-quarters, three weeks after everybody has the words.' } : section
    })
  handbook.bylaws.changes = structuredClone(CHANGES)
  return handbook
}

const fileOf = (handbook: Parameters<typeof folderOf>[0]) => [...folderOf(handbook)].find(([file]) => file.endsWith('changes.rego'))![1]

describe('what it takes to change the bylaws', () => {
  it('is answered from the numbers, where no policy says it', async () => {
    const ask = await asker(inWordsAlone())
    const facts = { 'votes-for': 6, 'votes-cast': 8, 'members-taking-part': 8, 'voting-members': 12, 'voted-as-sent': true }
    expect(ask(AMENDING, { ...facts, 'change-notice': 21 })).toMatchObject({ allow: true, missing: [] })
    expect(ask(AMENDING, { ...facts, 'change-notice': 20 }).allow).toBe(false)
    expect(ask(AMENDING, { ...facts, 'change-notice': 21, 'votes-for': 5 }).allow).toBe(false)
  })

  it('is beside the numbers in a folder, which are all that is read back of it', () => {
    const handbook = inWordsAlone()
    expect(fileOf(handbook)).toContain('# Worked out from it: never read back.')
    const back = handbookFromFolder(folderOf(handbook))
    expect(back.bylaws.changes).toEqual(CHANGES)
    expect(Object.keys(back.policies)).not.toContain(BY_THE_NUMBERS)
    expect(fileOf(back)).toBe(fileOf(handbook))
  })

  it('is left to a policy that says it, and to one that says that it does and cannot be asked', () => {
    const said = VOTING.board()
    expect(byTheNumbers(said)).toBeUndefined()
    expect(fileOf(said)).not.toContain('Worked out')
    const claimed = inWordsAlone()
    claimed.policies['our-own'] = { id: 'our-own', title: 'Our own', topic: 'amendments', kind: 'statement', text: 'As the bylaws say.', standard: AMENDING }
    expect(byTheNumbers(claimed)).toBeUndefined()
  })
})
