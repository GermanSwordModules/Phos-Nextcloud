import { formatRef, parseRef } from '../bible/books.js'
import { bookmarksIn, createBookmark, defaultBible, labels, lang, modules, setBookmarkLabels, state } from './phos.js'
import { normStrong } from '../wordstudy/wordstudy.js'

/**
 * What the action bar over marked text does, shared by the Bible reader and every
 * other text view (GlobalSelectionBar). The desktop's TVerseActionBar actions.
 *
 * A context (`ctx`) is what was marked:
 *   { text, module, lemma,
 *     book, chapter, from, to   -- when the text belongs to verses (else book = null)
 *     entry }                   -- a book/lexicon entry's name, when there is one
 */

/** The verses (and module, entry) a DOM selection lies in, read from data-* marks of the views. */
export function selectionContext(sel) {
	if (!sel || sel.isCollapsed || !sel.rangeCount) {
		return null
	}
	const text = sel.toString().trim()
	if (!text) {
		return null
	}
	const elOf = n => (n?.nodeType === 1 ? n : n?.parentElement)
	const a = elOf(sel.anchorNode)
	const f = elOf(sel.focusNode) || a
	const range = sel.getRangeAt(0)
	const anc = elOf(range.commonAncestorContainer)
	const word = anc?.closest('.phos-w')
	const ctx = {
		text,
		module: a?.closest('[data-mod]')?.dataset.mod || '',
		lemma: word?.dataset.lemma || '',
		entry: a?.closest('[data-entry]')?.dataset.entry || '',
		book: null,
		chapter: 0,
		from: 0,
		to: 0,
	}
	const pa = parseRef(a?.closest('[data-osis]')?.dataset.osis || '')
	const pf = parseRef(f?.closest('[data-osis]')?.dataset.osis || '') || pa
	if (pa && pf && pa.book === pf.book && pa.c1 === pf.c1) {
		ctx.book = pa.book
		ctx.chapter = pa.c1
		ctx.from = Math.min(pa.v1 || 1, pf.v1 || 1)
		ctx.to = Math.max(pa.v1 || 1, pf.v1 || 1)
	}
	return ctx
}

/** where a bar goes: centred under (or above) the marked text, viewport coordinates */
export function barPosition(sel) {
	const r = sel.getRangeAt(0).getBoundingClientRect()
	const below = r.bottom + 80 < window.innerHeight
	return {
		x: Math.min(Math.max(r.left + r.width / 2, 180), window.innerWidth - 180),
		y: below ? r.bottom + 8 : Math.max(8, r.top - 76),
	}
}

export function ctxRef(ctx) {
	if (!ctx?.book) {
		return ''
	}
	return formatRef({ book: ctx.book, c1: ctx.chapter, v1: ctx.from, c2: ctx.chapter, v2: ctx.to > ctx.from ? ctx.to : 0 }, lang)
}

/** "Joh 3,16 (Luther1912)", or "Abraham (ISBE)" for an entry */
function citation(ctx) {
	const where = ctx.book ? ctxRef(ctx) : ctx.entry
	return [where, ctx.module].filter(Boolean).join(' ')
}

export const canSpeak = typeof window !== 'undefined' && 'speechSynthesis' in window

/** The language a module is written in, for the speech voice ("de", "en" …). */
function moduleLang(name) {
	const l = modules.value.find(m => m.name === name)?.lang
	return l && l !== 'und' ? l : lang
}

export function speak(text, module) {
	if (!canSpeak) {
		return
	}
	window.speechSynthesis.cancel()
	const u = new SpeechSynthesisUtterance(text)
	u.lang = moduleLang(module)
	window.speechSynthesis.speak(u)
}

/** the actions a context offers, in the desktop's two rows; `has` = what the host supports */
export function actionsFor(ctx, has = {}) {
	if (!ctx) {
		return { row1: [], row2: [] }
	}
	const verse = !!ctx.book
	const row1 = [
		{ id: 'copyText' },
		{ id: 'copyTextRef' },
		{ id: 'facts' },
		{ id: 'search' },
	]
	if (canSpeak) {
		row1.push({ id: 'readAloud' })
	}
	if (ctx.lemma) {
		row1.push({ id: 'wordstudy' })
	}
	if (verse && has.interlinear !== false) {
		row1.push({ id: 'interlinear' })
	}
	if (verse && ctx.from === ctx.to) {
		row1.push({ id: 'syntax' })
	}
	const row2 = verse ? [{ id: 'bookmark' }, { id: 'note' }, { id: 'copyRef' }] : []
	return { row1, row2 }
}

/**
 * Runs the actions that work the same everywhere. Returns false for the ones the host
 * has to do itself (bookmark, note, syntax, interlinear in the reader).
 */
export function runCommonAction(id, ctx, router) {
	const copy = s => navigator.clipboard?.writeText(s)
	switch (id) {
	case 'copyRef': copy(ctxRef(ctx)); return true
	case 'copyText': copy(ctx.text); return true
	case 'copyTextRef': {
		const c = citation(ctx)
		copy(c ? `${ctx.text} (${c})` : ctx.text)
		return true
	}
	case 'search': {
		const bible = modules.value.find(m => m.name === ctx.module && m.kind === 'bible') ? ctx.module : undefined
		router.push({ name: 'search', query: { q: ctx.text, ...(bible ? { m: bible } : {}) } })
		return true
	}
	case 'facts': router.push({ name: 'facts', params: { key: ctx.text } }); return true
	case 'readAloud': speak(ctx.text, ctx.module); return true
	case 'interlinear':
		router.push({
			name: 'interlinear',
			params: { book: ctx.book, chapter: ctx.chapter },
			query: { v: ctx.from, ...(ctx.to > ctx.from ? { ve: ctx.to } : {}) },
		})
		return true
	case 'wordstudy': {
		const n = normStrong(ctx.lemma.split(/\s+/)[0])
		if (n) {
			router.push({ name: 'wordstudy', params: { strong: n } })
		}
		return true
	}
	}
	return false
}

/** Outside the reader: bookmark / note / syntax open the verses there, marked, with their side panel. */
export function openInReader(ctx, router, extra = {}) {
	const bible = modules.value.find(m => m.name === ctx.module && m.kind === 'bible') ? ctx.module : defaultBible()
	if (!bible || !ctx.book) {
		return
	}
	router.push({
		name: 'read',
		params: { module: bible, book: ctx.book, chapter: ctx.chapter },
		query: { v: ctx.from, ...(ctx.to > ctx.from ? { ve: ctx.to } : {}), ...extra },
	})
}

/** The marked verses in a label's colour: the bookmark of exactly these verses gets the label. */
export function highlightVerses(ctx, label) {
	if (!ctx?.book) {
		return
	}
	let bm = bookmarksIn(ctx.book, ctx.chapter, ctx.module).find(x => x.vStart === ctx.from && (x.vEnd || x.vStart) === ctx.to)
	if (!bm) {
		const p = createBookmark(ctx.book, ctx.chapter, ctx.from, ctx.to)
		bm = { ...p, key: 'bm:' + p.id, collection: state.personal }
	}
	const picked = labels.value.filter(l => (bm.labelNames || []).includes(l.name) && l.collection === bm.collection)
	if (!picked.some(l => l.name === label.name && l.collection === label.collection)) {
		picked.push(label)
	}
	setBookmarkLabels(bm, picked)
}
