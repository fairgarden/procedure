import { theirSigned } from '@fairgarden/procedure/lib/signed'
import { pdfOf } from '@fairgarden/procedure/lib/signed-pdf'

/** Long enough for a browser to start, open the page and print it. */
export const maxDuration = 60

// The agreement as a PDF: see lib/pdf.ts.
export const GET = async (request: Request, { params }: { params: Promise<{ tenant: string; locale: string; parent: string; policy: string; signing: string }> }) => {
  const { tenant, locale, signing } = await params
  return pdfOf(await theirSigned(params), { tenant, locale }, signing, request)
}
