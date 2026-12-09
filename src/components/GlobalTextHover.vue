<template>
	<TextPopover :popover="pop.popover.value"
		@keep="pop.keep()"
		@leave="pop.hover(null)"
		@ref="openRef"
		@dict="showDict"
		@search="searchWord" />
</template>

<script setup>
import { onBeforeUnmount, onMounted } from 'vue'
import { useRouter } from 'vue-router'
import TextPopover from './TextPopover.vue'
import { useTextPopover } from './useNotes.js'
import { noteStore, render } from '../bible/render.js'
import { formatRef, parseRef } from '../bible/books.js'
import { defaultBible, getChapter, getEntry, lang, modules } from '../services/phos.js'

/**
 * The hover previews for every text the app shows (synopsis, search hits, word study,
 * commentaries, books, lexicons, notes, reading plan …): footnotes and cross references,
 * Strong's words, Bible links and lexicon links inside any `.phos-text`. Hover shows,
 * a click pins (a Bible link's click opens the passage, unless the view handled it).
 * The Bible reader has its own, module-aware ones (`data-own-popovers`).
 */
const router = useRouter()
const pop = useTextPopover()

const HANDLERS = [
	{
		selector: '[data-note]',
		show: (el, pinned) => { const n = noteStore.get(el.dataset.note); if (n) { pop.showNote(el, n, pinned) } },
	},
	{
		selector: 'a[data-ref]',
		show: (el, pinned) => pop.showLoaded(el, () => refPreview(el.dataset.ref), pinned),
		click: el => openRef(el.dataset.ref),
	},
	{
		selector: 'a.phos-dict, a[data-module][data-key]',
		show: (el, pinned) => pop.showLoaded(el, () => dictPreview(el.dataset.module, el.dataset.key), pinned),
	},
	{
		selector: '.phos-w',
		test: el => !!(el.dataset.lemma || el.dataset.morph),
		show: (el, pinned) => pop.showStrong(el, el.dataset.lemma || '', pinned),
	},
]

function handlerFor(target) {
	if (!target?.closest?.('.phos-text') || target.closest('[data-own-popovers], .phos-popover')) {
		return null
	}
	for (const h of HANDLERS) {
		const el = target.closest(h.selector)
		if (el && (!h.test || h.test(el))) {
			return { h, el }
		}
	}
	return null
}

function onOver(e) {
	if (e.target?.closest?.('.phos-popover')) {
		return   // reading the popover itself
	}
	const hit = handlerFor(e.target)
	pop.hover(hit?.el || null, el => hit.h.show(el, false))
}

function onClick(e) {
	if (e.target?.closest?.('.phos-popover')) {
		return
	}
	if (e.defaultPrevented) {   // the view took the click (its own link handling)
		pop.close()
		return
	}
	const hit = handlerFor(e.target)
	if (!hit) {
		if (pop.popover.value) {
			pop.close()
		}
		return
	}
	if (hit.h.click) {
		pop.close()
		e.preventDefault()
		hit.h.click(hit.el)
		return
	}
	e.preventDefault()
	hit.h.show(hit.el, true)
}

onMounted(() => {
	document.addEventListener('mouseover', onOver)
	document.addEventListener('click', onClick)
})
onBeforeUnmount(() => {
	document.removeEventListener('mouseover', onOver)
	document.removeEventListener('click', onClick)
})

/** "John.3.16-18" → its verses in the default Bible (at most 8) */
async function refPreview(ref) {
	const r = parseRef(String(ref).replace(/^[^:]+:/, ''))
	const bible = defaultBible()
	if (!r || !bible) {
		return null
	}
	const meta = modules.value.find(m => m.name === bible)
	const ch = await getChapter(bible, r.book, r.c1)
	const from = r.v1 || 1
	const to = Math.min(r.c2 === r.c1 && r.v2 ? r.v2 : (r.v1 ? r.v1 : Object.keys(ch.verses).length), from + 7)
	const parts = []
	for (let v = from; v <= to; v++) {
		if (ch.verses[v]) {
			parts.push(`<sup>${v}</sup> ` + render(ch.verses[v], { sourceType: meta?.sourceType }).html)
		}
	}
	return parts.length ? { title: formatRef(r, lang) + ' · ' + bible, html: parts.join(' ') } : null
}

async function dictPreview(module, key) {
	if (!module || !key) {
		return null
	}
	const e = await getEntry(module, key)
	const meta = modules.value.find(m => m.name === module)
	return { title: key, html: render(e.text, { sourceType: meta?.sourceType }).html }
}

function openRef(ref) {
	const r = parseRef(String(ref).replace(/^[^:]+:/, ''))
	const bible = defaultBible()
	if (r && bible) {
		router.push({ name: 'read', params: { module: bible, book: r.book, chapter: r.c1 }, query: r.v1 ? { v: r.v1 } : {} })
	}
}

async function showDict(module, key) {
	try {
		const r = await dictPreview(module, key)
		if (r) {
			pop.popover.value = { ...(pop.popover.value || { x: 40, y: 80 }), ...r, pinned: true }
		}
	} catch {
		// unknown entry: leave the popover as it is
	}
}

function searchWord(text) {
	router.push({ name: 'search', query: { q: text } })
}
</script>
