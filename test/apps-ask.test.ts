import { existsSync, readdirSync, readFileSync } from 'node:fs'
import path from 'node:path'
import { beforeAll, describe, expect, it } from 'vitest'
import { everyItemOf } from '../lib/handbook/checklist.ts'
import { FIRST_QUESTIONS, writeFirst } from '../lib/handbook/first.ts'
import { ABOUT, emptyHandbook, type Handbook, type Id } from '../lib/handbook/model.ts'
import { STANDARDS, standardNamed, standardsIn } from '../lib/handbook/standards.ts'
import { answering, type Given } from './helpers/answering.ts'

/**
 * What the other apps ask of an organization's documents, and where on the
 * checklist it is answered. An app that asks what nothing here can settle
 * goes by its own usual answer for good, and nobody can say otherwise.
 */

/** Each standard, by the app that asks it: the item that writes it, and what has to be answered other than as usual. */
const ASKED: Record<'id' | 'members' | 'delivery', Record<string, Id | [item: Id, given: Given]>> = {
  id: {
    'accounts/sharing': 'accounts-on-our-site',
    'accounts/retention': 'accounts-on-our-site',
    'accounts/writing': 'writing-to-people',
    'accounts/verifying': 'checking-details',
    'accounts/correcting': 'checking-details',
    'accounts/locking': 'checking-details',
    'accounts/name-tag': ['name-tag-colors', { orange: 'the treasurer' }],
    'documents/personal-information': 'peoples-details',
  },
  members: {
    'membership/joining': 'who-belongs',
    'membership/good-standing': 'good-standing',
    'membership/applicants': 'looking-over-applicants',
    'membership/confirming': 'looking-over-applicants',
    'membership/starting-status': 'looking-over-applicants',
    'membership/application': 'membership-application',
    'membership/founding-members': 'founding-agreement',
    'membership/contribution': 'each-members-share',
    'membership/monthly-contribution': 'each-members-share',
    'membership/member-list': 'peoples-details',
    'membership/dues-keeping': 'collecting-the-dues',
    'membership/dues-payment': 'collecting-the-dues',
    'membership/dues-collection': 'collecting-the-dues',
    'membership/dues-proration': 'collecting-the-dues',
    'membership/dues-timing': 'collecting-the-dues',
    'procedure/administering': 'looking-after-our-apps',
  },
  delivery: { 'procedure/administering': 'looking-after-our-apps' },
}

/** Worked out by procedure's own rules, in `policies/`, from what the documents say to another. */
const WORKED_OUT: Record<string, string> = {
  'accounts/verifying': 'accounts/checkers',
  'accounts/correcting': 'accounts/corrections',
  'accounts/locking': 'accounts/locks',
  'accounts/name-tag': 'accounts/name-tag-colors',
  'membership/confirming': 'membership/applicants',
  'membership/member-list': 'membership/list-readers',
  'membership/dues-keeping': 'membership/dues-keepers',
  'procedure/administering': 'procedure/apps',
}

/** What an app reads where there is some, with no item of its own: each with why. */
const UNASKED: Record<string, string> = {
  'membership/dues': 'What a year’s dues come to: so far only in the longer example of good standing in the library, to change there.',
  'membership/dues-relief': 'Whether somebody can pay less is asked with good standing, and is a policy of its own only in the longer example in the library.',
  'membership/renewal': 'When an agreement with a member is renewed: only for one written to end, as a garden’s with its land trust is.',
  'documents/membership-list': 'Shown with the privacy policy where an organization wrote one.',
}

const full = (standard: string) => standard.replace('/', '.fairgarden.org/policies/')

describe('what the other apps ask', () => {
  let group: Handbook
  beforeAll(() => {
    group = emptyHandbook()
    writeFirst(group, answering(FIRST_QUESTIONS, { name: 'Maple Street Community Garden', purpose: 'To look after a garden', about: [...ABOUT] }))
  })

  it.each(Object.entries(ASKED).flatMap(([app, asked]) => Object.entries(asked).map(([standard, by]) => ({ app, standard, by }))))('can be settled on the checklist: $standard, for $app', ({ standard, by }) => {
    const [id, given] = Array.isArray(by) ? by : [by, {}]
    const item = everyItemOf(group).find((one) => one.id === id)
    expect(item?.form, id).toBeDefined()
    const handbook = structuredClone(group)
    item!.form!.build(handbook, answering(item!.form!.questions, given))
    expect(standardNamed(full(standard)), standard).toBeDefined()
    expect([...standardsIn(handbook).keys()]).toContain(full(WORKED_OUT[standard] ?? standard))
  })

  it('works out from the documents each that they do not answer themselves', () => {
    const rules = path.resolve(import.meta.dirname, '../policies')
    for (const [standard, from] of Object.entries(WORKED_OUT)) {
      const text = readFileSync(path.join(rules, `${standard.split('/')[1]}.rego`), 'utf8')
      expect(text).toContain(`standard: "${full(standard)}"`)
      expect(text, standard).toMatch(new RegExp(`import data\\.org\\.fairgarden\\.${from.split('/')[0]}\\.policies(\\.${from.split('/')[1]}|\\["${from.split('/')[1]}"\\])`))
      expect(STANDARDS.map(({ name }) => name)).toContain(full(from))
    }
  })

  // Beside the others in a distribution, what they ask is read from them.
  for (const [app, asked] of Object.entries(ASKED)) {
    const lib = path.resolve(import.meta.dirname, `../../${app}/lib`)
    it.skipIf(!existsSync(lib))(`is all of what ${app} asks`, () => {
      const said = readdirSync(lib, { recursive: true, encoding: 'utf8' })
        .filter((file) => file.endsWith('.ts'))
        .flatMap((file) => readFileSync(path.join(lib, file), 'utf8').match(/[a-z]+\.fairgarden\.org\/policies\/[a-z-]+/g) ?? [])
        .map((name) => name.replace('.fairgarden.org/policies/', '/'))
      expect([...new Set(said)].filter((standard) => !asked[standard] && !UNASKED[standard])).toEqual([])
      expect(Object.keys(asked).filter((standard) => !said.includes(standard))).toEqual([])
    })
  }
})
