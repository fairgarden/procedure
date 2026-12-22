import { constants } from 'node:fs'
import { access, chmod, copyFile, mkdir, rename, stat } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'

/**
 * The opa CLI, which turns a handbook's Rego into WebAssembly. A service
 * that only answers questions never needs it; one that saves policies does.
 *
 * Taken from `OPA`; else from `.opa/opa` where the service runs, which a
 * deployment's build puts there (`bringOpa`); else found, or fetched and
 * checked, by `@fairgarden/policy`.
 *
 * Loaded natively by the CLI as well, so it keeps to syntax Node can strip.
 */

const EXECUTABLE = process.platform === 'win32' ? 'opa.exe' : 'opa'

const runnable = async (file: string) => {
  try {
    await access(file, constants.X_OK)
    return true
  } catch {
    return false
  }
}

const exists = async (file: string) => {
  try {
    return (await stat(file)).isFile()
  } catch {
    return false
  }
}

/** Copied whole or not at all, so another process never runs half of it. */
const copyExecutable = async (from: string, to: string) => {
  await mkdir(path.dirname(to), { recursive: true })
  const partial = `${to}.${process.pid}.${Date.now()}.partial`
  await copyFile(from, partial)
  await chmod(partial, 0o755)
  await rename(partial, to)
  return to
}

/**
 * A serverless function's files are read-only and may have lost their
 * execute bit on the way: then the binary is run from a copy in the temp
 * directory, named by its size and time so a new deployment gets a new one.
 */
const deployed = async (): Promise<string | undefined> => {
  // Not for the build to trace from here, which would put it in every function: `withOpa` says which ones need it.
  const file = path.join(/* turbopackIgnore: true */ process.cwd(), '.opa', EXECUTABLE)
  if (!(await exists(file))) return undefined
  if (await runnable(file)) return file
  const { size, mtimeMs } = await stat(file)
  const copy = path.join(tmpdir(), 'fg-procedure-opa', `${Math.round(mtimeMs)}-${size}`, EXECUTABLE)
  if ((await exists(copy)) && (await runnable(copy))) return copy
  return copyExecutable(file, copy)
}

let found: Promise<string> | undefined

/** Where the opa binary is, or the command that runs it. */
export const opaPath = (): Promise<string> =>
  (found ??= (async () => {
    if (process.env.OPA) return process.env.OPA
    const local = await deployed()
    if (local) return local
    // Only now, so a deployment with its own binary never loads the build tools.
    const { findOpa } = await import('@fairgarden/policy/build')
    return findOpa()
  })().catch((error: unknown) => {
    found = undefined
    throw error
  }))

/** Whether there is an opa here to run. Only some of a deployment's functions have one: see `withOpa`. */
export const canCompile = async (): Promise<boolean> => Boolean(process.env.OPA) || (await deployed()) !== undefined || !process.env.VERCEL

/** A bare command, such as `opa`, as the file on the PATH it runs. */
const resolveCommand = async (command: string): Promise<string> => {
  if (command.includes('/') || command.includes(path.sep)) return path.resolve(command)
  for (const dir of (process.env.PATH ?? '').split(path.delimiter).filter(Boolean)) {
    const candidate = path.join(dir, command)
    if (await runnable(candidate)) return candidate
  }
  throw new Error(`${command} is not on the PATH`)
}

/**
 * Put the opa binary at `<dir>/.opa/opa`, for a build to ship with the
 * service: `OPA`, or the pinned release `@fairgarden/policy` finds or
 * fetches, never a copy left by an earlier build. Returns where it is.
 */
export const bringOpa = async (dir: string): Promise<string> => {
  const target = path.resolve(dir, '.opa', EXECUTABLE)
  const { findOpa } = await import('@fairgarden/policy/build')
  const source = await resolveCommand(process.env.OPA || (await findOpa()))
  if (source === target) return target
  return copyExecutable(source, target)
}
