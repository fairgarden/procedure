import type { NextConfig } from 'next'
import { withBrand } from '@fairgarden/distribution/with-brand'
import { withMonolithicPortability } from '@fairgarden/monolith'
import { withFairGardenIndicators } from '@fairgarden/indicators/withFairGardenIndicators'
import { withLocalization } from '@fairgarden/localization/next'
// With the extension: a monolith loads this file with Node itself, which
// resolves a relative import only when it has one.
import { brandRewrites } from './lib/brand-proxy.ts'
import { indicators } from './lib/indicators.ts'
import { withChromium } from './lib/with-chromium.ts'
import { withOpa } from './lib/with-opa.ts'

/** Files, which have nothing to guard, and a logo a policy of its own. On a preview the tenant comes before them. */
const UNGUARDED = '(?:[^/]+/)?(?:brand|_next)(?:/|$)'

const nextConfig: NextConfig = {
  headers: async () => {
    // Nobody approves or adopts anything by a click they were tricked into: no
    // page is framed. Nor is anything taken for a kind of file it does
    // not say it is. Every page, so that a new one is too, and the API.
    return ['/', `/:path((?!${UNGUARDED}).*)`].map((source) => ({
      source,
      headers: [
        { key: 'Content-Security-Policy', value: "frame-ancestors 'none'" },
        { key: 'X-Frame-Options', value: 'DENY' },
        { key: 'X-Content-Type-Options', value: 'nosniff' },
      ],
    }))
  },
  // The id service's logos, at this one's own address.
  rewrites: async () => ({ beforeFiles: [], afterFiles: brandRewrites(), fallback: [] }),
}

// The tenant goes into the path — see lib/indicators.ts — and the portability
// check reports anything a monolith could not mount. The `.ftl` files are the
// app's messages, in each `_locales/` folder, and the site's name and logos are
// in `brand/`, where it is deployed from. A deployment brings the compiler its
// policies need. Their plugins go last: each returns a function of the phase,
// which the check could not read.
export default withChromium(
  withOpa(
  withBrand(
    withLocalization(withMonolithicPortability(withFairGardenIndicators(nextConfig, indicators)), {
      source: 'en',
    })
  )
)
)
