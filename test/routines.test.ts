import { execFileSync, spawnSync } from 'node:child_process'
import { cpSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { describe, expect, it } from 'vitest'
import { policiesOf } from '@fairgarden/procedure/lib/handbook/authority'
import { checklistOf } from '@fairgarden/procedure/lib/handbook/checklist'
import { fillIn, scheduleInEnglish } from '@fairgarden/procedure/lib/handbook/english'
import { canonical, filesOf } from '@fairgarden/procedure/lib/handbook/files'
import { FIRST_QUESTIONS, writeFirst } from '@fairgarden/procedure/lib/handbook/first'
import { folderOf, handbookFromFolder } from '@fairgarden/procedure/lib/handbook/folder'
import { emptyHandbook, type Handbook, type StatementPolicy } from '@fairgarden/procedure/lib/handbook/model'
import { intervalOf, routinesOf, WHEN_ROUTINES_ARE_DONE } from '@fairgarden/procedure/lib/handbook/routines'
import { standardsIn } from '@fairgarden/procedure/lib/handbook/standards'
import { problemsIn } from '@fairgarden/procedure/lib/handbook/structure'
import { tryWith } from '@fairgarden/procedure/lib/handbook/trial'
import { answering } from './helpers/answering'

/** Routines: how often something is done, set by one body's policy, and how, by another's procedure. */

const SUMMER = ['may', 'june', 'july', 'august', 'september', 'october'] as const

const care = (): StatementPolicy => ({
  id: 'care-of-the-garden',
  title: 'Care of the garden',
  topic: 'spaces',
  kind: 'statement',
  text: 'The beds are watered {watering}. The paths are swept {sweeping}. The Grounds Committee sees that both are done.',
  terms: [
    { id: 'watering', label: 'Watering the beds', type: 'schedule', value: { every: 1, unit: 'day', months: [...SUMMER] }, by: 'the Grounds Committee' },
    { id: 'sweeping', label: 'Sweeping the paths', type: 'schedule', value: { every: 3, unit: 'day' }, by: 'the Grounds Committee' },
  ],
})

/** A garden whose members set how often, and whose Grounds Committee says how the watering is done. */
const garden = (): Handbook => {
  const handbook = emptyHandbook()
  writeFirst(handbook, answering(FIRST_QUESTIONS, { name: 'Maple Street Garden', purpose: 'To look after a garden' }))
  // All but the example of routines, which this garden writes its own way.
  for (const { id, form } of checklistOf(handbook)) if (id !== 'looking-after-the-space') form!.build(handbook, answering(form!.questions))
  handbook.committees.grounds = { id: 'grounds', name: 'Grounds Committee', handles: ['Looks after the beds and paths'], head: 'grounds-head' }
  handbook.positions['grounds-head'] = { id: 'grounds-head', title: 'Grounds Committee Head', on: ['committee:grounds'] }
  handbook.policies['care-of-the-garden'] = care()
  handbook.procedures['watering-the-beds'] = {
    id: 'watering-the-beds',
    title: 'Watering the beds',
    carriesOut: { policy: 'care-of-the-garden', term: 'watering' },
    steps: [
      { id: 'fill', actor: 'The member assigned', action: 'fills the cans at the tap by the shed', policies: [] },
      { id: 'water', actor: 'The member assigned', action: 'waters every bed, the seedlings first', policies: [] },
    ],
  }
  handbook.pnp.chapters.push(
    { id: 'care', title: 'Care of the garden', policies: ['care-of-the-garden'], procedures: [] },
    { id: 'grounds-work', title: 'How the grounds are kept', owner: 'grounds', policies: [], procedures: ['watering-the-beds'] }
  )
  return handbook
}

describe('a routine', () => {
  it('is how often something is done, in words its policy is read in', () => {
    expect(scheduleInEnglish({ every: 1, unit: 'day', months: [...SUMMER] })).toBe('every day from May to October')
    expect(scheduleInEnglish({ every: 3, unit: 'day' })).toBe('every 3 days')
    expect(scheduleInEnglish({ every: 1, unit: 'week', months: ['june', 'august'] })).toBe('every week in June and August')
    expect(fillIn(care().text, care().terms, { currency: 'USD' })).toBe(
      'The beds are watered every day from May to October. The paths are swept every 3 days. The Grounds Committee sees that both are done.'
    )
    expect(routinesOf(garden()).map(({ id, procedures }) => [id, procedures])).toEqual([
      ['watering', ['watering-the-beds']],
      ['sweeping', []],
    ])
    expect(intervalOf({ every: 2, unit: 'week' })).toBe(14)
  })

  it('is somebody’s to see done, as its policy says, and its head asks somebody to do it each time', async () => {
    const handbook = garden()
    const ask = async (task: string) => (await tryWith(handbook, 'who-does-what')).evaluate('who-does-what', { task })
    expect(await ask('watering')).toMatchObject({ authority: 'committee:grounds' })
    expect(await ask('assigning-watering')).toMatchObject({ authority: 'position:grounds-head', label: 'the Grounds Committee Head' })
    // Until the procedure that carries it out says who does.
    handbook.positions.coordinator = { id: 'coordinator', title: 'Watering Coordinator', on: ['committee:grounds'] }
    handbook.procedures['watering-the-beds'].carriesOut = { policy: 'care-of-the-garden', term: 'watering', assignedBy: 'The Watering Coordinator' }
    expect(await ask('assigning-watering')).toMatchObject({ authority: 'position:coordinator' })
    expect(await ask('assigning-sweeping')).toMatchObject({ authority: 'position:grounds-head' })
  })

  it('is due, not yet, overdue or out of season, as a policy the app works out says', async () => {
    const handbook = garden()
    const policies = policiesOf(handbook)
    expect(policies[WHEN_ROUTINES_ARE_DONE]).toMatchObject({ kind: 'choice', otherwise: 'not-yet' })
    expect(standardsIn({ policies }).get('operations.fairgarden.org/policies/routines')?.id).toBe(WHEN_ROUTINES_ARE_DONE)
    const evaluator = await tryWith(handbook, WHEN_ROUTINES_ARE_DONE)
    const ask = (facts: Record<string, unknown>) => evaluator.evaluate(WHEN_ROUTINES_ARE_DONE, facts)
    expect(ask({ routine: 'watering', 'days-since': 1, month: 'june' })).toMatchObject({ outcome: 'due' })
    expect(ask({ routine: 'watering', 'days-since': 0, month: 'june' })).toMatchObject({ outcome: 'not-yet' })
    expect(ask({ routine: 'watering', 'days-since': 4, month: 'december' })).toMatchObject({ outcome: 'out-of-season' })
    expect(ask({ routine: 'sweeping', 'days-since': 4, month: 'december' })).toMatchObject({ outcome: 'overdue' })
  })

  it('is carried out by a procedure with no timing of its own, which another body adopts', () => {
    const handbook = garden()
    const folder = folderOf(handbook)
    const [page] = [...folder].filter(([file]) => file.endsWith('/watering-the-beds/page.md'))
    expect(page[1]).toMatch(/- \*\*When:\*\* Every day from May to October,\s+as\s+\[[^\]]*Care of the garden\]\([^)]+\)\s+sets it/)
    const [comments] = [...folder].filter(([file, text]) => file.endsWith('comments.md') && text.includes('## Care of the garden'))
    expect(comments[1]).toContain('### Carried out by')
    expect(comments[1]).toMatch(/- Watering the beds: \[Procedure:\s+Watering\s+the\s+beds\]\([^)]+\)/)
    expect(comments[1]).toContain('- Sweeping the paths: no procedure yet')
    // Read back as it was.
    expect(canonical(filesOf(handbookFromFolder(folder)))).toBe(canonical(filesOf(handbook)))
  })

  it('is checked: one of each, something to say how, and nothing that carries out one there is not', () => {
    const handbook = garden()
    const codes = (of: Handbook) => problemsIn(of).filter(({ code }) => /routine|carries-out/.test(code)).map(({ code, what }) => `${code}: ${what}`)
    expect(codes(handbook)).toEqual(['routine-without-procedure: Sweeping the paths'])
    handbook.procedures['watering-the-beds'].carriesOut = { policy: 'care-of-the-garden', term: 'mowing' }
    handbook.policies.again = { ...care(), id: 'again', title: 'Again', terms: [care().terms![1]] }
    expect(codes(handbook)).toEqual(
      expect.arrayContaining(['routine-twice: sweeping', 'carries-out-unknown: care-of-the-garden, mowing', 'routine-without-procedure: Watering the beds'])
    )
  })

  it('is on the checklist: looking after the space writes two, each with its procedure', async () => {
    const handbook = emptyHandbook()
    writeFirst(handbook, answering(FIRST_QUESTIONS, { name: 'Maple Street Garden', purpose: 'To look after a garden' }))
    const item = checklistOf(handbook).find(({ id }) => id === 'looking-after-the-space')!
    item.form!.build(handbook, answering(item.form!.questions, { watering: '2', season: 'all', sweeping: '7' }))
    expect(routinesOf(handbook).map(({ id, schedule, procedures }) => [id, scheduleInEnglish(schedule), procedures])).toEqual([
      ['watering', 'every 2 days', ['watering-the-beds']],
      ['sweeping', 'every 7 days', ['sweeping-the-paths']],
    ])
    expect(problemsIn(handbook).filter(({ code }) => /routine|carries-out/.test(code))).toEqual([])
    const evaluator = await tryWith(handbook, 'who-does-what')
    expect(evaluator.evaluate('who-does-what', { task: 'sweeping' })).toMatchObject({ authority: 'position:secretary' })
  })
})

const hasOpa = spawnSync(process.env.OPA ?? 'opa', ['version']).status === 0

describe.skipIf(!hasOpa)('a routine, in the policy every service runs', () => {
  /** Asks the routines standard of a handbook's files, on top of procedure's own policies, as a service would. */
  const asking = (handbook: Handbook, check: (ask: (facts: Record<string, unknown>) => Record<string, unknown>) => void) => {
    const root = mkdtempSync(path.join(tmpdir(), 'procedure-routines-'))
    try {
      for (const [file, text] of folderOf(handbook)) {
        if (!file.endsWith('.rego')) continue
        mkdirSync(path.dirname(path.join(root, 'policies', file)), { recursive: true })
        writeFileSync(path.join(root, 'policies', file), text)
      }
      cpSync(path.resolve(import.meta.dirname, '../policies'), path.join(root, 'procedure'), { recursive: true })
      check((facts) => {
        writeFileSync(path.join(root, 'input.json'), JSON.stringify({ facts }))
        return JSON.parse(
          execFileSync(process.env.OPA ?? 'opa', ['eval', '-d', 'policies', '-d', 'procedure', '-i', 'input.json', '-f', 'raw', 'data.org.fairgarden.operations.policies.routines.decision'], { cwd: root, encoding: 'utf8' })
        ) as Record<string, unknown>
      })
    } finally {
      rmSync(root, { recursive: true, force: true })
    }
  }

  it('is answered by procedure’s own policies, from the schedule its documents keep', () => {
    asking(garden(), (ask) => {
      expect(ask({ routine: 'watering', 'days-since': 2, month: 'july' })).toMatchObject({
        outcome: 'overdue',
        procedures: ['watering-the-beds'],
        responsible: { authority: 'committee:grounds' },
        assigns: { authority: 'position:grounds-head', label: 'the Grounds Committee Head' },
      })
      expect(ask({ routine: 'sweeping', 'days-since': 1 })).toMatchObject({ outcome: 'not-yet', procedures: [], assigns: { authority: 'position:grounds-head' } })
    })
  })

  it('says who asks somebody to do it, where the procedure that carries it out says', () => {
    const handbook = garden()
    handbook.positions.coordinator = { id: 'coordinator', title: 'Watering Coordinator', on: ['committee:grounds'] }
    handbook.procedures['watering-the-beds'].carriesOut = { policy: 'care-of-the-garden', term: 'watering', assignedBy: 'The Watering Coordinator' }
    asking(handbook, (ask) => {
      expect(ask({ routine: 'watering', 'days-since': 0, month: 'july' })).toMatchObject({ outcome: 'not-yet', assigns: { authority: 'position:coordinator' } })
      expect(ask({ routine: 'sweeping', 'days-since': 1 })).toMatchObject({ assigns: { authority: 'position:grounds-head' } })
    })
  })
})
