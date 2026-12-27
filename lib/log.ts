/**
 * An error as a log may have it: what failed and where, and nothing of what
 * anybody told this service. What the database refuses comes with everything
 * the query was given, and a log is read by more people than an account is.
 */
export const withoutValues = (error: unknown): Error => {
  if (!(error instanceof Error)) return new Error('Something that is not an error was thrown')
  const { query, code, error: refusal } = error as { query?: unknown; code?: unknown; /** What the id service calls what is wrong, as `invalid_grant`. */ error?: unknown }
  // Drizzle's has the query with `$1` where a value goes. Postgres's own is known by its code, whatever row or value it quotes.
  const said = typeof query === 'string' ? `Failed query: ${query}` : error.name === 'error' ? 'The database refused it' : error.message
  const codes = [code, refusal].filter((one) => typeof one === 'string')
  const plain = new Error(`${said}${codes.length > 0 ? ` (${codes.join(', ')})` : ''}`, error.cause instanceof Error ? { cause: withoutValues(error.cause) } : undefined)
  plain.name = error.name
  // The message is in the stack too, so only where it was is kept.
  plain.stack = [`${plain.name}: ${plain.message}`, ...(error.stack ?? '').split('\n').filter((line) => /^\s+at /.test(line))].join('\n')
  return plain
}
