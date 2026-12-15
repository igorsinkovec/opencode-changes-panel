/** A short, stable hash of a patch: the reviewed mark is tied to the exact diff that was reviewed. */
export function patchHash(patch: string): string {
  let hash = 0x811c9dc5

  for (let i = 0; i < patch.length; i += 1) {
    hash ^= patch.charCodeAt(i)
    hash = Math.imul(hash, 0x01000193)
  }

  return (hash >>> 0).toString(36)
}

export function splitPath(path: string): { dir: string; name: string } {
  const cut = path.lastIndexOf("/")

  return cut === -1 ? { dir: "", name: path } : { dir: path.slice(0, cut + 1), name: path.slice(cut + 1) }
}
