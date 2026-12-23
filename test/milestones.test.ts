import { readFileSync } from 'node:fs'
import { describe, expect, test } from 'vitest'
import { leftIn, listedIn, stageNow, stageOfDraft, stagesIn } from '../lib/checklist-page.ts'
import type { Fields } from '../lib/forms/fields.ts'
import { readLocal } from '../lib/forms/local.ts'
import { withAsks } from '../lib/handbook/asks.ts'
import { buildBasic, usualAnswers } from '../lib/handbook/basics.ts'
import { checklistOf, everyItemOf, itemIn } from '../lib/handbook/checklist.ts'
import { FIRST_ITEMS, FIRST_QUESTIONS, writeFirst } from '../lib/handbook/first.ts'
import { readAnswers } from '../lib/handbook/questions.ts'
import { KIND_OF_ORGANIZATION } from '../lib/handbook/basics/kind.ts'
import { askedBy, BYLAWS_MILESTONES, isMilestone, MILESTONE_NAMES, MILESTONES, stagesOf } from '../lib/handbook/milestones.ts'
import { emptyHandbook, type Handbook } from '../lib/handbook/model.ts'

const blank = (name = 'Elm Street') => {
  const handbook = emptyHandbook()
  handbook.organization.name = name
  return handbook
}
const settle = (handbook: Handbook, id: string) => {
  const { basic } = itemIn(handbook, id)!
  buildBasic(handbook, basic!, usualAnswers(basic!.questions))
}

describe('milestones', () => {
  test('everything on the list is in one, and each has something in it for some group', () => {
    const items = everyItemOf(blank())
    expect(items.every(({ milestone }) => isMilestone(milestone))).toBe(true)
    expect(new Set(items.map(({ milestone }) => milestone))).toEqual(new Set(MILESTONES))
  })

  test('what one page of questions writes is the first milestone, but what kind of non-profit it is', () => {
    for (const id of FIRST_ITEMS) expect(BYLAWS_MILESTONES[id], id).toBe(id === KIND_OF_ORGANIZATION ? 'outside' : 'starting')
    // And nothing else of the bylaws is: a first draft settles the whole of it.
    const first = checklistOf(blank()).filter(({ milestone, place }) => milestone === 'starting' && place === 'bylaws')
    expect(first.map(({ id }) => id).filter((id) => !FIRST_ITEMS.includes(id))).toEqual([])
  })

  test('a list is in the order of its milestones, with only those that have something', () => {
    expect(stagesOf([{ milestone: 'lasting' }, { milestone: 'starting' }, { milestone: 'caring' }])).toEqual(['starting', 'caring', 'lasting'])
    expect(stagesOf([{ milestone: 'sharing' }, { milestone: askedBy('land-trust') }, { milestone: 'starting' }])).toEqual(['starting', 'asked:land-trust', 'sharing'])
  })

  test('a group is on the first milestone with anything left, and a draft on the one it writes of', () => {
    const inForce = blank()
    const nothing = listedIn(inForce, 'd', inForce)
    expect(stageNow(nothing)).toBe('starting')
    expect(stageOfDraft(nothing)).toBe('starting')

    // All of the first is settled and in force: it is on to the next.
    for (const { id, milestone, place } of checklistOf(inForce)) if (milestone === 'starting' && place === 'bylaws') settle(inForce, id)
    const onward = listedIn(inForce, 'd', inForce)
    expect(stageNow(onward)).toBe('sharing')
    expect(stagesIn(onward).map(({ stage, state }) => `${stage}: ${state}`).slice(0, 3)).toEqual(['starting: done', 'sharing: now', 'doing: open'])

    // A draft that writes something further on is about that, whatever the group is on.
    const draft = structuredClone(inForce)
    settle(draft, 'grievances')
    const drafted = listedIn(draft, 'd', inForce)
    expect(stageOfDraft(drafted)).toBe('caring')
    const caring = stagesIn(drafted, stageOfDraft(drafted)).find(({ state }) => state === 'now')!
    expect(caring.stage).toBe('caring')
    expect(caring.things.find(({ item }) => item.id === 'grievances')!.standing).toBe('drafting')
    expect(leftIn(caring.things).some(({ item }) => item.id === 'grievances')).toBe(false)
    expect(leftIn(caring.things).length).toBeGreaterThan(0)
  })

  test('a draft that has gone on past a milestone it finished is about the one it is partway through', () => {
    const inForce = blank()
    // A first draft, from its one page of questions as most answer it: all of the first milestone, and nothing past it.
    const draft = structuredClone(inForce)
    const said: Record<string, string> = { name: 'Elm Street', purpose: 'To look after a shared garden' }
    writeFirst(
      draft,
      readAnswers(FIRST_QUESTIONS, (id) => {
        if (Object.hasOwn(said, id)) return said[id]
        const question = FIRST_QUESTIONS.find((candidate) => candidate.id === id)
        return question?.kind === 'number' ? String(question.value) : question?.value
      })
    )
    const whole = listedIn(draft, 'd', inForce)
    expect(new Set(whole.filter(({ standing }) => standing === 'drafting').map(({ item }) => item.milestone))).toEqual(new Set(['starting']))
    expect(stageOfDraft(whole)).toBe('starting')
    expect(leftIn(whole.filter(({ item }) => item.milestone === 'starting' && item.place === 'bylaws'))).toEqual([])
    // And then one thing of the next: that is where it is now, with the rest of that one to go on with.
    settle(draft, 'committees')
    expect(stageOfDraft(listedIn(draft, 'd', inForce))).toBe('sharing')
  })

  test('a first draft is about the first milestone, whatever its page of questions was answered', () => {
    const inForce = blank()
    // What kind of non-profit it is comes later for most; the page writes it for a group that says, and for one that supports another.
    for (const extra of [{}, { kind: 'charity' }, { votes: 'supporting' }, { votes: 'elect' }, { starting: 'new', founders: 'Ana\nBen' }] as Record<string, string>[]) {
      const draft = structuredClone(inForce)
      const said: Record<string, string> = { name: 'Elm Street', purpose: 'To look after a shared garden', ...extra }
      writeFirst(
        draft,
        readAnswers(FIRST_QUESTIONS, (id) => {
          if (Object.hasOwn(said, id)) return said[id]
          const question = FIRST_QUESTIONS.find((candidate) => candidate.id === id)
          return question?.kind === 'number' ? String(question.value) : question?.value
        })
      )
      const listed = listedIn(draft, 'd', inForce)
      expect(stageOfDraft(listed), JSON.stringify(extra)).toBe('starting')
      // And the group itself is still on the first, until that is adopted.
      expect(stageNow(listed), JSON.stringify(extra)).toBe('starting')
    }
  })

  test('each milestone is called the same in the documents’ words as in the app’s', () => {
    const messages = readFileSync(new URL('../app/[tenant]/[locale]/[prefs]/[flags]/_locales/en.ftl', import.meta.url), 'utf8')
    for (const id of MILESTONES) expect(messages, id).toContain(`\nmilestone-${id} = ${MILESTONE_NAMES[id]}\n`)
  })

  test('a group with everything settled is on no milestone, and each is done', () => {
    const handbook = blank()
    const listed = listedIn(handbook, 'd', handbook).map((thing) => ({ ...thing, standing: 'settled' as const }))
    expect(stageNow(listed)).toBeUndefined()
    expect(stageOfDraft(listed)).toBeUndefined()
    expect(new Set(stagesIn(listed).map(({ state }) => state))).toEqual(new Set(['done']))
  })

  test('what a parent asks is when everybody comes to it, when the parent says, or with the rest of what it asks', () => {
    const parent = blank('Regional Gardens')
    parent.checklist = {
      local: [
        { id: 'officers', title: 'Who speaks for the garden', place: 'bylaws' },
        { id: 'keys', title: 'Keys', place: 'pnp' },
        { id: 'petty-cash', title: 'Petty cash', place: 'pnp', milestone: 'outside' },
        { id: 'someday', title: 'Someday', place: 'pnp', milestone: 'not-a-milestone' },
      ],
    }
    const garden = withAsks(blank(), [{ id: 'regional', name: 'Regional Gardens', asks: parent.checklist.local!, handbook: parent }])
    const at = (id: string) => itemIn(garden, id)!.milestone
    expect(at('officers')).toBe('starting')
    expect(at('keys')).toBe('asked:regional')
    expect(at('petty-cash')).toBe('outside')
    expect(at('someday')).toBe('asked:regional')
    // Right after a group has started.
    expect(stagesOf(checklistOf(garden)).slice(0, 3)).toEqual(['starting', 'asked:regional', 'sharing'])
  })

  test('the form keeps when a group needs what it is asked for, and takes only a milestone there is', () => {
    const handbook = blank()
    handbook.checklist = { local: [{ id: 'keys', title: 'Keys', place: 'pnp', milestone: 'doing' }, { id: 'officers', title: 'Officers', place: 'bylaws', milestone: 'growing' }] }
    const keys: Fields = { id: 'keys', title: 'Keys', place: 'pnp', milestone: 'caring', example: '' }
    // One in place of everybody's is not asked when: it is when it was.
    const officers: Fields = { id: 'officers', title: 'Officers', place: 'bylaws', example: '' }
    readLocal(handbook, { local: [keys, officers] }, { verb: 'save', path: [] })
    expect(handbook.checklist!.local!.map(({ milestone }) => milestone)).toEqual(['caring', 'growing'])
    readLocal(handbook, { local: [{ ...keys, milestone: '' }, officers] }, { verb: 'save', path: [] })
    expect(handbook.checklist!.local!.map(({ milestone }) => milestone)).toEqual([undefined, 'growing'])
  })
})
