import { reactive } from 'vue'
import { http } from './api.js'

/**
 * Data packs the server downloads on demand (lib/Service/DataPackService.php): the Macula
 * sentence trees ('syntax') for Satzbau and Interlinear. A feature asks packState(id); when the
 * pack is 'missing' it shows DataPackPrompt, where an admin downloads or uploads it.
 */
const st = reactive({ loaded: false, packs: {}, canManage: false })
let pending = null
const listeners = new Set()

export function loadDataPacks(force = false) {
	if (!pending || force) {
		pending = http.get('/data').then(d => {
			st.packs = Object.fromEntries((d.packs || []).map(p => [p.id, p]))
			st.canManage = !!d.canManage
		}).catch(() => {
			// an older server without the route: everything counts as there
		}).finally(() => {
			st.loaded = true
		})
	}
	return pending
}

export const dataPacks = st

/** 'bundled' | 'installed' | 'missing', or undefined while not known (treated as present) */
export function packState(id) {
	loadDataPacks()
	return st.packs[id]?.state
}

export const packMissing = id => packState(id) === 'missing'

/** after an install: the features drop what they cached as "no data" */
export function onPackInstalled(fn) {
	listeners.add(fn)
	return () => listeners.delete(fn)
}

/** downloads the pack on the server, or installs an uploaded pack file */
export async function installPack(id, file = null) {
	let r
	if (file) {
		const fd = new FormData()
		fd.append('file', file)
		r = await http.post(`/data/${id}/upload`, fd)
	} else {
		r = await http.post(`/data/${id}`)
	}
	st.packs[id] = { ...st.packs[id], state: r.state }
	listeners.forEach(fn => fn(id))
	return r
}
