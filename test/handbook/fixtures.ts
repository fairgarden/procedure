import { execFile } from 'node:child_process'
import { existsSync } from 'node:fs'
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { OPA_VERSION } from '@fairgarden/policy/build'
import { emptyHandbook, type ChoicePolicy, type Handbook, type PermissionPolicy, type Policy, type StatementPolicy } from '../../lib/handbook/model.ts'
import { opaPath } from '../../lib/handbook/opa.ts'
import type { RegoFile } from '../../lib/handbook/rego.ts'

/**
 * Policies to test with, and opa to test them against. The opa a build
 * fetches is kept in the nearest node_modules: this module's, or a
 * distribution's around it. Tests use it rather than fetch their own.
 */

const cached = ['../..', '../../../..']
  .map((up) => path.resolve(import.meta.dirname, up, 'node_modules/.cache/fg-policy', `opa-${OPA_VERSION}`))
  .find((candidate) => existsSync(candidate))
if (!process.env.OPA && cached) process.env.OPA = cached

export const USD = { currency: 'USD' }

export const membership = (): PermissionPolicy => ({
  id: 'becoming-a-member',
  title: 'Becoming a member',
  topic: 'membership',
  kind: 'permission',
  purpose: 'Members are neighbors, and adults.',
  subject: 'An applicant',
  action: 'become a member',
  facts: [
    { id: 'age', type: 'number', label: "the applicant's age", unit: 'years' },
    {
      id: 'lives-nearby',
      type: 'yes-no',
      label: 'the applicant lives in the neighborhood',
      negative: 'the applicant does not live in the neighborhood',
    },
    {
      id: 'works-nearby',
      type: 'yes-no',
      label: 'the applicant works in the neighborhood',
      negative: 'the applicant does not work in the neighborhood',
    },
    { id: 'student', type: 'yes-no', label: 'the applicant is a student', negative: 'the applicant is not a student' },
    { id: 'dues', type: 'money', label: 'the dues paid' },
  ],
  requirements: [
    { id: 'old-enough', condition: { match: 'all', tests: [{ fact: 'age', compare: 'at-least', to: { number: 18 } }] } },
    {
      id: 'nearby',
      condition: {
        match: 'any',
        tests: [
          { fact: 'lives-nearby', is: true },
          { fact: 'works-nearby', is: true },
        ],
      },
      reason: 'Only neighbors may join.',
    },
    {
      id: 'paid',
      condition: { match: 'all', tests: [{ fact: 'dues', compare: 'at-least', to: { number: 12.5 } }] },
      unless: { match: 'all', tests: [{ fact: 'student', is: true }] },
    },
  ],
  examples: [
    {
      id: 'adult-neighbor',
      title: 'An adult neighbor',
      facts: { age: 30, 'lives-nearby': true, 'works-nearby': false, student: false, dues: 20 },
      expect: { allow: true },
    },
    {
      id: 'teen',
      title: 'A neighbor who is 17',
      facts: { age: 17, 'lives-nearby': true, 'works-nearby': false, student: false, dues: 20 },
      expect: { allow: false, because: ['old-enough'] },
    },
  ],
})

export const purchases = (): ChoicePolicy => ({
  id: 'purchases',
  title: 'Approving purchases',
  topic: 'money',
  kind: 'choice',
  lead: 'A purchase is approved by',
  outcomes: [
    { id: 'treasurer', label: 'the treasurer' },
    { id: 'board', label: 'the board' },
    { id: 'members', label: 'the members' },
  ],
  cases: [
    { id: 'small', condition: { match: 'all', tests: [{ fact: 'cost', compare: 'at-most', to: { number: 500 } }] }, outcome: 'treasurer' },
    {
      id: 'budgeted',
      condition: {
        match: 'all',
        tests: [
          { fact: 'cost', compare: 'at-most', to: { number: 5000 } },
          { fact: 'budgeted', is: true },
        ],
      },
      outcome: 'board',
    },
  ],
  otherwise: 'members',
  facts: [
    { id: 'cost', type: 'money', label: 'the cost of the purchase' },
    { id: 'budgeted', type: 'yes-no', label: 'the purchase is in the budget', negative: 'the purchase is not in the budget' },
  ],
  examples: [{ id: 'small-one', title: 'A $500 purchase', facts: { cost: 500, budgeted: false }, expect: { outcome: 'treasurer' } }],
})

/** Votes, and a share of them. */
export const election = (): PermissionPolicy => ({
  id: 'amending',
  title: 'Amending the bylaws',
  topic: 'amendments',
  kind: 'permission',
  subject: 'A proposed amendment',
  action: 'be adopted',
  facts: [
    { id: 'votes-for', type: 'number', label: 'the number of votes for it', unit: 'votes' },
    { id: 'votes-cast', type: 'number', label: 'the number of votes cast', unit: 'votes' },
    { id: 'kind', type: 'choice', label: 'the kind of meeting', choices: [
      { id: 'annual', label: 'the annual meeting' },
      { id: 'special', label: 'a special meeting' },
      { id: 'board', label: 'a board meeting' },
    ] },
  ],
  requirements: [
    {
      id: 'two-thirds',
      condition: { match: 'all', tests: [{ fact: 'votes-for', compare: 'at-least', to: { share: { numerator: 2, denominator: 3, of: 'votes-cast' } } }] },
    },
    { id: 'members-meeting', condition: { match: 'all', tests: [{ fact: 'kind', among: ['board'], not: true }] } },
  ],
  examples: [],
})

export const statement = (): StatementPolicy => ({
  id: 'conduct',
  title: 'Conduct',
  topic: 'conduct',
  kind: 'statement',
  text: 'Members treat one another with respect.\n\nDisagreements are settled by talking first.',
})

export const handbookOf = (...policies: Policy[]): Handbook => {
  const handbook = emptyHandbook('Maple Street Community Garden')
  handbook.policies = Object.fromEntries(policies.map((policy) => [policy.id, policy]))
  return handbook
}

/** opa itself, with what it said, whatever it exits with. */
export const runOpa = async (args: string[], cwd?: string): Promise<{ code: number; stdout: string; stderr: string }> => {
  const opa = await opaPath()
  return new Promise((resolve) => {
    execFile(opa, args, { cwd, maxBuffer: 64 * 1024 * 1024 }, (error, stdout, stderr) => {
      resolve({ code: error ? Number((error as { code?: number }).code ?? 1) : 0, stdout, stderr })
    })
  })
}

/** Rego files in a directory of their own, for opa to read; removed after. */
export const withFiles = async <T>(files: RegoFile[], work: (dir: string) => Promise<T>): Promise<T> => {
  const dir = await mkdtemp(path.join(tmpdir(), 'fg-procedure-test-'))
  try {
    for (const file of files) {
      await mkdir(path.dirname(path.join(dir, file.path)), { recursive: true })
      await writeFile(path.join(dir, file.path), file.text)
    }
    return await work(dir)
  } finally {
    await rm(dir, { recursive: true, force: true })
  }
}
