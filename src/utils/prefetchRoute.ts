import router from '../router'

// A lazy route's `component: () => import(...)` loader only actually runs
// once navigation reaches that route. Calling it early - on hover/focus of
// a link pointing there - starts that fetch ahead of the click, so by the
// time the user actually navigates the chunk is already cached. Safe to
// call repeatedly: the dynamic import()'s own module cache makes every
// call after the first a no-op. Never used for the eagerly-bundled routes
// (Home, Subscribe, Launch Event) since there's nothing left to prefetch
// for those.
export function prefetchRoute(path: string) {
  try {
    for (const record of router.resolve(path).matched) {
      const component = record.components?.default
      if (typeof component === 'function') {
        ;(component as () => Promise<unknown>)()
      }
    }
  } catch {
    // Best-effort only - a bad path here must never break navigation.
  }
}
