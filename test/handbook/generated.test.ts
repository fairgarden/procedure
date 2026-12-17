import { describe, expect, it } from 'vitest'
import { checklistOf } from '../../lib/handbook/checklist.ts'
import { compileHandbook } from '../../lib/handbook/compile.ts'
import { openBundle } from '../../lib/handbook/evaluate.ts'
import { FIRST_QUESTIONS, writeFirst } from '../../lib/handbook/first.ts'
import { decides, emptyHandbook, type FactValue } from '../../lib/handbook/model.ts'
import { handbookToRego } from '../../lib/handbook/rego.ts'
import { buildStarter, STARTERS } from '../../lib/handbook/starters.ts'
import { answering } from '../helpers/answering.ts'
import { runOpa, withFiles } from './fixtures.ts'

/**
 * What the questions write, as another program uses it: everything a group
 * could have without writing a rule by hand, asked through the compiled file
 * and by opa itself.
 */

const handbook = emptyHandbook()
writeFirst(handbook, answering(FIRST_QUESTIONS, { name: 'Test', purpose: 'To try it out' }))
for (const { form } of checklistOf(handbook)) form!.build(handbook, answering(form!.questions))
for (const starter of STARTERS) if (starter.questions) buildStarter(handbook, starter, answering(starter.questions))
const deciding = Object.values(handbook.policies).filter(decides)

describe('the policies that questions write', () => {
  it('give opa the answer every example expects, from the Rego alone', async () => {
    const examples = deciding.reduce((sum, policy) => sum + policy.examples.length, 0)
    expect(examples).toBeGreaterThan(100)
    await withFiles(handbookToRego(handbook), async (dir) => {
      const { stdout } = await runOpa(['test', '--format', 'json', dir])
      const tested = JSON.parse(stdout) as { name: string; fail?: boolean; error?: unknown }[]
      expect(tested.filter(({ fail, error }) => fail || error).map(({ name }) => name)).toEqual([])
      expect(tested.length).toBeGreaterThanOrEqual(examples)
    })
  })

  it('say no, and what is wrong, to a program that leaves something out or sends it as something else', async () => {
    const evaluator = await openBundle((await compileHandbook(handbook)).archive!)
    for (const policy of deciding) {
      const { facts } = policy.examples[0]
      for (const fact of policy.facts) {
        const { [fact.id]: _left, ...without } = facts
        const mistaken: FactValue = fact.type === 'yes_no' ? 'yes' : fact.type === 'choice' ? 'no such thing' : '99'
        for (const given of [without, { ...facts, [fact.id]: mistaken }]) {
          const answer = evaluator.evaluate(policy.id, given)
          expect(answer.missing, `${policy.id}.${fact.id}`).toEqual([fact.id])
          expect(answer, `${policy.id}.${fact.id}`).toMatchObject(answer.kind === 'permission' ? { allow: false } : { outcome: null })
        }
      }
    }
  })
})
