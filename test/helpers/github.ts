import { execFileSync } from 'node:child_process'
import { generateKeyPairSync } from 'node:crypto'
import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { jwtVerify } from 'jose'

/**
 * GitHub, as far as the app asks anything of it, over a real git repository on
 * disk: a commit it is asked for is one git makes, a merge is git's, and what
 * comes out can be checked out and built.
 */

const API = 'https://api.github.test'
export const REPOSITORY = 'example/garden'

interface Pull {
  number: number
  title: string
  body: string
  head: string
  base: string
  draft: boolean
  state: 'open' | 'closed'
  merged_at: string | null
  merge_commit_sha: string | null
}

export const fakeGitHub = () => {
  const root = mkdtempSync(path.join(tmpdir(), 'fg-procedure-github-'))
  const git = (args: string[], { input, env }: { input?: string; env?: Record<string, string> } = {}) =>
    execFileSync('git', ['-C', root, '-c', 'user.name=Test', '-c', 'user.email=test@example.com', '-c', 'commit.gpgsign=false', ...args], { encoding: 'utf8', input, env: { ...process.env, ...env }, stdio: ['pipe', 'pipe', 'pipe'] })
  git(['init', '-q', '-b', 'main'])
  const { privateKey, publicKey } = generateKeyPairSync('rsa', { modulusLength: 2048 })
  const pulls = new Map<number, Pull>()
  const calls: string[] = []
  /** What the repository's rules say of a merge, while they say no. */
  const rules: { refuse?: string; noDrafts?: boolean; down?: boolean } = {}
  let indexes = 0

  const tryGit = (args: string[]): string | undefined => {
    try {
      return git(args).trim()
    } catch {
      return undefined
    }
  }
  const at = (ref: string) => tryGit(['rev-parse', '--verify', '-q', `${ref}^{commit}`])
  const answerOf = (pull: Pull) => ({ ...pull, head: { ref: pull.head, sha: at(`refs/heads/${pull.head}`) ?? '' }, node_id: `PR_${pull.number}`, html_url: `https://github.test/${REPOSITORY}/pull/${pull.number}` })
  const no = (status: number, message: string) => Response.json({ message }, { status })

  const answer = async (request: Request): Promise<Response> => {
    const { pathname, searchParams } = new URL(request.url)
    const { method } = request
    const token = request.headers.get('authorization')?.replace('Bearer ', '') ?? ''
    const body = (method === 'GET' || method === 'DELETE' ? {} : await request.json()) as Record<string, never>
    calls.push(`${method} ${pathname.replace(`/repos/${REPOSITORY}`, '')}`)
    if (rules.down) return no(503, 'Service unavailable')

    if (pathname === `/repos/${REPOSITORY}/installation` || pathname.startsWith('/app/')) {
      const { payload } = await jwtVerify(token, publicKey)
      if (payload.iss !== '4242') return no(401, 'A JSON web token could not be decoded')
      if (method === 'GET') return Response.json({ id: 7 })
      if (JSON.stringify(body) !== JSON.stringify({ repositories: ['garden'], permissions: { contents: 'write', pull_requests: 'write' } })) return no(422, 'More than it needs')
      return Response.json({ token: 'installed', expires_at: new Date(Date.now() + 3_600_000).toISOString() }, { status: 201 })
    }
    if (token !== 'installed') return no(401, 'Bad credentials')

    if (pathname === '/graphql') {
      const { query, variables } = body as unknown as { query: string; variables: { id: string } }
      const pull = pulls.get(Number(variables.id.slice(3)))!
      pull.draft = query.includes('convertPullRequestToDraft')
      return Response.json({ data: {} })
    }

    const what = decodeURIComponent(pathname.slice(`/repos/${REPOSITORY}`.length))
    if (what === '') return Response.json({ default_branch: 'main', allow_squash_merge: true, allow_merge_commit: true })
    if (what.startsWith('/contents/')) {
      const text = (() => {
        try {
          return git(['show', `${searchParams.get('ref')}:${what.slice('/contents/'.length)}`])
        } catch {
          return undefined
        }
      })()
      return text === undefined ? no(404, 'Not Found') : Response.json({ type: 'file', encoding: 'base64', content: Buffer.from(text).toString('base64') })
    }
    if (what.startsWith('/git/ref/heads/')) {
      const sha = at(`refs/heads/${what.slice('/git/ref/heads/'.length)}`)
      return sha ? Response.json({ object: { sha } }) : no(404, 'Not Found')
    }
    if (what === '/git/refs' && method === 'POST') {
      const { ref, sha } = body as unknown as { ref: string; sha: string }
      if (at(ref)) return no(422, 'Reference already exists')
      git(['update-ref', ref, sha])
      return Response.json({}, { status: 201 })
    }
    if (what.startsWith('/git/refs/heads/')) {
      const ref = `refs/heads/${what.slice('/git/refs/heads/'.length)}`
      if (!at(ref)) return no(422, 'Reference does not exist')
      if (method === 'DELETE') git(['update-ref', '-d', ref])
      else git(['update-ref', ref, (body as unknown as { sha: string }).sha])
      return method === 'DELETE' ? new Response(null, { status: 204 }) : Response.json({})
    }
    if (what.startsWith('/git/commits/')) {
      const tree = tryGit(['rev-parse', '--verify', '-q', `${what.slice('/git/commits/'.length)}^{tree}`])
      return tree ? Response.json({ tree: { sha: tree } }) : no(404, 'Not Found')
    }
    if (what === '/git/trees') {
      const { base_tree: base, tree } = body as unknown as { base_tree: string; tree: { path: string; mode: string; sha?: null; content?: string }[] }
      const env = { GIT_INDEX_FILE: path.join(root, '.git', `index-${(indexes += 1)}`) }
      git(['read-tree', base], { env })
      for (const { path: file, mode, content } of tree) {
        if (content === undefined) git(['update-index', '--force-remove', file], { env })
        else git(['update-index', '--add', '--cacheinfo', `${mode},${git(['hash-object', '-w', '--stdin'], { input: content }).trim()},${file}`], { env })
      }
      return Response.json({ sha: git(['write-tree'], { env }).trim() }, { status: 201 })
    }
    if (what === '/git/commits') {
      const { message, tree, parents } = body as unknown as { message: string; tree: string; parents: string[] }
      return Response.json({ sha: git(['commit-tree', tree, ...parents.flatMap((parent) => ['-p', parent]), '-F', '-'], { input: message }).trim() }, { status: 201 })
    }
    if (what.startsWith('/compare/')) {
      const [from, to] = what.slice('/compare/'.length).split('...')
      const base = git(['merge-base', from, to]).trim()
      const status = at(from) === at(to) ? 'identical' : base === at(from) ? 'ahead' : base === at(to) ? 'behind' : 'diverged'
      return Response.json({ status, files: git(['diff', '--name-only', base, to]).split('\n').filter(Boolean).map((filename) => ({ filename })) })
    }
    if (what === '/pulls' && method === 'GET') {
      const branch = searchParams.get('head')?.replace('example:', '')
      return Response.json([...pulls.values()].filter(({ head, state }) => head === branch && state === 'open').map(answerOf))
    }
    if (what === '/pulls') {
      const { title, body: text, head, base, draft } = body as unknown as Pull
      if (draft && rules.noDrafts) return no(422, 'Draft pull requests are not supported in this repository.')
      const pull: Pull = { number: pulls.size + 1, title, body: text, head, base, draft, state: 'open', merged_at: null, merge_commit_sha: null }
      pulls.set(pull.number, pull)
      return Response.json(answerOf(pull), { status: 201 })
    }
    const [, number, merge] = /^\/pulls\/(\d+)(\/merge)?$/.exec(what) ?? []
    const pull = pulls.get(Number(number))
    if (!pull) return no(404, 'Not Found')
    if (!merge) {
      if (method === 'PATCH') Object.assign(pull, body)
      return Response.json(answerOf(pull))
    }
    if (pull.draft) return no(405, 'Pull Request is still a draft')
    if (rules.refuse) return no(405, rules.refuse)
    if ((body as unknown as { sha: string }).sha !== at(`refs/heads/${pull.head}`)) return no(409, 'Head branch was modified. Review and try the merge again.')
    return Response.json({ sha: mergeIt(pull.number), merged: true })
  }

  /** Merge one, as anybody may who is let to there. */
  const mergeIt = (number: number): string => {
    const pull = pulls.get(number)!
    const tree = git(['merge-tree', '--write-tree', 'refs/heads/main', `refs/heads/${pull.head}`]).trim()
    const commit = git(['commit-tree', tree, '-p', 'refs/heads/main', '-m', pull.title]).trim()
    git(['update-ref', 'refs/heads/main', commit])
    Object.assign(pull, { state: 'closed', merged_at: new Date().toISOString(), merge_commit_sha: commit })
    return commit
  }

  return {
    root,
    api: API,
    key: privateKey.export({ type: 'pkcs1', format: 'pem' }).toString(),
    answer,
    git,
    calls,
    rules,
    pulls,
    mergeIt,
    /** What is checked out becomes the next commit of `main`. */
    commitAll: (message: string) => {
      git(['add', '-A'])
      git(['commit', '-q', '--allow-empty', '-m', message])
    },
    /** `main`, checked out as a host would to build it. */
    checkOut: () => git(['reset', '-q', '--hard', 'refs/heads/main']),
    /** A file on a branch; undefined where there is none. */
    show: (ref: string, file: string): string | undefined => {
      try {
        return git(['show', `${ref}:${file}`])
      } catch {
        return undefined
      }
    },
    files: (ref: string, folder: string): Map<string, string> =>
      new Map(git(['ls-tree', '-r', '--name-only', ref, `${folder}/`]).split('\n').filter(Boolean).map((file) => [file.slice(folder.length + 1), git(['show', `${ref}:${file}`])])),
    /** Somebody's own change to a branch there. */
    changeThere: (branch: string, file: string, change: (text: string) => string) => {
      const env = { GIT_INDEX_FILE: path.join(root, '.git', `index-${(indexes += 1)}`) }
      git(['read-tree', branch], { env })
      const blob = git(['hash-object', '-w', '--stdin'], { input: change(git(['show', `${branch}:${file}`])) }).trim()
      git(['update-index', '--add', '--cacheinfo', `100644,${blob},${file}`], { env })
      const commit = git(['commit-tree', git(['write-tree'], { env }).trim(), '-p', branch, '-m', 'Put a word right']).trim()
      git(['update-ref', `refs/heads/${branch}`, commit])
      return commit
    },
  }
}
