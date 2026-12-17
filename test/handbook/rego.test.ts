import { describe, expect, it } from 'vitest'
import {
  handbookToRego,
  PolicyError,
  policyTestRego,
  policyToRego,
  regoProblems,
  regoString,
  revisionOf,
  yamlString,
} from '../../lib/handbook/rego.ts'
import type { PermissionPolicy } from '../../lib/handbook/model.ts'
import { election, handbookOf, membership, purchases, runOpa, statement, USD, withFiles } from './fixtures.ts'

describe('a policy as Rego', () => {
  it('is a package with its words in METADATA and a decision as the model says', () => {
    const rego = policyToRego(membership(), USD)
    expect(rego).toMatch(/^# METADATA\n# title: "Becoming a member"\n# description: \|-\n# {3}Members are neighbors, and adults\.\npackage handbook\.policies\.becoming_a_member\n/)
    expect(rego).toContain('# entrypoint: true\n# custom:\n#   kind: permission\n')
    expect(rego).toContain('#   An applicant may become a member only if all of these are true:\n#   (a) the applicant')
    expect(rego).toContain('decision := {"allow": allow, "reasons": reasons, "missing": missing}')
    expect(rego).toContain('# (a) the applicant\'s age is at least 18 years\nmet["old_enough"] if facts.age >= 18')
    expect(rego).toContain('waived["paid"] if facts.student == true')

    const choice = policyToRego(purchases(), USD)
    expect(choice).toContain('decision := {"outcome": outcome, "label": label, "missing": missing}')
    expect(choice).toContain('first_fit := "treasurer" if {\n\tfits.small\n} else := "board" if {\n\tfits.budgeted\n} else := "members"')

    const words = policyToRego(statement(), USD)
    expect(words).toContain(`statement := ${JSON.stringify(statement().text)}`)
    expect(words).toContain('decision := {"statement": statement, "terms": terms}')
    expect(words).toContain('terms := {}')
  })

  it('compares shares cross-multiplied in whole hundredths, never as a decimal', () => {
    const rego = policyToRego(election(), USD)
    expect(rego).toContain('hundredths(x) := round(x * 100)')
    expect(rego).toContain('met["two_thirds"] if hundredths(facts.votes_for) * 3 >= 2 * hundredths(facts.votes_cast)')
    expect(rego).not.toMatch(/0\.66|\/ 3/)
  })

  it('writes the examples as tests', () => {
    const tests = policyTestRego(membership(), USD)
    expect(tests).toContain('package handbook.tests.becoming_a_member_test')
    expect(tests).toContain('import data.handbook.policies.becoming_a_member as policy')
    expect(tests).toContain('test_teen if {')
    expect(tests).toContain('{id | some id, _ in answer.reasons} == {"old_enough"}')
    expect(policyTestRego({ ...membership(), examples: [] }, USD)).not.toContain('import')
  })

  it('refuses what cannot be written as rules, and says why', () => {
    const broken: PermissionPolicy = {
      ...membership(),
      requirements: [
        { id: 'a', condition: { match: 'all', tests: [{ fact: 'nowhere', is: true }] } },
        { id: 'a', condition: { match: 'all', tests: [{ fact: 'age', is: true }] } },
        { id: 'c', condition: { match: 'all', tests: [{ fact: 'age', compare: 'at_least', to: { share: { numerator: 1.5, denominator: 3, of: 'age' } } }] } },
      ],
    }
    const problems = regoProblems(broken)
    expect(problems).toEqual(
      expect.arrayContaining([
        expect.stringMatching(/"nowhere", which is not one of its facts/),
        'More than one requirement is called a.',
        expect.stringMatching(/asks a yes or no of age/),
        expect.stringMatching(/not a fraction of whole numbers/),
      ])
    )
    expect(() => policyToRego(broken, USD)).toThrow(PolicyError)
    expect(regoProblems({ ...purchases(), otherwise: 'nobody' })).toEqual([expect.stringMatching(/"nobody", which is not one of its outcomes/)])
    const choice = election()
    choice.requirements[1] = { id: 'x', condition: { match: 'all', tests: [{ fact: 'kind', among: ['gala'] }] } }
    expect(regoProblems(choice)).toEqual([expect.stringMatching(/"gala", which is not a choice of kind/)])
  })

  it('checks every id again before it is a name in a rule', () => {
    for (const bad of ['input', 'x-y', 'Big', 'a"b', 'a\nb', '']) {
      expect(() => policyToRego({ ...membership(), id: bad }, USD)).toThrow(PolicyError)
      const fact = membership()
      fact.facts[0] = { ...fact.facts[0], id: bad }
      expect(() => policyToRego(fact, USD)).toThrow(PolicyError)
      const requirement = membership()
      requirement.requirements[0] = { ...requirement.requirements[0], id: bad }
      expect(() => policyToRego(requirement, USD)).toThrow(PolicyError)
      const example = membership()
      example.examples[0] = { ...example.examples[0], id: bad }
      expect(() => policyTestRego(example, USD)).toThrow(PolicyError)
    }
  })
})

describe('a handbook as Rego', () => {
  it('is every policy and its tests in order of their ids, then a manifest naming the revision', () => {
    const files = handbookToRego(handbookOf(purchases(), statement(), membership()))
    expect(files.map(({ path }) => path)).toEqual([
      'handbook/policies/becoming_a_member.rego',
      'handbook/tests/becoming_a_member_test.rego',
      'handbook/policies/conduct.rego',
      'handbook/policies/purchases.rego',
      'handbook/tests/purchases_test.rego',
      'handbook/policies/who_does_what.rego',
      'handbook/tests/who_does_what_test.rego',
      '.manifest',
    ])
    const manifest = JSON.parse(files.at(-1)!.text)
    expect(manifest).toEqual({ revision: revisionOf(files.slice(0, -1)), roots: ['handbook'], metadata: { organization: 'Maple Street Community Garden' } })
    expect(manifest.revision).toMatch(/^[0-9a-f]{12}$/)
  })

  it('has a revision that changes with the rules and only with them', () => {
    const revision = (handbook: ReturnType<typeof handbookOf>) => JSON.parse(handbookToRego(handbook).at(-1)!.text).revision
    const before = revision(handbookOf(membership()))
    expect(revision(handbookOf(membership()))).toBe(before)
    const changed = membership()
    changed.requirements[0].condition.tests[0] = { fact: 'age', compare: 'at_least', to: { number: 21 } }
    expect(revision(handbookOf(changed))).not.toBe(before)
  })

  it('passes opa check --strict, and opa fmt has nothing to change', async () => {
    const files = handbookToRego(handbookOf(membership(), purchases(), election(), statement()))
    await withFiles(files, async (dir) => {
      const check = await runOpa(['check', '--strict', dir])
      expect(check.stderr).toBe('')
      expect(check.code).toBe(0)
      const format = await runOpa(['fmt', '--list', dir])
      expect(format.stdout).toBe('')
    })
  })
})

describe('strings', () => {
  it('are escaped for Rego and YAML, including what JSON leaves alone', () => {
    const separators = String.fromCharCode(0x2028, 0x2029, 0x85, 0x202e)
    expect(regoString(`a"b\\c\n${separators}`)).toBe('"a\\"b\\\\c\\n\\u2028\\u2029\\u0085\\u202e"')
    expect(yamlString(`a"b\\c\n\t${separators}${String.fromCodePoint(0xe0001)}`)).toBe('"a\\"b\\\\c\\u000a\\u0009\\u2028\\u2029\\u0085\\u202e\\U000e0001"')
    expect(yamlString(String.fromCharCode(0xd800))).toBe(`"${String.fromCharCode(0xfffd)}"`)
  })
})
