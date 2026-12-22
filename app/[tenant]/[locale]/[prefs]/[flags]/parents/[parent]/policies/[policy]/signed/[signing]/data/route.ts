import { theirSigned } from '@fairgarden/procedure/lib/signed'
import { dataOf } from '@fairgarden/procedure/lib/signed-files'

// The agreement as a file to check it by: see lib/agreement-file.ts.
export const GET = async (_request: Request, { params }: { params: Promise<{ tenant: string; locale: string; parent: string; policy: string; signing: string }> }) => dataOf(await theirSigned(params))
