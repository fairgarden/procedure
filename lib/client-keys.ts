import { generateKeyPairSync, randomBytes } from 'node:crypto'
import { and, desc, eq, inArray, lt, notInArray, or, sql } from 'drizzle-orm'
import { importJWK, SignJWT, type JWK } from 'jose'
import { getConfig } from './config.ts'
import { db, type Executor } from './db.ts'
import { clientKeys, keyLinks } from './schema.ts'
import { seal, secretId, unseal } from './sealing.ts'

/**
 * The keys procedure proves who it is to the id service with, in place of a
 * secret the two would have to share: procedure alone has a key, and publishes
 * the other half of it, at /auth/jwks on each site, for id to check it by.
 *
 * Each site has keys of its own, made the first time someone signs in there.
 * A new one is made every thirty days, published for a day before it signs
 * anything, so id has it by then, and those before it for as long as anything
 * they signed for another service is of use. Each is encrypted in the database
 * with the `FG_PROCEDURE_SECRET` in use: see `sealing.ts`. Once that has been rotated they are encrypted again, and none
 * changes, so it signs nobody out and the id service need not be told.
 *
 * What an organization signs with one of them is kept for years, and the key is
 * not. So each new one is signed by the one before it while that is still here,
 * and those links are kept: see `chainTo`, and `proofs.ts` for what goes by it.
 */

export type ClientKey = JWK & { kid: string; alg: 'ES256' }

const DAY = 24 * 60 * 60 * 1000
const ROTATION = 30 * DAY
/**
 * How long something signed with one can be shown for: that this service
 * writes to somebody, which goes with an email for as long as that may be sent
 * again. See `delivering.ts`.
 */
export const SIGNED_LASTS_DAYS = 60
/** One that can't be read may be another deployment's. By then it is nobody's: a month in use, a day until the next is, what it signed, and a month to spare. */
const TOO_OLD = 5 * ROTATION
const LOCK = 7_031_000_102
const PURPOSE = 'client'

interface Kept {
  key: ClientKey
  /** Somebody asked for the next one before its time. */
  due: boolean
  createdAt: Date
}

/** The half of a key that anyone may have. */
export const publicHalf = ({ kty, crv, x, y, kid, alg }: JWK): JWK => ({ kty, crv, x, y, kid, alg })

/** What says that one key comes after another. The type keeps it from being taken for anything else that a key signs. */
export const LINK_TYPE = 'fg-next-key+jwt'

const generateKey = (): ClientKey => {
  const { privateKey } = generateKeyPairSync('ec', { namedCurve: 'P-256' })
  const day = new Date().toISOString().slice(0, 10).replace(/-/g, '')
  return {
    ...(privateKey.export({ format: 'jwk' }) as JWK),
    kid: `${day}-${randomBytes(4).toString('hex')}`,
    alg: 'ES256',
    use: 'sig',
  }
}

/** A key as it is kept: sealed with the secret in use. */
const sealedKey = async (tenant: string, text: string) => {
  const { secrets } = getConfig()
  return { sealed: await seal(secrets, PURPOSE, tenant, text), sealedWith: secretId(secrets.current) }
}

/**
 * Seal again the keys the secret before this one sealed, whichever sites they
 * are for, before the next rotation does away with it: a few at a time, as
 * people sign in. A site nobody signs in to all month has its own done too,
 * when anybody signs in to another. Returns how many were.
 */
export const resealKeys = async (database: Executor, limit = 50): Promise<number> => {
  const { secrets } = getConfig()
  if (secrets.retired.length === 0) return 0
  const rows = await database
    .select()
    .from(clientKeys)
    .where(inArray(clientKeys.sealedWith, secrets.retired.map(secretId)))
    .limit(limit)
  let done = 0
  for (const { tenant, kid, sealed } of rows) {
    const text = await unseal(secrets, PURPOSE, tenant, sealed).catch(() => undefined)
    if (text === undefined) continue
    // Only over what was read: another instance may have got to it first.
    await database
      .update(clientKeys)
      .set(await sealedKey(tenant, text))
      .where(and(eq(clientKeys.tenant, tenant), eq(clientKeys.kid, kid), eq(clientKeys.sealed, sealed)))
    done += 1
  }
  return done
}

/** A site's keys, newest first: those this deployment's secrets open. */
const listKeys = async (database: Executor, tenant: string): Promise<Kept[]> => {
  const { secrets } = getConfig()
  const rows = await database
    .select()
    .from(clientKeys)
    .where(eq(clientKeys.tenant, tenant))
    .orderBy(desc(clientKeys.createdAt), desc(clientKeys.kid))
  const kept: Kept[] = []
  for (const { sealed, due, createdAt } of rows) {
    // Sealed with a secret that is gone, there will be another key; with one
    // this deployment has not heard of, it is another's.
    const text = await unseal(secrets, PURPOSE, tenant, sealed).catch(() => undefined)
    if (text !== undefined) kept.push({ key: JSON.parse(text) as ClientKey, due, createdAt })
  }
  return kept
}

const ageOf = ({ createdAt }: Pick<Kept, 'createdAt'>) => Date.now() - createdAt.getTime()
const due = (kept: Kept[]) => kept.length === 0 || kept[0].due || ageOf(kept[0]) >= ROTATION
/** Of several, newest first: the newest that id has had a day to find, or, before any has, the oldest there is. */
const inUse = <Row extends Pick<Kept, 'createdAt'>>(rows: Row[]): Row => rows.find((row) => ageOf(row) >= DAY) ?? rows[rows.length - 1]

/** Whether what one of several, newest first, signed can still be shown: it signed until the one after it had been published for a day. */
const isStillShown = (kept: Kept[], at: number): boolean => ageOf(kept[at]) >= DAY && ageOf(kept[at - 1]) < (1 + SIGNED_LASTS_DAYS) * DAY

/** The key to sign in to a site's id service with, making it, or the next one, when it is time to. */
export const signingKey = async (tenant: string): Promise<ClientKey> => {
  const database = await db()
  // Nobody is kept from signing in over it: these can still be read.
  await resealKeys(database).catch((error: unknown) => console.error('[procedure] sealing keys again failed', error))
  let kept = await listKeys(database, tenant)
  if (due(kept)) {
    kept = await database.transaction(async (tx) => {
      // Every instance may notice at once; only one should make the key.
      await tx.execute(sql`select pg_advisory_xact_lock(hashtextextended(${tenant}, ${LOCK}))`)
      const current = await listKeys(tx, tenant)
      if (!due(current)) return current
      const key = generateKey()
      await tx.insert(clientKeys).values({ tenant, kid: key.kid, ...(await sealedKey(tenant, JSON.stringify(key))) })
      // Nothing vouches for the first one, or for the next after a leak: whoever
      // has the one that leaked could have signed another just as well.
      if (current.length > 0) {
        const before = current[0].key
        const link = await new SignJWT({ jwk: publicHalf(key) }).setProtectedHeader({ alg: before.alg, kid: before.kid, typ: LINK_TYPE }).setIssuedAt().sign(await importJWK(before, before.alg))
        await tx.insert(keyLinks).values({ tenant, kid: key.kid, after: before.kid, link })
      }
      // The new key, the one in use, the newest of the others, and any that
      // signed something that can still be shown. Asked for several within the
      // day each is published for, those between never sign anything, and go.
      // One this deployment cannot read may be another's, so goes only once it
      // is too old for that.
      const known = current.map((one) => one.key.kid)
      const staying = [key.kid, ...known.filter((kid, at) => at === 0 || current[at] === inUse(current) || isStillShown(current, at))]
      const past = known.filter((kid) => !staying.includes(kid))
      const tooOld = lt(clientKeys.createdAt, new Date(Date.now() - TOO_OLD))
      await tx
        .delete(clientKeys)
        .where(
          and(
            eq(clientKeys.tenant, tenant),
            notInArray(clientKeys.kid, staying),
            past.length ? or(inArray(clientKeys.kid, past), tooOld) : tooOld
          )
        )
      return listKeys(tx, tenant)
    })
  }
  return inUse(kept).key
}

/** How a site's key came after those before it, first to last: each signed by the one before, as far back as there are any. */
export const chainTo = async (tenant: string, kid: string): Promise<string[]> => {
  const rows = await (await db()).select({ kid: keyLinks.kid, after: keyLinks.after, link: keyLinks.link }).from(keyLinks).where(eq(keyLinks.tenant, tenant))
  const links = new Map(rows.map((row) => [row.kid, row]))
  const chain: string[] = []
  // No key comes after itself: one that did would be found once.
  for (let row = links.get(kid); row; row = links.get(row.after)) {
    chain.unshift(row.link)
    links.delete(row.kid)
  }
  return chain
}

/**
 * Have keys replaced before their time: one site's, or every site's.
 *
 * As they would be anyway, the next one is made when somebody next signs in
 * there, published for a day and then used, and nobody notices. With `retire`,
 * for keys that may have leaked, they are gone there and then, and the next
 * sign-in makes and uses a new one, which nothing says is the same
 * organization's: what it signs after that, others are asked to check.
 *
 * Makes none itself, so it needs no `FG_PROCEDURE_SECRET`. Whoever runs it seldom
 * has the one in production, which on Vercel nobody can read back, and a key
 * sealed with another would be no use there. Returns what was asked for, or gone.
 */
export const replaceKeys = async (
  database: Executor,
  { tenant, retire = false }: { tenant?: string; retire?: boolean }
): Promise<Array<{ tenant: string; kid: string }>> => {
  const which = tenant === undefined ? undefined : eq(clientKeys.tenant, tenant)
  const what = { tenant: clientKeys.tenant, kid: clientKeys.kid }
  return retire
    ? database.delete(clientKeys).where(which).returning(what)
    : database.update(clientKeys).set({ due: true }).where(which).returning(what)
}

/** A site's keys, as far as can be said without opening them: so with no `FG_PROCEDURE_SECRET`. */
export const describeKeys = async (
  database: Executor,
  tenant: string
): Promise<Array<{ kid: string; createdAt: Date; signing: boolean; due: boolean }>> => {
  const rows = await database
    .select({ kid: clientKeys.kid, createdAt: clientKeys.createdAt, due: clientKeys.due })
    .from(clientKeys)
    .where(eq(clientKeys.tenant, tenant))
    .orderBy(desc(clientKeys.createdAt), desc(clientKeys.kid))
  const asked = rows[0]?.due === true
  return rows.map((row, index) => ({ ...row, signing: row === inUse(rows), due: asked && index === 0 }))
}

/**
 * What a site's id service checks procedure by: the half of each key anyone may
 * have. Only those there are: anybody can ask, for any hostname on a preview,
 * and a key is made only once its id service has answered for it.
 */
export const publishedKeys = async (tenant: string): Promise<JWK[]> =>
  (await listKeys(await db(), tenant)).map(({ key }) => ({ ...publicHalf(key), use: 'sig' }))
