import { computed, inject } from 'vue'
import { useRoute, useRouter } from 'vue-router'

/**
 * Where a module view (Bible, book, lexicon, e-book) reads its place from and
 * where it navigates to. Standalone it is the route; inside a workspace tab it
 * is the pane's own state (WorkspacePane.vue provides it under PANE_KEY), so
 * several panes of one tab each keep their own module, book and chapter --
 * the desktop's child panels.
 *
 * Both sides offer the same shape:
 *   name, params, query  computed, like route.name/params/query
 *   push(loc), replace(loc)  loc = { name, params, query } as for router.push
 *   back(), forward(), canBack, canForward
 *   embedded  true inside a pane
 *   pane      the pane (WorkspacePane) or null
 */
export const PANE_KEY = Symbol('phosPane')

export function useLocation() {
	const pane = inject(PANE_KEY, null)
	if (pane) {
		return pane
	}
	const route = useRoute()
	const router = useRouter()
	return {
		embedded: false,
		pane: null,
		name: computed(() => route.name),
		params: computed(() => route.params),
		query: computed(() => route.query),
		push: loc => router.push(loc),
		replace: loc => router.replace(loc),
		back: () => router.back(),
		forward: () => router.forward(),
		canBack: computed(() => true),
		canForward: computed(() => true),
	}
}

/**
 * `route`/`router` look-alikes over a location, for views written against vue-router:
 * route.params/query/name read the location, router.push/replace/back go through it.
 */
export function locationAdapters(loc) {
	const route = {
		get name() { return loc.name.value },
		get params() { return loc.params.value },
		get query() { return loc.query.value },
	}
	const router = { push: loc.push, replace: loc.replace, back: loc.back, forward: loc.forward }
	return { route, router }
}
