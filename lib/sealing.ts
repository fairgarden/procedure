import { hkdfSync } from 'node:crypto'
import { compactDecrypt, CompactEncrypt, decodeProtectedHeader } from 'jose'
import type { Secrets } from '@fairgarden/distribution/secrets'

/**
 * Keeping a secret in the database that the database cannot read.
 *
 * Each is encrypted with a key made for it alone, which is wrapped with one
 * made from this deployment's secret (`FG_PROCEDURE_SECRET`): a JWE, whose header says
 * which secret that was. So whoever reads the database has nothing without the
 * environment, and the environment is nothing without the database.
 *
 * The secret is rotated about once a month. There are three at a time, and only
 * the one in use seals: the one before it and the one to come only open. The
 * next is in every deployment before any uses it, so while a rotation is rolled
 * out, however long that takes, those that have moved on and those that have
 * not read what each other seal; and so does one rolled back to.
 *
 * The one before is gone at the rotation after, and with it whatever it alone
 * opens. So what it sealed is sealed again in the meantime (`resealKeys`, in
 * `client-keys.ts`). What the next one sealed is let be: it is from a deployment ahead
 * of this one, and would only have to be done again.
 *
 * The wrapping key is made for one purpose and one tenant, so what was sealed
 * for a tenant opens for no other, nor in place of something else.
 *
 * The same as `sealing.ts` in the id service, but for whose secrets they are.
 */

/** A deployment's secrets, once there is one to seal with. */
export type SealingSecrets = Secrets & { current: string }

const derive = (secret: string, info: string, length: number) =>
  new Uint8Array(hkdfSync('sha256', secret, '', `@fairgarden/procedure ${info}`, length))

const wrappingKey = (secret: string, purpose: string, tenant: string) => derive(secret, `${purpose} ${tenant}`, 32)

/** Which secret something is sealed with, saying nothing about it: kept beside it, to find what is to be sealed again. */
export const secretId = (secret: string): string => Buffer.from(derive(secret, 'which secret', 12)).toString('base64url')

/** Seal with the secret in use: never with another. */
export const seal = ({ current }: SealingSecrets, purpose: string, tenant: string, text: string): Promise<string> =>
  new CompactEncrypt(new TextEncoder().encode(text))
    .setProtectedHeader({ alg: 'A256GCMKW', enc: 'A256GCM', kid: secretId(current) })
    .encrypt(wrappingKey(current, purpose, tenant))

/** What was sealed, with any of these secrets; undefined when it was with none of them. */
export const unseal = async (
  { current, retired, upcoming }: SealingSecrets,
  purpose: string,
  tenant: string,
  sealed: string
): Promise<string | undefined> => {
  const { kid } = decodeProtectedHeader(sealed)
  const secret = [current, ...retired, ...upcoming].find((each) => secretId(each) === kid)
  if (secret === undefined) return undefined
  const { plaintext } = await compactDecrypt(sealed, wrappingKey(secret, purpose, tenant), {
    keyManagementAlgorithms: ['A256GCMKW'],
    contentEncryptionAlgorithms: ['A256GCM'],
  })
  return new TextDecoder().decode(plaintext)
}
