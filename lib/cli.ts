import { spawnSync } from 'node:child_process'
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { parseArgs } from 'node:util'
import { describeKeys, replaceKeys, resealKeys } from './client-keys.ts'
import { connection, openConnection, type Connection } from './db.ts'
import { declaredMigrations, migrate, readMigrations, rollback, status } from '@fairgarden/distribution/migrations'
import { inForce } from './drafts.ts'
import { BUILT, findFolder, FOLDER, ORGANIZATION } from './built.ts'
import { askingIn, type Asking } from './handbook/asks.ts'
import { handbookFromFolder, staleIn } from './handbook/folder.ts'
import type { Handbook } from './handbook/model.ts'
import { exportHandbook, readFolder } from './export.ts'

/**
 * `pnpm db:*`, run by Node itself (it strips the types), so everything this
 * imports keeps to syntax Node can strip.
 */

const ROOT = path.resolve(import.meta.dirname, '..')
// Where they are, and the journal table and lock they run under: package.json says.
const MIGRATIONS = declaredMigrations(ROOT)!

// The same files Next reads, highest precedence first; the environment wins.
const loadEnv = () => {
  const mode = process.env.NODE_ENV ?? 'development'
  for (const file of [`.env.${mode}.local`, '.env.local', `.env.${mode}`, '.env']) {
    try {
      process.loadEnvFile(path.join(ROOT, file))
    } catch {
      // not there
    }
  }
}

const withConnection = async <T>(fn: (connection: Connection) => Promise<T>): Promise<T> => {
  const connection = await openConnection({ autoMigrate: false })
  console.error(`Using the ${connection.describe}`)
  try {
    return await fn(connection)
  } finally {
    await connection.close()
  }
}

const USAGE = `Usage:
  pnpm db:status                     what has run, and what is pending
  pnpm db:migrate                    apply pending migrations
  pnpm db:rollback [--steps N]       roll back the latest N migrations (default 1)
  pnpm db:rollback --to TAG          roll back everything after TAG (0 for all)
  pnpm db:generate --name NAME       write the next migration from lib/schema.ts

  pnpm keys list [--tenant HOST]     the keys this service signs in to a site's id service with
  pnpm keys rotate [--tenant HOST | --all-tenants]
                                     replace them before their time: the next one is published for a
                                     day, then used
  pnpm keys rotate --retire          after a leak: do away with them now. Either needs only the
                                     database: the running service makes the new ones. Nothing shows
                                     other organizations that the next key is this site's: an officer
                                     meets one of theirs to confirm it, before either signs again
  pnpm keys reseal                   encrypt again, with the FG_PROCEDURE_SECRET in use, every tenant's
                                     keys that the one before it encrypted, so that one can be let go.
                                     Happens by itself as people sign in; needs both secrets

  pnpm handbook export --out DIR [--tenant HOST]
                                     write what is in force as files, for keeping in git: a folder for
                                     each heading, its words in page.md, comments on them in comments.md,
                                     and the Rego and tests of each policy read from them
  pnpm handbook write DIR            write a folder's pages and Rego again from what its Rego and words
                                     say, after somebody changed one by hand
  pnpm handbook check DIR            whether a folder's documents can be read, say what their Rego
                                     says, and pass the checks a draft has to: for CI. It says as well
                                     what does not go together in them, and what it could not compare,
                                     and fails for neither
  pnpm handbook print [DIR] [CHAPTER]
                                     the bylaws as they are printed, or a chapter of the P&P, from a
                                     folder's pages, as Markdown
  pnpm handbook verify [--read] FILE whether a signed agreement, as its page gives it to check, is what both
                                     sides signed, and each the same organization all along: asks nobody.
                                     --read says what it says, from what they signed
  pnpm handbook build [DIR] [--out OUT]
                                     compile a folder's documents for the service to run (OUT: .handbook).
                                     The build does it by itself for the policies/ above it
`

/** `--tenant`, or the one tenant `FG_TENANT` names; read once the env files are loaded. */
const tenantOf = (given: string | undefined): string => {
  const tenant = (given ?? process.env.FG_TENANT)?.trim().toLowerCase()
  if (!tenant) throw new Error('Which tenant? Pass --tenant HOST, or set FG_TENANT.')
  return tenant
}

/** What the organizations that a folder's documents follow ask of it, of those whose documents are beside it, where it says that they are. */
const askingFrom = (dir: string, { origins }: Handbook): Asking[] =>
  Object.values(origins).flatMap(({ kind, id, name, folder }) => {
    const at = kind === 'parent' && folder ? path.resolve(dir, folder) : undefined
    return at && existsSync(path.join(at, ORGANIZATION)) ? [askingIn({ id, name, handbook: handbookFromFolder(readFolder(at)) })] : []
  })

/**
 * What does not go together in some documents, what was compared, and what
 * could not be. It is for the group to settle, and stops nothing: a folder is
 * as good for it, and what the command ends with is the same.
 */
const tellCompared = async (handbook: Handbook, asking: readonly Asking[]): Promise<void> => {
  const [{ compare, findingInEnglish, notedFrom }, { besideNoted, comparedInEnglish, nothingInEnglish, toCompare, uncomparedInEnglish }] = await Promise.all([import('./handbook/consistent.ts'), import('./handbook/compared.ts')])
  const { findings, noted, compared, uncompared, failed } = await compare(handbook, asking)
  if (failed) {
    console.log('\nThe policies could not be held against one another, so nothing here says that they go together. What went wrong is above.')
    return
  }
  const looked = comparedInEnglish(compared)
  if (looked) console.log(`\n${looked} ${findings.length === 0 ? nothingInEnglish(noted) : `These don’t go together${besideNoted(noted)}:`}`)
  // With what a note of it has to have, for a group that can't settle it now.
  for (const finding of findings) console.log(`- ${finding.policies.join(' and ')}: ${findingInEnglish(handbook, finding)}\n  finding: ${JSON.stringify(notedFrom(finding))}`)
  const told = uncompared.map((one) => [uncomparedInEnglish(handbook, one), toCompare(one)].filter(Boolean).join(' '))
  // With no year there is only that to say, and nothing for anybody to look at.
  if (uncompared.some(({ about }) => about === 'year')) console.log(`\n${told.join('\n')}`)
  else if (told.length > 0) console.log(['\nNot compared, so nobody knows whether these go together:', ...told.map((one) => `- ${one}`)].join('\n'))
}

const commands: Record<string, (args: string[]) => Promise<void>> = {
  async 'db status'() {
    await withConnection(async ({ pool }) => {
      const rows = await status(pool, MIGRATIONS.directory, MIGRATIONS)
      for (const row of rows) {
        const when = row.appliedAt ? row.appliedAt.toISOString() : ''
        const down = row.reversible ? '' : ' (no down migration)'
        console.log(`${row.state.padEnd(8)} ${row.tag}${down} ${when}`.trimEnd())
      }
    })
  },

  async 'db migrate'() {
    await withConnection(async ({ pool }) => {
      const applied = await migrate(pool, MIGRATIONS.directory, MIGRATIONS)
      console.log(applied.length ? `Applied ${applied.join(', ')}` : 'Already up to date')
    })
  },

  async 'db rollback'(args) {
    const { values } = parseArgs({
      args,
      options: { steps: { type: 'string' }, to: { type: 'string' } },
    })
    await withConnection(async ({ pool }) => {
      const rolledBack = await rollback(pool, MIGRATIONS.directory, MIGRATIONS, {
        steps: values.steps ? Number(values.steps) : undefined,
        to: values.to,
      })
      console.log(rolledBack.length ? `Rolled back ${rolledBack.join(', ')}` : 'Nothing to roll back')
    })
  },

  async 'db generate'(args) {
    const result = spawnSync('drizzle-kit', ['generate', ...args], {
      cwd: ROOT,
      stdio: 'inherit',
      shell: process.platform === 'win32',
    })
    if (result.status !== 0) process.exit(result.status ?? 1)

    // drizzle-kit only writes the way forward; leave a place for the way back.
    for (const { tag, down } of readMigrations(MIGRATIONS.directory)) {
      const file = path.join(MIGRATIONS.directory, `${tag}.down.sql`)
      if (down || existsSync(file)) continue
      writeFileSync(
        file,
        `-- Undoes ${tag}.sql. drizzle-kit does not write these; until the\n` +
          `-- statements below are filled in, this migration cannot be rolled back.\n` +
          `-- Separate statements with a line reading: --> statement-breakpoint\n`
      )
      console.log(`Write the rollback for ${tag} in drizzle/${tag}.down.sql`)
    }
  },
}

Object.assign(commands, {
  async 'keys list'(args: string[]) {
    const { values } = parseArgs({ args, options: { tenant: { type: 'string' } } })
    const tenant = tenantOf(values.tenant)
    await withConnection(async ({ database }) => {
      for (const { kid, createdAt, signing, due } of await describeKeys(database, tenant)) {
        console.log(`${(signing ? 'signing' : 'verify').padEnd(7)} ${kid} ${createdAt.toISOString()}${due ? '  to be replaced' : ''}`)
      }
    })
  },

  async 'keys rotate'(args: string[]) {
    const { values } = parseArgs({
      args,
      options: { retire: { type: 'boolean' }, 'all-tenants': { type: 'boolean' }, tenant: { type: 'string' } },
    })
    const all = values['all-tenants'] === true
    if (all && values.tenant) throw new Error('Pass --tenant HOST or --all-tenants, not both.')
    const tenant = all ? undefined : tenantOf(values.tenant)
    const retire = values.retire === true
    await withConnection(async ({ database }) => {
      const replaced = await replaceKeys(database, { tenant, retire })
      if (replaced.length === 0) {
        // Said as a failure: after a leak, a hostname mistyped must not pass for done.
        throw new Error(`${tenant ? `${tenant} has no` : 'No tenant has any'} keys in this database. Nothing was changed.`)
      }
      for (const site of [...new Set(replaced.map((key) => key.tenant))].sort()) {
        const kids = replaced.filter((key) => key.tenant === site).map((key) => key.kid)
        console.log(retire ? `${site}  gone: ${kids.join(', ')}` : site)
      }
      console.log(
        retire
          ? 'The running service makes a new one, and uses it, when somebody next signs in to each site. Signing in can fail for up to a minute, until the id service has it. Nobody is signed out.\nAnother organization you sign agreements with refuses the new key until an officer of each has met and confirmed it: open the agreement, and choose Confirm Each Other in Person.'
          : 'The running service makes the next one when somebody next signs in to each site, and uses it from a day later.'
      )
    })
  },

  async 'keys reseal'() {
    await withConnection(async ({ database }) => {
      let done = 0
      for (let batch = await resealKeys(database); batch > 0; batch = await resealKeys(database)) done += batch
      console.log(done ? `Sealed ${done} again.` : 'Nothing is sealed with the secret before.')
    })
  },
})

Object.assign(commands, {
  /** What is in force, as files: see `export.ts`. */
  async 'handbook export'(args: string[]) {
    const { values } = parseArgs({ args, options: { out: { type: 'string' }, tenant: { type: 'string' } } })
    if (!values.out) throw new Error('Where to? Pass --out DIR.')
    const tenant = tenantOf(values.tenant)
    const out = path.resolve(values.out)
    const { adoption, handbook } = await inForce(tenant)
    if (!adoption) throw new Error(`Nothing has been adopted on ${tenant} yet.`)
    const files = exportHandbook(handbook, out)
    console.log(`Wrote version ${adoption.number} of ${tenant}, ${files.length} files, to ${out}`)
    await (await connection()).close()
  },

  /** A folder written again from its own front matter. */
  async 'handbook write'([dir]: string[]) {
    if (!dir) throw new Error('Which folder? Pass DIR.')
    const out = path.resolve(dir)
    const folder = readFolder(out)
    const handbook = handbookFromFolder(folder)
    // Its own policies' files, wherever they were: a policy moved is written where it is now.
    const stale = staleIn(folder, handbook)
    const files = exportHandbook(handbook, out)
    console.log(stale.length ? `Wrote ${stale.length} of ${files.length} files again: ${stale.join(', ')}` : `All ${files.length} files say what they should.`)
  },

  async 'handbook check'([dir]: string[]) {
    if (!dir) throw new Error('Which folder? Pass DIR.')
    const folder = readFolder(path.resolve(dir))
    const handbook = handbookFromFolder(folder)
    const stale = staleIn(folder, handbook)
    const { check } = await import('./handbook/checks.ts')
    const { report } = await check(handbook)
    const errors = report.problems.filter(({ level }) => level === 'error')
    const failed = report.examples.filter(({ passed }) => !passed)
    for (const file of stale) console.log(`${file}: not what its policy writes; run pnpm handbook write ${dir}`)
    for (const { code, about } of errors) console.log(`${about.kind} ${'id' in about ? about.id : ''}: ${code}`)
    for (const { policy, example, difference } of failed) console.log(`${policy}, example ${example}: ${difference ?? 'another answer'}`)
    if (report.compiler) console.log(`The rules would not compile: ${report.compiler.message}`)
    const policies = Object.keys(handbook.policies).length
    const fails = stale.length + errors.length + failed.length > 0 || report.compiler !== null
    if (!fails) console.log(`${policies} policies, ${report.examples.length} examples: each does what it says.`)
    await tellCompared(handbook, askingFrom(path.resolve(dir), handbook))
    if (fails) process.exit(1)
  },

  /** The binding bylaws, or a document in the P&P, read from a folder's pages: the same headings, numbers and words the app prints. */
  async 'handbook print'([dir, chapter]: string[]) {
    const folder = dir ?? findFolder(process.cwd())
    if (!folder) throw new Error(`Which folder? Pass DIR: there is no ${FOLDER} above here.`)
    const { bylawsMarkdown, documentMarkdown } = await import('./handbook/pages.ts')
    const handbook = handbookFromFolder(readFolder(path.resolve(folder)))
    process.stdout.write(chapter ? documentMarkdown(handbook, chapter) : bylawsMarkdown(handbook))
  },

  /** An agreement somebody has the file of: see `agreement-file.ts`. Needs nothing else, and asks nobody. */
  async 'handbook verify'(args: string[]) {
    const { values, positionals } = parseArgs({ args, allowPositionals: true, options: { read: { type: 'boolean' } } })
    const [file] = positionals
    if (!file) throw new Error('Which file? Pass the one that was downloaded with a signed agreement.')
    const { agreementWords, checkAgreement, SignedAgreement } = await import('./agreement-file.ts')
    const read = SignedAgreement.safeParse(JSON.parse(readFileSync(path.resolve(file), 'utf8')))
    if (!read.success) throw new Error(`It is not the file of a signed agreement, or something was put into it: ${read.error.issues[0].path.join('.') || 'the whole of it'}: ${read.error.issues[0].message}`)
    const agreement = read.data
    const { whole, signatures } = await checkAgreement(agreement)
    const { us, them } = agreement.spec.parties
    console.log(`${agreement.metadata.name}, between ${us.name} and ${them.name}: ${whole ? 'what it says is what was signed last' : 'WHAT IT SAYS IS NOT WHAT WAS SIGNED'}`)
    let good = whole
    for (const { on, who, name, proven, key } of signatures) {
      const by = `${on}  ${who}${name ? `, by ${name}` : ''}`
      if (!proven) console.log(`${by}: written down from paper, with nothing to verify`)
      else if (!proven.valid) console.log(`${by}: NOT WHAT THEY SIGNED`)
      else if (proven.before && !proven.before.same && !proven.met) console.log(`${by}: signed on ${proven.host}, WITH NOTHING TO SHOW IT IS WHO SIGNED ON ${proven.before.on}`)
      else console.log(`${by}: signed on ${proven.host}${proven.before?.same ? `, with a key that follows from ${proven.before.on}` : proven.met ? `, with a key seen in person on ${proven.met.toISOString().slice(0, 10)}` : ''}`)
      if (proven?.valid && key) console.log(`            key ${key}`)
      good &&= !proven || (proven.valid && !(proven.before && !proven.before.same && !proven.met))
    }
    if (!good) process.exitCode = 1
    // Never shown as what was signed where it is not.
    if (values.read && whole) console.log(`\n${agreementWords(agreement)}`)
    else if (whole) console.log('\nPass --read for what it says, in the words that were signed.')
  },

  /** Compiled when the service is built: see `bundles.ts`, which runs it rather than fetching the same from storage. */
  async 'handbook build'(args: string[]) {
    const { values, positionals } = parseArgs({ args, allowPositionals: true, options: { out: { type: 'string' } } })
    const dir = positionals[0] ?? findFolder(process.cwd())
    if (!dir) throw new Error(`Which folder? Pass DIR: there is no ${FOLDER} above here.`)
    const handbook = handbookFromFolder(readFolder(path.resolve(dir)))
    const { compileHandbook } = await import('./handbook/compile.ts')
    const compiled = await compileHandbook(handbook)
    if (!compiled.archive) {
      console.log('Nothing in it decides anything: there is nothing to compile.')
      return
    }
    const out = path.resolve(values.out ?? BUILT)
    mkdirSync(out, { recursive: true })
    writeFileSync(path.join(out, `${compiled.digest}.tar.gz`), compiled.archive)
    console.log(`Compiled revision ${compiled.revision} to ${path.join(out, `${compiled.digest}.tar.gz`)}`)
  },
})

const main = async () => {
  loadEnv()
  const [group, command, ...rest] = process.argv.slice(2)
  const run = commands[`${group} ${command}`]
  if (!run) {
    console.error(USAGE)
    process.exit(group ? 1 : 0)
  }
  await run(rest)
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error)
  if (error instanceof Error && error.cause) console.error(error.cause)
  process.exit(1)
})
