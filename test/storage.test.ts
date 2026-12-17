import { mkdtempSync, rmSync } from 'node:fs'
import { createServer, type IncomingMessage, type Server } from 'node:http'
import type { AddressInfo } from 'node:net'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { s3Server } from '@fairgarden/procedure/lib/s3-embedded'

/** Each store, as a deployment would be told of it: what is put in one comes back out, through its own API. */

const open: (() => void)[] = []
const serving = async (server: Server): Promise<string> => {
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve))
  open.push(() => server.close())
  return `http://127.0.0.1:${(server.address() as AddressInfo).port}`
}
const bodyOf = async (request: IncomingMessage) => {
  const chunks: Buffer[] = []
  for await (const chunk of request) chunks.push(chunk as Buffer)
  return Buffer.concat(chunks)
}

/** Read afresh, with the environment as it is now. */
const freshStorage = async () => {
  vi.resetModules()
  return import('@fairgarden/procedure/lib/storage')
}

const roundTrip = async () => {
  const { storage } = await freshStorage()
  const store = await storage()
  await store.upload('procedure/acme.org/bundles/a b.svg', Buffer.from('<svg/>'), { contentType: 'image/svg+xml' })
  const found = await store.download('procedure/acme.org/bundles/a b.svg')
  expect(await found.text()).toBe('<svg/>')
  await expect(store.download('procedure/acme.org/bundles/missing.svg')).rejects.toMatchObject({ code: 'NotFound' })
}

beforeEach(() => {
  for (const name of ['BLOB_READ_WRITE_TOKEN', 'BLOB_STORE_ID', 'FG_PROCEDURE_S3_BUCKET', 'VERCEL', 'FG_PROCEDURE_DATABASE_URL', 'DATABASE_URL', 'POSTGRES_URL']) vi.stubEnv(name, '')
})
afterEach(() => {
  vi.unstubAllEnvs()
  for (const close of open.splice(0)) close()
})

describe('storage', () => {
  it('is an S3 of its own in development, with nothing to set up', async () => {
    await roundTrip()
    expect((await freshStorage()).describeStorage()).toContain('embedded')
  })

  it('is any S3 it is pointed at, signed for', async () => {
    const root = mkdtempSync(path.join(tmpdir(), 'fg-procedure-s3-'))
    open.push(() => rmSync(root, { recursive: true, force: true }))
    const signed: string[] = []
    const server = s3Server(root)
    server.prependListener('request', (request) => signed.push(`${request.method} ${request.url} ${request.headers.authorization}`))
    vi.stubEnv('FG_PROCEDURE_S3_BUCKET', 'policies')
    vi.stubEnv('FG_PROCEDURE_S3_ENDPOINT', await serving(server))
    vi.stubEnv('FG_PROCEDURE_S3_REGION', 'eu-west-1')
    vi.stubEnv('FG_PROCEDURE_S3_ACCESS_KEY_ID', 'key')
    vi.stubEnv('FG_PROCEDURE_S3_SECRET_ACCESS_KEY', 'secret')
    await roundTrip()
    expect(signed[0]).toMatch(/^PUT \/policies\/procedure\/acme\.org\/bundles\/a%20b\.svg AWS4-HMAC-SHA256 Credential=key\/\d{8}\/eu-west-1\/s3\//)
    // The embedded server is only as open as S3 is.
    expect((await fetch(`${process.env.FG_PROCEDURE_S3_ENDPOINT}/policies/procedure/acme.org/bundles/a%20b.svg`)).status).toBe(403)
  })

  it('is Vercel Blob first, kept private', async () => {
    const blobs = new Map<string, Buffer>()
    const asked: string[] = []
    const api = await serving(
      createServer(async (request, response) => {
        const url = new URL(request.url!, 'http://blob')
        const json = (status: number, body: unknown) =>
          response.writeHead(status, { 'content-type': 'application/json' }).end(JSON.stringify(body))
        if (request.method === 'PUT') {
          const pathname = url.searchParams.get('pathname') ?? decodeURIComponent(url.pathname.slice(1))
          asked.push(`${request.headers['x-vercel-blob-access']} ${request.headers.authorization}`)
          blobs.set(pathname, await bodyOf(request))
          const at = `${api}/${encodeURI(pathname)}`
          return json(200, { url: at, downloadUrl: at, pathname, contentType: 'image/svg+xml', contentDisposition: 'inline', etag: '"1"' })
        }
        const found = blobs.get(url.searchParams.get('url') ? decodeURIComponent(new URL(url.searchParams.get('url')!, api).pathname.slice(1)) : decodeURIComponent(url.pathname.slice(1)))
        if (!found) return json(404, { error: { code: 'not_found', message: 'The requested blob does not exist' } })
        return response.writeHead(200, { 'content-type': 'image/svg+xml', 'content-length': found.length, etag: '"1"', 'last-modified': new Date().toUTCString() }).end(found)
      })
    )
    vi.stubEnv('BLOB_READ_WRITE_TOKEN', 'vercel_blob_rw_store_secret')
    vi.stubEnv('VERCEL_BLOB_API_URL', api)
    // Set too, and left alone.
    vi.stubEnv('FG_PROCEDURE_S3_BUCKET', 'policies')
    vi.stubEnv('FG_PROCEDURE_S3_ACCESS_KEY_ID', 'key')
    vi.stubEnv('FG_PROCEDURE_S3_SECRET_ACCESS_KEY', 'secret')

    const { storage, describeStorage } = await freshStorage()
    expect(describeStorage()).toBe('Vercel Blob')
    await (await storage()).upload('procedure/acme.org/bundles/a.svg', Buffer.from('<svg/>'), { contentType: 'image/svg+xml' })
    expect(asked).toEqual(['private Bearer vercel_blob_rw_store_secret'])
    expect(blobs.get('procedure/acme.org/bundles/a.svg')?.toString()).toBe('<svg/>')
  })

  it('is never this machine’s disk for a database that is somewhere else', async () => {
    const kept = async (url: string) => {
      vi.stubEnv('FG_PROCEDURE_DATABASE_URL', url)
      return (await freshStorage()).storage().then(
        () => 'kept',
        (error: Error) => error.message
      )
    }
    expect(await kept('postgres://u:p@ep-cool.neon.tech/db?sslmode=require')).toMatch(/only for a database on this machine/)
    expect(await kept('postgres://u:p@localhost:5432/db')).toBe('kept')
    expect(await kept('postgres://u:p@127.0.0.1/db')).toBe('kept')
    expect(await kept('postgres:///db?host=/var/run/postgresql')).toBe('kept')
  })

  it('signs with temporary keys whole, and never mixes two pairs', async () => {
    const s3 = async () => {
      vi.resetModules()
      return (await import('@fairgarden/procedure/lib/config')).getConfig().storage.s3
    }
    vi.stubEnv('FG_PROCEDURE_S3_BUCKET', 'policies')
    vi.stubEnv('AWS_ACCESS_KEY_ID', 'temporary')
    vi.stubEnv('AWS_SECRET_ACCESS_KEY', 'temporary secret')
    vi.stubEnv('AWS_SESSION_TOKEN', 'token')
    expect(await s3()).toMatchObject({ accessKeyId: 'temporary', secretAccessKey: 'temporary secret', sessionToken: 'token' })
    vi.stubEnv('FG_PROCEDURE_S3_ACCESS_KEY_ID', 'own')
    await expect(s3()).rejects.toThrow(/needs FG_PROCEDURE_S3_ACCESS_KEY_ID and FG_PROCEDURE_S3_SECRET_ACCESS_KEY/)
    vi.stubEnv('FG_PROCEDURE_S3_SECRET_ACCESS_KEY', 'own secret')
    expect(await s3()).toEqual(expect.not.objectContaining({ sessionToken: expect.anything() }))
  })

  it('says what to connect on Vercel, rather than write to a disk that goes away', async () => {
    vi.stubEnv('VERCEL', '1')
    await expect((await freshStorage()).storage()).rejects.toThrow(/Connect a Vercel Blob store/)
  })
})
