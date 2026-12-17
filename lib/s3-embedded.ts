import { mkdir, readFile, rename, writeFile } from 'node:fs/promises'
import { createServer, type Server } from 'node:http'
import path from 'node:path'
import { getConfig, type S3Settings } from './config.ts'

/**
 * Enough of S3 to develop against, as PGlite is of Postgres: `PUT` and `GET`
 * of an object by its path, kept as files in `.data/procedure/s3`, so `pnpm dev`
 * needs nothing installed. It checks that a request is signed, not by whom.
 *
 * Set `FG_PROCEDURE_S3_BUCKET` and `FG_PROCEDURE_S3_ENDPOINT` to use MinIO, or a real
 * bucket, instead.
 */

const BUCKET = 'development'

const error = (code: string, message: string) =>
  `<?xml version="1.0" encoding="UTF-8"?>\n<Error><Code>${code}</Code><Message>${message}</Message></Error>`

/** Serve the files under `root`, by `/<bucket>/<key>`. */
export const s3Server = (root: string): Server =>
  createServer(async (request, response) => {
    const answer = (status: number, body: string | Buffer = '', type = 'application/xml') =>
      response.writeHead(status, { 'content-type': type }).end(request.method === 'HEAD' ? undefined : body)
    try {
      if (!request.headers.authorization?.startsWith('AWS4-HMAC-SHA256 ')) {
        return answer(403, error('AccessDenied', 'The request is not signed.'))
      }
      const key = decodeURIComponent(new URL(request.url ?? '/', 'http://s3').pathname)
      const file = path.join(root, path.normalize(key))
      if (!file.startsWith(root + path.sep)) return answer(400, error('InvalidArgument', 'Not a key.'))

      if (request.method === 'PUT') {
        const chunks: Buffer[] = []
        for await (const chunk of request) chunks.push(chunk as Buffer)
        await mkdir(path.dirname(file), { recursive: true })
        // Whole or not at all, for whoever reads it meanwhile.
        const partial = `${file}.${process.pid}.partial`
        await writeFile(partial, Buffer.concat(chunks))
        await rename(partial, file)
        return answer(200)
      }
      if (request.method === 'GET' || request.method === 'HEAD') {
        const bytes = await readFile(file).catch(() => undefined)
        return bytes
          ? answer(200, bytes, 'application/octet-stream')
          : answer(404, error('NoSuchKey', 'The specified key does not exist.'))
      }
      return answer(501, error('NotImplemented', `${request.method} is not implemented here.`))
    } catch (cause) {
      return answer(500, error('InternalError', cause instanceof Error ? cause.message : 'Unknown'))
    }
  })

// Kept on globalThis, as the database is: Next bundles routes and pages
// separately, and they share the process.
const KEY = Symbol.for('@fairgarden/procedure/s3')
type Holder = { [KEY]?: Promise<void> }

/**
 * Serve it on its local port, unless another process — the dev server, the
 * CLI — already does: they keep the same files, so either may.
 */
const listen = (root: string, port: number): Promise<void> =>
  new Promise((resolve, reject) => {
    const server = s3Server(root)
    server.once('error', (cause: NodeJS.ErrnoException) => {
      if (cause.code === 'EADDRINUSE') resolve()
      else reject(cause)
    })
    server.listen(port, '127.0.0.1', () => {
      // Not a reason for the CLI to keep running.
      server.unref()
      resolve()
    })
  })

/** The embedded S3, serving, and how to reach it. */
export const embeddedS3 = async (): Promise<S3Settings> => {
  const { dataDir, storage } = getConfig()
  const holder = globalThis as Holder
  holder[KEY] ??= listen(path.join(dataDir, 's3'), storage.embeddedPort).catch((cause: unknown) => {
    delete holder[KEY]
    throw cause
  })
  await holder[KEY]
  return {
    bucket: BUCKET,
    endpoint: `http://127.0.0.1:${storage.embeddedPort}`,
    region: 'us-east-1',
    accessKeyId: 'development',
    secretAccessKey: 'development',
  }
}
