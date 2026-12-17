import { createHash, timingSafeEqual } from 'node:crypto'
import { eq } from 'drizzle-orm'
import { getConfig } from './config.ts'
import { db, type Transaction } from './db.ts'
import { operations } from './schema.ts'

/**
 * Something whoever runs this deployment does once, with nothing but being
 * able to change its environment: they set `FG_OPERATOR_TOKEN` to a random
 * value, deploy it, and send it along with what they want done. The same as
 * `operator.ts` in the id service, which says more.
 *
 * Each value works once here, and once there: the two may share an
 * environment, and one deployment then does for both.
 */

/** Shorter than this, it may have been typed rather than generated. */
const SHORTEST = 32

const digest = (value: string) => createHash('sha256').update(value).digest()

/** Why an operation was not done: the status to answer with. */
export class Refused extends Error {
  readonly code: 401 | 403 | 404
  readonly reason: 'Unauthorized' | 'Forbidden' | 'NotFound'

  constructor(code: Refused['code'], reason: Refused['reason'], message: string) {
    super(message)
    this.name = 'Refused'
    this.code = code
    this.reason = reason
  }
}

/** Do something for whoever runs the deployment, if this request is theirs and its token is not used up. */
export const operate = async <T>(
  request: Request,
  /** What it is, in words, for the record. */
  operation: string,
  act: (tx: Transaction) => Promise<T>
): Promise<T> => {
  const { operatorToken } = getConfig()
  const sent = /^Bearer (\S+)$/i.exec(request.headers.get('authorization') ?? '')?.[1]
  // Digests, so how long it takes says nothing of how much of it was right.
  const known =
    operatorToken !== undefined &&
    operatorToken.length >= SHORTEST &&
    sent !== undefined &&
    timingSafeEqual(digest(sent), digest(operatorToken))
  if (!known) {
    throw new Refused(
      401,
      'Unauthorized',
      `Set FG_OPERATOR_TOKEN to a new random value, of ${SHORTEST} characters or more, deploy it, and send it as a bearer token.`
    )
  }

  const token = digest(operatorToken).toString('base64url')
  return (await db()).transaction(async (tx) => {
    // Two at once: the second waits here for the first to be done, or not.
    const [first] = await tx.insert(operations).values({ token, operation }).onConflictDoNothing().returning()
    if (!first) {
      const [used] = await tx.select().from(operations).where(eq(operations.token, token))
      throw new Refused(
        403,
        'Forbidden',
        `This FG_OPERATOR_TOKEN was used on ${used.performedAt.toISOString()}, to ${used.operation}. Each works once: set another, and deploy it.`
      )
    }
    const result = await act(tx)
    console.info(`[procedure] with FG_OPERATOR_TOKEN: ${operation}`)
    return result
  })
}
