<template>
	<div class="phos-page interlinear">
		<div class="interlinear__head">
			<h2>{{ t('phos', 'Interlinear') }}</h2>
			<NcButton variant="tertiary" :disabled="!prevChapter" :aria-label="t('phos', 'Previous chapter')" @click="go(prevChapter)">
				<template #icon>
					<NcIconSvgWrapper :path="iconPrev" />
				</template>
			</NcButton>
			<strong class="interlinear__ref">{{ refLabel }}</strong>
			<NcButton variant="tertiary" :disabled="!nextChapter" :aria-label="t('phos', 'Next chapter')" @click="go(nextChapter)">
				<template #icon>
					<NcIconSvgWrapper :path="iconNext" />
				</template>
			</NcButton>
			<NcButton v-if="onlyVerses" variant="tertiary" @click="go({ book, chapter })">
				{{ t('phos', 'Whole chapter') }}
			</NcButton>
			<form class="interlinear__goto" @submit.prevent="gotoInput">
				<NcTextField v-model="input" :label="t('phos', 'Passage (e.g. Joh 3,16)')" :error="inputError" />
			</form>
		</div>
		<div class="interlinear__opts">
			<div class="interlinear__modes" role="radiogroup" :aria-label="t('phos', 'Arrangement')">
				<button v-for="m in MODES"
					:key="m.id"
					type="button"
					role="radio"
					class="interlinear__mode"
					:class="{ 'interlinear__mode--on': mode === m.id }"
					:aria-checked="mode === m.id ? 'true' : 'false'"
					@click="setMode(m.id)">
					{{ m.label }}
				</button>
			</div>
			<NcSelect v-model="origSel"
				class="interlinear__select"
				:options="origOptions"
				:clearable="false"
				:input-label="t('phos', 'Original text')"
				label="label" />
			<NcSelect v-model="transSel"
				class="interlinear__select"
				:options="transOptions"
				:clearable="false"
				:input-label="t('phos', 'Translation')"
				label="label" />
		</div>
		<p v-if="note" class="interlinear__note">
			{{ note }}
		</p>
		<NcLoadingIcon v-if="loading" :size="28" />
		<DataPackPrompt v-else-if="origName === MACULA && packMissing('syntax')" />
		<NcEmptyContent v-else-if="!verses.length" :name="t('phos', 'No original text for this passage')" />
		<div v-else
			class="interlinear__text phos-text"
			:data-mod="origName"
			:dir="rtl ? 'rtl' : 'ltr'">
			<div v-for="v in verses" :key="v.v" class="interlinear__verse" :data-osis="`${book}.${chapter}.${v.v}`">
				<span class="interlinear__vnum">{{ v.v }}</span>
				<span v-for="(c, i) in v.cols" :key="i" class="interlinear__col">
					<span class="interlinear__top phos-w"
						:class="{ 'interlinear__top--orig': mode === 'interlinear' }"
						:data-lemma="c.lemma || null"
						:data-morph="c.morph || null"
						:lang="mode === 'interlinear' ? origLang : null">{{ c.top }}</span>
					<span class="interlinear__gloss"
						:class="{ 'interlinear__gloss--source': c.glossFromSource, 'interlinear__top--orig': mode === 'reverse' }"
						:dir="mode === 'reverse' && rtl ? 'rtl' : null">{{ c.gloss || ' ' }}</span>
					<span class="interlinear__strong">{{ c.strong || ' ' }}</span>
					<span class="interlinear__morph" :title="morphText(c.morph)">{{ shortMorph(c.morph) || ' ' }}</span>
				</span>
			</div>
		</div>
		<p class="interlinear__credit">
			{{ t('phos', 'Hover a word for its grammar and lexicon entry. Glosses in italics come from the Macula data (English).') }}
		</p>
	</div>
</template>

<script setup>
import { computed, onBeforeUnmount, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { t } from '@nextcloud/l10n'
import NcButton from '@nextcloud/vue/components/NcButton'
import NcEmptyContent from '@nextcloud/vue/components/NcEmptyContent'
import NcIconSvgWrapper from '@nextcloud/vue/components/NcIconSvgWrapper'
import NcLoadingIcon from '@nextcloud/vue/components/NcLoadingIcon'
import NcSelect from '@nextcloud/vue/components/NcSelect'
import NcTextField from '@nextcloud/vue/components/NcTextField'
import { KJV_ORDER, bookName, parseRef } from '../bible/books.js'
import { render } from '../bible/render.js'
import { expandMorph } from '../bible/morph.js'
import { bibles, defaultBible, getBooks, getChapter, lang, modules, prefs } from '../services/phos.js'
import { chapterData } from '../services/syntax.js'
import { loadDataPacks, onPackInstalled, packMissing } from '../services/datapacks.js'
import DataPackPrompt from '../components/DataPackPrompt.vue'
import { alignVerse, hasStrongs, wordsFromHtml, wordsFromMacula } from '../interlinear/interlinear.js'
import { iconNext, iconPrev } from '../icons.js'

/**
 * Interlinear (desktop: unit_interlinear.pas): a chapter or a few verses word for word,
 * aligned over Strong's numbers. Original text from a Greek/Hebrew module on the server
 * (SBLG_th, OSHB …) or, without one, from the Macula data the syntax view uses.
 * /interlinear/John/3?v=16&ve=17
 */
const route = useRoute()
const router = useRouter()

const MACULA = '__macula'
const MODES = [
	{ id: 'interlinear', label: t('phos', 'Original text first') },
	{ id: 'reverse', label: t('phos', 'Translation first') },
]
const mode = ref(prefs.get('interlinearMode', 'interlinear'))
function setMode(m) {
	mode.value = m
	prefs.set('interlinearMode', m)
}

const book = computed(() => String(route.params.book || 'John'))
const chapter = computed(() => Number(route.params.chapter) || (route.params.book ? 1 : 3))
const vFrom = computed(() => Number(route.query.v) || 0)
const vTo = computed(() => Math.max(vFrom.value, Number(route.query.ve) || vFrom.value))
const onlyVerses = computed(() => vFrom.value > 0)
const nt = computed(() => KJV_ORDER.indexOf(book.value) >= 39)
const origLang = computed(() => nt.value ? 'grc' : 'hbo')
const rtl = computed(() => !nt.value && mode.value === 'interlinear')

// ---------- modules ----------

const isOriginal = m => /^(grc|he|hbo|arc)$/i.test(m.lang || '') && !m.locked
const origModules = computed(() => bibles.value.filter(m => isOriginal(m) && (nt.value ? /grc/i.test(m.lang) : !/grc/i.test(m.lang))))
const origOptions = computed(() => [
	...origModules.value.map(m => ({ id: m.name, label: `${m.name} – ${m.description}` })),
	{ id: MACULA, label: nt.value ? t('phos', 'Macula Greek (SBLGNT)') : t('phos', 'Macula Hebrew (WLC)') },
])
const prefKey = computed(() => nt.value ? 'interlinearGreek' : 'interlinearHebrew')
const origName = ref('')
function pickOrig() {
	const ids = origOptions.value.map(o => o.id)
	const want = [prefs.get(prefKey.value, null), nt.value ? 'SBLG_th' : 'OSHB'].find(x => x && ids.includes(x))
	origName.value = want || ids[0]
}
watch([origOptions, prefKey], pickOrig, { immediate: true })
const origSel = computed({
	get: () => origOptions.value.find(o => o.id === origName.value) || null,
	set: o => {
		origName.value = o.id
		prefs.set(prefKey.value, o.id)
	},
})

const transOptions = computed(() => bibles.value.filter(m => !isOriginal(m) && !m.locked).map(m => ({ id: m.name, label: `${m.name} – ${m.description}` })))
const transName = ref(prefs.get('interlinearTranslation', null) || defaultBible())
watch(transOptions, () => {
	if (!transOptions.value.some(o => o.id === transName.value)) {
		transName.value = defaultBible() || transOptions.value[0]?.id || ''
	}
}, { immediate: true })
const transSel = computed({
	get: () => transOptions.value.find(o => o.id === transName.value) || null,
	set: o => {
		transName.value = o.id
		prefs.set('interlinearTranslation', o.id)
	},
})

// ---------- navigation ----------

const books = ref([])
watch(transName, async n => {
	books.value = n ? (await getBooks(n).catch(() => ({ books: [] }))).books : []
}, { immediate: true })
function neighbourChapter(dir) {
	const list = books.value
	const i = list.findIndex(b => b.osis === book.value)
	if (i < 0) {
		return null
	}
	const c = chapter.value + dir
	if (c >= 1 && c <= list[i].verses.length) {
		return { book: book.value, chapter: c }
	}
	const nb = list[i + dir]
	return nb ? { book: nb.osis, chapter: dir > 0 ? 1 : nb.verses.length } : null
}
const prevChapter = computed(() => neighbourChapter(-1))
const nextChapter = computed(() => neighbourChapter(1))
const refLabel = computed(() => {
	const name = bookName(book.value, lang)
	if (!onlyVerses.value) {
		return `${name} ${chapter.value}`
	}
	return `${name} ${chapter.value},${vFrom.value}${vTo.value > vFrom.value ? '-' + vTo.value : ''}`
})

function go(p) {
	if (p) {
		router.push({ name: 'interlinear', params: { book: p.book, chapter: p.chapter }, query: p.v ? { v: p.v } : {} })
	}
}
const input = ref('')
const inputError = ref(false)
function gotoInput() {
	const r = parseRef(input.value.trim())
	inputError.value = !r
	if (r) {
		input.value = ''
		go({ book: r.book, chapter: r.c1, v: r.v1 || 0 })
	}
}

// ---------- text ----------

const parse = html => new DOMParser().parseFromString(`<html><body>${html}</body></html>`, 'text/html')
const verses = ref([])
const loading = ref(false)
const note = ref('')
let seq = 0

async function verseWords(module, nums) {
	const out = new Map()
	if (!module) {
		return out
	}
	const ch = await getChapter(module, book.value, chapter.value).catch(() => null)
	const st = modules.value.find(m => m.name === module)?.sourceType
	for (const v of nums) {
		const raw = ch?.verses?.[v]
		out.set(v, raw ? wordsFromHtml(render(raw, { sourceType: st }).html, parse) : [])
	}
	return out
}

async function load() {
	const my = ++seq
	loading.value = true
	note.value = ''
	try {
		const info = books.value.find(b => b.osis === book.value)
		const count = info?.verses[chapter.value - 1] || 0
		let nums = []
		if (origName.value === MACULA) {
			await loadDataPacks()
		}
		const mac = origName.value === MACULA ? await chapterData(book.value, chapter.value) : null
		if (count) {
			nums = Array.from({ length: count }, (_, i) => i + 1)
		} else if (mac) {
			nums = Object.keys(mac.verses).map(Number).sort((a, b) => a - b)
		}
		if (onlyVerses.value) {
			nums = nums.filter(v => v >= vFrom.value && v <= vTo.value)
		}
		const [trans, orig] = await Promise.all([
			verseWords(transName.value, nums),
			mac ? Promise.resolve(new Map(nums.map(v => [v, wordsFromMacula(mac, `${book.value}.${chapter.value}.${v}`)]))) : verseWords(origName.value, nums),
		])
		if (my !== seq) {
			return
		}
		let m = mode.value
		const anyTrans = [...trans.values()].some(hasStrongs)
		if (m === 'reverse' && !anyTrans) {
			m = 'interlinear'   // nothing to align the translation by (desktop: falls back the same way)
			note.value = t('phos', "{module} has no Strong's numbers -- shown with the original text first.", { module: transName.value })
		}
		verses.value = nums
			.map(v => ({ v, cols: alignVerse(orig.get(v) || [], trans.get(v) || [], m) }))
			.filter(x => x.cols.length)
	} finally {
		if (my === seq) {
			loading.value = false
		}
	}
}
watch([book, chapter, vFrom, vTo, origName, transName, mode, books], load, { immediate: true })
onBeforeUnmount(onPackInstalled(() => load()))

// ---------- morphology ----------

const german = /^de/.test(lang)
const shortMorph = m => String(m || '').replace(/^[^:]*:/, '')
const morphText = m => (m ? expandMorph(m, german) : '')
</script>

<style scoped lang="scss">
/* the cells show the number themselves: no Strong's underline here */
.interlinear__top.phos-w {
	text-decoration: none;
}

.interlinear {
	&__head,
	&__opts {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 6px;
		margin-bottom: 6px;

		h2 {
			margin: 0 12px 0 0;
		}
	}

	&__ref {
		min-width: 8em;
		text-align: center;
	}

	&__goto {
		margin-inline-start: auto;
		min-width: 200px;
	}

	&__modes {
		display: flex;
		gap: 4px;
	}

	&__mode {
		all: unset;
		cursor: pointer;
		padding: 4px 12px;
		border-radius: var(--border-radius-pill, 16px);
		border: 1px solid var(--color-border);

		&:hover,
		&:focus-visible {
			background: var(--color-background-hover);
		}

		&--on,
		&--on:hover,
		&--on:focus-visible {
			background: var(--color-primary-element);
			border-color: var(--color-primary-element);
			color: var(--color-primary-element-text);
		}
	}

	&__select {
		min-width: 240px;
		max-width: 360px;
	}

	&__note {
		color: var(--color-text-maxcontrast);
		font-size: 0.9em;
	}

	&__verse {
		display: flex;
		flex-wrap: wrap;
		align-items: flex-start;
		gap: 6px 4px;
		padding: 8px 0;
		border-bottom: 1px solid var(--color-border);
	}

	&__vnum {
		font-weight: bold;
		color: var(--color-text-maxcontrast);
		min-width: 1.6em;
		padding-top: 4px;
	}

	&__col {
		display: inline-flex;
		flex-direction: column;
		align-items: center;
		padding: 2px 6px;
		border-radius: var(--border-radius);
		line-height: 1.35;

		&:hover {
			background: var(--color-background-hover);
		}
	}

	&__top {
		font-size: 1.1em;
	}

	&__top--orig {
		font-family: 'Gentium Plus', 'SBL BibLit', 'SBL Hebrew', 'Ezra SIL', 'Noto Serif', serif;
		font-size: 1.25em;
	}

	&__gloss {
		color: var(--color-main-text);

		&--source {
			font-style: italic;
			color: var(--color-text-maxcontrast);
		}
	}

	&__strong,
	&__morph {
		font-size: 0.75em;
		color: var(--color-text-maxcontrast);
		direction: ltr;
	}

	&__strong {
		color: var(--color-primary-element);
	}

	&__credit {
		margin-top: 10px;
		font-size: 0.8em;
		color: var(--color-text-maxcontrast);
	}
}
</style>
