<template>
	<div v-if="open"
		ref="el"
		class="versepicker"
		role="dialog"
		:aria-label="title"
		:style="pos"
		@keydown.esc.stop="close"
		@keydown.backspace="onBackspace">
		<div class="versepicker__head">
			<button v-if="level !== 'book'"
				type="button"
				class="versepicker__back"
				:aria-label="t('phos', 'Back')"
				@click="back">
				‹
			</button>
			<span class="versepicker__title">{{ title }}</span>
		</div>
		<button v-if="level === 'verse'"
			type="button"
			class="versepicker__whole"
			@click="pickVerse(0)">
			{{ t('phos', 'Whole chapter') }}
		</button>
		<div class="versepicker__scroll">
			<div v-if="level === 'book'" class="versepicker__grid versepicker__grid--book">
				<button v-for="b in books"
					:key="b.osis"
					type="button"
					class="versepicker__book"
					:class="{ 'versepicker__cell--current': b.osis === book }"
					:style="{ background: bookColor(b.osis) }"
					@click="pickBook(b)">
					<img v-if="iconOf(b.osis)" :src="iconOf(b.osis)" alt="">
					<span v-else class="versepicker__letter">{{ (bookName(b.osis, lang, b.name) || '?').charAt(0) }}</span>
					<span class="versepicker__name">{{ bookName(b.osis, lang, b.name) }}</span>
				</button>
			</div>
			<div v-else class="versepicker__grid versepicker__grid--num">
				<button v-for="n in count"
					:key="n"
					type="button"
					class="versepicker__num"
					:class="{ 'versepicker__cell--current': isCurrent(n) }"
					:style="{ background: bookColor(pickedBook.osis) }"
					@click="level === 'chapter' ? pickChapter(n) : pickVerse(n)">
					{{ n }}
				</button>
			</div>
		</div>
	</div>
</template>

<script setup>
import { computed, nextTick, onBeforeUnmount, ref, watch } from 'vue'
import { t } from '@nextcloud/l10n'
import { imagePath } from '@nextcloud/router'
import { KJV_ORDER, bookName } from '../bible/books.js'
import { lang } from '../services/phos.js'
import { fixedOrigin } from '../services/fixedOrigin.js'

/**
 * Book → chapter → verse drill-down picker, the web counterpart of the desktop's
 * TVersePickerForm (unit_verseselect.pas): a dropdown under the reference button with
 * book tiles (the book's picture on its section colour), then chapter tiles, then verse
 * tiles plus "Whole chapter". `books`: the module's book list as getBooks() returns it
 * (`{osis, name, verses: [chapter lengths]}`); `anchor`: the element it drops down from.
 */
const props = defineProps({
	open: { type: Boolean, default: false },
	books: { type: Array, required: true },
	book: { type: String, default: null },
	chapter: { type: Number, default: 1 },
	anchor: { type: Object, default: null },
})
const emit = defineEmits(['update:open', 'go'])

// tile colours of the desktop (unit_icons BookCategoryColor), sampled from the pictures
const SECTIONS = [
	[4, '#c67373'],    // Pentateuch
	[16, '#c8ab92'],   // history
	[21, '#b094b6'],   // wisdom
	[38, '#8e93c9'],   // prophets
	[42, '#ecbd69'],   // gospels
	[43, '#e19866'],   // Acts
	[64, '#8ac08a'],   // letters
	[65, '#6baad7'],   // Revelation
]
function bookColor(osis) {
	const i = KJV_ORDER.indexOf(osis)
	return i < 0 ? '#cccccc' : SECTIONS.find(([last]) => i <= last)[1]
}
function iconOf(osis) {
	return KJV_ORDER.includes(osis) ? imagePath('phos', `books/${osis}.png`) : null
}

const el = ref(null)
const level = ref('book')   // 'book' | 'chapter' | 'verse'
const pickedBook = ref(null)
const pickedChapter = ref(1)
const pos = ref({})

function place() {
	const W = Math.min(440, window.innerWidth - 16)
	const r = props.anchor?.getBoundingClientRect?.()
	const left = r ? Math.max(8, Math.min(r.left, window.innerWidth - W - 8)) : (window.innerWidth - W) / 2
	const top = r ? r.bottom + 4 : 60
	const { x: ox, y: oy } = fixedOrigin(el.value)
	pos.value = {
		left: (left - ox) + 'px',
		top: (top - oy) + 'px',
		width: W + 'px',
		maxHeight: Math.max(240, window.innerHeight - top - 8) + 'px',
	}
}

function onOutside(e) {
	if (el.value && !el.value.contains(e.target) && !props.anchor?.contains?.(e.target)) {
		close()
	}
}

watch(() => props.open, async v => {
	if (v) {
		level.value = 'book'
		pickedBook.value = null
		place()
		await nextTick()
		place()   // now that it is in the page: correct for the fixed-position origin
		document.addEventListener('pointerdown', onOutside, true)
		window.addEventListener('resize', place)
		el.value?.querySelector('.versepicker__cell--current, button')?.focus()
	} else {
		document.removeEventListener('pointerdown', onOutside, true)
		window.removeEventListener('resize', place)
	}
})
onBeforeUnmount(() => {
	document.removeEventListener('pointerdown', onOutside, true)
	window.removeEventListener('resize', place)
})

const pickedLabel = computed(() => pickedBook.value ? bookName(pickedBook.value.osis, lang, pickedBook.value.name) : '')
const count = computed(() => {
	if (!pickedBook.value) {
		return 0
	}
	return level.value === 'chapter' ? pickedBook.value.verses.length : (pickedBook.value.verses[pickedChapter.value - 1] || 0)
})
function isCurrent(n) {
	return level.value === 'chapter' && pickedBook.value?.osis === props.book && n === props.chapter
}

const title = computed(() => {
	if (level.value === 'book') {
		return t('phos', 'Choose a book')
	}
	if (level.value === 'chapter') {
		return pickedLabel.value
	}
	return `${pickedLabel.value} ${pickedChapter.value}`
})

function close() {
	emit('update:open', false)
}
function back() {
	level.value = level.value === 'verse' ? 'chapter' : 'book'
}
function onBackspace(e) {
	if (level.value !== 'book') {
		e.preventDefault()
		back()
	}
}
function pickBook(b) {
	pickedBook.value = b
	level.value = 'chapter'
}
function pickChapter(c) {
	pickedChapter.value = c
	level.value = 'verse'
}
function pickVerse(v) {
	emit('go', { book: pickedBook.value.osis, chapter: pickedChapter.value, v })
	close()
}
</script>

<style scoped lang="scss">
.versepicker {
	position: fixed;
	z-index: 9500;
	display: flex;
	flex-direction: column;
	background: var(--color-main-background);
	border: 1px solid var(--color-border);
	border-radius: var(--border-radius-large);
	box-shadow: 0 4px 16px var(--color-box-shadow);
	overflow: hidden;

	&__head {
		display: flex;
		align-items: center;
		min-height: 34px;
		background: var(--color-background-dark);
	}

	&__back {
		all: unset;
		cursor: pointer;
		width: 34px;
		text-align: center;
		font-size: 22px;
		line-height: 34px;

		&:hover,
		&:focus-visible {
			background: var(--color-background-hover);
		}
	}

	&__title {
		flex: 1;
		text-align: center;
		font-weight: bold;
		padding-inline-end: 34px;
	}

	&__whole {
		margin: 6px 6px 0;
		padding: 4px;
		cursor: pointer;
	}

	&__scroll {
		overflow: auto;
		padding: 4px;
	}

	&__grid {
		display: grid;
		gap: 2px;

		&--book {
			grid-template-columns: repeat(3, minmax(0, 1fr));
		}

		&--num {
			grid-template-columns: repeat(6, minmax(0, 1fr));
			gap: 4px;
		}
	}

	&__book,
	&__num {
		all: unset;
		box-sizing: border-box;
		cursor: pointer;
		color: #303030;
		outline-offset: -2px;

		&:hover,
		&:focus-visible {
			filter: brightness(1.08);
			outline: 2px solid #303030;
		}
	}

	&__book {
		display: flex;
		align-items: center;
		gap: 5px;
		height: 30px;
		padding: 0 4px;
		font-size: 0.9em;

		img {
			width: 22px;
			height: 22px;
			flex: none;
		}
	}

	&__letter {
		width: 22px;
		flex: none;
		text-align: center;
		font-weight: bold;
	}

	&__name {
		min-width: 0;
		overflow: hidden;
		white-space: nowrap;
		text-overflow: ellipsis;
	}

	&__num {
		aspect-ratio: 1;
		display: flex;
		align-items: center;
		justify-content: center;
		border-radius: 8px;
		font-weight: bold;
	}

	&__cell--current {
		outline: 2px solid #303030;
	}
}
</style>
