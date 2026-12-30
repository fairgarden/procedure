import { theirSigned } from '@fairgarden/procedure/lib/signed'
import { dataOf } from '@fairgarden/procedure/lib/signed-files'
import { askedFor } from '@fairgarden/procedure/lib/viewer'

// The agreement as a file to check it by: see lib/agreement-file.ts.
export const GET = async (request: Request, { params }: { params: Promise<{ tenant: string; locale: string; parent: string; policy: string; signing: string }> }) => dataOf(await theirSigned(askedFor(request, params)))
