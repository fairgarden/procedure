import { expect, it } from 'vitest'
import { settingsOf } from '@fairgarden/procedure/lib/draft-settings'
import { emptyHandbook, type Handbook } from '@fairgarden/procedure/lib/handbook/model'
import type { Standing } from '@fairgarden/procedure/lib/people'
import type { Draft, Referral } from '@fairgarden/procedure/lib/schema'

const committees = Object.fromEntries(['events', 'programs'].map((id) => [id, { id, name: id }])) as unknown as Handbook['committees']
const current: Handbook = { ...emptyHandbook(), committees }
const draft = (state: Draft['state'], referrals: Referral[] = []) => ({ tenant: 'maple.example', state, author: 'ana', groups: [], referrals }) as unknown as Draft
const standing = (more: Partial<Standing> = {}): Standing => ({ sub: 'kim', officer: false, leads: false, groups: [], positions: [], committees: [], drafts: false, advisor: false, ...more })
const left: Referral = { from: 'events', to: 'programs', by: 'eve', at: '2026-01-01T12:00:00Z' }

it('a draft’s settings are for whoever writes it, and for a committee that can take back leaving it to another', async () => {
  for (const state of ['open', 'review'] as const) {
    expect(await settingsOf(draft(state), standing(), current)).toMatchObject({ editable: false, settles: false })
    expect(await settingsOf(draft(state), standing({ sub: 'ana' }), current)).toMatchObject({ editable: true, settles: true, referring: [] })
    // On a committee, and writing it: it can be left to the other one, until it has been.
    const eve = standing({ sub: 'ana', committees: ['events'] })
    expect(await settingsOf(draft(state), eve, current)).toMatchObject({ referring: ['events'], elsewhere: ['programs'], theirs: [] })
    expect(await settingsOf(draft(state, [left]), eve, current)).toMatchObject({ referring: [], elsewhere: [], theirs: ['events'] })
    // Not theirs to write any more, and still theirs to take back.
    expect(await settingsOf(draft(state, [left]), standing({ committees: ['events'] }), current)).toMatchObject({ editable: false, theirs: ['events'], settles: true })
  }
  // Nobody's, once it is over.
  for (const state of ['approved', 'adopted', 'closed'] as const) expect((await settingsOf(draft(state, [left]), standing({ sub: 'ana', officer: true, committees: ['events'] }), current)).settles).toBe(false)
})
