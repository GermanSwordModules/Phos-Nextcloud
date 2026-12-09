<template>
	<div class="phos-page wordstudy">
		<h2>{{ t('phos', 'Word study') }}</h2>
		<form class="wordstudy__bar" @submit.prevent="lookup">
			<NcTextField v-model="input" :label="t('phos', 'Strong’s number (e.g. G26, H430)')" class="wordstudy__input" />
			<NcSelect v-model="bible"
				:options="bibleOptions"
				:clearable="false"
				:input-label="t('phos', 'Bible with Strong’s numbers')"
				class="wordstudy__bible" />
			<NcButton type="submit" variant="primary">
				{{ t('phos', 'Study') }}
			</NcButton>
		</form>

		<NcEmptyContent v-if="!strong"
			:name="t('phos', 'Enter a Strong’s number')"
			:description="t('phos', 'Or tap a word in a Bible with Strong’s numbers and choose “Word study”.')" />
		<template v-else>
			<section class="wordstudy__lex">
				<h3>{{ strong }}</h3>
				<NcLoadingIcon v-if="lexLoading" />
				<!-- eslint-disable-next-line vue/no-v-html -- bible/render.js output -->
				<div v-else-if="lexHtml" class="phos-text" v-html="lexHtml" />
				<p v-else class="wordstudy__muted">
					{{ t('phos', 'No lexicon on the server has an entry for {n}.', { n: strong }) }}
				</p>
			</section>

			<NcLoadingIcon v-if="loading" />
			<p v-else-if="error" class="wordstudy__error">
				{{ error }}
			</p>
			<template v-else-if="result">
				<section>
					<h3>{{ t('phos', '{n} verses in {bible}', { n: result.total, bible }) }}</h3>
					<BookBars :counts="result.perBook || {}" :selected="bookFilter" @select="o => bookFilter = o" />
					<p v-if="bookFilter" class="wordstudy__muted">
						{{ bookName(bookFilter, lang) }}: {{ result.perBook?.[bookFilter] || 0 }}
						<NcButton variant="tertiary" size="small" @click="bookFilter = null">
							{{ t('phos', 'All books') }}
						</NcButton>
					</p>
				</section>

				<section v-if="ring.length">
					<h3>{{ t('phos', 'Translated as') }}</h3>
					<p class="wordstudy__ring">
						<button v-for="r in ring"
							:key="r.word"
							type="button"
							class="phos-chip wordstudy__chip"
							:class="{ 'wordstudy__chip--on': wordFilter === r.word }"
							@click="wordFilter = wordFilter === r.word ? null : r.word">
							{{ r.word }} <small>{{ r.count }}</small>
						</button>
					</p>
					<p v-if="result.total > hits.length" class="wordstudy__muted">
						{{ t('phos', 'Counted in the first {n} verses.', { n: hits.length }) }}
					</p>
				</section>

				<section class="wordstudy__forms">
					<h3>
						{{ t('phos', 'Grammar and forms') }}
						<small v-if="forms && origModule" class="wordstudy__muted">{{ origModule }}</small>
					</h3>
					<NcLoadingIcon v-if="formsLoading" :size="20" />
					<p v-else-if="!origModule" class="wordstudy__muted">
						{{ t('phos', 'The forms need an original-language text with grammar on the server (e.g. SBLG_th, OSHB).') }}
					</p>
					<template v-else-if="forms && forms.total">
						<p>
							<strong v-if="forms.pos">{{ forms.pos }}</strong>
							{{ t('phos', '{n} occurrences, {f} different forms', { n: forms.total, f: forms.forms.length }) }}
						</p>
						<p class="wordstudy__ring">
							<span v-for="f in forms.features.slice(0, 16)" :key="f.name" class="phos-chip">
								{{ f.name }} <small>{{ f.count }}</small>
							</span>
						</p>
						<table class="wordstudy__formtable">
							<thead>
								<tr>
									<th>{{ t('phos', 'Form') }}</th>
									<th>{{ t('phos', 'Grammar') }}</th>
									<th>{{ t('phos', 'Count') }}</th>
									<th>{{ t('phos', 'For example') }}</th>
								</tr>
							</thead>
							<tbody>
								<tr v-for="f in forms.forms.slice(0, formLimit)" :key="f.form + f.morph">
									<td class="wordstudy__form" :lang="isHebrew(strong) ? 'hbo' : 'grc'">
										{{ f.form }}
									</td>
									<td>{{ f.grammar || f.morph }} <code v-if="f.morph">{{ f.morph }}</code></td>
									<td>{{ f.count }}</td>
									<td>
										<router-link v-for="r in f.refs"
											:key="r"
											class="wordstudy__formref"
											:to="{ name: 'interlinear', params: { book: r.split('.')[0], chapter: r.split('.')[1] }, query: { v: r.split('.')[2] } }">
											{{ refOf(r) }}
										</router-link>
									</td>
								</tr>
							</tbody>
						</table>
						<NcButton v-if="forms.forms.length > formLimit" variant="tertiary" @click="formLimit += 50">
							{{ t('phos', 'Show more ({n} left)', { n: forms.forms.length - formLimit }) }}
						</NcButton>
						<p v-if="formsCapped" class="wordstudy__muted">
							{{ t('phos', 'Counted in the first {n} verses.', { n: formsCapped }) }}
						</p>
					</template>
					<p v-else class="wordstudy__muted">
						{{ t('phos', '{n} does not occur in {module}.', { n: strong, module: origModule }) }}
					</p>
				</section>

				<section>
					<h3>{{ t('phos', 'Passages') }} <small class="wordstudy__muted">{{ shown.length }}</small></h3>
					<ul class="wordstudy__hits">
						<li v-for="h in shown.slice(0, limit)" :key="h.id" :data-osis="h.id" :data-mod="bible">
							<router-link :to="{ name: 'bible', params: { module: bible, book: h.book, chapter: h.chapter }, query: { v: h.verse } }" class="wordstudy__ref">
								{{ formatRef({ book: h.book, c1: h.chapter, v1: h.verse, c2: h.chapter, v2: h.verse }, lang) }}
							</router-link>
							<!-- eslint-disable-next-line vue/no-v-html -- bible/render.js output -->
							<span class="phos-text" v-html="h.marked" />
						</li>
					</ul>
					<NcButton v-if="shown.length > limit" @click="limit += 50">
						{{ t('phos', 'Show more ({n} left)', { n: shown.length - limit }) }}
					</NcButton>
				</section>
			</template>
		</template>
	</div>
</template>

<script setup>
import { computed, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { t } from '@nextcloud/l10n'
import NcTextField from '@nextcloud/vue/components/NcTextField'
import NcSelect from '@nextcloud/vue/components/NcSelect'
import NcButton from '@nextcloud/vue/components/NcButton'
import NcEmptyContent from '@nextcloud/vue/components/NcEmptyContent'
import NcLoadingIcon from '@nextcloud/vue/components/NcLoadingIcon'
import { render } from '../bible/render.js'
import { bookName, formatRef } from '../bible/books.js'
import { bibles, modules, defaultBible, lexiconsFor, getEntry, searchModule, setting, lang, prefs } from '../services/phos.js'
import { normStrong, isHebrew, translationRing, markStrong } from '../wordstudy/wordstudy.js'
import { wordForms } from '../wordstudy/forms.js'
import BookBars from '../components/BookBars.vue'

/**
 * The desktop's Wortstudie (unit_wordstudy.pas) as far as the server can carry it: the lexicon
 * entry, where the number occurs (per book), how it is translated (the "Übersetzungsring") and the
 * passages. No lemmatizer and no LXX/related-words pass -- those need the desktop's local tools.
 */
const route = useRoute()
const router = useRouter()
const input = ref(route.params.strong || '')
const strong = computed(() => normStrong(route.params.strong))

// a translation (the ring shows how it renders the word); Greek/Hebrew texts count the forms below
const isOriginal = b => /^(grc|he|hbo|arc)$/i.test(b.lang || '')
const strongBibles = computed(() => bibles.value.filter(b => !b.locked && !isOriginal(b) && (b.features || []).includes('StrongsNumbers')))
const bibleOptions = computed(() => {
	const open = bibles.value.filter(b => !b.locked)
	const first = strongBibles.value
	return [...first, ...open.filter(b => !first.includes(b) && !isOriginal(b)), ...open.filter(isOriginal)].map(b => b.name)
})
function preferredBible() {
	const names = bibleOptions.value
	const def = defaultBible()
	return [prefs.get('wordstudyBible', null), strongBibles.value[0]?.name, def].find(n => n && names.includes(n)) || names[0] || null
}
const bible = ref(preferredBible())
watch(bibleOptions, () => { if (!bible.value || !bibleOptions.value.includes(bible.value)) bible.value = preferredBible() })
watch(bible, v => prefs.set('wordstudyBible', v))

function lookup() {
	const n = normStrong(input.value)
	if (n) {
		router.push({ name: 'wordstudy', params: { strong: n } })
	}
}

const lexHtml = ref('')
const lexLoading = ref(false)
async function loadLexicon(n) {
	lexHtml.value = ''
	if (!n) return
	lexLoading.value = true
	for (const lex of lexiconsFor(n)) {
		try {
			const e = await getEntry(lex.name, n)
			lexHtml.value = render(e.text, { sourceType: lex.sourceType }).html
			break
		} catch {
			// not in this lexicon
		}
	}
	lexLoading.value = false
}

const result = ref(null)
const hits = ref([])
const loading = ref(false)
const error = ref('')
const bookFilter = ref(null)
const wordFilter = ref(null)
const limit = ref(50)

async function loadHits(n, mod) {
	result.value = null
	hits.value = []
	error.value = ''
	bookFilter.value = null
	wordFilter.value = null
	limit.value = 50
	if (!n || !mod) return
	loading.value = true
	try {
		const r = await searchModule(mod, n, { limit: 200 })
		const meta = modules.value.find(m => m.name === mod)
		result.value = r
		hits.value = r.hits.map(h => {
			const html = render(h.text, { sourceType: meta?.sourceType }).html
			return { ...h, id: `${h.book}.${h.chapter}.${h.verse}`, html, marked: markStrong(html, n) }
		})
	} catch (e) {
		error.value = t('phos', 'The search failed: {error}', { error: e.message })
	} finally {
		loading.value = false
	}
}

watch([strong, bible], ([n, mod]) => {
	input.value = n || input.value
	loadLexicon(n)
	loadHits(n, mod)
}, { immediate: true })


const parse = html => new DOMParser().parseFromString(html, 'text/html')

// ---------- grammar and forms: in the original-language text ----------

/** the Greek/Hebrew text the forms are counted in: the desktop's default, else SBLG_th/OSHB, else any */
const origModule = computed(() => {
	if (!strong.value) {
		return null
	}
	const heb = isHebrew(strong.value)
	const isOrig = m => !m.locked && (heb ? /^(he|hbo|arc)$/i.test(m.lang || '') : /^grc$/i.test(m.lang || ''))
	const cands = bibles.value.filter(isOrig).map(m => m.name)
	const want = [setting(heb ? 'General.DefaultHebrewBible' : 'General.DefaultGreekBible'), heb ? 'OSHB' : 'SBLG_th']
	return want.find(n => n && cands.includes(n)) || cands[0] || null
})
const forms = ref(null)
const formsLoading = ref(false)
const formsCapped = ref(0)
const formLimit = ref(30)
const FORM_VERSES = 1000
async function loadForms(n, mod) {
	forms.value = null
	formsCapped.value = 0
	formLimit.value = 30
	if (!n || !mod) {
		return
	}
	formsLoading.value = true
	try {
		const meta = modules.value.find(m => m.name === mod)
		const verses = []
		let total = 0
		for (let offset = 0; offset < FORM_VERSES; offset += 200) {
			const r = await searchModule(mod, n, { limit: 200, offset })
			total = r.total
			verses.push(...r.hits.map(h => ({ id: `${h.book}.${h.chapter}.${h.verse}`, html: render(h.text, { sourceType: meta?.sourceType }).html })))
			if (verses.length >= total || !r.hits.length) {
				break
			}
		}
		if (strong.value !== n) {
			return
		}
		formsCapped.value = total > verses.length ? verses.length : 0
		forms.value = wordForms(verses, n, parse, /^de/.test(lang))
	} catch {
		forms.value = null
	} finally {
		formsLoading.value = false
	}
}
watch([strong, origModule], ([n, mod]) => loadForms(n, mod), { immediate: true })
const refOf = osis => {
	const [b, c, v] = osis.split('.')
	return formatRef({ book: b, c1: Number(c), v1: Number(v), c2: Number(c), v2: Number(v) }, lang)
}
const ring = computed(() => (strong.value ? translationRing(hits.value, strong.value, parse) : []))

const shown = computed(() => {
	let list = hits.value
	if (bookFilter.value) list = list.filter(h => h.book === bookFilter.value)
	if (wordFilter.value) {
		const verses = ring.value.find(r => r.word === wordFilter.value)?.verses
		list = list.filter(h => verses?.has(h.id))
	}
	return list
})
</script>

<style scoped lang="scss">
.wordstudy {
	&__bar {
		display: flex;
		flex-wrap: wrap;
		gap: 10px;
		align-items: flex-end;
		margin-bottom: 16px;
	}

	&__input {
		max-width: 260px;
	}

	&__bible {
		min-width: 220px;
	}

	&__lex {
		max-width: 800px;
		padding: 8px 12px;
		border: 1px solid var(--color-border);
		border-radius: var(--border-radius-large);
		margin-bottom: 16px;
		max-height: 320px;
		overflow: auto;

		h3 {
			margin-top: 0;
		}
	}

	&__muted {
		color: var(--color-text-maxcontrast);
	}

	&__formtable {
		border-collapse: collapse;
		margin: 6px 0;

		th,
		td {
			text-align: start;
			padding: 3px 10px 3px 0;
			border-bottom: 1px solid var(--color-border);
			vertical-align: top;
		}

		code {
			font-size: 0.8em;
			color: var(--color-text-maxcontrast);
		}
	}

	&__form {
		font-family: 'Gentium Plus', 'SBL BibLit', 'SBL Hebrew', 'Ezra SIL', 'Noto Serif', serif;
		font-size: 1.15em;
		white-space: nowrap;
	}

	&__formref {
		margin-inline-end: 8px;
		white-space: nowrap;
	}

	&__error {
		color: var(--color-error);
	}

	&__ring {
		display: flex;
		flex-wrap: wrap;
		gap: 6px;
	}

	&__chip {
		cursor: pointer;
		border: 1px solid var(--color-border);
		background: var(--color-main-background);

		&--on {
			background: var(--color-primary-element-light);
			border-color: var(--color-primary-element);
		}
	}

	&__hits {
		li {
			margin: 6px 0;
		}
	}

	&__ref {
		font-weight: bold;
		margin-inline-end: 8px;
		color: var(--phos-ref);
	}

	:deep(.phos-ws-hit) {
		background: var(--color-primary-element-light);
		border-radius: 3px;
		padding: 0 2px;
	}
}
</style>
