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
    expect(rego).toMatch(/^# METADATA\n# title: "Becoming a member"\n# description: "Members are neighbors, and adults\."\n# related_resources:\n# {3}- ref: "file:\/\/\.\/page\.md"\n/)
    // Its words folded to the width, as Markdown would: an empty line where a line breaks.
    expect(rego).toContain('# description: >-\n#   An applicant may become a member only if all of these are true:\n#\n#   (a) the applicant\'s age is at least 18 years;\n#\n#   (b) at least one of these is true:\n#         (i) the applicant lives in the neighborhood;')
    // Each requirement's reason in the METADATA above the rule that reads it.
    expect(rego).toContain('# METADATA\n# custom:\n#   reason_words:\n#     "old-enough": ')
    expect(rego).toContain('reason_words := said.custom.reason_words if said := rego.metadata.rule()')
    expect(rego.split('\n').filter((line) => line.replaceAll('\t', '    ').length > (line.startsWith('#') ? 80 : 120))).toEqual([])
    // What it is, part by part, with its longer words in its comments, under its heading there.
    expect(rego).toContain('#     comments: "file://./comments.md#becoming-a-member"\n')
    expect(rego).not.toContain('#     purpose:')
    expect(rego).toContain('\n#       - id: "old-enough"\n#         condition:\n#           match: "all"\n#           tests: [{fact: "age", compare: "at-least", to: {number: 18}}]\n')
    // Under the organization's own namespace: here, nobody said whose.
    expect(rego).toMatch(/\npackage handbook\.organization\.policies\["becoming-a-member"\]\n/)
    expect(policyToRego(membership(), { ...USD, namespace: 'maple' })).toMatch(/\npackage handbook\.maple\.policies\["becoming-a-member"\]\n/)
    expect(rego).toContain('# entrypoint: true\n# custom:\n#   kind: permission\n')
    expect(rego).toContain('decision := {"allow": allow, "reasons": reasons, "missing": missing}')
    expect(rego).toContain('# (a) the applicant\'s age is at least 18 years\nmet contains "old-enough" if facts.age >= 18')
    expect(rego).toContain('waived contains "paid" if facts.student == true')
    // Its own ids are members of sets and keys of objects, never the names of rules: see `holds`.
    expect(rego).toContain('failing contains id if {\n\tcount(missing) == 0\n\tsome id, _ in reason_words\n\tnot id in met\n\tnot id in waived\n}')
    expect(rego).toContain('reasons[id] := reason_words[id] if some id in failing')
    expect(rego).not.toMatch(/^[a-z_]+(\["|\.[a-z_])/m)
    // As Regal would have it: each rule's definitions side by side, sets and objects as rules, imports in order.
    expect(rego).toContain('facts[id] := value if some [id, value] in fact_pairs\n\ntold := object.keys(facts)')
    expect(rego.indexOf('waived contains')).toBeGreaterThan(rego.lastIndexOf('met contains'))

    const choice = policyToRego(purchases(), USD)
    expect(choice).toContain('decision := {"outcome": outcome, "label": label, "missing": missing}')
    expect(choice).toContain('default first_fit := "members"\n\n# The first case that fits is the answer, and otherwise the last.\nfirst_fit := "treasurer" if {\n\t"small" in fits\n} else := "board" if {\n\t"budgeted" in fits\n}\n')

    const words = policyToRego(statement(), USD)
    // Its words in the METADATA of the rule that reads them, folded: two empty lines where a paragraph ends.
    expect(words).toContain('# METADATA\n# description: >-\n#   Members treat one another with respect.\n#\n#\n#   Disagreements are settled by talking first.\nstatement := said.description if said := rego.metadata.rule()')
    expect(words).toContain('decision := {"statement": statement, "terms": terms}')
    expect(words).toContain('terms := {}')
  })

  it('compares shares cross-multiplied in whole hundredths, never as a decimal', () => {
    const rego = policyToRego(election(), USD)
    expect(rego).toContain('hundredths(x) := round(x * 100)')
    expect(rego).toContain('met contains "two-thirds" if hundredths(facts["votes-for"]) * 3 >= 2 * hundredths(facts["votes-cast"])')
    expect(rego).not.toMatch(/0\.66|\/ 3/)
  })

  it('writes the examples as tests', () => {
    const tests = policyTestRego(membership(), USD)
    expect(tests).toContain('package handbook.organization.tests["becoming-a-member_test"]')
    expect(tests).toContain('import data.handbook.organization.policies["becoming-a-member"] as policy\nimport rego.v1\n')
    expect(tests).toContain('test_teen if {')
    expect(tests).toContain('object.keys(answer.reasons) == {"old-enough"}')
    expect(policyTestRego({ ...membership(), examples: [] }, USD)).not.toContain('import')
    // A statement has nothing to test, unless it settles something a standard asks.
    expect(policyTestRego(statement(), USD)).toBeUndefined()
  })

  it('tests that what it refuses, and what it settles, still stand in the standard it answers, whatever follows these documents', () => {
    const standards = new Map([['becoming-a-member', 'membership.fairgarden.org/policies/joining']])
    // One that is this organization's alone keeps nothing for anyone else; but what it allows, nothing beneath it in the standard may refuse outright.
    const alone = policyTestRego(membership(), { ...USD, namespace: 'trust', standards })!
    expect(alone).not.toMatch(/_stands|conflicted/)
    expect(alone).toContain('import data.org.fairgarden.membership.policies.joining as standard\n')
    expect(alone).toMatch(/test_adult_neighbor_nothing_beneath_refuses if \{\n\tanswers := \[answer \| answer := standard\.decision with input as /)
    expect(alone).toContain('\tevery answer in answers {\n\t\tnot refused_beneath(answer)\n\t}')
    expect(alone).toContain('own := `handbook.trust.policies["becoming-a-member"].decision`')
    // Beneath this one's own answer, and nothing where it is not among them.
    expect(alone).toContain('refused_beneath(answer) if {\n\tsome mine in answer.by\n\tmine.by == own\n\tsome other in answer.by\n\tother.layer < mine.layer\n\tother.decision.allow == false\n\tnot lacking(other)\n}')
    expect(alone).toContain('lacking(other) if count(other.decision.missing) > 0')
    // Only what it allows: what it refuses, those beneath may refuse too.
    expect(alone).not.toMatch(/test_teen\w*_nothing_beneath_refuses/)
    const tests = policyTestRego({ ...membership(), bindsFollowers: true }, { ...USD, namespace: 'trust', standards })!
    expect(policyToRego({ ...membership(), bindsFollowers: true }, { ...USD, standards })).toContain('#   standard: "membership.fairgarden.org/policies/joining"\n#   binds_followers: true\n')
    expect(tests).toContain('import data.handbook.trust.policies["becoming-a-member"] as policy\nimport data.org.fairgarden.membership.policies.joining as standard\nimport rego.v1\n')
    // Only where the standard is asked: a handbook compiled on its own has no package for it, and nothing to hold.
    expect(tests).toContain('test_teen_stands if {\n\tanswers := [answer | answer := standard.decision with input as {"facts": {')
    // A fact a line, where they do not all fit on one.
    expect(tests).toMatch(/test_teen_stands if \{\n\tanswers := [^\n]+\{\n(\t\t"[a-z-]+": [^\n]+,\n)+\t\}\}\]\n\tevery answer in answers \{\n\t\tanswer\.allow == false\n\t\}\n\}/)
    // What it allows, an organization that follows it may still refuse.
    expect(tests).not.toMatch(/test_(adult|student)\w*_stands/)

    const year = { ...statement(), id: 'fiscal-year', bindsFollowers: true, terms: [{ id: 'starts-in', label: 'The month it starts in', type: 'choice' as const, value: 'january', choices: [{ id: 'january', label: 'January' }] }] }
    const settled = policyTestRego(year as never, { ...USD, standards: new Map([['fiscal-year', 'finances.fairgarden.org/policies/fiscal-year']]) })!
    expect(settled).toContain('package handbook.organization.tests["fiscal-year_test"]')
    expect(settled).toContain('test_its_terms_stand if {')
    expect(settled).toContain('\t\tnot conflicted(answer)\n\t\tevery id, value in {"starts-in": "january"} {\n\t\t\tanswer.terms[id] == value')
    expect(settled).toContain('conflicted(answer) if count(answer.conflicts) > 0')
  })

  it('refuses what cannot be written as rules, and says why', () => {
    const broken: PermissionPolicy = {
      ...membership(),
      requirements: [
        { id: 'a', condition: { match: 'all', tests: [{ fact: 'nowhere', is: true }] } },
        { id: 'a', condition: { match: 'all', tests: [{ fact: 'age', is: true }] } },
        { id: 'c', condition: { match: 'all', tests: [{ fact: 'age', compare: 'at-least', to: { share: { numerator: 1.5, denominator: 3, of: 'age' } } }] } },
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
    for (const bad of ['input', 'x_y', 'Big', 'a"b', 'a\nb', '']) {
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
      'handbook/policies/becoming-a-member.rego',
      'handbook/tests/becoming-a-member_test.rego',
      'handbook/policies/conduct.rego',
      'handbook/policies/purchases.rego',
      'handbook/tests/purchases_test.rego',
      'handbook/policies/who-does-what.rego',
      'handbook/tests/who-does-what_test.rego',
      '.manifest',
    ])
    const manifest = JSON.parse(files.at(-1)!.text)
    expect(manifest).toEqual({ revision: revisionOf(files.slice(0, -1)), roots: ['handbook/maple-street-community-garden'], metadata: { organization: 'Maple Street Community Garden' } })
    expect(manifest.revision).toMatch(/^[0-9a-f]{12}$/)
  })

  it('has a revision that changes with the rules and only with them', () => {
    const revision = (handbook: ReturnType<typeof handbookOf>) => JSON.parse(handbookToRego(handbook).at(-1)!.text).revision
    const before = revision(handbookOf(membership()))
    expect(revision(handbookOf(membership()))).toBe(before)
    const changed = membership()
    changed.requirements[0].condition.tests[0] = { fact: 'age', compare: 'at-least', to: { number: 21 } }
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
    expect(yamlString(`a"b\\c\n\t${separators}${String.fromCodePoint(0xe0001)}`)).toBe('"a\\"b\\\\c\\n\\u0009\\u2028\\u2029\\u0085\\u202e\\U000e0001"')
    expect(yamlString(String.fromCharCode(0xd800))).toBe(`"${String.fromCharCode(0xfffd)}"`)
  })
})
