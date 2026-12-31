import type { IncomingHttpHeaders } from 'node:http'
import { decodeTenant } from '@fairgarden/indicators'
import { DELIVERY_PACKAGE, env, getConfig, ID_PACKAGE, isLocal, isOwnHost, isPreview, mountedApps, originAt, publicUrl, trimSlash } from './config.ts'
import { indicators } from './indicators.ts'

/**
 * The site a request is for: which tenant, where procedure is for it, and the
 * id service it signs in with there.
 *
 * Every route is under the tenant segment `@fairgarden/indicators` writes —
 * `host~acme.org` on a tenant's own domain, `path~acme.org` on a preview,
 * where the tenant is the first segment of the public path. So the tenant is
 * the hostname, and where procedure is follows from how the request reached it:
 *
 *     https://acme.org/procedure/...                  https://acme.org/procedure
 *     https://x.vercel.app/procedure/acme.org/...     https://x.vercel.app/procedure/acme.org
 *
 * A deployment for one tenant (`FG_TENANT`) serves it on every host with
 * nothing in the path, at `FG_PROCEDURE_URL` or the Vercel deployment's domain.
 *
 * Loaded natively by the CLI as well, so it keeps to syntax Node can strip.
 */

export interface Site {
  /** The tenant's hostname, lowercase: every row procedure keeps is keyed by it. */
  tenant: string
  /** The route's tenant segment, as `href` takes it. */
  segment: string
  /** Whether the deployment serves this tenant alone, configured by its environment. */
  single: boolean
  /** Whether the tenant is the first segment of the public path, as on a preview. */
  inPath: boolean
  /** Scheme, host and port the request came to, before any mount. */
  base: string
  /** Procedure, for this tenant: its public URL, mount and all. */
  url: string
  /** The path of `url`, which procedure's cookies are scoped to. `''` at the root. */
  basePath: string
  /** The id service's issuer for this tenant, which procedure signs in with. */
  issuer: string
}

type Headers = { get(name: string): string | null } | IncomingHttpHeaders

const header = (headers: Headers, name: string): string | undefined => {
  const value =
    typeof (headers as { get?: unknown }).get === 'function'
      ? (headers as { get(name: string): string | null }).get(name)
      : (headers as IncomingHttpHeaders)[name]
  const first = Array.isArray(value) ? value[0] : value
  return first?.split(',')[0]?.trim() || undefined
}

const hostnameOf = (host: string): string => host.replace(/:\d+$/, '').replace(/\.$/, '').toLowerCase()

/** Where an app mounted at `mount` is for a site: the tenant after its mount on a preview, if it has a tenant segment. */
export const appUrl = (site: Pick<Site, 'base' | 'inPath' | 'tenant'>, mount: string, tenantAware = true): string =>
  `${site.base}${mount}${site.inPath && tenantAware ? `/${site.tenant}` : ''}`

/**
 * The id service's issuer for a site. `FG_PROCEDURE_ID_URL` says, with
 * `{tenant}` standing for the tenant's hostname where each has its own:
 * `http://localhost:3010/{tenant}` for an id service on its own on a local
 * port, serving many. Mounted beside it in a monolith, it is id's mount on
 * this site, as id itself works it out.
 */
const idIssuer = (site: Pick<Site, 'base' | 'inPath' | 'tenant' | 'single'>): string | undefined => {
  const configured = env('FG_PROCEDURE_ID_URL')
  if (configured) return trimSlash(configured.replaceAll('{tenant}', site.tenant))
  const id = mountedApps()[ID_PACKAGE]
  if (id) {
    return site.single
      ? `${trimSlash(env('FG_ID_URL') ?? publicUrl())}${id.mount}`
      : appUrl(site, id.mount, id.tenant === true)
  }
  if (isLocal(site.base)) return `http://localhost:3010${site.inPath ? `/${site.tenant}` : ''}`
  return undefined
}

/**
 * Where email is sent from, for a site. `FG_PROCEDURE_DELIVERY_URL` says, with
 * `{tenant}` as above; or it is mounted beside this service in a monolith,
 * where it is as it works that out itself. Without one, this service sends
 * none: see `delivering.ts`.
 */
export const deliveryUrl = (site: Site): string | undefined => {
  const configured = env('FG_PROCEDURE_DELIVERY_URL')
  if (configured) return trimSlash(configured.replaceAll('{tenant}', site.tenant))
  const mounted = mountedApps()[DELIVERY_PACKAGE]
  if (!mounted) return undefined
  return site.single ? `${trimSlash(env('FG_DELIVERY_URL') ?? publicUrl())}${mounted.mount}` : appUrl(site, mounted.mount, mounted.tenant === true)
}

/**
 * One of the sites this deployment serves, for what is done for them all at
 * once, as when a schedule calls. Undefined for one it does not serve. Anybody
 * can call that, and writes whatever host they like: so each is on its own
 * domain, but where every tenant is under one address, which is so on a preview,
 * and on a computer this is being worked on.
 */
export const siteToDo = (site: Site | undefined, tenant: string): Site | undefined => {
  const shared = !site?.inPath ? undefined : isPreview() ? publicUrl() : isLocal(site.base) ? site.base : undefined
  if (!shared) return resolveSite(`host~${tenant}`, { host: tenant })
  const { host, protocol } = new URL(shared)
  return resolveSite(`path~${tenant}`, { host, 'x-forwarded-proto': protocol.slice(0, -1) })
}

/**
 * The site a route's tenant segment and the request's headers name, or
 * undefined for a segment the rewrites did not write.
 */
export const resolveSite = (segment: unknown, headers: Headers): Site | undefined => {
  const decoded = decodeTenant(segment)
  if (!decoded) return undefined
  const configured = indicators.config.tenant?.single
  if (configured !== undefined && decoded.host !== configured) return undefined

  const host = header(headers, 'host')
  const scheme = header(headers, 'x-forwarded-proto') ?? 'https'
  // On a tenant's own domain the rewrite copied the host into the segment;
  // when they disagree the build put one tenant on every host.
  const single = !decoded.inPath && (configured !== undefined || !host || hostnameOf(host) !== decoded.host)
  if (decoded.inPath && !(host && URL.canParse(`http://${host}`) && isOwnHost(host))) return undefined
  const base = single ? publicUrl() : originAt(host!, scheme)
  const partial = { tenant: decoded.host, inPath: decoded.inPath, base, single }
  const url = appUrl(partial, getConfig().mount)
  const issuer = idIssuer(partial)
  if (!issuer) {
    throw new Error(
      "Set FG_PROCEDURE_ID_URL to the id service's issuer: its FG_ID_URL, and its mount point if a monolith serves it."
    )
  }
  const { pathname } = new URL(url)
  return {
    ...partial,
    segment: String(segment),
    url,
    basePath: pathname === '/' ? '' : pathname,
    issuer,
  }
}
