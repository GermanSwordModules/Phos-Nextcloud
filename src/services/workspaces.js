import { computed, reactive, ref } from 'vue'
import { t } from '@nextcloud/l10n'
import { KJV_ORDER } from '../bible/books.js'
import { engine, modules, prefs, defaultBible, newId } from './phos.js'
import { ebooks } from './docs.js'

/**
 * The desktop's workspaces as tabs of the reading view, both ways.
 *
 * A workspace record (`ws:<32 hex>`, lww) is {id, name, panels:[panel]} with the
 * desktop's panel shape (unit_workspace.pas WritePanel): module, kind
 * (Bible/Commentary/Dictionary/Map/Book/EBook), width (fraction), groupId (0 = on its
 * own, n > 0 = panels that move together), bookIndex (66-book order) / chapIndex
 * (0-based) / verseIndex, dictKey, entryKey -- plus what phones add (osisBook, display),
 * kept as they are.
 *
 * Here a tab holds *panes*. Bible/commentary panels of one group become one pane whose
 * columns are aligned verse by verse (the first panel is the main text, the others its
 * parallels); every other panel is a pane of its own. A pane's place is a router-like
 * location {name, params, query} -- exactly what the module views read through
 * services/location.js -- so the same BibleView/BookView/DictView/EbooksView runs
 * standalone and inside a tab.
 *
 * The desktop applies an incoming workspace at its next start (the open one is live UI
 * there), phones right away; edits made here are written back debounced.
 */

const isUuidHex = s => /^[0-9a-f]{32}$/i.test(s || '')
const hlcMs = h => parseInt(String(h || '').slice(0, 13), 10) || 0

/** Desktop panel kind of a module (Bible/Commentary/Dictionary/Map/Book). */
function panelKind(name) {
	const m = modules.value.find(x => x.name === name)
	if (!m) {
		return null
	}
	if (m.kind === 'bible') {
		return 'Bible'
	}
	if (m.kind === 'commentary') {
		return 'Commentary'
	}
	if (m.kind === 'dictionary') {
		return /Maps|Images|Cartographic/.test(m.category || '') ? 'Map' : 'Dictionary'
	}
	return 'Book'
}

/** "/home/x/E-Books/Foo/book.epub" or "Foo" → the web's e-book ref (its folder name). */
function ebookRef(module) {
	const s = String(module || '')
	const parts = s.split(/[\\/]/).filter(Boolean)
	const cands = [s, parts[parts.length - 1]?.replace(/\.(epub|pdf)$/i, ''), parts[parts.length - 2]].filter(Boolean)
	const list = ebooks.value
	return cands.find(c => list.some(b => b.ref === c)) || cands[1] || s
}

const TEXT_ROUTES = ['bible', 'commentary']
/** Which pane family a location belongs to. */
export function familyOf(name) {
	return TEXT_ROUTES.includes(name) || name === 'read' ? 'text' : name
}

let paneSeq = 0
function makePane(loc, extra = {}) {
	return reactive({ id: 'p' + (++paneSeq), loc, hist: [], fwd: [], width: 0, groupId: 0, orig: [], ...extra })
}

/** Panels of one workspace record → panes. */
function panesOf(panels) {
	const panes = []
	const groups = new Map()
	for (const p of panels || []) {
		const kind = p.kind || ''
		if (kind === 'Bible' || kind === 'Commentary') {
			const g = Number(p.groupId) || 0
			const existing = g > 0 ? groups.get(g) : null
			if (existing) {
				const q = existing.loc.query
				existing.loc = { ...existing.loc, query: { ...q, p: [q.p, p.module].filter(Boolean).join(',') } }
				existing.width += Number(p.width) || 0
				existing.orig.push(p)
				continue
			}
			const book = (p.osisBook && KJV_ORDER.includes(p.osisBook)) ? p.osisBook : KJV_ORDER[p.bookIndex] || 'Gen'
			const query = {}
			const verse = Number(p.verseIndex) || 1
			if (verse > 1) {
				query.at = verse
			}
			const pane = makePane({
				name: kind === 'Commentary' ? 'commentary' : 'bible',
				params: { module: p.module, book, chapter: Math.max(0, Number(p.chapIndex) || 0) + 1 },
				query,
			}, { width: Number(p.width) || 0, groupId: g, orig: [p] })
			if (g > 0) {
				groups.set(g, pane)
			}
			panes.push(pane)
		} else if (kind === 'Dictionary' || kind === 'Map') {
			panes.push(makePane({ name: 'dict', params: { module: p.module, key: p.dictKey || '' }, query: {} },
				{ width: Number(p.width) || 0, orig: [p] }))
		} else if (kind === 'EBook') {
			panes.push(makePane({ name: 'ebooks', params: { ref: ebookRef(p.module) }, query: {} },
				{ width: Number(p.width) || 0, orig: [p] }))
		} else if (p.module) {
			const query = p.entryKey ? { e: p.entryKey } : {}
			panes.push(makePane({ name: 'book', params: { module: p.module }, query }, { width: Number(p.width) || 0, orig: [p] }))
		}
	}
	return panes
}

/** Panes → desktop panels; what the panel had beyond ours (osisBook of phones, display …) stays. */
function panelsOf(panes) {
	const total = panes.reduce((n, p) => n + (p.width || 0), 0) || panes.length
	const used = new Set(panes.map(p => p.groupId).filter(g => g > 0))
	const nextGroup = () => { let g = 1; while (used.has(g)) { g++ } used.add(g); return g }
	const out = []
	for (const pane of panes) {
		const share = (pane.width || (total / panes.length)) / total
		const { name, params, query } = pane.loc
		const keep = mod => pane.orig.find(o => o.module === mod) || {}
		if (familyOf(name) === 'text') {
			const cols = [params.module, ...String(query.p || '').split(',').filter(Boolean)].filter(Boolean)
			if (cols.length > 1 && !pane.groupId) {
				pane.groupId = nextGroup()
			}
			const book = params.book || 'Gen'
			const verse = pane.verse || Number(query.v) || Number(query.at) || 1
			for (const mod of cols) {
				const o = keep(mod)
				const kind = mod === params.module ? (name === 'commentary' ? 'Commentary' : 'Bible') : (panelKind(mod) || 'Bible')
				out.push({
					strongsAsTag: false, ...o, module: mod, kind, width: share / cols.length,
					groupId: cols.length > 1 ? pane.groupId : 0,
					bookIndex: Math.max(0, KJV_ORDER.indexOf(book)), chapIndex: Math.max(0, (Number(params.chapter) || 1) - 1),
					verseIndex: verse, osisBook: book,
				})
			}
		} else if (name === 'dict') {
			const o = keep(params.module)
			const panel = { ...o, module: params.module, kind: panelKind(params.module) || 'Dictionary', width: share, groupId: 0 }
			if (params.key) {
				panel.dictKey = params.key
			}
			out.push(panel)
		} else if (name === 'book') {
			const o = keep(params.module)
			const panel = { ...o, module: params.module, kind: 'Book', width: share, groupId: 0 }
			if (query.e) {
				panel.entryKey = query.e
			}
			out.push(panel)
		} else if (name === 'ebooks') {
			// the desktop keeps the file path; an e-book opened here is named by its ref
			const o = pane.orig.find(x => ebookRef(x.module) === params.ref) || {}
			out.push({ ...o, module: o.module || params.ref, kind: 'EBook', width: share, groupId: 0 })
		}
	}
	return out
}

// ---------- tabs ----------

/** Tabs created here and not written yet (one just added). */
const local = reactive(new Map())

/** id → reactive { panes, focus, sig, dirty }; built from the record the first time a tab is
 * shown. A plain Map: it is filled while computeds run, which must not trigger them again. */
const working = new Map()

/** bumps on every tab switch so computeds that read the pref follow */
export const activeRev = reactive({ n: 0 })

const natural = (a, b) => a.name.localeCompare(b.name, undefined, { numeric: true, sensitivity: 'base' })

/** The synced workspaces (+ one unsaved default tab when there is none yet). */
export const tabs = computed(() => {
	const list = engine.list('workspace')
		.filter(r => isUuidHex(r.key.slice(3)))
		.map(r => ({
			id: r.key.slice(3).toLowerCase(), key: r.key, collection: r.collection,
			name: r.payload?.name || t('phos', 'Workspace'), panels: r.payload?.panels || [], at: hlcMs(r.hlc),
			writable: engine.writable(r.collection),
		}))
	list.sort(natural)
	for (const id of local.keys()) {
		if (!list.some(x => x.id === id)) {
			list.push({ id, key: 'ws:' + id, collection: null, name: local.get(id).name, panels: [], at: 0, writable: true, unsaved: true })
		}
	}
	return list
})


const sigOf = panels => JSON.stringify(panels || [])

/** The panes of a tab, rebuilt when another device changed the workspace. */
export function tabState(tab) {
	let w = working.get(tab.id)
	const sig = sigOf(tab.panels)
	if (!w || (w.sig !== sig && !w.dirty)) {
		const panes = tab.unsaved ? (local.get(tab.id)?.panes || []) : panesOf(tab.panels)
		const focus = w && panes.some(p => p.id === w.focus) ? w.focus : panes[0]?.id || null
		w = reactive({ panes, focus, sig, dirty: false })
		working.set(tab.id, w)
	}
	return w
}

/** the tab chosen in this browser, else the workspace changed last (on any device) */
export function activeTabId() {
	const want = prefs.get('activeWorkspace', null)
	const list = tabs.value
	if (list.some(x => x.id === want)) {
		return want
	}
	const newest = list.reduce((a, b) => (b.at > (a?.at ?? -1) ? b : a), null)
	return newest?.id || null
}

export function setActiveTab(id) {
	prefs.set('activeWorkspace', id)
	activeRev.n++
}

/**
 * A new tab with one window at `loc` (or the default Bible). Written right away, unless
 * `persist: false` (the start tab of someone without any workspace: it is written with
 * the first change made in it).
 */
export function addTab(loc = null, name = '', { persist = true } = {}) {
	const id = newId()
	const at = loc || { name: 'bible', params: { module: defaultBible() }, query: {} }
	const panes = [makePane({ name: at.name, params: { ...(at.params || {}) }, query: { ...(at.query || {}) } })]
	const n = tabs.value.length + 1
	local.set(id, { name: name || t('phos', 'Workspace {n}', { n }), panes })
	setActiveTab(id)
	if (persist) {
		saveTab(id, true)
	}
	return id
}

/** A module route asked for outside the reading view (router.js): opened in the active tab. */
export const pendingOpen = ref(null)
export function requestOpen(loc) {
	pendingOpen.value = loc
}

export function renameTab(id, name) {
	const tab = tabs.value.find(x => x.id === id)
	if (!tab || !name.trim()) {
		return
	}
	if (tab.unsaved) {
		local.get(id).name = name.trim()
	}
	writeTab(tab, name.trim())
}

/** Removes the workspace everywhere -- never the last one (the desktop needs one). */
export function closeTab(id) {
	const tab = tabs.value.find(x => x.id === id)
	if (!tab || tabs.value.length < 2) {
		return false
	}
	if (tab.unsaved) {
		local.delete(id)
	} else {
		engine.write('workspace', tab.key, null, tab.collection)
	}
	working.delete(id)
	if (activeTabId() === id || prefs.get('activeWorkspace', null) === id) {
		setActiveTab(tabs.value.find(x => x.id !== id)?.id || null)
	}
	return true
}

// ---------- saving ----------

const timers = new Map()

/** Writes a tab's panes back (debounced; `now` for structural changes). */
export function saveTab(id, now = false) {
	clearTimeout(timers.get(id))
	const run = () => {
		timers.delete(id)
		const tab = tabs.value.find(x => x.id === id)
		if (tab) {
			writeTab(tab)
		}
	}
	if (now) {
		run()
	} else {
		timers.set(id, setTimeout(run, 2000))
	}
	const w = working.get(id)
	if (w) {
		w.dirty = true
	}
}

function writeTab(tab, name = tab.name) {
	const w = working.get(tab.id) || (tab.unsaved ? { panes: local.get(tab.id)?.panes || [] } : null)
	if (!w || !tab.writable) {
		return
	}
	const panels = panelsOf(w.panes)
	const sig = sigOf(panels)
	if (sig === sigOf(tab.panels) && name === tab.name && !tab.unsaved) {
		if (working.get(tab.id)) {
			working.get(tab.id).dirty = false
		}
		return
	}
	const prev = tab.unsaved ? {} : (engine.get('workspace', tab.key, tab.collection)?.payload || {})
	engine.write('workspace', tab.key, { ...prev, id: tab.id, name, panels }, tab.collection || undefined)
	local.delete(tab.id)
	const cur = working.get(tab.id)
	if (cur) {
		cur.sig = sig
		cur.dirty = false
	} else {
		working.set(tab.id, reactive({ panes: w.panes, focus: w.panes[0]?.id || null, sig, dirty: false }))
	}
}

// ---------- panes ----------

/** Moves a pane to a location, with history (back/forward of the pane). */
export function setPaneLoc(tabId, pane, loc, { history = true } = {}) {
	if (history) {
		pane.hist.push(pane.loc)
		if (pane.hist.length > 50) {
			pane.hist.shift()
		}
		pane.fwd = []
	}
	pane.loc = { name: loc.name, params: { ...(loc.params || {}) }, query: { ...(loc.query || {}) } }
	if (familyOf(loc.name) !== 'text') {
		pane.groupId = 0
	}
	saveTab(tabId)
}

export function addPane(tabId, loc, afterId = null) {
	const w = working.get(tabId)
	if (!w) {
		return null
	}
	const pane = makePane({ name: loc.name, params: { ...(loc.params || {}) }, query: { ...(loc.query || {}) } })
	const i = afterId ? w.panes.findIndex(p => p.id === afterId) : -1
	w.panes.splice(i < 0 ? w.panes.length : i + 1, 0, pane)
	w.panes.forEach(p => { p.width = 0 })   // re-share the width evenly
	w.focus = pane.id
	saveTab(tabId, true)
	return pane
}

export function removePane(tabId, paneId) {
	const w = working.get(tabId)
	if (!w || w.panes.length < 2) {
		return
	}
	const i = w.panes.findIndex(p => p.id === paneId)
	if (i >= 0) {
		w.panes.splice(i, 1)
		w.panes.forEach(p => { p.width = 0 })
		if (w.focus === paneId) {
			w.focus = w.panes[Math.max(0, i - 1)].id
		}
		saveTab(tabId, true)
	}
}

/**
 * Where a link or a library click lands in a tab:
 *   mode 'here'   a pane of the same kind (the focused one first) takes it, else a new pane
 *   mode 'column' Bible/commentary: one more column of the focused text pane
 *   mode 'pane'   always a new pane next to the focused one
 */
export function openInTab(tabId, loc, { mode = 'here', from = null } = {}) {
	const w = working.get(tabId)
	if (!w) {
		return null
	}
	const fam = familyOf(loc.name)
	const focused = w.panes.find(p => p.id === (from || w.focus))
	if (mode === 'column' && fam === 'text') {
		const target = (focused && familyOf(focused.loc.name) === 'text') ? focused : w.panes.find(p => familyOf(p.loc.name) === 'text')
		if (target) {
			const q = target.loc.query
			const cols = String(q.p || '').split(',').filter(Boolean)
			const mod = loc.params?.module
			if (mod && mod !== target.loc.params.module && !cols.includes(mod)) {
				setPaneLoc(tabId, target, { ...target.loc, query: { ...q, p: [...cols, mod].join(',') } }, { history: false })
			}
			w.focus = target.id
			return target
		}
	}
	if (mode !== 'pane') {
		const same = p => p.loc.name === loc.name || (fam === 'text' && familyOf(p.loc.name) === 'text' && loc.name === 'bible' && p.loc.name === 'bible')
		const target = (focused && same(focused)) ? focused : w.panes.find(same)
		if (target) {
			// keep the place when only the module changes (another Bible at the same chapter)
			const merged = fam === 'text'
				? { ...loc, params: { ...target.loc.params, ...dropEmpty(loc.params) }, query: loc.params?.book ? loc.query || {} : { ...target.loc.query, ...(loc.query || {}) } }
				: loc
			setPaneLoc(tabId, target, merged)
			w.focus = target.id
			return target
		}
	}
	return addPane(tabId, loc, focused?.id || null)
}

function dropEmpty(o) {
	return Object.fromEntries(Object.entries(o || {}).filter(([, v]) => v !== undefined && v !== null && v !== ''))
}
