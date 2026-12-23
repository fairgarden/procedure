import { notFound } from 'next/navigation'

/** An address that nothing is at: the same page as a link that outlived what it was to, inside the frame, and not the server's bare one. */
export default function Nowhere(): never {
  notFound()
}
