import { env, ID_PACKAGE, MEMBERS_PACKAGE, mountedApps, publicUrl, trimSlash } from './config.ts'
import { inForce } from './documents.ts'
import { fetchOutside } from './outside.ts'
import { appUrl, type Site } from './site.ts'

/**
 * Who is told when something is adopted:
 *
 * - The other services that run the organization's policy: those a monolith
 *   mounts beside this one that say so (`fairgarden.policyDeliveries` in their
 *   package.json), and any that `FG_PROCEDURE_SERVICE_<NAME>_URL` names.
 *   In a URL, `{tenant}` stands for a site's hostname where each has its own.
 * - The organizations affiliated with this one, each in a service like this of its
 *   own: see `parents.ts`. Who they are is a matter of policy, and so in the
 *   documents in force, wherever those are kept: see `handbook/affiliates.ts`.
 *   No setting names one.
 */
export interface Service {
  /** `members`; or an organization, as `serenity`. */
  name: string
  /** An organization's name in full, as this one's documents have it. */
  title?: string
  /** An organization that follows this one, which is given the documents rather than the policy. */
  follows: boolean
  /** Where it is for this site, which is also who a delivery is addressed to. */
  url: string
}

const NAMED = /^FG_PROCEDURE_SERVICE_([A-Z0-9_]+)_URL$/

/** What it is kept under: a service and an organization may have the same name. */
export const keyOf = ({ name, follows }: Pick<Service, 'name' | 'follows'>) => (follows ? `affiliate/${name}` : name)

const variableOf = (name: string) => name.toUpperCase().replaceAll('-', '_')

/** Where a mounted service says it is: by its own variable first, as it works out by itself. */
const mountedUrl = (site: Site, name: string, { mount, tenant }: { mount: string; tenant?: boolean }) =>
  site.single ? `${trimSlash(env(`FG_${variableOf(name)}_URL`) ?? publicUrl())}${mount}` : appUrl(site, mount, tenant === true)

export const servicesOf = async (site: Site, source: Record<string, string | undefined> = process.env): Promise<Service[]> => {
  const found = new Map<string, Service>()
  for (const [pkg, app] of Object.entries(mountedApps())) {
    if (app.fairgarden?.policyDeliveries !== true) continue
    const name = pkg.slice(pkg.lastIndexOf('/') + 1)
    // The id service is who people sign in with here, so where it is is known already.
    found.set(name, { name, follows: false, url: pkg === ID_PACKAGE ? site.issuer : mountedUrl(site, name, app) })
  }
  for (const [variable, value] of Object.entries(source)) {
    const name = NAMED.exec(variable)?.[1]?.toLowerCase().replaceAll('_', '-')
    if (!name || !value?.trim()) continue
    const url = trimSlash(value.trim().replaceAll('{tenant}', site.tenant))
    if (URL.canParse(url)) found.set(name, { name, follows: false, url })
    else console.warn(`[procedure] ${variable} is not a whole URL: ${name} is not told what is in force.`)
  }
  for (const { id, name: title, url } of Object.values((await inForce(site.tenant)).handbook.affiliates)) {
    // One with no service of its own is told by people. Where one deployment has several sites, this may be one of them.
    if (url && trimSlash(url) !== site.url) found.set(keyOf({ name: id, follows: true }), { name: id, title, follows: true, url: trimSlash(url) })
  }
  return [...found.values()].sort((a, b) => (keyOf(a) < keyOf(b) ? -1 : 1))
}

/** Whether there is a members service for this one to tell anything, on whichever site. */
export const hasMembersService = (): boolean => mountedApps()[MEMBERS_PACKAGE]?.fairgarden?.policyDeliveries === true || env('FG_PROCEDURE_SERVICE_MEMBERS_URL') !== undefined

/** Whether the organization's meetings are kept beside this, which sends everybody the notice of each, with the words of what they vote on there. */
export const hasMeetings = async (site: Site): Promise<boolean> => (await servicesOf(site)).some(({ name, follows }) => name === 'meetings' && !follows)

/** Where somebody becomes a member, if a members service is known here: its front page. */
export const membersUrl = async (site: Site): Promise<string | undefined> => (await servicesOf(site)).find(({ name, follows }) => name === 'members' && !follows)?.url

/**
 * What to ask it with. An affiliate's address is written by whoever writes the
 * documents: see `outside.ts`. Where a deployment serves one organization, what
 * it can reach is theirs.
 */
export const reaching = ({ single }: Pick<Site, 'single'>, { follows }: Pick<Service, 'follows'>): typeof fetch =>
  !follows || single || process.env.NODE_ENV !== 'production' ? fetch : fetchOutside
