import { lookup as lookUp, type LookupAddress, type LookupOptions } from 'node:dns'
import http from 'node:http'
import https from 'node:https'
import { BlockList, isIP } from 'node:net'
import { Readable } from 'node:stream'

/**
 * Asking something of an address that somebody else wrote down, as an
 * affiliate's is by whoever writes the documents. Where one deployment serves
 * many organizations that is not whoever runs it, and none of them gets to have
 * it call upon what is on its own network.
 */

/** Addresses that mean something else to every machine, or to its own network. */
const INSIDE = new BlockList()
for (const [net, prefix] of [['0.0.0.0', 8], ['10.0.0.0', 8], ['100.64.0.0', 10], ['127.0.0.0', 8], ['169.254.0.0', 16], ['172.16.0.0', 12], ['192.0.0.0', 24], ['192.168.0.0', 16], ['198.18.0.0', 15], ['224.0.0.0', 3]] as const) INSIDE.addSubnet(net, prefix, 'ipv4')
for (const [net, prefix] of [['::', 127], ['64:ff9b::', 96], ['64:ff9b:1::', 48], ['fc00::', 7], ['fe80::', 10], ['ff00::', 8]] as const) INSIDE.addSubnet(net, prefix, 'ipv6')

const isInside = (address: string): boolean => INSIDE.check(address, isIP(address) === 6 ? 'ipv6' : 'ipv4')
const notThere = () => new Error('There is nothing at that address that this service can reach.')

/** Where a name is, looked up as it is connected to: whoever answers for it may say something else a moment after it was checked. */
export const lookupOutside = (hostname: string, options: LookupOptions, done: (error: Error | null, address: string | LookupAddress[], family?: number) => void): void => {
  lookUp(hostname, { ...options, all: true }, (error, addresses) => {
    if (error) return done(error, [])
    if (addresses.length === 0 || addresses.some(({ address }) => isInside(address))) return done(notThere(), [])
    if (options.all) done(null, addresses)
    else done(null, addresses[0].address, addresses[0].family)
  })
}

/** `fetch`, that connects to nothing inside, and goes nowhere it is sent on to. */
export const fetchOutside: typeof fetch = async (input, init) => {
  const request = new Request(input, init)
  const { protocol, hostname } = new URL(request.url)
  const literal = hostname.replace(/^\[|\]$/g, '')
  // One that is an address already is never looked up.
  if (isIP(literal) && isInside(literal)) throw notThere()
  const body = request.body ? Buffer.from(await request.arrayBuffer()) : undefined
  return new Promise((resolve, reject) => {
    const sent = (protocol === 'https:' ? https : http).request(
      request.url,
      {
        method: request.method,
        headers: { ...Object.fromEntries(request.headers), 'accept-encoding': 'identity', ...(body ? { 'content-length': body.byteLength } : {}) },
        signal: request.signal,
        lookup: lookupOutside,
        // A connection of its own: one kept from before may be to anywhere.
        agent: false,
      },
      (answer) => {
        const status = answer.statusCode ?? 0
        if (status < 200 || (status >= 300 && status < 400)) {
          answer.destroy()
          return reject(new Error(`It answered ${status}, and is not followed anywhere else.`))
        }
        const headers = new Headers(Object.entries(answer.headersDistinct).flatMap(([name, values]) => (values ?? []).map((value): [string, string] => [name, value])))
        const empty = status === 204 || status === 205
        if (empty) answer.resume()
        resolve(new Response(empty ? null : (Readable.toWeb(answer) as ReadableStream<Uint8Array>), { status, statusText: answer.statusMessage, headers }))
      }
    )
    sent.on('error', reject)
    sent.end(body)
  })
}
