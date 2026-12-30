import { ourSigned } from '@fairgarden/procedure/lib/signed'
import { dataOf } from '@fairgarden/procedure/lib/signed-files'
import { askedFor } from '@fairgarden/procedure/lib/viewer'

// The agreement as a file to check it by: see lib/agreement-file.ts.
export const GET = async (request: Request, { params }: { params: Promise<{ tenant: string; locale: string; policy: string; signing: string }> }) => dataOf(await ourSigned(askedFor(request, params)))
