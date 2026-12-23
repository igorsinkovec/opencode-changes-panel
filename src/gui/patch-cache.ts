const caches: Map<string, unknown>[] = []

/** Patches shown besides the files a trim is given, such as a commit's while the tab title counts all changes. */
let held: readonly string[] = []

export function holdPatches(files: readonly { readonly patch: string }[]): void {
  held = files.map((file) => file.patch)
}

/** Computes a value once per patch text. Every row, the count and the tab title ask again on each update. */
export function perPatch<T>(compute: (patch: string) => T): (patch: string) => T {
  const cache = new Map<string, T>()

  caches.push(cache)

  return (patch) => {
    if (!cache.has(patch)) cache.set(patch, compute(patch))

    return cache.get(patch) as T
  }
}

/**
 * Drops the entries of patches that are no longer listed, once a cache holds more stale entries than listed files.
 * A listed patch is never dropped, however many files changed.
 */
export function trimPatchCaches(files: readonly { readonly patch: string }[]): void {
  const stale = caches.filter((cache) => cache.size > (files.length + held.length) * 2)

  if (stale.length === 0) return

  const listed = new Set([...files.map((file) => file.patch), ...held])

  for (const cache of stale) {
    for (const patch of cache.keys()) if (!listed.has(patch)) cache.delete(patch)
  }
}
