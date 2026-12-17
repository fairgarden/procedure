import { describe, expect, it } from 'vitest'
import { detectExclusions } from '@fairgarden/indicators/withFairGardenIndicators'
import { href, idHref } from '@fairgarden/procedure/lib/href'
import { indicators } from '@fairgarden/procedure/lib/indicators'
import { ROOT } from './helpers/database'

describe("procedure's path", () => {
  it('has the tenant, locale, preferences and flags, as id does', () => {
    expect(indicators.segments).toEqual(['tenant', 'locale', 'prefs', 'flags'])
  })

  it('leaves signing in beside the locale, the same for every locale and theme', () => {
    // What the plugin finds there is served under the tenant without a locale…
    expect(detectExclusions(ROOT, true, { underSegment: true }).underTenant?.exclude).toContain('auth')
    // …and its links never gain one, so the redirect URI id knows stays put.
    expect(href('/auth/callback', { tenant: 'host~acme.org', locale: 'en' })).toBe('/auth/callback')
  })

  it('carries the tenant on a preview, and nothing on a tenant’s own domain', () => {
    expect(href('/', { tenant: 'host~acme.org' })).toBe('/')
    expect(href('/?draft=x', { tenant: 'path~acme.org', locale: 'en' })).toBe('/acme.org?draft=x')
    expect(href('/auth/login?returnTo=%2F', { tenant: 'path~acme.org' })).toBe('/acme.org/auth/login?returnTo=%2F')
  })

  it('carries no language for the one it speaks, nor for one it does not', () => {
    expect(href('/', { tenant: 'host~acme.org', locale: 'tlh' })).toBe('/')
    expect(idHref('https://acme.org/id', '/account', 'en')).toBe('https://acme.org/id/account')
    expect(idHref('https://acme.org/id', '/account', undefined)).toBe('https://acme.org/id/account')
  })
})
