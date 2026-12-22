/** What a process remembers from one request to the next, kept to the last so many: a site can be asked for under any number of names. */
export const capped = <K, V>(remembered: Map<K, V>, most: number): void => {
  for (const oldest of remembered.keys()) {
    if (remembered.size <= most) return
    remembered.delete(oldest)
  }
}
