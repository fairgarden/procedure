import { sha256Of } from './handbook/files.ts'
import { href, type Place } from './href.ts'
import { isPdf } from './papers.ts'
import { NoPrinterError, printPage } from './pdf.ts'
import type { SignedOnce } from './signed.ts'
import { file, isSigned, nameOf, said } from './signed-files.ts'
import { storage } from './storage.ts'

/**
 * The agreement as a PDF. Once both have signed, the one that is made first is
 * kept, and is the one everybody gets. By itself, since whatever imports this
 * is deployed with a Chromium: see `with-chromium.ts`.
 */
export const pdfOf = async (signed: SignedOnce, place: Place, which: string, request: Request): Promise<Response> => {
  const { site, binding, parties, proven, after, before } = signed
  const print = () => printPage(site, href(`${signed.about}/signed/${which}`, place), request, [parties.us.name, ...(binding.title.includes(parties.them.name) ? [] : [parties.them.name]), binding.title].join(' · '))
  try {
    if (!isSigned(signed) || !after || (signed.isChange && !before)) return file(await print(), 'application/pdf', nameOf(signed, 'pdf'))
    const key = `procedure/${site.tenant}/agreements/${sha256Of([binding.id, signed.signing, parties, proven])}.pdf`
    const store = await storage()
    const kept = await store
      .download(key)
      .then(async (found) => new Uint8Array(await found.arrayBuffer()))
      .catch(() => undefined)
    if (kept && isPdf(kept)) return file(kept, 'application/pdf', nameOf(signed, 'pdf'))
    const made = await print()
    await store.upload(key, Buffer.from(made), { contentType: 'application/pdf' })
    return file(made, 'application/pdf', nameOf(signed, 'pdf'))
  } catch (error) {
    if (!(error instanceof NoPrinterError)) throw error
    console.error('[procedure] a PDF could not be made:', error.cause)
    return said(503, 'This site has nothing to make a PDF with. Open the agreement, and print it from your browser, which can save a PDF too.')
  }
}
