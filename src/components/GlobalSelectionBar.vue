<template>
	<VerseActionBar :bar="bar" @action="onAction" @highlight="onHighlight" />
</template>

<script setup>
import { onBeforeUnmount, onMounted, ref } from 'vue'
import { useRouter } from 'vue-router'
import VerseActionBar from './VerseActionBar.vue'
import { barPosition, highlightVerses, openInReader, runCommonAction, selectionContext } from '../services/textActions.js'

/**
 * The action bar over text marked anywhere outside the Bible reader (which has its own,
 * `data-own-popovers`): commentaries, books, lexicons, e-book-free text views, synopsis,
 * search hits, word study, bookmarks, reading plan … Which verses, module and entry
 * the text belongs to is read from the views' data-osis / data-mod / data-entry marks.
 */
const router = useRouter()
const bar = ref(null)

function inScope(sel) {
	const n = sel?.anchorNode
	const el = n?.nodeType === 1 ? n : n?.parentElement
	return !!el?.closest('.phos-text') && !el.closest('[data-own-popovers], .phos-popover, input, textarea, [contenteditable]')
}

let timer = 0
function onSelectionChange() {
	clearTimeout(timer)
	timer = setTimeout(() => {
		const sel = window.getSelection?.()
		const ctx = inScope(sel) ? selectionContext(sel) : null
		bar.value = ctx ? { ...barPosition(sel), ctx } : null
	}, 200)
}

function done() {
	window.getSelection()?.removeAllRanges()
	bar.value = null
}

function onAction(id) {
	const ctx = bar.value?.ctx
	if (!ctx) {
		return
	}
	if (id === 'syntax') {
		router.push({ name: 'syntax', params: { osis: `${ctx.book}.${ctx.chapter}.${ctx.from}` } })
	} else if (!runCommonAction(id, ctx, router)) {
		// bookmark, note, sentence structure: in the reader, the verses marked
		openInReader(ctx, router)
	}
	done()
}

function onHighlight(label) {
	highlightVerses(bar.value?.ctx, label)
	done()
}

onMounted(() => document.addEventListener('selectionchange', onSelectionChange))
onBeforeUnmount(() => {
	document.removeEventListener('selectionchange', onSelectionChange)
	clearTimeout(timer)
})
</script>
