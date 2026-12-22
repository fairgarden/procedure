import { createHash } from 'node:crypto'
import { gunzipSync } from 'node:zlib'
import { describe, expect, it } from 'vitest'
import { disclose, readBundle } from '@fairgarden/policy'
import { CompileError, compileHandbook } from '../../lib/handbook/compile.ts'
import { openBundle } from '../../lib/handbook/evaluate.ts'
import { emptyHandbook } from '../../lib/handbook/model.ts'
import { election, handbookOf, membership, purchases, statement } from './fixtures.ts'

const compiled = async (handbook: ReturnType<typeof handbookOf>) => {
  const result = await compileHandbook(handbook)
  if (!result.archive) throw new Error('nothing was compiled')
  return result
}

describe('compiling a handbook', () => {
  it('makes a bundle named by its digest, with the Rego as written beside the WebAssembly', async () => {
    const result = await compiled(handbookOf(membership(), purchases(), statement()))
    expect(result.revision).toMatch(/^[0-9a-f]{12}$/)
    expect(result.digest).toBe(createHash('sha256').update(result.archive).digest('hex'))
    // Each one, words alone too; and whose each task is, which is put together from them.
    expect(result.entrypoints).toEqual(['becoming-a-member', 'conduct', 'purchases', 'who-does-what'].map((id) => `handbook/maple-street-community-garden/policies/${id}/decision`))
    expect(JSON.parse(result.rego.at(-1)!.text).revision).toBe(result.revision)

    const bundle = await readBundle(result.archive, { allowUnsigned: true })
    expect(bundle.revision).toBe(result.revision)
    expect(bundle.wasm.byteLength).toBeGreaterThan(1000)
    for (const { path, text } of result.rego.filter(({ path }) => path.endsWith('.rego'))) {
      expect(Buffer.from(bundle.files.get(`sources/${path}.txt`)!).toString('utf8')).toBe(text)
    }
    // Every name from the root, as opa writes them, and in order.
    const tar = gunzipSync(result.archive)
    const names: string[] = []
    for (let offset = 0; offset + 512 <= tar.length && tar[offset] !== 0; ) {
      names.push(tar.subarray(offset, offset + 100).toString('utf8').replace(/\0[\s\S]*$/, ''))
      const size = parseInt(tar.subarray(offset + 124, offset + 136).toString('utf8'), 8)
      offset += 512 + Math.ceil(size / 512) * 512
    }
    expect(names).toEqual([...names].sort())
    expect(names.every((name) => name.startsWith('/'))).toBe(true)
    expect(result.archive[9]).toBe(3)
  })

  it('discloses each policy in its own words, and the rules, but not its tests', async () => {
    const result = await compiled(handbookOf(membership(), statement()))
    const disclosure = disclose(await readBundle(result.archive, { allowUnsigned: true }))
    expect(disclosure.organization).toEqual({ organization: 'Maple Street Community Garden' })
    expect(disclosure.packages.map(({ name }) => name)).toEqual(['handbook.maple-street-community-garden.policies.becoming-a-member', 'handbook.maple-street-community-garden.policies.conduct'])
    const [member, conduct] = disclosure.packages
    expect(member).toMatchObject({ title: 'Becoming a member', description: 'Members are neighbors, and adults.' })
    expect(member.decisions).toEqual([
      expect.objectContaining({
        name: 'decision',
        path: 'handbook/maple-street-community-garden/policies/becoming-a-member/decision',
        title: 'Becoming a member',
        description: expect.stringMatching(/^An applicant may become a member only if all of these are true:\n\(a\) /),
      }),
    ])
    expect(member.sources).toEqual([{ path: 'handbook/policies/becoming-a-member.rego', text: result.rego[0].text }])
    expect(conduct).toMatchObject({ title: 'Conduct', decisions: [{ name: 'decision', description: statement().text }] })
  })

  it('makes the same archive from the same handbook, byte for byte', async () => {
    const first = await compiled(handbookOf(membership(), purchases(), election()))
    const second = await compiled(handbookOf(election(), purchases(), membership()))
    expect(second.digest).toBe(first.digest)
    expect(Buffer.from(second.archive).equals(Buffer.from(first.archive))).toBe(true)

    const changed = membership()
    changed.requirements[0].condition.tests[0] = { fact: 'age', compare: 'at-least', to: { number: 21 } }
    const third = await compiled(handbookOf(changed, purchases(), election()))
    expect(third.digest).not.toBe(first.digest)
    expect(third.revision).not.toBe(first.revision)
  })

  it('has nothing to compile without a policy', async () => {
    const result = await compileHandbook(emptyHandbook('Nobody yet'))
    expect(result).toMatchObject({ archive: null, digest: null, entrypoints: [] })
    expect(result.revision).toMatch(/^[0-9a-f]{12}$/)
    expect(result.rego.at(-1)!.path).toBe('.manifest')
    // Words alone can be asked for.
    expect(await compileHandbook(handbookOf(statement()))).toMatchObject({ entrypoints: ['handbook/maple-street-community-garden/policies/conduct/decision'] })
  })

  it('says which policy cannot be written as rules', async () => {
    const broken = purchases()
    broken.cases[0].outcome = 'nobody'
    const error = await compileHandbook(handbookOf(membership(), broken)).catch((caught: unknown) => caught)
    expect(error).toBeInstanceOf(CompileError)
    expect(error).toMatchObject({ policy: 'purchases', message: expect.stringMatching(/^The purchases policy cannot be written as rules: .*"nobody"/) })
  })

  it('compiles a policy whose name ends in test, and shows its Rego: no id ends as a test’s package does', async () => {
    const policy = { ...membership(), id: 'background-test' }
    const result = await compiled(handbookOf(policy))
    const evaluator = await openBundle(result.archive)
    expect(evaluator.evaluate('background-test', { age: 30, 'lives-nearby': true, 'works-nearby': false, student: false, dues: 20 })).toMatchObject({
      allow: true,
    })
    const [disclosed] = evaluator.disclosure.packages
    expect(disclosed.decisions).toHaveLength(1)
    expect(disclosed.sources).toHaveLength(1)
  })
})

describe('what compiles it', () => {
  it('can be anything that makes the bundle opa makes, given the rules and their tests apart', async () => {
    const handbook = handbookOf(membership())
    const asked: { bundle: string[]; tests: string[] }[] = []
    const { opaCli } = await import('../../lib/handbook/opa-cli.ts')
    const compiled = await compileHandbook(handbook, {
      compiler: {
        compile(rego, options) {
          asked.push({ bundle: rego.bundle.map(({ path }) => path), tests: rego.tests.map(({ path }) => path) })
          return opaCli.compile(rego, options)
        },
      },
    })
    expect(asked).toEqual([{ bundle: expect.arrayContaining(['.manifest']), tests: ['handbook/tests/becoming-a-member_test.rego'] }])
    expect(compiled.digest).toBe((await compileHandbook(handbook)).digest)
  })
})

