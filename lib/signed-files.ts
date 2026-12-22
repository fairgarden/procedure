import { atMost, TooLargeError } from '@fairgarden/policy/delivery'
import { agreementFile } from './agreement-file.ts'
import { NO_STORE } from './api.ts'
import { idFrom } from './handbook/model.ts'
import { href, type Place } from './href.ts'
import { fetchPaper, isPdf, keepPaper, MOST_OF_A_PAPER } from './papers.ts'
import type { SignedOnce } from './signed.ts'

/** What can be taken away of an agreement: the file to check it by, and what came back on paper; and the PDF, in `signed-pdf.ts`. */

export const file = (bytes: Uint8Array | string, type: string, name: string) =>
  new Response(typeof bytes === 'string' ? bytes : Buffer.from(bytes), {
    headers: { ...NO_STORE, 'content-type': type, 'content-disposition': `attachment; filename="${name}"` },
  })
export const said = (status: number, message: string) => new Response(message, { status, headers: { ...NO_STORE, 'content-type': 'text/plain; charset=utf-8' } })

export const nameOf = ({ binding, number }: SignedOnce, extension: string) => `${binding.id}-${number}.${extension}`
export const isSigned = ({ signing: { us, them } }: SignedOnce) => us !== undefined && them !== undefined

/** The file to check it by. */
export const dataOf = async (signed: SignedOnce): Promise<Response> => {
  const agreement = isSigned(signed) ? await agreementFile(signed) : undefined
  return agreement ? file(`${JSON.stringify(agreement, null, 2)}\n`, 'application/json', nameOf(signed, 'json')) : said(404, 'What was signed cannot be had just now.')
}

const sideIn = (side: string) => (side === 'us' || side === 'them' ? side : undefined)

/** What came back on paper: for officers, whose it is to have seen. */
export const paperOf = async ({ site, standing, binding, signing, ...signed }: SignedOnce, given: string): Promise<Response> => {
  const side = sideIn(given)
  const bytes = side && standing.officer ? await fetchPaper(site.tenant, { policy: binding.id, digest: signing.digest, side }) : undefined
  return bytes ? file(bytes, 'application/pdf', nameOf({ ...signed, site, standing, binding, signing }, `${idFrom(signed.parties[side!].name, [], side!)}.pdf`)) : said(404, 'There is no such file.')
}

/** Keep it, with a signature that has been written down. Sent by a form on this site, and by nobody else's. */
export const takePaper = async ({ site, standing, binding, signing, about }: SignedOnce, given: string, by: string, place: Place, request: Request): Promise<Response> => {
  const side = sideIn(given)
  if (request.headers.get('origin') !== new URL(site.url).origin) return said(403, 'That did not come from this site.')
  if (!side || !signing[side]?.paper || !standing.officer) return said(403, 'Only an officer keeps what was signed on paper, once who signed it is written down.')
  const sent = await atMost(request, MOST_OF_A_PAPER + 64 * 1024)
    .formData()
    .then((form) => form.get('paper'), (error: unknown) => (error instanceof TooLargeError ? error : null))
  if (sent instanceof TooLargeError) return said(413, 'That file is larger than 4 MB.')
  if (!(sent instanceof Blob) || sent.size === 0) return said(422, 'Choose the file first.')
  if (sent.size > MOST_OF_A_PAPER) return said(413, 'That file is larger than 4 MB.')
  const bytes = new Uint8Array(await sent.arrayBuffer())
  if (!isPdf(bytes)) return said(415, 'That is not a PDF.')
  await keepPaper(site.tenant, { policy: binding.id, digest: signing.digest, side }, bytes, by)
  return new Response(null, { status: 303, headers: { ...NO_STORE, location: href(about, place) } })
}
