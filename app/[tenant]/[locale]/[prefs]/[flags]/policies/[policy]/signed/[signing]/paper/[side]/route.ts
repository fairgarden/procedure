import { ourSigned } from '@fairgarden/procedure/lib/signed'
import { paperOf, takePaper } from '@fairgarden/procedure/lib/signed-files'
import { viewerOf } from '@fairgarden/procedure/lib/viewer'

type Props = { params: Promise<{ tenant: string; locale: string; policy: string; signing: string; side: string }> }

// What came back signed on paper, for officers to keep and to look at: see lib/papers.ts.
export const GET = async (_request: Request, { params }: Props) => paperOf(await ourSigned(params), (await params).side)

export const POST = async (request: Request, { params }: Props) => {
  const { tenant, locale, side } = await params
  const [signed, { session }] = await Promise.all([ourSigned(params), viewerOf(tenant)])
  return takePaper(signed, side, session!.sub, { tenant, locale }, request)
}
