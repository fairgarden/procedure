import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { brandFile, brandRewrites } from '@fairgarden/procedure/lib/brand-proxy'
import type { Site } from '@fairgarden/procedure/lib/site'

const FILE = '0123456789abcdef0123456789abcdef.svg'
/** Beside the id service, as in a monolith. */
const site = { tenant: 'one.test', url: 'https://one.test/procedure', issuer: 'https://one.test/id' } as Site
const place = { tenant: 'host~one.test', locale: 'fr' }
const logoAt = (url: string) => ({ light: { url, width: 4, height: 4 }, dark: null })
const logo = logoAt(`https://one.test/id/brand/${FILE}`)
const answer = (displayName: string) => Response.json({ kind: 'Brand', spec: { displayName, logo } })

/** Afresh, with nothing remembered. */
const freshBrandOf = async () => {
  vi.resetModules()
  return (await import('@fairgarden/procedure/lib/site-brand')).brandOf
}

beforeEach(() => {
  vi.useFakeTimers()
  vi.spyOn(console, 'warn').mockImplementation(() => undefined)
})
afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
  vi.unstubAllEnvs()
  vi.restoreAllMocks()
})

describe('what procedure goes by on the one site it was built for', () => {
  const FG_BRAND = JSON.stringify({
    name: 'One',
    names: { fr: 'Un' },
    site: logoAt('/brand/site.svg'),
    services: { procedure: logoAt('/brand/procedure.svg') },
  })

  it('is what the build was given, in the page’s language, and the id service is not asked', async () => {
    vi.stubEnv('FG_BRAND', FG_BRAND)
    const fetching = vi.fn()
    vi.stubGlobal('fetch', fetching)
    const brandOf = await freshBrandOf()
    expect(await brandOf({ ...site, single: true }, place)).toEqual({ name: 'Un', logo: logoAt('/brand/procedure.svg') })
    expect((await brandOf({ ...site, single: true }, { ...place, locale: 'en' }))?.name).toBe('One')
    expect(fetching).not.toHaveBeenCalled()
  })

  it('is asked of the id service when the build was given none, or the site is one of many', async () => {
    const fetching = vi.fn(async () => answer('Asked'))
    vi.stubGlobal('fetch', fetching)
    vi.stubEnv('FG_BRAND', '')
    const brandOf = await freshBrandOf()
    expect((await brandOf({ ...site, single: true }, place))?.name).toBe('Asked')
    vi.stubEnv('FG_BRAND', FG_BRAND)
    expect((await brandOf({ ...site, issuer: 'https://two.test/id' }, place))?.name).toBe('Asked')
    expect(fetching).toHaveBeenCalledTimes(2)
  })
})

describe('what procedure goes by on a site', () => {
  it('is what the id service says, asked by its client ID, and once however many pages want it', async () => {
    const fetching = vi.fn(async () => answer('One'))
    vi.stubGlobal('fetch', fetching)
    const brandOf = await freshBrandOf()
    const both = await Promise.all([brandOf(site, place), brandOf(site, place)])
    // At the page's own origin, which the two share.
    const shown = { name: 'One', logo: logoAt(`/id/brand/${FILE}`) }
    expect(both).toEqual([shown, shown])
    await brandOf(site, place)
    expect(fetching).toHaveBeenCalledOnce()
    // In the page's language: the site may be called something else in it.
    expect(fetching).toHaveBeenCalledWith(
      'https://one.test/id/api/v1alpha1/brands/procedure',
      expect.objectContaining({ headers: expect.objectContaining({ 'accept-language': 'fr' }) })
    )
    await brandOf(site, { ...place, locale: 'en' })
    expect(fetching).toHaveBeenCalledTimes(2)

    // Asked again in a while, so another logo shows without a deploy.
    fetching.mockImplementation(async () => answer('One, Renamed'))
    vi.advanceTimersByTime(5 * 60_000)
    expect((await brandOf(site, place))?.name).toBe('One, Renamed')
  })

  it('is what it last said while the id service does not answer, and nothing if it never has', async () => {
    const fetching = vi.fn(async () => answer('One'))
    vi.stubGlobal('fetch', fetching)
    const brandOf = await freshBrandOf()
    await brandOf(site, place)
    fetching.mockRejectedValue(new Error('down'))
    vi.advanceTimersByTime(5 * 60_000)
    expect((await brandOf(site, place))?.name).toBe('One')
    expect(await brandOf({ ...site, issuer: 'https://two.test/id' }, place)).toBeUndefined()

    // An id service from before it had any: no logo, and no error page either.
    fetching.mockImplementation(async () => new Response('Not found', { status: 404 }))
    expect(await brandOf({ ...site, issuer: 'https://three.test/id' }, place)).toBeUndefined()
  })

  it('is drawn from this service’s own address when the id service is somewhere else', async () => {
    const elsewhere = { ...site, issuer: 'https://id.one.test' }
    vi.stubGlobal('fetch', vi.fn(async () => Response.json({ spec: { displayName: 'One', logo: logoAt(`https://id.one.test/brand/${FILE}`) } })))
    const light = async (at: typeof place) => (await (await freshBrandOf())(elsewhere, at))?.logo?.light.url

    vi.stubEnv('FG_PROCEDURE_ID_URL', 'https://id.one.test')
    // The same file in any language, and after the tenant on a preview.
    expect(await light(place)).toBe(`/brand/${FILE}`)
    expect(await light({ ...place, tenant: 'path~one.test' })).toBe(`/one.test/brand/${FILE}`)
    // Nothing to send it on, so from where it is.
    vi.stubEnv('FG_PROCEDURE_ID_URL', '')
    expect(await light(place)).toBe(`https://id.one.test/brand/${FILE}`)
  })
})

describe('the proxy to the id service’s logos', () => {
  it('sends a logo on to the tenant’s id service, and nothing else', () => {
    expect(brandRewrites('https://id.one.test/')).toEqual([
      { source: expect.stringMatching(/^\/host~:tenant\/brand\/:file\(/), destination: 'https://id.one.test/brand/:file' },
      { source: expect.stringMatching(/^\/path~:tenant\/brand\/:file\(/), destination: 'https://id.one.test/brand/:file' },
    ])
    expect(brandRewrites('http://localhost:3010/{tenant}')[0].destination).toBe('http://localhost:3010/:tenant/brand/:file')
    // Beside it in a monolith there is nothing to proxy.
    expect(brandRewrites('')).toEqual([])
    expect(brandFile(`https://one.test/id/brand/${FILE}`)).toBe(FILE)
    for (const path of ['/brand/../oidc/token', '/brand/logo.svg', `/brand/${FILE}/more`, '/api/v1alpha1/accounts/me']) {
      expect(brandFile(`https://one.test${path}`)).toBeUndefined()
    }
  })
})
