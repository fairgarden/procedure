import path from 'node:path'
import ts from 'typescript'
import { describe, expect, it } from 'vitest'
import { EXAMPLE, TYPES } from '../../lib/agent/format.ts'
import { readReply, withReply } from '../../lib/agent/reply.ts'
import { check } from '../../lib/handbook/checks.ts'
import { emptyHandbook } from '../../lib/handbook/model.ts'
import { ROOT } from '../helpers/database.ts'

/** What an agent is told of the format is what the app takes. */

const NAMED = {
  Article: 'Article',
  BylawsChanges: 'BylawsChanges',
  ProceduresChanges: 'ProceduresChanges',
  Chapter: 'Chapter',
  Procedure: 'Procedure',
  Fact: 'Fact',
  Condition: 'Condition',
  Term: 'Term',
  Position: 'Position',
  Committee: 'Committee',
  Organization: 'Organization',
  Checklist: 'Checklist',
  Inconsistencies: 'Inconsistency[]',
}

/** What tsc says of the types with something after them. */
const compiled = (after: string): string[] => {
  const file = path.join(ROOT, 'lib/agent/told.ts')
  const source = `import type * as Model from '../handbook/model.ts'\n${TYPES}\ntype Same<A, B> = [A] extends [B] ? ([B] extends [A] ? true : false) : false\n${after}\nexport {}`
  const options: ts.CompilerOptions = {
    strict: true,
    noEmit: true,
    skipLibCheck: true,
    allowImportingTsExtensions: true,
    target: ts.ScriptTarget.ES2023,
    module: ts.ModuleKind.ESNext,
    moduleResolution: ts.ModuleResolutionKind.Bundler,
    types: [],
  }
  const host = ts.createCompilerHost(options)
  const { getSourceFile, fileExists, readFile } = host
  host.getSourceFile = (name, ...rest) => (path.resolve(name) === file ? ts.createSourceFile(name, source, options.target!) : getSourceFile.call(host, name, ...rest))
  host.fileExists = (name) => path.resolve(name) === file || fileExists.call(host, name)
  host.readFile = (name) => (path.resolve(name) === file ? source : readFile.call(host, name))
  const program = ts.createProgram([file], options, host)
  return ts.getPreEmitDiagnostics(program).map(({ messageText }) => ts.flattenDiagnosticMessageText(messageText, '\n'))
}

describe('the types an agent is given', () => {
  // What only the app writes in a policy, who signed it and what was agreed to, is told as just that it is there.
  const WRITTEN_BY_THE_APP = `type Told = Exclude<Model.Policy, Model.StatementPolicy>
    | (Omit<Model.StatementPolicy, 'binds' | 'agrees'> & { binds?: Omit<Model.Binds, 'signings'> & { signings?: object[] }; agrees?: object })
export const samePolicy: Same<Policy, Told> = true`

  it('are the model’s own', () => {
    expect(compiled(Object.entries(NAMED).map(([told, model]) => `export const same${told}: Same<${told}, Model.${model}> = true`).concat(WRITTEN_BY_THE_APP).join('\n'))).toEqual([])
    // And would not be, were one of them another.
    expect(compiled('export const other: Same<Procedure, Model.Policy> = true')).toHaveLength(1)
  }, 60_000)
})

describe('the example an agent is given', () => {
  it('is a whole reply, which could be adopted as it is', async () => {
    const reply = readReply(`Here it is:\n\n\`\`\`json\n${JSON.stringify(EXAMPLE, null, 1)}\n\`\`\`\nCopy it.`)
    const handbook = emptyHandbook('Test')
    handbook.organization.timeZone = 'America/New_York'
    const after = withReply(handbook, reply)
    const { report } = await check(after)
    expect(report.problems.filter(({ code }) => code !== 'chapter-unowned')).toEqual([])
    expect(report.examples.filter(({ passed }) => !passed)).toEqual([])
    expect(report.passed).toBe(true)
    expect(Object.keys(after.policies)).toHaveLength(3)
  })
})
