import { chmodSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { afterAll, describe, expect, it } from 'vitest'
import { findOpa } from '@fairgarden/policy/build'
import { CompileError, compileHandbook } from '../../lib/handbook/compile.ts'
import { handbookOf, membership, purchases, runOpa, withFiles } from './fixtures.ts'

/**
 * opa as the compiler sees it, through a stand-in that keeps what it is
 * given and, when told to, fails or dawdles: so the capabilities it is
 * handed, and what becomes of its complaints, can be seen.
 */

// The real one, fetched if nothing has yet: a fresh checkout has none.
const real = process.env.OPA || (await findOpa())
const dir = mkdtempSync(path.join(tmpdir(), 'fg-procedure-opa-'))
const scratch = mkdtempSync(path.join(tmpdir(), 'fg-procedure-scratch-'))
const stand = path.join(dir, 'opa')
writeFileSync(
  stand,
  `#!/bin/sh
dir=$(dirname "$0")
mode=$(cat "$dir/mode" 2>/dev/null)
prev=""
for arg in "$@"; do
  if [ "$prev" = "--capabilities" ]; then cp "$arg" "$dir/capabilities-$1.json"; fi
  prev="$arg"
done
case "$mode:$1" in
  fail-check:check)
    echo '{"errors":[{"message":"something is wrong","code":"rego_type_error","location":{"file":"bundle/handbook/policies/purchases.rego","row":3}}]}' >&2
    exit 1 ;;
  garbage:build)
    echo 'error: handbook/policies/purchases.rego went wrong in a way nobody wrote down' >&2
    exit 2 ;;
  slow:check)
    exec sleep 5 ;;
  fail-check-slow-build:check)
    echo '{"errors":[{"message":"something is wrong","code":"rego_type_error"}]}' >&2
    exit 1 ;;
  fail-check-slow-build:build)
    exec sleep 20 ;;
  fail-both:*)
    echo "{\"errors\":[{\"message\":\"the $1 is wrong\",\"code\":\"rego_type_error\"}]}" >&2
    exit 1 ;;
esac
exec ${JSON.stringify(real)} "$@"
`
)
chmodSync(stand, 0o755)
process.env.OPA = stand
// Each compile's own directory goes here, to see that none is left behind.
process.env.TMPDIR = scratch
const mode = (name: string) => writeFileSync(path.join(dir, 'mode'), name)

afterAll(() => {
  rmSync(dir, { recursive: true, force: true })
  rmSync(scratch, { recursive: true, force: true })
})

describe('opa, as the compiler runs it', () => {
  it('has only the builtins the rules use: no network, clock, randomness or parsing', async () => {
    mode('')
    await compileHandbook(handbookOf(membership(), purchases()))
    for (const step of ['check', 'build']) {
      const capabilities = JSON.parse(readFileSync(path.join(dir, `capabilities-${step}.json`), 'utf8')) as {
        builtins: Array<{ name: string }>
        features: string[]
      }
      const names = capabilities.builtins.map(({ name }) => name).sort()
      expect(names).toEqual(
        ['assign', 'count', 'eq', 'equal', 'gt', 'gte', 'internal.member_2', 'internal.member_3', 'is_boolean', 'is_number', 'is_string', 'lt', 'lte', 'minus', 'mul', 'neq', 'object.keys', 'rego.metadata.chain', 'rego.metadata.rule', 'round'].sort()
      )
      expect(capabilities.features).toEqual(['rego_v1'])
    }
    expect(readdirSync(scratch)).toEqual([])
  })

  it('and so refuses Rego that reaches for anything more', async () => {
    const capabilities = path.join(dir, 'capabilities-check.json')
    const reaching = [
      'x := http.send({"method": "GET", "url": "https://example.org"})',
      'x := opa.runtime()',
      'x := time.now_ns()',
      'x := rego.parse-module("x.rego", "package x")',
      'x := net.lookup-ip-addr("example.org")',
      'x := crypto.sha256("x")',
      'x := io.jwt.decode("x")',
      'x := $"{input.x}"',
    ]
    for (const line of reaching) {
      await withFiles([{ path: 'x.rego', text: `package x\n\n${line}\n` }], async (files) => {
        const check = await runOpa(['check', '--strict', '--capabilities', capabilities, files])
        expect(check.code, line).not.toBe(0)
      })
    }
  })

  it('says which policy opa complained about, in its words', async () => {
    mode('fail-check')
    const error = await compileHandbook(handbookOf(membership(), purchases())).catch((caught: unknown) => caught)
    expect(error).toBeInstanceOf(CompileError)
    expect(error).toMatchObject({
      policy: 'purchases',
      messages: ['bundle/handbook/policies/purchases.rego:3: rego_type_error: something is wrong'],
      message: 'The purchases policy would not check: bundle/handbook/policies/purchases.rego:3: rego_type_error: something is wrong',
    })

    mode('garbage')
    const garbled = await compileHandbook(handbookOf(membership(), purchases())).catch((caught: unknown) => caught)
    expect(garbled).toMatchObject({ policy: 'purchases', message: expect.stringMatching(/^The purchases policy would not compile: error: /) })
    expect(readdirSync(scratch)).toEqual([])
  })

  it('stops opa when it takes too long, without waiting for it', async () => {
    mode('slow')
    const started = Date.now()
    const error = await compileHandbook(handbookOf(membership()), { timeoutMs: 300 }).catch((caught: unknown) => caught)
    expect(error).toBeInstanceOf(CompileError)
    expect((error as Error).message).toMatch(/took longer than 0\.3 seconds/)
    expect(Date.now() - started).toBeLessThan(3000)
    expect(readdirSync(scratch)).toEqual([])
  })

  it('checks and builds at once, and stops building what does not pass', async () => {
    mode('fail-check-slow-build')
    const started = performance.now()
    const error = await compileHandbook(handbookOf(membership(), purchases())).catch((caught: unknown) => caught)
    expect((error as CompileError).messages[0]).toContain('something is wrong')
    expect(performance.now() - started).toBeLessThan(10_000)
    // Nobody is still writing where it was.
    expect(readdirSync(scratch).filter((name) => name.startsWith('fg-procedure-'))).toEqual([])
  })

  it('says what the check found, where building it failed too', async () => {
    mode('fail-both')
    const error = await compileHandbook(handbookOf(membership(), purchases())).catch((caught: unknown) => caught)
    expect((error as CompileError).messages[0]).toContain('the check is wrong')
  })
})
