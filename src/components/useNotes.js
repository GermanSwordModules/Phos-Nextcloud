import { ref } from 'vue'
import { render } from '../bible/render.js'
import { getEntry, lang, lexiconsFor } from '../services/phos.js'
import { expandMorphs } from '../bible/morph.js'
import { t } from '@nextcloud/l10n'

const escHtml = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c])

/** a word's grammar ("Verb, Aorist, Aktiv …") from its morph attribute, as a popover line */
export function morphHtml(attr) {
	const m = expandMorphs(attr, /^de/.test(lang))
	if (!m.length) {
		return ''
	}
	return '<div class="phos-morph"><span class="phos-morph__label">' + escHtml(t('phos', 'Grammar')) + '</span> '
		+ m.map(x => `${escHtml(x.text)} <code>${escHtml(x.code)}</code>`).join('<br>') + '</div>'
}

/**
 * Popovers for what the renderer marks inside a text: footnotes and cross references
 * ([data-note]), Strong's words (.phos-w[data-lemma]), Bible links (a[data-ref]) and
 * dictionary links (a.phos-dict) -- the web's counterpart of the desktop's hover preview
 * (one scheme dispatcher in unit1.pas BuildPreviewHTML). Hovering shows one after a short
 * delay and it goes again when the pointer leaves; a click pins it (then it stays until
 * closed or something else is clicked).
 *
 * The text container delegates clicks/hovers here; notes are looked up by the data-note id
 * among the notes the renderer returned; how a Bible link is previewed is the caller's
 * (it knows the module).
 */
export function useTextPopover() {
	const popover = ref(null)  // { x, y, title, html, text?, pinned? } -- text only set for a word (showStrong)
	let hoverTimer = null
	let hoverEl = null
	let seq = 0

	function place(el) {
		const r = el.getBoundingClientRect()
		const x = Math.min(r.left, window.innerWidth - 440)
		const below = r.bottom + 6
		return { x: Math.max(8, x), y: below + 200 > window.innerHeight ? Math.max(8, r.top - 210) : below }
	}

	function showNote(el, note, pinned = true) {
		popover.value = { ...place(el), title: note.type === 'xref' ? 'xref' : 'note', html: note.html, pinned }
	}

	async function showStrong(el, lemma, pinned = false) {
		const nums = lemma.split(/\s+/).filter(Boolean)
		const grammar = morphHtml(el.dataset?.morph)
		if (!nums.length && !grammar) {
			return
		}
		const my = ++seq
		const at = place(el)
		// the word's own surface text, so TextPopover can offer Copy/Search/Word study for it
		const text = el.textContent || ''
		const title = nums.join(' ') || text.trim()
		popover.value = { ...at, title, text, html: grammar + (nums.length ? '…' : ''), pinned }
		const parts = []
		for (const num of nums) {
			let html = `<i>${num.replace(/[^\w]/g, '')}</i>`
			for (const lex of lexiconsFor(num)) {   // the first lexicon that has the entry
				try {
					const e = await getEntry(lex.name, num)
					html = render(e.text, { sourceType: lex.sourceType }).html
					break
				} catch {
					// not in this one
				}
			}
			parts.push(html)
		}
		if (my === seq && popover.value?.title === title) {
			popover.value = { ...popover.value, html: grammar + parts.join('<hr>') }
		}
	}

	/** any popover whose content has to be fetched first: loader() → { title, html } */
	async function showLoaded(el, loader, pinned = false) {
		const my = ++seq
		const at = place(el)
		popover.value = { ...at, title: '', html: '…', pinned }
		try {
			const r = await loader()
			if (my === seq && r) {
				popover.value = { ...popover.value, ...r }
			} else if (my === seq) {
				popover.value = null
			}
		} catch {
			if (my === seq) {
				popover.value = null
			}
		}
	}

	/**
	 * Pointer over `el` (null: over nothing that has a popover): `show` runs after a
	 * short delay; leaving lets an unpinned popover go.
	 */
	function hover(el, show) {
		if (el === hoverEl) {
			return
		}
		hoverEl = el
		clearTimeout(hoverTimer)
		if (popover.value?.pinned) {
			return
		}
		if (!el) {
			if (popover.value) {
				hoverTimer = setTimeout(() => { if (!popover.value?.pinned) { popover.value = null; seq++ } }, 300)
			}
			return
		}
		hoverTimer = setTimeout(() => show(el), 350)
	}

	/** the pointer went onto the popover itself: keep it while reading */
	function keep() {
		clearTimeout(hoverTimer)
	}

	function close() {
		clearTimeout(hoverTimer)
		hoverEl = null
		seq++
		popover.value = null
	}

	return { popover, showNote, showStrong, showLoaded, hover, keep, close }
}
