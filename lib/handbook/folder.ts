import { parse } from 'yaml'
import { isWorkedOut, responsibilitiesOf, type Responsibility } from './authority.ts'
import { areFirst, BY_THE_NUMBERS } from './by-the-numbers.ts'
import { bindingsIn, inEffect, policiesBoundBy, policiesHeldTo, type BindingPolicy } from './bindings.ts'
import { isTheExecutivesAlone } from './deciding.ts'
import { canonical } from './files.ts'
import { commentsOf, layoutsIn, sectionsOf } from './markdown.ts'
import { field, Handbook, namespaceOf, Policy, termValue, type Binds, type Chapter, type Id, type Position } from './model.ts'
import {
  AFFILIATES,
  affiliationFolder,
  changesFolder,
  chapterFolder,
  chaptersInOrder,
  committeeRecordFolder,
  COMMENTS,
  COMMITTEE,
  committeeFolder,
  COMMITTEES,
  leadFolder,
  PAGE,
  PageError,
  pagesOf,
  placingOf,
  policyFolder,
  POSITIONS,
  PROCEDURE,
  procedureFolder,
  positionFolder,
  recordFile,
  rulesFile,
  setInFolder,
  structureFromPages,
  testsFile,
  withoutParentLinks,
} from './pages.ts'
import { candidatesDaysIn } from './library/officers.ts'
import { readRecord, recordRego, RecordError, type RecordShape } from './records.ts'
import { anchorOf, fileLink, handbookToRego, IN_MARKDOWN } from './rego.ts'
import { agreementsIn, standardsIn } from './standards.ts'

/**
 * The documents as a folder of files, for keeping in git and compiling when
 * a site is built: what `pnpm handbook export` writes, and what a build, or a
 * group that follows these documents, reads. In a distribution it is its
 * `policies/`, beside the organization's other rules and settings, which are
 * left as they are: one bundle for every service, with the documents' roots
 * among those its `.manifest` names.
 *
 * It is kept by who adopted what, a folder for each heading the documents
 * are printed with (see `pages.ts`): `bylaws/`, `membership/`, `board/` and
 * `committees/<id>/`. In each folder, `page.md` is the words as adopted, which
 * are binding, and `comments.md` beside it what a program reads them as, which
 * is not. Each policy is kept in the folder of the words it is read from, a
 * section's, or its own, as files named for it:
 *
 * - `<id>.rego`, its rules, which import those it goes by; and above them, in
 *   its package's METADATA, what it is, part by part (see `rego.ts`), with a
 *   link to its comments, under its heading in `comments.md`, for its longer
 *   words: its purpose, notes and text (see `markdown.ts`);
 * - `<id>_test.rego`, its examples as tests, each with its METADATA too; and,
 *   where it fills a standard policy or is a clause of a standard agreement,
 *   tests that what it says still stands there, whatever an organization that
 *   follows these documents adds.
 *
 * Which standard a policy fills is said in its decision's METADATA, and only
 * there: the build writes each standard's package from what says so, in every
 * layer, the documents of any organization this one follows among them (see
 * `fg-policy`'s `standards.ts`). Every package is under the organization's own
 * namespace, `handbook.<namespace>` (see `namespaceOf`), apart from theirs.
 *
 * Everything else is Rego in the same way, where it is defined (see
 * `records.ts`): the organization in `organization.rego`, what it takes to
 * change the bylaws in `bylaws/changes/changes.rego`, each committee in its folder's
 * `committee.rego`, each position in the `positions/` of the body it sits on,
 * each organization affiliated with this one in `affiliates/`, and what makes
 * it one beside the words that do; each procedure in its folder's `procedure.rego`, and what the checklist and
 * its templates keep in `checklist.rego` and `templates.rego`, and where the
 * documents disagree with themselves in `inconsistencies.rego`. No JSON.
 *
 * So the pages, and the Rego beside them, are enough to read the documents
 * back, exactly: that is all that is read of them, and the rest is written
 * from it. `staleIn` says where a file no longer says what it would be
 * written as.
 *
 * Loaded natively by the CLI as well, so it keeps to syntax Node can strip.
 */

/** A folder's files, by their paths inside it, with forward slashes. */
export type Folder = ReadonlyMap<string, string>

/** Documents that cannot be read from a folder, and which file says why. */
export class FolderError extends Error {
  readonly file: string | undefined

  constructor(message: string, options: { file?: string; cause?: unknown } = {}) {
    super(options.file ? `${options.file}: ${message}` : message, options.cause === undefined ? undefined : { cause: options.cause })
    this.name = 'FolderError'
    this.file = options.file
  }
}

export const MANIFEST = '.manifest'
/** What the documents' packages are under: their own namespace, apart from any other organization's. */
export const rootsOf = (handbook: Pick<Handbook, 'organization'>): string[] => [`handbook/${namespaceOf(handbook.organization)}`]
/** What the documents' packages were under before each organization had its own namespace, and are no longer. */
const FORMER_ROOTS = new Set(['handbook'])
const BUNDLE_RULES = /^handbook\/(policies|tests)\/([a-z][a-z0-9-]*?)(_test)?\.rego$/
const ORGANIZATION = 'organization.rego'
const CHECKLIST = 'checklist.rego'
const TEMPLATES = 'templates.rego'
const INCONSISTENCIES = 'inconsistencies.rego'
const CHANGES = 'changes.rego'
/** What comes before the rules of a policy's package. */
const IMPORT = '\nimport rego.v1\n'

/** What each kind of record is, as Rego, under the organization's namespace: see `records.ts`. */
const shapesIn = (namespace: Id) => ({
  organization: (title: string): RecordShape => ({ kind: 'organization', pkg: `handbook${field(namespace)}.organization`, title }),
  // Whoever asks of a vote on the first bylaws is told that they are: see policies/enough-votes.rego.
  changes: (first: boolean): RecordShape => ({ kind: 'changes', pkg: `handbook${field(namespace)}.bylaws.changes`, title: first ? 'What it takes to change the bylaws, once there are any' : 'What it takes to change the bylaws', ...(first ? { besides: { noBylawsYet: true } } : {}) }),
  checklist: (): RecordShape => ({ kind: 'checklist', pkg: `handbook${field(namespace)}.checklist`, title: 'The checklist' }),
  templates: (): RecordShape => ({ kind: 'templates', pkg: `handbook${field(namespace)}.templates`, title: 'What the checklist’s templates were answered, and wrote' }),
  inconsistencies: (): RecordShape => ({ kind: 'inconsistencies', pkg: `handbook${field(namespace)}.inconsistencies`, title: 'Where the documents disagree with themselves, still to be settled' }),
  // In its own folder, its purpose is on its page; beside the words that make it, it is said with the rest of it.
  committee: (id: Id, title: string, own: boolean): RecordShape => ({ kind: 'committee', pkg: `handbook${field(namespace)}.committees${field(id)}`, title, ...(own ? { onPage: { purpose: 'purpose' } } : {}) }),
  affiliation: (id: Id, title: string): RecordShape => ({ kind: 'affiliation', pkg: `handbook${field(namespace)}.affiliations${field(id)}`, title }),
  affiliate: (id: Id, title: string): RecordShape => ({ kind: 'affiliate', pkg: `handbook${field(namespace)}.affiliates${field(id)}`, title }),
  position: (id: Id, title: string): RecordShape => ({ kind: 'position', pkg: `handbook${field(namespace)}.positions${field(id)}`, title }),
  // Its purpose is in the comments beside it: on their own, or under its heading, beside the words that set it.
  procedure: (id: Id, title: string, under?: string): RecordShape => ({ kind: 'procedure', pkg: `handbook${field(namespace)}.procedures${field(id)}`, title, onPage: { purpose: under ?? 'purpose' }, page: COMMENTS }),
})

/** Rego the documents wrote: their own packages, and nobody else's. */
const isOurRego = (text: string) => /^package (handbook|org\.fairgarden\.[a-z]+\.policies)[.[]/m.test(text)

/** Where the documents keep anything: the folder of each body that adopts some of them, the bylaws, and who is affiliated. */
const OURS = /^(bylaws|membership|board|executive|committees|affiliates)\//

export { policyFolder, procedureFolder }

/**
 * Where a position is kept: beside the words that make it (see
 * `positionFolder`); or else with the committee it sits on, where that is all
 * it sits on, or with the body that leads.
 */
export const positionFile = (handbook: Handbook, position: Pick<Position, 'id' | 'on' | 'setIn' | 'covers'>): string => {
  const committees = position.on.flatMap((body) => (body.startsWith('committee:') ? [body.slice('committee:'.length)] : []))
  const only = committees.length > 0 && committees.length === position.on.length && Object.hasOwn(handbook.committees, committees[0])
  const found = positionFolder(handbook, position)
  return `${found === leadFolder(handbook) && only ? committeeFolder(committees[0]) : found}/${recordFile(position.id, 'position')}`
}

/**
 * The folder's manifest, with the documents' roots among its own: whatever
 * else it says is the distribution's, and stays. A folder with none gets one.
 */
const manifestWith = (handbook: Handbook, existing: string | undefined): string => {
  let manifest: Record<string, unknown> = { metadata: { organization: handbook.organization.name.toWellFormed() } }
  if (existing !== undefined) {
    try {
      const read: unknown = JSON.parse(existing)
      if (read && typeof read === 'object' && !Array.isArray(read)) manifest = read as Record<string, unknown>
    } catch {
      // Not one that can be read: written again, with the documents' roots.
    }
  }
  const roots = Array.isArray(manifest.roots) ? manifest.roots.filter((root): root is string => typeof root === 'string' && !FORMER_ROOTS.has(root)) : []
  // Whose each root is, where the documents are one tenant's of several: the build takes each standard's answers for the tenant asking.
  const metadata = (manifest.metadata && typeof manifest.metadata === 'object' && !Array.isArray(manifest.metadata) ? manifest.metadata : {}) as Record<string, unknown>
  const before = (metadata.tenants && typeof metadata.tenants === 'object' && !Array.isArray(metadata.tenants) ? metadata.tenants : {}) as Record<string, unknown>
  const own = Object.fromEntries(rootsOf(handbook).map((root) => [root, handbook.organization.tenants]))
  const tenants = Object.fromEntries(Object.entries({ ...before, ...own }).filter(([, value]) => Array.isArray(value)))
  const { tenants: _gone, ...rest } = metadata
  const withTenants = Object.keys(tenants).length > 0 ? { ...manifest, metadata: { ...metadata, tenants } } : 'tenants' in metadata ? { ...manifest, metadata: rest } : manifest
  return `${JSON.stringify({ ...withTenants, roots: [...roots, ...rootsOf(handbook).filter((root) => !roots.includes(root))] }, null, 2)}\n`
}

/** Every file the documents are kept as. The same documents always make the same files. Throws `PolicyError` for a policy that cannot be written as rules. */
/**
 * Every file the documents are kept as. The same documents always make the
 * same files; where `existing` has them already, their words keep the line
 * breaks they have there, wherever someone chose to put them, and only words
 * that changed are wrapped again.
 */
export const folderOf = (given: Handbook, { manifest, existing }: { manifest?: string; existing?: Folder } = {}): Map<string, string> => {
  // In the order the schema keeps them, and the chapters in the order their folders keep them: the same documents, the same files.
  const parsed = Handbook.parse(given)
  const handbook: Handbook = { ...parsed, pnp: { ...parsed.pnp, chapters: chaptersInOrder(parsed) } }
  const layouts = existing ? layoutsIn([...existing].filter(([file]) => file.endsWith('.md')).map(([, text]) => text)) : undefined
  const options = { currency: handbook.organization.currency, layouts }
  const SHAPES = shapesIn(namespaceOf(handbook.organization))
  const files = new Map<string, string>()
  const put = (file: string, text: string) => {
    if (files.has(file)) throw new FolderError(`Two things of the documents would be kept here: give one of them another id.`, { file })
    files.set(file, text)
  }

  // The organization, and what it takes to change its documents.
  const { origins } = handbook
  const organization = { ...handbook.organization, policyChanges: handbook.pnp.changes, ...(Object.keys(origins).length > 0 ? { origins: Object.values(origins) } : {}) }
  // Whose each task and step is, beside what says so; and whose anything else is, with the organization. And, for policies/held-to.rego, that the only quorum there is of a board is the executive committee's.
  const responsible = responsibilitiesOf(handbook)
  const besides = (kind: Responsibility['from']['kind'], id: Id, of: readonly Responsibility[]) => {
    const own = of.filter(({ from }) => from.kind === kind && from.id === id)
    return own.length > 0
      ? Object.fromEntries(own.map(({ id: task, says, outcome, label, authority, marks }) => [task, { says, outcome, label, ...(authority ? { authority } : {}), ...marks }]))
      : undefined
  }
  put(ORGANIZATION, recordRego(organization, { ...SHAPES.organization(handbook.organization.name || 'Our organization'), besides: { responsibleOtherwise: responsible.otherwise, stepOtherwise: responsible.noStep, ...(isTheExecutivesAlone(handbook) ? { executivesQuorumAlone: true } : {}) } }))
  const changes = recordRego(handbook.bylaws.changes, SHAPES.changes(areFirst(handbook)))
  put(`${changesFolder(handbook)}/${CHANGES}`, changes)
  if (handbook.checklist) put(CHECKLIST, recordRego(handbook.checklist, SHAPES.checklist()))
  if (handbook.inconsistencies?.length) put(INCONSISTENCIES, recordRego({ list: handbook.inconsistencies }, SHAPES.inconsistencies()))
  if (handbook.answers || handbook.written) put(TEMPLATES, recordRego({ answers: handbook.answers, written: handbook.written && writtenByWhom(handbook.written) }, SHAPES.templates()))
  for (const committee of Object.values(handbook.committees)) {
    const folder = committeeRecordFolder(handbook, committee)
    put(
      `${folder}/${recordFile(committee.id, 'committee')}`,
      recordRego(committee, { ...SHAPES.committee(committee.id, committee.name, folder === committeeFolder(committee.id)), besides: { responsibilities: besides('committees', committee.id, responsible.tasks) } })
    )
  }
  for (const position of Object.values(handbook.positions)) {
    put(positionFile(handbook, position), recordRego(position, { ...SHAPES.position(position.id, position.title), besides: { responsibilities: besides('positions', position.id, responsible.tasks) } }))
  }

  // What each is bound to, or will be once both sides have signed, by the policies that bind it: beside it, for procedure's own policies to answer from.
  const standards = [...standardsIn(handbook)].map(([standard, { id }]) => [id, standard] as const)
  const agreements = new Map([...agreementsIn(handbook)].map(([agreement, { chapter }]) => [`pnp/${chapter}`, agreement]))
  const boundTo = (who: Binds['who']) => {
    const bindings = bindingsIn(handbook).filter(({ binds }) => binds.who === who)
    if (bindings.length === 0) return {}
    const to = (binding: BindingPolicy | undefined, policies: Id[]) => {
      if (!binding) return []
      const ids = new Set(policies)
      return [...new Set([...ids, ...standards.flatMap(([id, standard]) => (ids.has(id) ? [standard] : [])), ...binding.binds.to.flatMap((one) => agreements.get(one) ?? [])])].sort()
    }
    const having = (entries: (readonly [Id, unknown])[]) => (entries.length > 0 ? Object.fromEntries(entries) : undefined)
    const settles = ({ terms = [] }: BindingPolicy) => Object.fromEntries(terms.map((term) => [term.id, termValue(term)]))
    const signed = bindings.map((binding) => ({ binding, now: inEffect(binding) }))
    return {
      besides: {
        boundTo: having(signed.flatMap(({ binding, now }) => (now ? [[binding.id, to(now, policiesHeldTo(handbook, binding))] as const] : []))),
        // What was adopted, and is not signed: all of it, or what is new in it.
        authorizedTo: having(
          signed.flatMap(({ binding, now }) => {
            const already = new Set(to(now, policiesHeldTo(handbook, binding)))
            const more = to(binding, policiesBoundBy(handbook, binding)).filter((id) => !already.has(id))
            return more.length > 0 ? [[binding.id, more] as const] : []
          })
        ),
        // The terms gone by, where others were adopted since and wait to be signed.
        signedTerms: having(signed.flatMap(({ binding, now }) => (now && canonical(now.terms ?? []) !== canonical(binding.terms ?? []) ? [[binding.id, settles(now)] as const] : []))),
      },
    }
  }
  for (const affiliation of Object.values(handbook.affiliations)) {
    put(`${affiliationFolder(handbook, affiliation)}/${recordFile(affiliation.id, 'affiliation')}`, recordRego(affiliation, { ...SHAPES.affiliation(affiliation.id, affiliation.name), ...boundTo(`affiliation:${affiliation.id}`) }))
  }
  for (const affiliate of Object.values(handbook.affiliates)) {
    put(`${AFFILIATES}/${recordFile(affiliate.id, 'affiliate')}`, recordRego(affiliate, { ...SHAPES.affiliate(affiliate.id, affiliate.name), withheld: true, ...boundTo(`affiliate:${affiliate.id}`) }))
  }

  for (const procedure of Object.values(handbook.procedures)) {
    const under = setInFolder(handbook, procedure.setIn) ? anchorOf((procedure.title || procedure.id).replaceAll('\n', ' ')) : undefined
    put(
      `${procedureFolder(handbook, procedure.id)}/${recordFile(procedure.id, 'procedure')}`,
      recordRego(procedure, { ...SHAPES.procedure(procedure.id, procedure.title || procedure.id, under), besides: { responsibilities: besides('procedures', procedure.id, responsible.tasks), stepResponsibilities: besides('procedures', procedure.id, responsible.steps), candidatesDays: candidatesDaysIn(procedure) } })
    )
  }
  for (const [file, text] of pagesOf(handbook, placingOf(handbook), options)) put(file, text)
  // Two policies in one folder are under two headings in its comments, and each links to its own.
  for (const [file, text] of files) {
    if (!file.endsWith(`/${COMMENTS}`)) continue
    const twice = [...commentsOf(text)].find(([, parts]) => parts === undefined)
    if (twice) throw new FolderError(`Two policies here have the heading #${twice[0]}: give one of them another title.`, { file })
  }
  for (const { path: file, text } of handbookToRego(handbook, { inLayers: true })) {
    // The bundle procedure compiles names its own; the folder's is the distribution's, with the documents' roots.
    if (file === MANIFEST) {
      put(MANIFEST, manifestWith(handbook, manifest))
      continue
    }
    const [, , id, test] = BUNDLE_RULES.exec(file) ?? []
    if (!id) throw new Error(`${file} is not where a policy's rules are written`)
    // One the app puts together is not kept: what it is put together from is, beside what says it.
    // What it takes to change the bylaws is asked there, since no policy of procedure's own can answer what some documents do themselves.
    if (id === BY_THE_NUMBERS && isWorkedOut(handbook, id) && !test) files.set(`${changesFolder(handbook)}/${CHANGES}`, `${changes}\n# Worked out from it: never read back.\n\n${text.slice(text.indexOf(IMPORT) + IMPORT.length).trimStart()}`)
    if (isWorkedOut(handbook, id)) continue
    put(`${policyFolder(handbook, id)}/${test ? testsFile(id) : rulesFile(id)}`, text)
  }
  return new Map([...files].sort(([a], [b]) => (a < b ? -1 : 1)))
}

/** The METADATA blocks of a Rego file, each as the YAML it is, with the line it ends before. */
const metadataIn = (text: string): Array<{ yaml: string; before: string }> => {
  const lines = text.replace(/\r\n?/g, '\n').split('\n')
  const blocks: Array<{ yaml: string; before: string }> = []
  for (let at = 0; at < lines.length; at += 1) {
    if (lines[at].trim() !== '# METADATA') continue
    const yaml: string[] = []
    let next = at + 1
    for (; next < lines.length && lines[next].startsWith('#'); next += 1) yaml.push(lines[next].startsWith('# ') ? lines[next].slice(2) : lines[next].slice(1))
    blocks.push({ yaml: yaml.join('\n'), before: lines[next] ?? '' })
    at = next - 1
  }
  return blocks
}

const readYaml = (yaml: string, file: string): Record<string, unknown> => {
  try {
    // Plain data: no aliases, no tags but YAML's own.
    const read: unknown = parse(yaml, { schema: 'core', maxAliasCount: 0, uniqueKeys: true, prettyErrors: false })
    return read && typeof read === 'object' && !Array.isArray(read) ? (read as Record<string, unknown>) : {}
  } catch (error) {
    throw new FolderError(`Its METADATA is not YAML that can be read: ${error instanceof Error ? error.message : String(error)}`, { file, cause: error })
  }
}

const customOf = (block: Record<string, unknown>, key: string): unknown => {
  const custom = block.custom
  return custom && typeof custom === 'object' && !Array.isArray(custom) ? (custom as Record<string, unknown>)[key] : undefined
}

/** The file and heading a link in `from` points to: `file://./page.md#notes`, in its own folder or below. */
const linkedAt = (folder: Folder, from: string, link: unknown, what: string): { file: string; markdown: string; anchor: string } => {
  const found = typeof link === 'string' ? /^file:\/\/\.\/([^#]+\.md)#(.+)$/.exec(link) : null
  if (!found || found[1].split('/').some((part) => part === '..' || part === '.' || part === '')) throw new FolderError(`Its ${what} is not a link to where its words are, as file://./page.md#notes.`, { file: from })
  const file = `${from.includes('/') ? from.slice(0, from.lastIndexOf('/') + 1) : ''}${found[1]}`
  const markdown = folder.get(file)
  if (markdown === undefined) throw new FolderError(`${file}, where its ${what} ${what.endsWith('s') ? 'are' : 'is'}, is missing.`, { file: from })
  return { file, markdown, anchor: found[2] }
}

/** The words a link in `from` points to: those under the heading it names, or under that heading's own heading for `what`, in comments. */
const wordsAt = (folder: Folder, from: string, link: unknown, what: string): string => {
  const { file, markdown, anchor } = linkedAt(folder, from, link, what)
  const words = commentsOf(markdown).get(anchor)?.get(anchorOf(what)) ?? sectionsOf(markdown).get(anchor)
  if (words === undefined) throw new FolderError(`There is no heading for its ${what} in ${file}.`, { file: from })
  return words
}

/**
 * A policy, read from the METADATA of its package and of its tests, and the
 * page its words are on. Undefined for Rego that is not one of the
 * documents' policies, as one the app puts together.
 */
const policyIn = (folder: Folder, file: string): Policy | undefined => {
  const text = folder.get(file)!
  const [kept] = metadataIn(text).filter(({ before }) => before.startsWith('package '))
  const source = kept && customOf(readYaml(kept.yaml, file), 'policy')
  if (!source || typeof source !== 'object' || Array.isArray(source)) return undefined
  const { comments, ...policy } = source as Record<string, unknown>
  // Its longer words, in its comments, under its heading there.
  if (comments !== undefined) {
    const { file: commentsFile, markdown, anchor } = linkedAt(folder, file, comments, 'comments')
    const parts = commentsOf(markdown).get(anchor)
    if (!parts) throw new FolderError(`There is no one heading #${anchor} for its comments in ${commentsFile}.`, { file })
    for (const [key, heading] of Object.entries(IN_MARKDOWN)) {
      const words = parts.get(anchorOf(heading))
      if (words !== undefined) policy[key] = words
    }
  }
  // Its examples, as its tests keep them.
  if (policy.kind !== 'statement') {
    const tests = folder.get(`${file.slice(0, -'.rego'.length)}_test.rego`)
    policy.examples = tests ? metadataIn(tests).flatMap(({ yaml }) => customOf(readYaml(yaml, file), 'example') ?? []) : []
  }
  const read = Policy.safeParse(policy)
  if (!read.success) {
    const [first] = read.error.issues
    throw new FolderError(`It is not a policy: ${first.path.join('.') || 'the whole of it'}: ${first.message}`, { file, cause: read.error })
  }
  return read.data
}

/** A record of `kind` in a file, with the words it links to; undefined where the file is not one. */
const recordIn = (folder: Folder, file: string, kind: string, onPage: readonly string[] = []): Record<string, unknown> | undefined => {
  try {
    return readRecord(folder.get(file)!, kind, onPage, (link, part) => wordsAt(folder, file, link, part))
  } catch (error) {
    if (error instanceof RecordError) throw new FolderError(error.message, { file, cause: error })
    throw error
  }
}

/**
 * What each template wrote, as `templates.rego` keeps it: by the template that
 * wrote it, and which release, with a line for each file and its digest. A
 * group that answers many templates keeps it short, as Regal would have it.
 */
type WrittenGroup = { of?: string; wrote: Record<string, string> }
const writtenByWhom = (written: NonNullable<Handbook['written']>): Record<string, WrittenGroup> => {
  const groups: Record<string, WrittenGroup> = {}
  for (const [file, { by, digest, of }] of Object.entries(written)) {
    // One release of a template to a group: another release of it, as one a rule was not written again by, has its own.
    const key = Object.keys(groups).find((name) => name.split('@')[0] === by && groups[name].of === of) ?? (groups[by] ? `${by}@${of ?? ''}` : by)
    groups[key] ??= { ...(of ? { of } : {}), wrote: {} }
    groups[key].wrote[file] = digest
  }
  return groups
}
/** What each template wrote, read back from either way `templates.rego` has kept it. */
const writtenAsKept = (kept: Record<string, unknown>): Handbook['written'] =>
  Object.fromEntries(
    Object.entries(kept).flatMap(([key, value]) => {
      const group = value as Partial<WrittenGroup> & { by?: string; digest?: string }
      if (!group.wrote) return [[key, value]]
      const by = key.split('@')[0]
      return Object.entries(group.wrote).map(([file, digest]) => [file, { by, digest, ...(group.of ? { of: group.of } : {}) }])
    })
  ) as Handbook['written']

/** The documents in a folder. Throws `FolderError` for anything that is not documents this release can read. */
export const handbookFromFolder = (given: Folder): Handbook => {
  if (!given.has(ORGANIZATION)) throw new FolderError(`There is no ${ORGANIZATION}: these are not documents.`)
  const { policyChanges, origins = [], ...organization } = (recordIn(given, ORGANIZATION, 'organization') ?? {}) as Record<string, unknown> & { policyChanges?: unknown; origins?: Array<{ id: Id }> }
  // Every page and comment as its words read: a link into a parent's documents is the words that mean it.
  const unlinked = withoutParentLinks({ origins: Object.fromEntries(origins.map((origin) => [origin.id, origin])) as Handbook['origins'] })
  const folder: Folder = new Map([...given].map(([file, text]) => [file, file.endsWith('.md') ? unlinked(text, file) : text]))
  const committees: Record<Id, unknown> = {}
  const positions: Record<Id, unknown> = {}
  const affiliations: Record<Id, unknown> = {}
  const affiliates: Record<Id, unknown> = {}
  const procedures: Record<Id, unknown> = {}
  const policies: Record<Id, Policy> = {}
  const where = new Map<Id, string>()
  let changes: Record<string, unknown> | undefined
  for (const file of [...folder.keys()].sort()) {
    if (!OURS.test(file) || !file.endsWith('.rego')) continue
    const base = file.slice(file.lastIndexOf('/') + 1)
    // A record, by what its file says it is: what it takes to change the bylaws, a committee, a procedure or a position.
    if (base === CHANGES) {
      const read = recordIn(folder, file, 'changes')
      if (read && changes) throw new FolderError('What it takes to change the bylaws is said twice.', { file })
      changes ??= read
      if (read) continue
    }
    if (base.endsWith('.committee.rego')) {
      // In its own folder, its purpose is on its page there; beside the words that make it, it is with the rest of it.
      const own = file === `${committeeFolder(base.slice(0, -'.committee.rego'.length))}/${base}`
      const committee = recordIn(folder, file, 'committee', own ? ['purpose'] : [])
      if (committee) committees[String(committee.id)] = committee
    } else if (base.endsWith('.procedure.rego')) {
      const procedure = recordIn(folder, file, 'procedure', ['purpose'])
      if (procedure) procedures[String(procedure.id)] = procedure
    } else if (base.endsWith('.position.rego')) {
      const position = recordIn(folder, file, 'position')
      if (position) positions[String(position.id)] = position
    } else if (base.endsWith('.affiliation.rego')) {
      const affiliation = recordIn(folder, file, 'affiliation')
      if (affiliation) affiliations[String(affiliation.id)] = affiliation
    } else if (base.endsWith('.affiliate.rego')) {
      const affiliate = recordIn(folder, file, 'affiliate')
      if (affiliate) affiliates[String(affiliate.id)] = affiliate
    } else {
      // A policy's rules, or something else of it: its tests and its standard say nothing of what it is.
      const policy = policyIn(folder, file)
      if (!policy) continue
      if (base !== rulesFile(policy.id)) throw new FolderError(`The ${policy.id} policy is kept in ${rulesFile(policy.id)}, named for it.`, { file })
      const before = where.get(policy.id)
      if (before) throw new FolderError(`${before} is the ${policy.id} policy already.`, { file })
      where.set(policy.id, file)
      policies[policy.id] = policy
    }
  }
  const checklist = folder.has(CHECKLIST) ? recordIn(folder, CHECKLIST, 'checklist') : undefined
  const templates = folder.has(TEMPLATES) ? recordIn(folder, TEMPLATES, 'templates') : undefined
  const inconsistencies = folder.has(INCONSISTENCIES) ? recordIn(folder, INCONSISTENCIES, 'inconsistencies')?.list : undefined
  let structure: ReturnType<typeof structureFromPages>
  try {
    structure = structureFromPages(folder, { organization: organization as Handbook['organization'], committees: committees as Handbook['committees'] })
  } catch (error) {
    if (error instanceof PageError) throw new FolderError(error.message.slice(error.file.length + 2), { file: error.file, cause: error })
    throw error
  }
  const read = Handbook.safeParse({
    organization,
    bylaws: { ...(structure.title !== undefined ? { title: structure.title } : {}), articles: structure.articles, changes },
    pnp: { chapters: structure.chapters, changes: policyChanges },
    procedures,
    policies,
    committees,
    positions,
    affiliations,
    affiliates,
    origins: Object.fromEntries(origins.map((origin) => [origin.id, origin])),
    ...(checklist ? { checklist } : {}),
    ...(inconsistencies ? { inconsistencies } : {}),
    ...(templates?.answers ? { answers: templates.answers } : {}),
    ...(templates?.written ? { written: writtenAsKept(templates.written as Record<string, unknown>) } : {}),
  })
  if (!read.success) {
    const [issue] = read.error.issues
    throw new FolderError(`${issue.path.map(String).join('.')}: ${issue.message}`, { cause: read.error })
  }
  return read.data
}

/**
 * The files in a folder that are the documents': the Rego they wrote, and
 * their pages. Anything else, an organization's own rules and settings, is
 * not, and is never written over or taken away.
 */
export const ownedIn = (folder: Folder): string[] =>
  [...folder.keys()].filter((file) => {
    if ([MANIFEST, PAGE, ORGANIZATION, CHECKLIST, TEMPLATES, INCONSISTENCIES].includes(file)) return true
    if (!OURS.test(file)) return false
    if (file.endsWith(`/${PAGE}`) || file.endsWith(`/${COMMENTS}`)) return true
    return file.endsWith('.rego') && isOurRego(folder.get(file)!)
  })

/**
 * Where the folder does not say what these documents would be written as:
 * each file that is missing or says something else, and any of theirs that
 * would not be written at all.
 */
export const staleIn = (folder: Folder, handbook: Handbook = handbookFromFolder(folder)): string[] => {
  const written = folderOf(handbook, { manifest: folder.get(MANIFEST), existing: folder })
  const differ = [...written].flatMap(([file, text]) => (folder.get(file) === text ? [] : [file]))
  const gone = ownedIn(folder).filter((file) => !written.has(file))
  return [...new Set([...differ, ...gone])].sort()
}


