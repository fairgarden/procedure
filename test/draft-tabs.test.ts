import { expect, it } from 'vitest'
import { tabsOf, type Holds } from '@fairgarden/procedure/app/[tenant]/[locale]/[prefs]/[flags]/drafts/_ui/tabs'

const has = (more: Partial<Holds> = {}): Holds => ({ changes: 0, reviews: false, said: 0, versions: 0, unsaved: false, proposed: false, ...more })

it('a draft’s page has a tab for each part with something in it', () => {
  // Only just started, by whoever is looking; and written in, but not saved.
  expect(tabsOf(has())).toEqual(['overview'])
  expect(tabsOf(has({ changes: 2, unsaved: true }))).toEqual(['overview', 'changes', 'history'])
  // To somebody who only reads it, and in review to somebody who says what they think.
  expect(tabsOf(has({ changes: 2 }))).toEqual(['overview', 'changes'])
  expect(tabsOf(has({ changes: 2, versions: 1, reviews: true }))).toEqual(['overview', 'changes', 'history'])
  // Put back as it was, in review: they can still say so.
  expect(tabsOf(has({ versions: 1, reviews: true }))).toEqual(['overview', 'changes', 'history'])
  // Over: adopted, or one of several that an update of the site brought, or given up with nothing in it.
  expect(tabsOf(has({ changes: 2, versions: 3, said: 1 }))).toEqual(['overview', 'changes', 'history'])
  expect(tabsOf(has({ versions: 1 }))).toEqual(['overview', 'history'])
  expect(tabsOf(has())).toEqual(['overview'])
})
