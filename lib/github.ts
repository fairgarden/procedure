import { createPrivateKey, type KeyObject } from 'node:crypto'
import { SignJWT } from 'jose'
import { env } from './config.ts'

/**
 * GitHub, as a GitHub App of the organization's own: it proposes changes to
 * the repository its documents are kept in, and nobody's account or token is
 * in it. It asks for no more than that takes, on that one repository: to
 * write its contents, and its pull requests.
 *
 * Only what `pulls.ts` needs, in its own words, over `fetch`.
 */

/** What GitHub said no to. */
export class GitHubError extends Error {
  readonly status: number

  constructor(status: number, message: string) {
    super(message)
    this.name = 'GitHubError'
    this.status = status
  }
}

export interface GitHubApp {
  id: string
  key: KeyObject
  /** `https://api.github.com`, or an enterprise's own. */
  api: string
  /** `owner/name`. */
  repository: string
  /** Where changes go; the repository's default branch where nobody says. */
  branch?: string
}

/** PEM, as GitHub gives it; or with its line breaks written out, or in base64, as some hosts keep a variable. */
const readKey = (value: string): KeyObject => {
  const text = value.includes('-----BEGIN') ? value.replaceAll('\\n', '\n') : Buffer.from(value, 'base64').toString('utf8')
  return createPrivateKey(text)
}

const REPOSITORY = /^[A-Za-z0-9-]+\/[A-Za-z0-9._-]+$/

/** `https://github.com/example/garden`, as `example/garden`. */
const repositoryIn = (url: string | undefined): string | undefined => {
  const [, found] = /^https:\/\/github\.com\/([^/]+\/[^/#?]+?)(?:\.git)?(?:[/#?]|$)/.exec(url ?? '') ?? []
  return found
}

/**
 * The app a deployment is set up with. The repository is the one Vercel
 * builds from, or the one the documents say they are kept in, unless it is
 * said. Throws, saying what is wrong, for one that is set up and cannot work.
 */
export const gitHubApp = (keptIn?: string): GitHubApp | undefined => {
  const [id, key] = [env('FG_PROCEDURE_GITHUB_APP_ID'), env('FG_PROCEDURE_GITHUB_APP_KEY')]
  if (!id || !key) return undefined
  const [owner, slug] = env('VERCEL_GIT_PROVIDER') === 'github' ? [env('VERCEL_GIT_REPO_OWNER'), env('VERCEL_GIT_REPO_SLUG')] : []
  const repository = env('FG_PROCEDURE_GITHUB_REPOSITORY') ?? (owner && slug ? `${owner}/${slug}` : repositoryIn(keptIn))
  if (!repository || !REPOSITORY.test(repository)) throw new Error('FG_PROCEDURE_GITHUB_REPOSITORY has to say which repository the documents are in, as owner/name')
  const branch = env('FG_PROCEDURE_GITHUB_BRANCH')
  return { id, key: readKey(key), api: (env('FG_PROCEDURE_GITHUB_API_URL') ?? 'https://api.github.com').replace(/\/+$/, ''), repository, ...(branch ? { branch } : {}) }
}

const TIMEOUT_MS = 20_000

const send = async (url: string, authorization: string, method: string, body?: unknown): Promise<unknown> => {
  const response = await fetch(url, {
    method,
    redirect: 'error',
    headers: {
      accept: 'application/vnd.github+json',
      authorization: `Bearer ${authorization}`,
      'user-agent': 'fairgarden-procedure',
      'x-github-api-version': '2022-11-28',
      ...(body === undefined ? {} : { 'content-type': 'application/json' }),
    },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    signal: AbortSignal.timeout(TIMEOUT_MS),
  })
  const text = await response.text()
  const said = (() => {
    try {
      return text ? (JSON.parse(text) as unknown) : undefined
    } catch {
      return undefined
    }
  })()
  if (!response.ok) {
    const { message, errors } = (said ?? {}) as { message?: string; errors?: { message?: string }[] }
    const details = (Array.isArray(errors) ? errors : []).flatMap((error) => error?.message ?? [])
    throw new GitHubError(response.status, [message ?? `GitHub answered ${response.status}`, ...details].join(': ').slice(0, 500))
  }
  return said
}

/** What the app signs for itself with, good for a few minutes. */
const appToken = ({ id, key }: GitHubApp) => {
  // A minute back, for a clock that is not quite GitHub's.
  const now = Math.floor(Date.now() / 1000) - 60
  return new SignJWT({}).setProtectedHeader({ alg: 'RS256' }).setIssuedAt(now).setExpirationTime(now + 9 * 60).setIssuer(id).sign(key)
}

const tokens = new Map<string, { token: string; until: number }>()

/** Good for an hour, on the one repository, for what this does and nothing else. */
const installationToken = async (app: GitHubApp): Promise<string> => {
  const name = `${app.api} ${app.id} ${app.repository}`
  const kept = tokens.get(name)
  if (kept && kept.until > Date.now()) return kept.token
  const own = await appToken(app)
  const { id } = (await send(`${app.api}/repos/${app.repository}/installation`, own, 'GET')) as { id: number }
  const { token, expires_at: expires } = (await send(`${app.api}/app/installations/${id}/access_tokens`, own, 'POST', {
    repositories: [app.repository.split('/')[1]],
    permissions: { contents: 'write', pull_requests: 'write' },
  })) as { token: string; expires_at: string }
  tokens.set(name, { token, until: Date.parse(expires) - 5 * 60_000 })
  return token
}

export interface PullRequest {
  number: number
  url: string
  /** What the GraphQL API calls it. */
  node: string
  state: 'open' | 'closed'
  draft: boolean
  /** The commit its branch is at. */
  head: string
  mergedAt?: Date
  /** The commit it was merged as. */
  mergeCommit?: string
}

interface PullAnswer {
  number: number
  html_url: string
  node_id: string
  state: 'open' | 'closed'
  draft?: boolean
  head: { sha: string }
  merged_at: string | null
  merge_commit_sha?: string | null
}

const pullIn = (given: unknown): PullRequest => {
  const { number, html_url: url, node_id: node, state, draft = false, head, merged_at: merged, merge_commit_sha: commit } = given as PullAnswer
  return { number, url, node, state, draft, head: head.sha, ...(merged ? { mergedAt: new Date(merged), ...(commit ? { mergeCommit: commit } : {}) } : {}) }
}

/** A file to write, or to take away. */
export type Change = { path: string; content: string | null }

const missing = (error: unknown) => {
  if (error instanceof GitHubError && error.status === 404) return undefined
  throw error
}

const refOf = (branch: string) => branch.split('/').map(encodeURIComponent).join('/')

/** The repository, and what can be done to it. */
export const gitHub = (app: GitHubApp) => {
  const at = `${app.api}/repos/${app.repository}`
  const ask = async (method: string, path: string, body?: unknown) => send(`${at}${path}`, await installationToken(app), method, body)
  const query = async (text: string, variables: Record<string, unknown>) => {
    // An enterprise's own is beside its REST API: /api/v3 and /api/graphql.
    const url = `${app.api.replace(/\/v3$/, '')}/graphql`
    const { errors } = (await send(url, await installationToken(app), 'POST', { query: text, variables })) as { errors?: { message: string }[] }
    if (errors?.length) throw new GitHubError(422, errors.map(({ message }) => message).join(': '))
  }
  let about: Promise<{ branch: string; method: 'squash' | 'merge' | 'rebase' }> | undefined
  const repository = () =>
    (about ??= ask('GET', '').then(
      (said) => {
        const { default_branch: branch, allow_squash_merge: squash, allow_merge_commit: merge } = said as Record<string, unknown>
        // One commit for each change adopted, where the repository lets it.
        return { branch: app.branch ?? String(branch), method: squash === true ? ('squash' as const) : merge === false ? ('rebase' as const) : ('merge' as const) }
      },
      (error: unknown) => {
        about = undefined
        throw error
      }
    ))

  return {
    /** A file as it is at a commit or branch; undefined where there is none. */
    file: async (path: string, ref: string): Promise<string | undefined> => {
      const said = (await ask('GET', `/contents/${refOf(path)}?ref=${encodeURIComponent(ref)}`).catch(missing)) as { type?: string; content?: string; encoding?: string } | undefined
      return said?.type === 'file' && said.encoding === 'base64' ? Buffer.from(said.content ?? '', 'base64').toString('utf8') : undefined
    },
    /** Where a branch is; undefined where there is none. */
    headOf: async (branch: string): Promise<string | undefined> => ((await ask('GET', `/git/ref/heads/${refOf(branch)}`).catch(missing)) as { object: { sha: string } } | undefined)?.object.sha,
    /** Whether a commit has another in it. */
    includes: async (commit: string, earlier: string): Promise<boolean> => {
      if (commit === earlier) return true
      const { status } = (await ask('GET', `/compare/${earlier}...${commit}`)) as { status: string }
      return status === 'ahead' || status === 'identical'
    },
    /** Which files are different from one commit to a later one. */
    changedFrom: async (from: string, to: string): Promise<string[]> => {
      const { files = [] } = (await ask('GET', `/compare/${from}...${to}`)) as { files?: { filename: string; previous_filename?: string }[] }
      return files.flatMap(({ filename, previous_filename: previous }) => (previous ? [filename, previous] : [filename]))
    },
    /** A commit of `changes` to what there is at `on`. The app's own, which GitHub signs. */
    commit: async ({ on, parents, message, changes }: { on: string; parents: string[]; message: string; changes: readonly Change[] }): Promise<string> => {
      const { tree } = (await ask('GET', `/git/commits/${on}`)) as { tree: { sha: string } }
      const made = (await ask('POST', '/git/trees', {
        base_tree: tree.sha,
        tree: changes.map(({ path, content }) => ({ path, mode: '100644', type: 'blob', ...(content === null ? { sha: null } : { content }) })),
      })) as { sha: string }
      const { sha } = (await ask('POST', '/git/commits', { message, tree: made.sha, parents })) as { sha: string }
      return sha
    },
    /** Have a branch be at a commit, wherever it was. */
    moveBranch: async (branch: string, sha: string, isNew: boolean): Promise<void> => {
      if (isNew) await ask('POST', '/git/refs', { ref: `refs/heads/${branch}`, sha })
      else await ask('PATCH', `/git/refs/heads/${refOf(branch)}`, { sha, force: true })
    },
    dropBranch: async (branch: string): Promise<void> => {
      // GitHub may have taken it away itself, once its pull request was merged.
      await ask('DELETE', `/git/refs/heads/${refOf(branch)}`).catch((error: unknown) => {
        if (!(error instanceof GitHubError && (error.status === 404 || error.status === 422))) throw error
      })
    },
    openPull: async ({ branch, title, body, draft }: { branch: string; title: string; body: string; draft: boolean }): Promise<PullRequest> =>
      pullIn(await ask('POST', '/pulls', { title, body, head: branch, base: (await repository()).branch, draft, maintainer_can_modify: true })),
    /** The one that is open from a branch already, where nobody here remembers it. */
    pullFrom: async (branch: string): Promise<PullRequest | undefined> => {
      const [found] = (await ask('GET', `/pulls?state=open&head=${encodeURIComponent(`${app.repository.split('/')[0]}:${branch}`)}`)) as unknown[]
      return found ? pullIn(found) : undefined
    },
    pull: async (number: number): Promise<PullRequest> => pullIn(await ask('GET', `/pulls/${number}`)),
    editPull: async (number: number, what: { title?: string; body?: string; state?: 'closed' | 'open' }): Promise<PullRequest> => pullIn(await ask('PATCH', `/pulls/${number}`, what)),
    /** Whether it is a draft there: only the other API can say. */
    markPull: async (node: string, draft: boolean): Promise<void> => {
      const change = draft ? 'convertPullRequestToDraft' : 'markPullRequestReadyForReview'
      await query(`mutation($id: ID!) { ${change}(input: { pullRequestId: $id }) { clientMutationId } }`, { id: node })
    },
    /** Merge it, as long as it is still at `head`: what was agreed to, and nothing pushed since. Returns the commit it was merged as. */
    merge: async (number: number, head: string, title: string): Promise<string> => {
      const { sha } = (await ask('PUT', `/pulls/${number}/merge`, { sha: head, merge_method: (await repository()).method, commit_title: `${title} (#${number})` })) as { sha: string }
      return sha
    },
  }
}

export type GitHub = ReturnType<typeof gitHub>
