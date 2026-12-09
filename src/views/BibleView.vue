<template>
	<div ref="rootEl" class="bible" :class="{ 'bible--pane': loc.embedded, 'bible--goto': gotoOpen }" :style="{ '--bible-nav-h': navH + 'px' }">
		<div v-if="book" ref="navEl" class="bible__nav">
			<NcButton variant="tertiary" class="bible__histnav" :aria-label="t('phos', 'Back')" @click="loc.back()">
				<template #icon>
					<NcIconSvgWrapper :path="iconHistBack" />
				</template>
			</NcButton>
			<NcButton variant="tertiary" :disabled="!prevChapter" :aria-label="t('phos', 'Previous chapter')" @click="go(prevChapter)">
				<template #icon>
					<NcIconSvgWrapper :path="iconPrev" />
				</template>
			</NcButton>
			<!-- book + chapter; the desktop's tile picker drops down from it -->
			<button ref="refBtnEl"
				type="button"
				class="bible__refbtn"
				:aria-expanded="versePickerOpen ? 'true' : 'false'"
				:title="t('phos', 'Go to a verse …')"
				@click="versePickerOpen = !versePickerOpen">
				<img v-if="KJV_ORDER.includes(book)" :src="imagePath('phos', `books/${book}.png`)" alt="">
				<span class="bible__refbtn-label">{{ bookName(book, lang, current?.name) }} {{ chapter }}</span>
				<NcIconSvgWrapper :path="iconChevronDown" :size="18" />
			</button>
			<NcButton variant="tertiary" :disabled="!nextChapter" :aria-label="t('phos', 'Next chapter')" @click="go(nextChapter)">
				<template #icon>
					<NcIconSvgWrapper :path="iconNext" />
				</template>
			</NcButton>
			<NcButton variant="tertiary" class="bible__histnav" :aria-label="t('phos', 'Forward')" @click="loc.forward()">
				<template #icon>
					<NcIconSvgWrapper :path="iconHistForward" />
				</template>
			</NcButton>
			<NcButton v-if="!isCommentary && GOSPELS.includes(book)"
				variant="tertiary"
				:aria-label="t('phos', 'Gospel synopsis')"
				:title="t('phos', 'Parallels in the other gospels')"
				@click="router.push({ name: 'synopsis', query: { book, c: chapter, v: loc.query.value.v || 0 } })">
				<template #icon>
					<NcIconSvgWrapper :path="iconSynopsis" />
				</template>
			</NcButton>
			<NcButton variant="tertiary"
				class="bible__gotobtn"
				:pressed="gotoOpen"
				:aria-label="t('phos', 'Find a passage or search')"
				@click="gotoOpen = !gotoOpen">
				<template #icon>
					<NcIconSvgWrapper :path="iconSearch" />
				</template>
			</NcButton>
			<form class="bible__goto" @submit.prevent="gotoInput">
				<NcTextField v-model="refInput"
					:label="t('phos', 'Go to or search (e.g. Joh 3,16)')"
					:error="refError"
					:show-trailing-button="!!refInput"
					trailing-button-icon="arrowEnd"
					@trailing-button-click="gotoInput" />
			</form>
			<BibleViewOptions v-model:verse-per-line="versePerLine" :compact="loc.embedded" class="bible__viewopts" @print="printView" />
		</div>
		<VersePicker v-model:open="versePickerOpen" :books="books" :book="book" :chapter="chapter" :anchor="refBtnEl" @go="go" />

		<NcEmptyContent v-if="!ownModules.length"
			:name="isCommentary ? t('phos', 'No commentary on the server yet.') : t('phos', 'No Bible on the server yet')"
			:description="t('phos', 'Bibles appear here once you store them online in Phos Desktop (library → right-click a module → “Online speichern (Nextcloud)”).')" />
		<NcEmptyContent v-else-if="notOnline || error"
			:name="notOnline ? t('phos', '{module} is not stored online', { module: moduleName }) : t('phos', 'This text cannot be shown')"
			:description="notOnline ? t('phos', 'It is only on {device}. In Phos Desktop: right-click it in the library → “Online speichern (Nextcloud)”.', { device: notOnline.devices.join(', ') || 'Desktop' }) : error">
			<template #action>
				<NcSelect :model-value="null"
					class="bible__colselect"
					:options="bibleOptions.filter(o => !o.locked && o.id !== moduleName)"
					:placeholder="t('phos', 'Show another module here')"
					:aria-label-combobox="t('phos', 'Show another module here')"
					label="label"
					@update:model-value="o => o && (moduleSel = o)" />
			</template>
		</NcEmptyContent>
		<div v-else-if="loading" class="bible__loading">
			<NcLoadingIcon :size="32" />
		</div>
		<div v-else
			ref="textEl"
			class="bible__text phos-text"
			data-own-popovers
			:class="{
				'bible__text--parallel': columns.length > 1,
				'bible__text--flow': !versePerLine && columns.length === 1,
				'opts-strongs': displayOptions.strongs,
				'opts-hide-notes': !displayOptions.notes,
				'opts-hide-xrefs': !displayOptions.xrefs,
				'opts-hide-headings': !displayOptions.headings,
				'opts-no-redletter': !displayOptions.redLetter,
				'opts-sidenotes': (displayOptions.notes || displayOptions.xrefs) && displayOptions.sideNotes,
				'opts-chapternum': displayOptions.chapterNum,
			}"
			:dir="columns.length === 1 && columns[0].rtl ? 'rtl' : null"
			:style="{ '--cols': columns.length, '--phos-zoom': textZoom / 100 }"
			@click="onTextClick"
			@mouseover="onHover">
			<!-- every column chooses its own module, like the desktop's windows; + adds one -->
			<div class="bible__row bible__row--head">
				<div v-for="(c, i) in columns" :key="c.module" class="bible__colhead" :class="{ 'bible__colhead--toggles': i === 0 }">
					<NcSelect :model-value="colOption(i)"
						class="bible__colselect"
						:class="{ 'bible__module': i === 0, 'bible__module--parallel': i > 0 }"
						:options="i === 0 ? bibleOptions : parallelOptions"
						:selectable="o => !o.locked"
						:clearable="false"
						:aria-label-combobox="i === 0 ? (isCommentary ? t('phos', 'Commentary') : t('phos', 'Bible')) : t('phos', 'Parallel text')"
						label="label"
						@update:model-value="o => setColumn(i, o)">
						<!-- the abbreviation in the head (like the desktop's window title), names in the list -->
						<template #selected-option="o">
							<span class="bible__colname" :title="o.label">{{ o.id }}</span>
						</template>
					</NcSelect>
					<BibleToggleBar v-if="i === 0"
						v-model:verse-per-line="versePerLine"
						class="bible__toggles"
						:bible="!isCommentary"
						:markers="markerData" />
					<NcButton v-if="i > 0"
						variant="tertiary"
						size="small"
						:aria-label="t('phos', 'Remove this column')"
						:title="t('phos', 'Remove this column')"
						@click="removeColumn(i)">
						<template #icon>
							<NcIconSvgWrapper :path="iconClose" :size="16" />
						</template>
					</NcButton>
					<NcActions v-if="i === columns.length - 1"
						class="bible__addcol"
						:aria-label="t('phos', 'Add a column')"
						:title="t('phos', 'Add a column')">
						<template #icon>
							<NcIconSvgWrapper :path="iconAddColumn" :size="18" />
						</template>
						<NcActionCaption :name="t('phos', 'Add a column')" />
						<NcActionButton v-for="o in addableOptions"
							:key="o.id"
							:disabled="o.locked"
							close-after-click
							@click="addColumn(o)">
							{{ o.label }}
						</NcActionButton>
					</NcActions>
				</div>
			</div>
			<div v-if="hasIntro" class="bible__row">
				<div v-for="c in columns" :key="c.module" class="bible__cell" :data-mod="c.module" :dir="c.rtl ? 'rtl' : null">
					<div v-for="(h, i) in c.intro" :key="i" class="phos-heading phos-heading--intro" v-html="h" />
				</div>
			</div>
			<div v-for="v in verseNumbers"
				:key="v"
				:data-v="v"
				:data-osis="`${book}.${chapter}.${v}`"
				:data-chapternum="v === verseNumbers[0] ? chapter : null"
				class="bible__row"
				:class="{ 'bible__row--selected': inSelection(v), 'bible__row--first': v === verseNumbers[0] }">
				<div v-for="c in columns" :key="c.module" class="bible__cell" :data-mod="c.module" :dir="c.rtl ? 'rtl' : null">
					<div v-for="(h, i) in c.verses[v]?.headings || []" :key="i" class="phos-heading" v-html="h" />
					<span class="bible__verse" :style="verseStyle(v)">
						<button type="button"
							class="bible__vnum"
							:title="t('phos', 'Bookmark / note')"
							:data-verse="v">{{ v }}</button>
						<span v-if="c.verses[v]?.from"
							class="bible__from"
							:title="t('phos', 'Counted differently in {module}', { module: c.module })">{{ c.verses[v].from }}</span>
						<span v-if="c.verses[v]?.html" v-html="verseHtml(c, v)" />
						<span v-else-if="c.verses[v]?.linkedTo" class="bible__linked">{{ t('phos', 'see verse {v}', { v: c.verses[v].linkedTo }) }}</span>
						<button v-if="displayOptions.noteMarkers && noteVerses.has(v) && c === columns[0]"
							type="button"
							class="bible__notemark"
							:title="t('phos', 'Has a note')"
							:data-verse="v">✎</button>
						<button v-if="syntaxVerses.has(v) && c === columns[0]"
							type="button"
							class="bible__syntaxmark"
							:title="t('phos', 'Has a saved syntax diagram')"
							:data-verse="v">
							<NcIconSvgWrapper :path="iconSyntax" :size="14" />
						</button>
						<template v-if="displayOptions.projectMarks && c === columns[0]">
							<button v-for="p in projectMarks.get(v) || []"
								:key="p.uuid"
								type="button"
								class="bible__projectmark"
								:title="t('phos', 'Study project: {title}', { title: p.title })"
								@click.stop="router.push({ name: 'projects', params: { id: p.key.slice(p.key.indexOf(':') + 1) } })">▣ {{ p.title }}</button>
						</template>
					</span>
					<div v-if="displayOptions.sideNotes && sideNoteIds(c.verses[v]).length" class="bible__sidenotes">
						<div v-for="id in sideNoteIds(c.verses[v])" :key="id" class="bible__sidenote">
							<b>{{ notes.get(id)?.label }}</b>
							<!-- eslint-disable-next-line vue/no-v-html -- built by bible/render.js from a whitelist -->
							<span v-html="notes.get(id)?.html" />
						</div>
					</div>
				</div>
			</div>
		</div>

		<TextPopover :popover="pop.popover.value"
			@keep="pop.keep()"
			@leave="pop.hover(null)"
			@ref="gotoRef"
			@dict="showDict"
			@search="searchWord" />

		<VerseActionBar :bar="bar" @action="onBarAction" @highlight="onHighlight" />

		<!-- the sidebar belongs next to NcAppContent, not inside it -->
		<Teleport to="#content-vue">
			<NcAppSidebar v-if="selection"
			:name="selectionLabel"
			:subname="t('phos', 'Bookmarks and notes')"
			@close="selection = null">
			<div class="bible__sidebar">
				<SyntaxDiagramPanel v-if="selection.from === selection.to"
					@open="o => router.push({ name: 'syntax', params: { osis: o } })"
					@word="w => runCommonAction('wordstudy', { lemma: w.s }, router)"
					:osis="`${book}.${chapter}.${selection.from}`" />
				<BookmarkPanel :book="book"
					:chapter="chapter"
					:from="selection.from"
					:to="selection.to"
					:module="moduleName" />
				</div>
			</NcAppSidebar>
		</Teleport>
	</div>
</template>

<script setup>
import { GOSPELS } from '../synopsis/synopsis.js'
import { computed, nextTick, ref, watch, onMounted, onBeforeUnmount } from 'vue'
import { useRouter } from 'vue-router'
import { useLocation } from '../services/location.js'
import { t } from '@nextcloud/l10n'
import NcSelect from '@nextcloud/vue/components/NcSelect'
import NcTextField from '@nextcloud/vue/components/NcTextField'
import NcButton from '@nextcloud/vue/components/NcButton'
import NcIconSvgWrapper from '@nextcloud/vue/components/NcIconSvgWrapper'
import NcEmptyContent from '@nextcloud/vue/components/NcEmptyContent'
import NcLoadingIcon from '@nextcloud/vue/components/NcLoadingIcon'
import NcAppSidebar from '@nextcloud/vue/components/NcAppSidebar'
import NcActions from '@nextcloud/vue/components/NcActions'
import NcActionButton from '@nextcloud/vue/components/NcActionButton'
import NcActionCaption from '@nextcloud/vue/components/NcActionCaption'
import TextPopover from '../components/TextPopover.vue'
import VerseActionBar from '../components/VerseActionBar.vue'
import { barPosition, highlightVerses, runCommonAction, selectionContext } from '../services/textActions.js'
import BookmarkPanel from '../components/BookmarkPanel.vue'
import BibleViewOptions from '../components/BibleViewOptions.vue'
import BibleToggleBar from '../components/BibleToggleBar.vue'
import { anatomyFor, markVerse, personInfo, placeInfo } from '../anatomy/markers.js'
import VersePicker from '../components/VersePicker.vue'
import { useTextPopover } from '../components/useNotes.js'
import { render } from '../bible/render.js'
import { KJV_ORDER, bookName, formatRef, parseRef, registerBookName } from '../bible/books.js'
import { imagePath } from '@nextcloud/router'
import {
	bibles, commentaries, modules, getBooks, getChapter, getEntry, defaultBible, defaultCommentary, prefs, lang,
	localOnlyModules, bookmarksIn, labels, projectOf, resumePosition, rememberPosition, localOnlyOptions, syntaxDiagramFor,
	displayOptions, textZoom } from '../services/phos.js'
import SyntaxDiagramPanel from '../components/SyntaxDiagramPanel.vue'
import { iconPrev, iconNext, iconSyntax, iconHistBack, iconHistForward, iconSynopsis, iconClose, iconAddColumn, iconSearch, iconExpand as iconChevronDown } from '../icons.js'

/**
 * The Bible text, standalone (route `bible`) or as the left half of the
 * Bible reading page (route `read`): it navigates within whichever route
 * shows it, and reports the verse being read (`position`: the selected
 * verse, else the first one in view) so that page can follow along.
 */
const emit = defineEmits(['position'])
const router = useRouter()
const loc = useLocation()
const routeName = computed(() => loc.name.value || 'bible')

// route `commentary`: the same page for commentaries (verse-keyed alike)
const isCommentary = computed(() => loc.name.value === 'commentary')
const ownModules = computed(() => isCommentary.value ? commentaries.value : bibles.value)
/** a module a desktop has but the server not (a mirrored workspace window): which devices */
const notOnline = computed(() => {
	const n = loc.params.value.module
	return n && !modules.value.some(m => m.name === n) ? localOnlyModules.value.find(m => m.name === n) || null : null
})
const moduleName = computed(() => loc.params.value.module || (isCommentary.value ? defaultCommentary() : defaultBible()))
const book = computed(() => loc.params.value.book || null)
const chapter = computed(() => Number(loc.params.value.chapter) || 1)
// N-version parallel (desktop: unlimited columns via GroupID/ArrangeTiles) -- comma-separated in ?p=
const parallelNames = computed(() => String(loc.query.value.p || '').split(',').filter(Boolean))
const versePickerOpen = ref(false)
const refBtnEl = ref(null)
/** narrow windows: the go-to field behind a button */
const gotoOpen = ref(false)

const books = ref([])           // books of the main module
const columns = ref([])         // [{ module, rtl, intro: [html], verses: {v: {html, headings, linkedTo}} }]
const notes = new Map()          // note id → note
const loading = ref(false)
const error = ref('')
const refInput = ref('')
const refError = ref(false)
const selection = ref(null)     // { from, to }
const textEl = ref(null)
const versePerLine = ref(prefs.get('versePerLine', true))
watch(versePerLine, v => prefs.set('versePerLine', v))
const pop = useTextPopover()

const option = m => ({
	id: m.name, label: m.locked ? `🔒 ${m.name} – ${m.description}` : `${m.name} – ${m.description}`, locked: m.locked,
})
const bibleOptions = computed(() => [...ownModules.value.map(option), ...localOnlyOptions(isCommentary.value ? 'commentary' : 'bible')])
// a Bible next to a commentary, or a commentary (or several) as columns next to the Bible
const parallelOptions = computed(() => [...bibles.value, ...commentaries.value].map(option)
	.concat(localOnlyOptions('bible'), localOnlyOptions('commentary')))
const moduleSel = computed({
	get: () => bibleOptions.value.find(o => o.id === moduleName.value) || null,
	set: o => { if (o) { prefs.set(isCommentary.value ? 'commentary' : 'bible', o.id); go({ module: o.id }) } },
})
/** column i's option: 0 is the main module, the others the parallels in order */
function colOption(i) {
	const name = i === 0 ? moduleName.value : parallelNames.value[i - 1]
	return (i === 0 ? bibleOptions.value : parallelOptions.value).find(o => o.id === name) || { id: name, label: name }
}
function setColumn(i, o) {
	if (!o) {
		return
	}
	if (i === 0) {
		moduleSel.value = o
		return
	}
	const p = [...parallelNames.value]
	p[i - 1] = o.id
	go({ p: p.filter((n, k) => n !== moduleName.value && p.indexOf(n) === k), v: selection.value?.from })
}
function removeColumn(i) {
	go({ p: parallelNames.value.filter((_, k) => k !== i - 1) })
}
function addColumn(o) {
	go({ p: [...parallelNames.value, o.id] })
}
const addableOptions = computed(() => parallelOptions.value.filter(o => o.id !== moduleName.value && !parallelNames.value.includes(o.id)))
const current = computed(() => books.value.find(b => b.osis === book.value) || null)
const verseNumbers = computed(() => {
	const n = current.value?.verses[chapter.value - 1] || 0
	return Array.from({ length: n }, (_, i) => i + 1)
})
const hasIntro = computed(() => columns.value.some(c => c.intro.length))

const prevChapter = computed(() => {
	if (!current.value) {
		return null
	}
	if (chapter.value > 1) {
		return { chapter: chapter.value - 1 }
	}
	const i = books.value.indexOf(current.value)
	return i > 0 ? { book: books.value[i - 1].osis, chapter: books.value[i - 1].verses.length } : null
})
const nextChapter = computed(() => {
	if (!current.value) {
		return null
	}
	if (chapter.value < current.value.verses.length) {
		return { chapter: chapter.value + 1 }
	}
	const i = books.value.indexOf(current.value)
	return i < books.value.length - 1 ? { book: books.value[i + 1].osis, chapter: 1 } : null
})

const selectionLabel = computed(() => selection.value
	? formatRef({ book: book.value, c1: chapter.value, v1: selection.value.from, c2: chapter.value, v2: selection.value.to }, lang)
	: '')

// a selection belongs to one chapter
watch(() => [moduleName.value, book.value, chapter.value], () => { selection.value = null })

function go({ module = moduleName.value, book: b = book.value, chapter: c = chapter.value, v = undefined, p = parallelNames.value } = {}) {
	const query = {}
	const pStr = (Array.isArray(p) ? p : [p]).filter(Boolean).join(',')
	if (pStr) {
		query.p = pStr
	}
	if (v) {
		query.v = v
	}
	selection.value = null
	pop.close()
	loc.push({ name: routeName.value, params: { module, book: b, chapter: c }, query })
}

function printView() {
	window.print()
}

// ---------- loading ----------

let loadSeq = 0
async function load() {
	const seq = ++loadSeq
	error.value = ''
	if (!moduleName.value || notOnline.value) {
		loading.value = false
		return
	}
	loading.value = !columns.value.length
	try {
		const info = await getBooks(moduleName.value)
		if (seq !== loadSeq) {
			return
		}
		books.value = info.books
		info.books.forEach(b => registerBookName(b.osis, b.name))
		if (!book.value || !info.books.some(b => b.osis === book.value)) {
			// continue where the user last read, here or on the desktop — in
			// that Bible, when none is asked for and it is on the server
			const last = resumePosition()
			if (!isCommentary.value && !loc.params.value.module && last?.module && last.module !== moduleName.value
				&& ownModules.value.some(m => m.name === last.module && !m.locked)) {
				loc.replace({ name: routeName.value, params: { module: last.module }, query: loc.query.value })
				return
			}
			const start = info.books.find(b => b.osis === last?.book) || info.books[0]
			if (!start) {
				throw new Error(t('phos', 'The module has no books.'))
			}
			const c = start.osis === last?.book && last.chapter <= start.verses.length ? last.chapter : 1
			const query = { ...loc.query.value }
			if (start.osis === last?.book && last.verse > 1 && !query.v) {
				query.at = last.verse   // scroll there, no selection
			}
			loc.replace({ name: routeName.value, params: { module: moduleName.value, book: start.osis, chapter: c }, query })
			return
		}
		const names = [...new Set([moduleName.value, ...parallelNames.value])].filter(Boolean)
		// the parallel text follows the main module's verse numbering (sword's mapping tables)
		const system = info.versification
		const cols = await Promise.all(names.map(async name => {
			const meta = modules.value.find(m => m.name === name)
			const as = name !== moduleName.value && meta?.versification && meta.versification !== system ? system : ''
			try {
				return column(name, meta, await getChapter(name, book.value, chapter.value, as))
			} catch (e) {
				if (name === moduleName.value) {
					throw e
				}
				return { module: name, rtl: false, intro: [], verses: {} }   // parallel text without this chapter
			}
		}))
		if (seq !== loadSeq) {
			return
		}
		columns.value = cols
		loading.value = false
		await nextTick()
		bindScroll()
		const v = Number(loc.query.value.v)
		if (v) {
			selection.value = { from: v, to: Math.max(v, Number(loc.query.value.ve) || v) }
			// only the text's own scroller moves (scrollIntoView would also slide the tab's
			// windows sideways on a phone)
			const row = textEl.value?.querySelector(`[data-v="${v}"]`)
			const sc = textEl.value?.closest('.phos-pane__body, #app-content-vue, .app-content')
			if (row && sc) {
				sc.scrollTop += row.getBoundingClientRect().top - sc.getBoundingClientRect().top - sc.clientHeight / 2 + row.offsetHeight / 2
			}
		} else if (Number(loc.query.value.at)) {
			scrollToVerse(Number(loc.query.value.at))
		} else {
			const sc = textEl.value?.closest('.phos-pane__body, #app-content-vue, .app-content')
			if (sc) {
				sc.scrollTop = 0
			}
		}
	} catch (e) {
		if (seq === loadSeq) {
			error.value = e.message
			loading.value = false
		}
	}
}

/** "Ps.22.0-1" → "Ps 22,1" (verse 0 = the psalm title, shown with verse 1) */
function osisLabel(osis) {
	const m = /^([^.]+)\.(\d+)\.(\d+)(?:-(\d+))?$/.exec(osis)
	if (!m) {
		return osis
	}
	const c = Number(m[2])
	const v1 = Number(m[3]) || 1
	const v2 = Number(m[4] || 0)
	return formatRef({ book: m[1], c1: c, v1, c2: c, v2: v2 > v1 ? v2 : 0 }, lang)
}

function column(name, meta, ch) {
	const st = meta?.sourceType || 'OSIS'
	const keep = r => { r.notes.forEach(n => notes.set(n.id, n)); return r }
	const intro = []
	if (ch.bookIntro) {
		const r = keep(render(ch.bookIntro, { sourceType: st }))
		intro.push(...r.headings)
	}
	if (ch.intro) {
		const r = keep(render(ch.intro, { sourceType: st }))
		intro.push(...r.headings)
		if (r.html.replace(/<[^>]+>/g, '').trim()) {
			intro.push(r.html)
		}
	}
	const verses = {}
	for (const [v, text] of Object.entries(ch.verses)) {
		if (ch.links?.[v]) {
			verses[v] = { linkedTo: ch.links[v] }
			continue
		}
		verses[v] = keep(render(text, { sourceType: st }))
		if (ch.refs?.[v]) {
			verses[v].from = osisLabel(ch.refs[v])
		}
		// which notes this verse's html carries (side-notes mode shows them next to it)
		const ids = [...verses[v].html.matchAll(/data-note="([^"]+)"/g)].map(m => m[1])
		if (ids.length) {
			verses[v].noteIds = ids
		}
	}
	return { module: name, rtl: meta?.direction === 'RtoL', intro, verses }
}

watch(() => [moduleName.value, book.value, chapter.value, parallelNames.value.join(','), loc.query.value.v, loc.query.value.at, modules.value.length], load, { immediate: true })

// ---------- bookmarks in this chapter ----------

const chapterBookmarks = computed(() => book.value ? bookmarksIn(book.value, chapter.value, moduleName.value) : [])
const noteVerses = computed(() => new Set(chapterBookmarks.value.filter(b => b.noteMd || b.noteHtml).map(b => b.vStart)))
const syntaxVerses = computed(() => book.value
	? new Set(verseNumbers.value.filter(v => syntaxDiagramFor(`${book.value}.${chapter.value}.${v}`)))
	: new Set())

/** study-project pericopes starting in this chapter: first verse → [project] (the ▣ marks) */
const projectMarks = computed(() => {
	const m = new Map()
	if (isCommentary.value) {
		return m
	}
	for (const bm of chapterBookmarks.value) {
		const p = projectOf(bm)
		if (p) {
			const list = m.get(bm.vStart) || []
			if (!list.some(x => x.uuid === p.uuid)) {
				list.push(p)
			}
			m.set(bm.vStart, list)
		}
	}
	return m
})

/** which notes of a verse go into the margin: footnotes and cross references as switched on */
function sideNoteIds(verse) {
	return (verse?.noteIds || []).filter(id => notes.get(id)?.type === 'xref' ? displayOptions.xrefs : displayOptions.notes)
}

/** places and persons in the text (desktop: unit_geoplaces / unit_persons), loaded once switched on */
const markerData = { geo: true, person: true }
const anatomy = ref(null)
const markersOn = computed(() => displayOptions.geoMarkers || (displayOptions.personMarkers && !isCommentary.value))
const textLang = computed(() => modules.value.find(m => m.name === moduleName.value)?.lang || lang)
watch([markersOn, textLang], async ([on, l]) => {
	anatomy.value = on ? await anatomyFor(l) : null
}, { immediate: true })
const parseHtml = html => new DOMParser().parseFromString(html, 'text/html')
const markedCache = new Map()
function verseHtml(c, v) {
	const html = c.verses[v].html
	const a = anatomy.value
	if (!a || !markersOn.value || !book.value) {
		return html
	}
	const opts = { geo: displayOptions.geoMarkers, person: displayOptions.personMarkers && !isCommentary.value }
	const key = `${c.module}|${book.value}.${chapter.value}.${v}|${opts.geo}|${opts.person}|${html.length}`
	if (!markedCache.has(key)) {
		if (markedCache.size > 2000) {
			markedCache.clear()
		}
		markedCache.set(key, markVerse(html, `${book.value}.${chapter.value}.${v}`, a, { ...opts, parse: parseHtml }))
	}
	return markedCache.get(key)
}

function verseStyle(v) {
	const shown = b => b.labelNames?.length && (displayOptions.projectMarks || !projectOf(b))
	const bm = chapterBookmarks.value.find(b => b.vStart <= v && (b.vEnd || b.vStart) >= v && shown(b))
	if (!bm) {
		return chapterBookmarks.value.some(b => b.vStart <= v && (b.vEnd || b.vStart) >= v)
			? { borderBottom: '2px dotted var(--color-primary-element)' }
			: null
	}
	const label = labels.value.find(l => bm.labelNames.includes(l.name) && l.collection === bm.collection)
	if (!label?.color) {
		return { borderBottom: '2px dotted var(--color-primary-element)' }
	}
	return label.style === 'box'
		? { outline: `2px solid ${label.color}`, borderRadius: '3px' }
		: { background: `color-mix(in srgb, ${label.color} 40%, transparent)`, borderRadius: '3px' }
}

function inSelection(v) {
	return selection.value && v >= selection.value.from && v <= selection.value.to
}

// ---------- interaction ----------

/**
 * Popovers, one entry per kind of marker the renderer tags -- the web analogue of the
 * desktop's single scheme dispatcher (`TForm1.BuildPreviewHTML`, unit1.pas, for
 * strong:/bible:/fn:/geo:/person:/…). Each shows on hover and pins on click; a Bible
 * link's click still goes there (`click`), its hover previews the verses.
 */
const POPOVER_HANDLERS = [
	{
		selector: '[data-geo]',
		show: (el, pinned) => pop.showLoaded(el, async () => placeInfo(await anatomyFor(textLang.value), el.dataset.geo, lang), pinned),
	},
	{
		selector: '[data-person]',
		show: (el, pinned) => pop.showLoaded(el, async () => personInfo(await anatomyFor(textLang.value), el.dataset.person, lang), pinned),
	},
	{
		selector: '[data-note]',
		show: (el, pinned) => { const note = notes.get(el.dataset.note); if (note) { pop.showNote(el, note, pinned) } },
	},
	{
		selector: 'a[data-ref]',
		show: (el, pinned) => pop.showLoaded(el, () => refPreview(el.dataset.ref), pinned),
		click: el => gotoRef(el.dataset.ref),
	},
	{
		selector: 'a.phos-dict',
		show: (el, pinned) => pop.showLoaded(el, () => dictPreview(el.dataset.module, el.dataset.key), pinned),
	},
	{
		selector: '.phos-w',
		test: el => !!(el.dataset.lemma || el.dataset.morph),
		show: (el, pinned) => pop.showStrong(el, el.dataset.lemma || '', pinned),
	},
]

function handlerFor(target) {
	for (const h of POPOVER_HANDLERS) {
		const el = target?.closest?.(h.selector)
		if (el && (!h.test || h.test(el))) {
			return { h, el }
		}
	}
	return null
}

function onTextClick(e) {
	const verseBtn = e.target.closest('[data-verse]')
	if (verseBtn) {
		const v = Number(verseBtn.dataset.verse)
		if (e.shiftKey && selection.value) {
			selection.value = { from: Math.min(selection.value.from, v), to: Math.max(selection.value.to, v) }
		} else {
			selection.value = { from: v, to: v }
		}
		return
	}
	if (hasTextSelection()) {
		return   // the end of a text selection, not a click: the action bar handles it
	}
	const hit = handlerFor(e.target)
	if (hit) {
		e.preventDefault()
		if (hit.h.click) {
			pop.close()
			hit.h.click(hit.el)
		} else {
			hit.h.show(hit.el, true)
		}
		return
	}
	pop.close()
}

function onHover(e) {
	const hit = handlerFor(e.target)
	pop.hover(hit?.el || null, el => hit.h.show(el, false))
}

/** "John.3.16-18" → its verses in this pane's main module (at most 8) */
async function refPreview(ref) {
	const r = parseRef(String(ref).replace(/^[^:]+:/, ''))
	if (!r) {
		return null
	}
	const meta = modules.value.find(m => m.name === moduleName.value)
	const src = isCommentary.value ? defaultBible() : moduleName.value
	const ch = await getChapter(src, r.book, r.c1)
	const from = r.v1 || 1
	const to = Math.min(r.c2 === r.c1 && r.v2 ? r.v2 : (r.v1 ? r.v1 : Object.keys(ch.verses).length), from + 7)
	const parts = []
	for (let v = from; v <= to; v++) {
		if (ch.verses[v]) {
			parts.push(`<sup>${v}</sup> ` + render(ch.verses[v], { sourceType: meta?.sourceType }).html)
		}
	}
	if (!parts.length) {
		return null
	}
	return { title: formatRef(r, lang) + ' · ' + src, html: parts.join(' ') }
}

async function dictPreview(module, key) {
	const e = await getEntry(module, key)
	const meta = modules.value.find(m => m.name === module)
	return { title: key, html: render(e.text, { sourceType: meta?.sourceType }).html }
}

// ---------- marked text: the action bar ----------

const bar = ref(null)   // { x, y, ctx } -- ctx: services/textActions.js

function hasTextSelection() {
	const sel = window.getSelection?.()
	return !!sel && !sel.isCollapsed && !!textEl.value && textEl.value.contains(sel.anchorNode) && sel.toString().trim() !== ''
}

let selTimer = 0
function onSelectionChange() {
	clearTimeout(selTimer)
	selTimer = setTimeout(() => {
		if (!hasTextSelection()) {
			bar.value = null
			return
		}
		const sel = window.getSelection()
		const ctx = selectionContext(sel)
		if (!ctx?.book) {
			bar.value = null
			return
		}
		ctx.module = ctx.module || moduleName.value
		bar.value = { ...barPosition(sel), ctx }
		pop.close()
	}, 200)
}
const hideBar = () => { bar.value = null }
onMounted(() => document.addEventListener('selectionchange', onSelectionChange))
onBeforeUnmount(() => { document.removeEventListener('selectionchange', onSelectionChange); clearTimeout(selTimer) })
watch(() => [book.value, chapter.value, moduleName.value], hideBar)

function onBarAction(id) {
	const ctx = bar.value?.ctx
	if (!ctx) {
		return
	}
	if (!runCommonAction(id, ctx, router)) {
		// bookmark, note, sentence structure: the side panel of the marked verses
		selection.value = { from: ctx.from, to: ctx.to }
	}
	window.getSelection()?.removeAllRanges()
	bar.value = null
}

/** the marked verses in a label's colour: the bookmark of exactly these verses gets the label */
function onHighlight(label) {
	highlightVerses(bar.value?.ctx, label)
	window.getSelection()?.removeAllRanges()
	bar.value = null
}

function gotoRef(ref) {
	const r = parseRef(ref.replace(/^[^:]+:/, ''))
	if (r) {
		go({ book: r.book, chapter: r.c1, v: r.v1 || undefined })
	}
}

/** "Search" on a word popover -- the module search, carrying the word as the query, same
 * route contract SearchView.vue's own query box already produces. */
function searchWord(text) {
	router.push({ name: 'search', query: { q: text, m: moduleName.value } })
}

async function showDict(module, key) {
	try {
		const e = await getEntry(module, key)
		const meta = modules.value.find(m => m.name === module)
		const p = pop.popover.value
		pop.popover.value = { ...(p || { x: 40, y: 80 }), title: key, html: render(e.text, { sourceType: meta?.sourceType }).html, pinned: true }
	} catch {
		// unknown entry: leave the popover as it is
	}
}

/** a passage goes there, anything else is searched in this module */
function gotoInput() {
	const text = refInput.value.trim()
	const r = parseRef(text)
	refError.value = false
	if (r) {
		refInput.value = ''
		gotoOpen.value = false
		go({ book: r.book, chapter: r.c1, v: r.v1 || undefined })
	} else if (text) {
		router.push({ name: 'search', query: { q: text, m: moduleName.value } })
	}
}

// ---------- where the reader is ----------

let scroller = null
let raf = 0
/** where the text starts below what sticks at the top (navigation, column heads) */
function stickyBottom(sc) {
	const root = textEl.value?.closest('.bible')
	const els = [root?.querySelector('.bible__nav'), root?.querySelector('.bible__row--head')].filter(Boolean)
	const b = els.map(el => el.getBoundingClientRect().bottom)
	return b.length ? Math.max(...b) : (sc ? sc.getBoundingClientRect().top : 0)
}

/** the verse at the top, below the sticky navigation */
function scrollToVerse(v) {
	const row = textEl.value?.querySelector(`[data-v="${v}"]`)
	const sc = textEl.value?.closest('.phos-pane__body, #app-content-vue, .app-content')
	if (row && sc) {
		sc.scrollTop += row.getBoundingClientRect().top - stickyBottom(sc) - 4
	}
}

function topVerse() {
	if (!textEl.value || !scroller) {
		return 1
	}
	// the first verse not hidden under the sticky navigation and column heads
	const top = stickyBottom(null)
	for (const row of textEl.value.querySelectorAll('[data-v]')) {
		if (row.getBoundingClientRect().bottom > top + 8) {
			return Number(row.dataset.v)
		}
	}
	return 1
}
function report() {
	raf = 0
	if (book.value) {
		const p = { module: moduleName.value, book: book.value, chapter: chapter.value, verse: selection.value?.from || topVerse() }
		if (!isCommentary.value) {
			rememberPosition(p)
		}
		emit('position', p)
		loc.onPosition?.(p)
	}
}
const onScroll = () => { raf ||= requestAnimationFrame(report) }
function bindScroll() {
	// whichever element scrolls (it differs between Nextcloud versions and layouts: the page,
	// #app-content-vue, or the reader's own pane): scroll events don't bubble, but a capturing
	// listener on the document sees all of them
	if (!scroller) {
		scroller = document
		document.addEventListener('scroll', onScroll, { passive: true, capture: true })
	}
	onScroll()
}
watch(selection, onScroll)
onBeforeUnmount(() => {
	document.removeEventListener('scroll', onScroll, { capture: true })
	cancelAnimationFrame(raf)
})

const onKey = e => {
	if (e.target.closest?.('input, textarea, [contenteditable]')) {
		return
	}
	if (e.key === 'Escape') {
		pop.close()
	} else if (e.key === 'ArrowLeft' && prevChapter.value && e.altKey) {
		go(prevChapter.value)
	} else if (e.key === 'ArrowRight' && nextChapter.value && e.altKey) {
		go(nextChapter.value)
	}
}
onMounted(() => window.addEventListener('keydown', onKey))

// the column heads stick right below the navigation, whose height depends on how it wraps
const rootEl = ref(null)
const navEl = ref(null)
const navH = ref(52)
let navObs = null
watch(navEl, el => {
	navObs?.disconnect()
	if (el && window.ResizeObserver) {
		navObs = new ResizeObserver(() => { navH.value = el.offsetHeight })
		navObs.observe(el)
	}
})
onBeforeUnmount(() => navObs?.disconnect())
onBeforeUnmount(() => window.removeEventListener('keydown', onKey))
</script>

<style scoped lang="scss">
.bible {
	padding: 4px 16px 40px 50px;

	&--pane {
		padding: 0 14px 40px 18px;

		.bible__nav {
			gap: 2px 4px;
		}

		.bible__goto {
			flex: 1 1 120px;
			min-width: 110px;
		}
	}

	&__gotobtn {
		display: none !important;
	}

	// the desktop's verse-select button: the book's picture, "Johannes 3", a drop arrow
	&__refbtn {
		all: unset;
		box-sizing: border-box;
		display: inline-flex;
		align-items: center;
		gap: 6px;
		min-width: 0;
		height: 36px;
		padding: 0 6px 0 4px;
		cursor: pointer;
		border: 2px solid var(--color-border-maxcontrast);
		border-radius: var(--border-radius-large);
		background: var(--color-main-background);

		&:hover,
		&:focus-visible,
		&[aria-expanded="true"] {
			border-color: var(--color-primary-element);
		}

		img {
			width: 24px;
			height: 24px;
			border-radius: 4px;
			flex: none;
		}

		:deep(.icon-vue) {
			min-width: 18px;
			min-height: 18px;
			height: 18px;
			align-self: center;
		}
	}

	&__refbtn-label {
		min-width: 0;
		overflow: hidden;
		white-space: nowrap;
		text-overflow: ellipsis;
		font-weight: bold;
	}

	&__colhead :deep(.v-select.select) {
		min-width: 0;
	}

	&__bar,
	&__nav {
		display: flex;
		flex-wrap: wrap;
		gap: 8px;
		align-items: flex-end;
		margin-bottom: 8px;
	}

	&__nav {
		align-items: center;
		position: sticky;
		top: 0;
		z-index: 2;
		background: var(--color-main-background);
		padding: 4px 0;
	}

	&__goto {
		flex: 1 1 160px;
		max-width: 260px;
		min-width: 140px;
	}

	&__book {
		min-width: 160px;
	}

	&__colhead {
		display: flex;
		align-items: center;
		gap: 2px;
		min-width: 0;
		padding: 2px 0 4px;
	}

	&__colselect {
		flex: 1 1 auto;
		min-width: 0;
		max-width: 420px;
		font-weight: normal;
	}

	&__addcol {
		margin-inline-start: auto;
	}

	&__colhead--toggles &__colselect {
		flex: 0 1 300px;
	}

	&__toggles {
		margin-inline-start: 6px;
	}

	&__projectmark {
		all: unset;
		cursor: pointer;
		margin-inline-start: 6px;
		padding: 0 6px;
		font-size: 0.75em;
		border-radius: 8px;
		color: #fff;
		background: #8064a2;
		vertical-align: middle;
	}

	&__chapter {
		min-width: 90px;
	}

	&__viewopts {
		margin-left: auto;
	}

	&__loading {
		display: flex;
		justify-content: center;
		padding: 40px;
	}

	&__text {
		max-width: 900px;
		font-size: calc(var(--phos-text-size) * var(--phos-zoom, 1));

		&--parallel {
			max-width: none;
		}
	}

	&__row {
		display: grid;
		grid-template-columns: repeat(var(--cols), minmax(0, 1fr));
		gap: 0 24px;
		padding: 1px 4px;
		border-radius: var(--border-radius);
		position: relative;

		&--head {
			position: sticky;
			top: var(--bible-nav-h, 52px);
			background: var(--color-main-background);
			font-weight: bold;
			color: var(--color-text-maxcontrast);
			z-index: 1;
		}

		&--selected {
			background: var(--color-primary-element-light);
		}
	}

	/* desktop: dtChapNum -- a big chapter number floated into the left margin
	   at the chapter's first verse. No effect without that margin (mobile). */
	/* room for it: the text column otherwise starts at the content's edge, which clips it */
	&__text.opts-chapternum {
		padding-inline-start: 50px;
	}

	&__text.opts-chapternum &__row--first::before {
		content: attr(data-chapternum);
		position: absolute;
		left: -46px;
		top: -0.05em;
		font-size: 2.1em;
		font-weight: bold;
		line-height: 1;
		color: var(--color-text-maxcontrast);
	}

	/* right-to-left (Hebrew): into the right margin. `left` on the inline row of the flowing
	   text measures from the row's LAST line box in RTL -- the number landed mid-line behind
	   the verse; `right` measures from the first box, the start of the line. */
	&__text.opts-chapternum[dir='rtl'] &__row--first::before {
		left: auto;
		right: -46px;
	}

	&__sidenotes {
		margin: 2px 0 2px 8px;
		padding-inline-start: 8px;
		border-inline-start: 2px solid var(--color-border);
		font-size: 0.78em;
		color: var(--color-text-maxcontrast);
		float: right;
		// each verse's notes start at max(own verse, end of the previous notes) -- what the desktop's
		// SideNoteScript computes in JS; without it dense notes sat side by side or over each other
		clear: right;
		width: 200px;
	}

	&__sidenote + &__sidenote {
		margin-top: 4px;
	}

	&__text--flow {
		.bible__row {
			display: inline;
			padding: 0;
		}

		.bible__cell {
			display: inline;
		}

		.phos-heading {
			display: block;
		}
	}

	&__vnum {
		all: unset;
		cursor: pointer;
		font-size: 0.7em;
		font-weight: bold;
		vertical-align: super;
		color: var(--color-text-maxcontrast);
		padding: 0 3px 0 2px;

		&:hover,
		&:focus-visible {
			color: var(--color-primary-element);
			text-decoration: underline;
		}
	}

	&__notemark {
		all: unset;
		cursor: pointer;
		margin-left: 4px;
		color: var(--color-primary-element);
	}

	&__syntaxmark {
		all: unset;
		cursor: pointer;
		display: inline-flex;
		vertical-align: middle;
		margin-left: 4px;
		color: var(--color-primary-element);
	}

	&__from {
		font-size: 0.75em;
		color: var(--color-text-maxcontrast);
		margin-right: 4px;

		&::before {
			content: '(';
		}

		&::after {
			content: ')';
		}
	}

	&__linked {
		color: var(--color-text-maxcontrast);
		font-style: italic;
	}

	&__sidebar {
		padding: 0 10px;
	}
}

/* W-8 phones: a compact toolbar, a parallel text under each verse */
@media (max-width: 600px) {
	.bible {
		padding: 4px 10px 32px;

		&--goto &__nav {
			flex-wrap: wrap;
		}

		&__goto {
			flex: 1 1 100%;
			max-width: none;
		}

		&__nav {
			flex-wrap: nowrap;
			gap: 2px;
		}

		&__book {
			min-width: 0 !important;
			flex: 1 1 0;
		}

		&__chapter {
			min-width: 0 !important;
			flex: 0 0 92px;
			width: 92px;
		}

		&__nav > * {
			flex-shrink: 1;
		}

		&__nav > button {
			flex: 0 0 auto;
		}

		/* the browser's own back/forward gesture covers this on a phone */
		&__histnav {
			display: none;
		}

		&__row {
			grid-template-columns: 1fr;

			/* the columns' module choosers side by side, the texts under each other */
			&--head {
				display: flex;
				flex-wrap: wrap;
				gap: 0 6px;
			}
		}

		&__colhead {
			flex: 1 1 140px;
		}

		/* no left margin to float a big chapter number into */
		&__text.opts-chapternum {
			padding-inline-start: 0;
		}

		&__text.opts-chapternum &__row--first::before {
			display: none;
		}

		&__text--parallel &__cell + &__cell {
			margin: 2px 0 6px;
			padding-inline-start: 8px;
			border-inline-start: 3px solid var(--color-border-dark);
			color: var(--color-text-maxcontrast);

			&::before {
				content: attr(data-mod);
				display: block;
				font-weight: bold;
				font-size: 0.78em;
				color: var(--color-text-maxcontrast);
			}
		}

		&__sidenotes {
			float: none;
			width: auto;
			margin: 2px 0 6px 8px;
		}
	}
}

</style>

<!-- a narrow window of a workspace tab: WorkspacePane sets phos-pane--narrow/--tight (not scoped: the class is on an ancestor) -->
<style lang="scss">
/* a narrow window of a workspace tab (WorkspacePane sets the classes) */
.phos-pane--narrow .bible .bible__gotobtn {
	display: inline-flex !important;
}

.phos-pane--narrow .bible__goto {
	display: none;
}

.phos-pane--narrow .bible.bible--goto .bible__goto {
	display: block;
	flex: 1 1 100%;
	max-width: none;
}

.phos-pane--tight .bible .bible__refbtn {
	flex: 1 1 auto;
}

.phos-pane--tight .bible .bible__histnav {
	display: none !important;
}

.phos-pane--tight .bible .bible__nav {
	flex-wrap: nowrap;
}

.phos-pane--tight .bible.bible--goto .bible__nav {
	flex-wrap: wrap;
}
</style>
