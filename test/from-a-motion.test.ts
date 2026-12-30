import { describe, expect, it } from 'vitest'
import { touchedBy } from '../lib/handbook/changes.ts'
import { check } from '../lib/handbook/checks.ts'
import { chaptersFor, NEW_CHAPTER, writeMotion } from '../lib/handbook/from-a-motion.ts'
import { FIRST_QUESTIONS, writeFirst } from '../lib/handbook/first.ts'
import { emptyHandbook, type Handbook } from '../lib/handbook/model.ts'
import { homesOf } from '../lib/handbook/placement.ts'
import { answering } from './helpers/answering.ts'

/** What a meeting decided to go by from now on, begun as a policy with its own words. */

const garden = (): Handbook => {
  const handbook = emptyHandbook()
  writeFirst(handbook, answering(FIRST_QUESTIONS, { name: 'Maple Street Garden', purpose: 'To look after a garden' }))
  handbook.committees['tool-committee'] = { id: 'tool-committee', name: 'Tool Committee' }
  handbook.pnp.chapters.push(
    { id: 'tools', title: 'Tools', owner: 'tool-committee', procedures: [], policies: [] },
    { id: 'license', title: 'License', adoptedBy: 'membership', parts: [{ id: 'use', title: 'Use', text: 'With care.' }], procedures: [], policies: [] },
    { id: 'house', title: 'House rules', adoptedBy: 'membership', procedures: [], policies: [] }
  )
  return handbook
}
const motion = { title: 'The gate', text: 'That the gate stays open on Sundays.' }

describe('a motion that is to be a policy', () => {
  it('belongs in a chapter of whoever decided it, and in no document', () => {
    const ids = (body: Parameters<typeof chaptersFor>[1]) => chaptersFor(garden(), body).map(({ id }) => id)
    expect(ids('membership')).toEqual(['house', 'dues', 'tools'])
    expect(ids('committee:tool-committee')).toEqual(['tools', 'dues', 'house'])
    expect(ids('executive')).toEqual(['dues', 'tools', 'house'])
  })

  it('is its words, to begin with, in the chapter that was chosen', async () => {
    const handbook = garden()
    const id = writeMotion(handbook, { ...motion, body: 'membership', chapter: 'house' })!
    expect(handbook.policies[id]).toMatchObject({ title: 'The gate', kind: 'statement', text: motion.text })
    expect(homesOf(handbook).get(id)).toMatchObject({ place: 'pnp', part: 'house' })
    expect(touchedBy(garden(), handbook)).toMatchObject({ members: 'adopt', bylaws: false })
    expect((await check(handbook)).report).toMatchObject({ holds: true, compiler: null })
    expect(writeMotion(garden(), { ...motion, body: 'membership', chapter: 'license' })).toBeUndefined()
    expect(writeMotion(garden(), { ...motion, body: 'membership', chapter: 'nowhere' })).toBeUndefined()
    // Nor in any, where nobody said which.
    expect(writeMotion(garden(), { ...motion, body: 'membership', chapter: '' })).toBeUndefined()
  })

  it('has a chapter of its own where none will do, of whoever decided it', () => {
    const made = (body: Parameters<typeof chaptersFor>[1]) => {
      const handbook = garden()
      writeMotion(handbook, { ...motion, body, chapter: NEW_CHAPTER })
      return handbook.pnp.chapters.at(-1)
    }
    expect(made('membership')).toMatchObject({ title: 'The gate', adoptedBy: 'membership' })
    expect(made('committee:tool-committee')).toMatchObject({ title: 'The gate', owner: 'tool-committee' })
    expect(made('executive')).toEqual({ id: 'the-gate', title: 'The gate', procedures: [], policies: ['the-gate'] })
  })
})
