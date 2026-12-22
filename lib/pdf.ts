import { existsSync } from 'node:fs'
import path from 'node:path'
import type { Browser } from 'playwright-core'
import { env, trimSlash } from './config.ts'
import type { Site } from './site.ts'

/**
 * A page of this service as a PDF: the page itself, printed by Chromium, so
 * that what is sent to somebody, or kept, is what everybody here reads.
 *
 * It is opened as whoever asked for it, with their own cookies, and nothing on
 * it runs or is fetched from anywhere but this site. The Chromium is the one
 * `FG_PROCEDURE_CHROMIUM` names; on Vercel, the one a deployment brings along
 * (`with-chromium.ts`); and anywhere else the one Playwright has installed.
 */

/** There is no browser to print it with. The page can be printed from the reader's own. */
export class NoPrinterError extends Error {}

const TOO_LONG_MS = 45_000
/** Where a build puts the one it brings along: see `with-chromium.ts`. */
export const BROUGHT = '.chromium'

const launch = async (): Promise<Browser> => {
  try {
    const { chromium } = await import('playwright-core')
    const given = env('FG_PROCEDURE_CHROMIUM')
    if (given) return await chromium.launch({ executablePath: given })
    const brought = path.join(process.cwd(), BROUGHT)
    if (process.env.VERCEL && existsSync(brought)) {
      const { default: serverless } = await import('@sparticuz/chromium')
      return await chromium.launch({ executablePath: await serverless.executablePath(brought), args: serverless.args })
    }
    return await chromium.launch()
  } catch (error) {
    throw new NoPrinterError('There is no Chromium to print with', { cause: error })
  }
}

/** One at a time: each takes as much memory as the rest of the service. */
let last: Promise<unknown> = Promise.resolve()
const inTurn = <T>(work: () => Promise<T>): Promise<T> => {
  const turn = last.then(work, work)
  last = turn.catch(() => {})
  return turn
}

/** `at` is a path of this site's, as `href` has it. */
export const printPage = (site: Pick<Site, 'url' | 'base'>, at: string, request: Request, footer: string): Promise<Uint8Array> =>
  inTurn(async () => {
    const browser = await launch()
    try {
      const { origin } = new URL(site.url)
      const context = await browser.newContext({ javaScriptEnabled: false, colorScheme: 'light' })
      const cookies = (request.headers.get('cookie') ?? '').split(/;\s*/).flatMap((pair) => {
        const equals = pair.indexOf('=')
        return equals > 0 ? [{ name: pair.slice(0, equals), value: pair.slice(equals + 1), url: `${origin}/`, secure: origin.startsWith('https:') }] : []
      })
      await context.addCookies(cookies)
      await context.route('**/*', (route) => (new URL(route.request().url()).origin === origin ? route.continue() : route.abort()))
      const page = await context.newPage()
      page.setDefaultTimeout(TOO_LONG_MS)
      const answer = await page.goto(`${trimSlash(origin)}${at}`, { waitUntil: 'networkidle' })
      if (!answer?.ok() || new URL(page.url()).pathname !== new URL(at, origin).pathname) throw new Error(`the page to print answered ${answer?.status()} at ${new URL(page.url()).pathname}`)
      return await page.pdf({
        format: 'Letter',
        margin: { top: '0.8in', bottom: '0.9in', left: '0.9in', right: '0.9in' },
        printBackground: true,
        tagged: true,
        outline: true,
        displayHeaderFooter: true,
        headerTemplate: '<span></span>',
        footerTemplate: `<div style="width:100%;padding:0 0.9in;display:flex;justify-content:space-between;gap:1em;font:7.5pt sans-serif;color:#555"><span>${escaped(footer)}</span><span><span class="pageNumber"></span>/<span class="totalPages"></span></span></div>`,
      })
    } finally {
      await browser.close()
    }
  })

const escaped = (text: string) => text.replace(/[&<>"']/g, (character) => `&#${character.charCodeAt(0)};`)
