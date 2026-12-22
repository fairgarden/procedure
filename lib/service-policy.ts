import type { Layer } from '@fairgarden/policy'
import type { Sources } from '@fairgarden/policy/build'
import { folderOf, ownedIn, rootsOf } from './handbook/folder.ts'
import { namespaceOf, type Handbook } from './handbook/model.ts'
import { PAGE } from './handbook/pages.ts'

/**
 * The documents in force, as part of the policy that every service runs: what
 * the build of a distribution makes of them when they are in its repository,
 * made of them as they are now. See `deliveries.ts`.
 *
 * Loaded natively by the CLI as well, so it keeps to syntax Node can strip.
 */

const ORGANIZATION = 'organization.rego'
/** `package handbook.mlt.organization`, or `package handbook["11th.garden"].organization`. */
const PACKAGE = /^package handbook(?:\.([A-Za-z_][A-Za-z0-9_]*)|\["([^"]+)"\])\.organization[ \t]*(?:#.*)?$/m

const namespaceIn = (rego: string): string | undefined => {
  const found = PACKAGE.exec(rego)
  return found?.[1] ?? found?.[2]
}

/** What a policy is built of, out of the documents' folder: their Rego, and the pages it is read from. */
const isPolicy = (file: string) => (file.endsWith('.rego') && !file.endsWith('_test.rego')) || file === PAGE || file.endsWith(`/${PAGE}`)

/** Where an organization's documents are among what a policy is built of, whichever layer has them. */
const folderIn = (sources: Sources, namespace: string): string | undefined => {
  for (const [file, text] of sources) {
    if ((file === ORGANIZATION || file.endsWith(`/${ORGANIZATION}`)) && namespaceIn(text) === namespace) return file.slice(0, -ORGANIZATION.length - 1)
  }
  return undefined
}

/** What a policy is built of, and the layers it is in. */
export interface Building {
  sources: Sources
  layers: readonly Layer[]
}

/**
 * What a policy is built of, with an organization's documents in it: in place
 * of the same organization's, where the repository has them. Where it does
 * not, they go beside the rest of the organization's own policy; or, being a
 * parent's, before it, in a layer of their own, as a parent's go wherever
 * they are from. Whatever else was written by hand stays.
 */
export const withDocuments = ({ sources, layers }: Building, handbook: Handbook, { parent = false } = {}): Building => {
  const namespace = namespaceOf(handbook.organization)
  const next = new Map(sources)
  let folder = folderIn(sources, namespace)
  let within = layers
  let there = new Map<string, string>()
  if (folder === undefined) {
    const named = `${parent ? 'parents' : layers.at(-1)!.path}/${namespace.replace(/[^a-z0-9-]+/g, '-')}`
    const taken = (at: string) => [...sources.keys(), ...layers.map(({ path }) => `${path}/`)].some((file) => file.startsWith(`${at}/`))
    folder = named
    for (let n = 2; taken(folder); n += 1) folder = `${named}-${n}`
    if (parent) within = [...layers.slice(0, -1), { path: folder, role: 'parent' }, layers.at(-1)!]
  } else {
    const at = `${folder}/`
    there = new Map([...sources].flatMap(([file, text]) => (file.startsWith(at) ? [[file.slice(at.length), text] as const] : [])))
    for (const file of ownedIn(there)) next.delete(`${at}${file}`)
  }
  // Laid out as they are there, so that what says the same is the same.
  for (const [file, text] of folderOf(handbook, { existing: there })) if (isPolicy(file)) next.set(`${folder}/${file}`, text)
  return { sources: next, layers: within }
}

interface SaidByOrganization {
  roots?: string[]
  metadata?: Record<string, unknown>
}

/** What the policy says of itself, where these documents are new to it: that it has them, and, where each site has its own, whose they are. A parent's are for whoever follows it. */
export const manifestWithDocuments = <M extends SaidByOrganization>(manifest: M, handbook: Handbook, tenant?: string): M => {
  const [root] = rootsOf(handbook)
  const { roots, metadata } = manifest
  const tenants = metadata?.tenants as Record<string, string[]> | undefined
  return {
    ...manifest,
    ...(Array.isArray(roots) && !roots.some((known) => known === '' || root === known || root.startsWith(`${known}/`)) ? { roots: [...roots, root] } : {}),
    // Where each organization's are for its own tenants only, these are too.
    ...(tenant && tenants && !Object.hasOwn(tenants, root) ? { metadata: { ...metadata, tenants: { ...tenants, [root]: [tenant] } } } : {}),
  }
}
