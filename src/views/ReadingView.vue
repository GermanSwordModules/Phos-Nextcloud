<template>
	<div class="ws" :class="{ 'ws--lib': libOpen, 'ws--side': sideOpen }">
		<div class="ws__tabs" role="tablist" :aria-label="t('phos', 'Workspaces')">
			<NcButton variant="tertiary"
				class="ws__toggle"
				:pressed="libOpen"
				:aria-label="t('phos', 'Library')"
				:title="t('phos', 'Library')"
				@click="libOpen = !libOpen">
				<template #icon>
					<NcIconSvgWrapper :path="iconLibraryPanel" />
				</template>
			</NcButton>
			<div class="ws__tablist">
				<div v-for="tab in tabs"
					:key="tab.id"
					class="ws__tab"
					:class="{ 'ws__tab--active': tab.id === activeId }"
					role="tab"
					:aria-selected="tab.id === activeId"
					tabindex="0"
					:title="tab.writable ? t('phos', 'Double-click to rename') : t('phos', 'Shared read-only')"
					@click="setActiveTab(tab.id)"
					@keydown.enter="setActiveTab(tab.id)"
					@dblclick="startRename(tab)">
					<input v-if="renaming === tab.id"
						ref="renameInput"
						v-model="renameText"
						class="ws__rename"
						@keydown.enter.stop="finishRename(tab)"
						@keydown.esc="renaming = null"
						@blur="finishRename(tab)">
					<span v-else class="ws__tabname">{{ tab.name }}</span>
					<button v-if="tabs.length > 1 && tab.writable && renaming !== tab.id"
						type="button"
						class="ws__tabclose"
						:aria-label="t('phos', 'Close workspace {name}', { name: tab.name })"
						:title="t('phos', 'Close workspace (on all devices)')"
						@click.stop="askClose(tab)">
						×
					</button>
				</div>
				<NcButton variant="tertiary"
					:aria-label="t('phos', 'New workspace')"
					:title="t('phos', 'New workspace')"
					@click="newTab">
					<template #icon>
						<NcIconSvgWrapper :path="iconNewTab" />
					</template>
				</NcButton>
			</div>
			<NcButton variant="tertiary"
				class="ws__toggle"
				:pressed="sideOpen"
				:aria-label="t('phos', 'Bible reading: plan, commentary, sermons')"
				:title="t('phos', 'Bible reading: plan, commentary, sermons')"
				@click="sideOpen = !sideOpen">
				<template #icon>
					<NcIconSvgWrapper :path="iconSidePanel" />
				</template>
			</NcButton>
		</div>

		<div class="ws__main">
			<aside v-if="libOpen" class="ws__lib" :aria-label="t('phos', 'Library')">
				<LibraryView embedded @open="onLibOpen" />
			</aside>

			<div class="ws__panes">
				<NcEmptyContent v-if="!panes.length"
					:name="t('phos', 'This workspace is empty')"
					:description="t('phos', 'Open a module from the library.')">
					<template #action>
						<NcButton @click="openDefaultBible">
							{{ t('phos', 'Open the Bible') }}
						</NcButton>
					</template>
				</NcEmptyContent>
				<WorkspacePane v-for="pane in panes"
					:key="pane.id"
					:pane="pane"
					:focused="pane.id === focusPane?.id"
					:multi="panes.length > 1"
					:routed="pane === routedPane"
					@focus="focus(pane)"
					@close="removePane(activeId, pane.id)"
					@navigate="(loc, push) => onNavigate(pane, loc, push)"
					@back="onBack(pane)"
					@forward="onForward(pane)"
					@position="p => onPosition(pane, p)" />
			</div>

			<aside v-if="sideOpen" class="reading__side" :aria-label="t('phos', 'Bible reading')">
				<section v-if="desktopPositions.length" class="reading__section">
					<h3>{{ t('phos', 'Continue reading') }}</h3>
					<ContinueReading :bible="routedPane?.loc.params.module || defaultBible()" />
				</section>
				<section class="reading__section">
					<h3>{{ t('phos', 'Reading plan') }}</h3>
					<ReadingPlan compact @open="openPassage" />
				</section>
				<section class="reading__section">
					<h3>{{ t('phos', 'Commentary') }}</h3>
					<CommentaryTeaser :book="pos?.book" :chapter="pos?.chapter || 1" :verse="pos?.verse || 1" @ref="openRef" />
				</section>
				<section v-show="mediaCount" class="reading__section">
					<h3>{{ t('phos', 'Pictures and maps') }}</h3>
					<MediaTiles :book="pos?.book" :chapter="pos?.chapter || 1" @count="n => mediaCount = n" />
				</section>
				<section class="reading__section">
					<h3>{{ t('phos', 'Sermons') }}</h3>
					<SermonList :book="pos?.book" :chapter="pos?.chapter || 1" @open="openPassage" />
				</section>
			</aside>
		</div>
	</div>
</template>

<script setup>
import { computed, nextTick, reactive, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { t } from '@nextcloud/l10n'
import NcButton from '@nextcloud/vue/components/NcButton'
import NcEmptyContent from '@nextcloud/vue/components/NcEmptyContent'
import NcIconSvgWrapper from '@nextcloud/vue/components/NcIconSvgWrapper'
import WorkspacePane from '../components/WorkspacePane.vue'
import LibraryView from './LibraryView.vue'
import ReadingPlan from '../components/ReadingPlan.vue'
import CommentaryTeaser from '../components/CommentaryTeaser.vue'
import SermonList from '../components/SermonList.vue'
import ContinueReading from '../components/ContinueReading.vue'
import MediaTiles from '../components/MediaTiles.vue'
import { parseRef } from '../bible/books.js'
import { defaultBible, desktopPositions, prefs } from '../services/phos.js'
import {
	tabs, tabState, activeTabId, setActiveTab, activeRev, addTab, renameTab, closeTab,
	addPane, removePane, openInTab, setPaneLoc, saveTab, familyOf, pendingOpen,
} from '../services/workspaces.js'
import * as I from '../icons.js'

/**
 * The reading view, like the desktop's main window: the workspaces as tabs (synced
 * with Phos Desktop and the phones), each with its windows side by side; the library
 * on the left opens modules into the active tab; on the right what belongs to the
 * passage being read (reading plan, commentaries on the verse, pictures, sermons).
 *
 * The URL (/read/<module>/<book>/<chapter>) is the place of the tab's Bible window
 * (the focused one, else the first): links, the browser's back/forward and bookmarks
 * of the address work as before; the other windows keep their place in the workspace.
 */
const route = useRoute()
const router = useRouter()
const iconNewTab = I.iconNewTab
const iconSidePanel = I.iconSidePanel
const iconLibraryPanel = I.iconLibraryPanel

// small screens: library and side panel slide over the text, closed at the start; otherwise
// as last left, at first open only where the text keeps enough room beside them
const narrow = window.matchMedia?.('(max-width: 900px)').matches
const wide = w => (window.innerWidth || 0) >= w
const libOpen = ref(!narrow && prefs.get('wsLibrary', wide(1600)))
// the Bible-reading extras (continue reading, plan, commentary …) only when asked for
const sideOpen = ref(!narrow && prefs.get('wsSidePanel', false))
watch(libOpen, v => { prefs.set('wsLibrary', v); if (v && narrow) { sideOpen.value = false } })
watch(sideOpen, v => { prefs.set('wsSidePanel', v); if (v && narrow) { libOpen.value = false } })

// ---------- tabs ----------

if (!tabs.value.length) {
	addTab(null, t('phos', 'Bible'), { persist: false })
}
const activeId = computed(() => { void activeRev.n; return activeTabId() })
const activeTab = computed(() => tabs.value.find(x => x.id === activeId.value) || null)
const ws = computed(() => activeTab.value ? tabState(activeTab.value) : null)
const panes = computed(() => ws.value?.panes || [])
const focusPane = computed(() => panes.value.find(p => p.id === ws.value?.focus) || panes.value[0] || null)
/** the window the URL stands for */
const routedPane = computed(() => {
	const f = focusPane.value
	return f?.loc.name === 'bible' ? f : panes.value.find(p => p.loc.name === 'bible') || null
})

function focus(pane) {
	if (ws.value && ws.value.focus !== pane.id) {
		ws.value.focus = pane.id
	}
}

function newTab() {
	const p = routedPane.value?.loc
	addTab(p ? { name: 'bible', params: { ...p.params }, query: {} } : null)
}

const renaming = ref(null)
const renameText = ref('')
const renameInput = ref(null)
function startRename(tab) {
	if (!tab.writable) {
		return
	}
	renaming.value = tab.id
	renameText.value = tab.name
	nextTick(() => { const el = [renameInput.value].flat()[0]; el?.focus(); el?.select() })
}
function finishRename(tab) {
	if (renaming.value === tab.id) {
		renaming.value = null
		if (renameText.value.trim() && renameText.value.trim() !== tab.name) {
			renameTab(tab.id, renameText.value)
		}
	}
}
function askClose(tab) {
	// eslint-disable-next-line no-alert -- one plain yes/no, like the desktop's
	if (window.confirm(t('phos', 'Close the workspace “{name}”? It is removed on all your devices.', { name: tab.name }))) {
		closeTab(tab.id)
	}
}

// ---------- URL ↔ the Bible window ----------

const MODULE_ROUTES = new Set(['bible', 'commentary', 'book', 'dict', 'ebooks', 'read'])
const clean = q => Object.fromEntries(['p', 'v', 'at'].filter(k => q?.[k] !== undefined && q[k] !== '' && q[k] !== null).map(k => [k, String(q[k])]))
const urlOf = loc => ({
	name: 'read',
	params: Object.fromEntries(['module', 'book', 'chapter'].filter(k => loc.params[k]).map(k => [k, String(loc.params[k])])),
	query: clean(loc.query),
})
const sig = u => JSON.stringify([u.params.module || '', u.params.book || '', u.params.chapter || '', u.query])
const routeUrl = () => urlOf({ params: route.params, query: route.query })

watch(() => route.fullPath, () => {
	if (route.name !== 'read') {
		return
	}
	if (route.query.lib) {
		libOpen.value = true
		router.replace({ name: 'read', params: route.params, query: clean(route.query) })
		return
	}
	const want = routeUrl()
	const rp = routedPane.value
	if (!want.params.module) {
		if (rp) {
			router.replace(urlOf(rp.loc))
		}
		return
	}
	const loc = { name: 'bible', params: want.params, query: want.query }
	if (!rp) {
		openInTab(activeId.value, loc)
	} else if (sig(urlOf(rp.loc)) !== sig(want)) {
		setPaneLoc(activeId.value, rp, loc, { history: false })
	}
}, { immediate: true })

// a window moved by the workspace itself (library, tab switch, another device) → the URL
watch(() => routedPane.value && sig(urlOf(routedPane.value.loc)), s => {
	if (s && route.name === 'read' && s !== sig(routeUrl())) {
		router.replace(urlOf(routedPane.value.loc))
	}
})

/** what a window asks for: its own kind stays in it, anything else goes where the tab puts it */
function onNavigate(pane, loc, push) {
	if (!MODULE_ROUTES.has(loc.name)) {
		router.push(loc)
		return
	}
	if (loc.name === 'read') {
		loc = { ...loc, name: 'bible' }
	}
	if (loc.name !== pane.loc.name) {
		openInTab(activeId.value, loc, { from: pane.id })
		return
	}
	if (pane === routedPane.value) {
		push ? router.push(urlOf(loc)) : router.replace(urlOf(loc))
		return
	}
	setPaneLoc(activeId.value, pane, loc, { history: push })
}

function onBack(pane) {
	if (pane === routedPane.value) {
		router.back()
	} else if (pane.hist.length) {
		pane.fwd.push(pane.loc)
		pane.loc = pane.hist.pop()
		saveTab(activeId.value)
	}
}
function onForward(pane) {
	if (pane === routedPane.value) {
		router.forward()
	} else if (pane.fwd.length) {
		pane.hist.push(pane.loc)
		pane.loc = pane.fwd.pop()
		saveTab(activeId.value)
	}
}

// ---------- the verse being read ----------

const positions = reactive({})
function onPosition(pane, p) {
	positions[pane.id] = p
	if (familyOf(pane.loc.name) === 'text' && pane.verse !== p.verse) {
		pane.verse = p.verse
		saveTab(activeId.value)
	}
}
const pos = computed(() => {
	const f = focusPane.value
	const p = f && positions[f.id]
	return p && f.loc.name === 'bible' ? p : (routedPane.value && positions[routedPane.value.id]) || p || null
})
const mediaCount = ref(0)

// ---------- opening things ----------

/** the library's click: here / as a column / beside / in a new tab */
function onLibOpen(loc, mode) {
	const at = routedPane.value?.loc.params
	if (familyOf(loc.name) === 'text' && at?.book) {
		loc = { ...loc, params: { ...loc.params, book: at.book, chapter: at.chapter } }
	}
	if (mode === 'tab') {
		addTab(loc)
	} else {
		openInTab(activeId.value, loc, { mode })
	}
	if (narrow) {
		libOpen.value = false
	}
}

function openDefaultBible() {
	addPane(activeId.value, { name: 'bible', params: { module: defaultBible() }, query: {} })
}

function openPassage(p) {
	const module = routedPane.value?.loc.params.module || defaultBible()
	const loc = { name: 'bible', params: { module, book: p.book, chapter: p.c1 }, query: p.v1 ? { v: p.v1 } : {} }
	if (narrow) {
		sideOpen.value = false
	}
	if (routedPane.value) {
		router.push(urlOf(loc))
	} else {
		openInTab(activeId.value, loc)
	}
}

function openRef(ref) {
	const p = parseRef(ref.replace(/^[^:]+:/, ''))
	if (p) {
		openPassage(p)
	}
}

// a module route asked for from anywhere (router.js hands it over): into the active tab
watch(() => pendingOpen.value, o => {
	if (o) {
		pendingOpen.value = null
		openInTab(activeId.value, o)
	}
}, { immediate: true })
</script>

<style scoped lang="scss">
.ws {
	display: flex;
	flex-direction: column;
	height: calc(100dvh - var(--header-height, 50px) - 2 * var(--body-container-margin, 0px));
	min-height: 0;

	&__tabs {
		display: flex;
		align-items: center;
		gap: 4px;
		padding: 4px 6px 0;
		/* clears Nextcloud's navigation toggle (top left of the app content) */
		padding-inline-start: 50px;
		border-bottom: 1px solid var(--color-border);
		background: var(--color-main-background);
	}

	&__tablist {
		display: flex;
		align-items: flex-end;
		gap: 2px;
		flex: 1;
		min-width: 0;
		overflow-x: auto;
		scrollbar-width: thin;
	}

	&__tab {
		display: flex;
		align-items: center;
		gap: 4px;
		max-width: 220px;
		padding: 6px 6px 6px 12px;
		border: 1px solid transparent;
		border-bottom: none;
		border-radius: var(--border-radius-large, 10px) var(--border-radius-large, 10px) 0 0;
		cursor: pointer;
		white-space: nowrap;
		color: var(--color-text-maxcontrast);
		user-select: none;

		&:hover {
			background: var(--color-background-hover);
		}

		&--active {
			color: var(--color-main-text);
			font-weight: bold;
			background: var(--color-main-background);
			border-color: var(--color-border);
			margin-bottom: -1px;
			padding-bottom: 7px;
			box-shadow: inset 0 3px 0 var(--color-primary-element);
		}
	}

	&__tabname {
		overflow: hidden;
		text-overflow: ellipsis;
	}

	&__tabclose {
		all: unset;
		width: 20px;
		height: 20px;
		line-height: 20px;
		text-align: center;
		border-radius: 50%;
		cursor: pointer;
		opacity: 0;
		font-weight: normal;

		&:hover,
		&:focus-visible {
			background: var(--color-background-dark);
		}
	}

	&__tab:hover &__tabclose,
	&__tab--active &__tabclose,
	&__tabclose:focus-visible {
		opacity: 1;
	}

	&__rename {
		width: 140px;
		min-height: 28px;
		margin: 0;
	}

	&__main {
		flex: 1;
		display: flex;
		min-height: 0;
	}

	&__lib {
		flex: 0 0 280px;
		width: 280px;
		overflow-y: auto;
		border-right: 1px solid var(--color-border);
		background: var(--color-main-background);
	}

	&__panes {
		flex: 1;
		display: flex;
		min-width: 0;
		min-height: 0;
		overflow-x: auto;
	}
}

.reading__side {
	flex: 0 0 360px;
	width: 360px;
	overflow-y: auto;
	padding: 12px 16px 24px;
	border-left: 1px solid var(--color-border);
	box-sizing: border-box;
	background: var(--color-main-background);
}

.reading__section {
	margin-bottom: 20px;

	h3 {
		font-size: 1.1em;
		font-weight: bold;
		margin: 0 0 8px;
	}
}

/* the windows of a tab inside: their bars wrap instead of pushing the text out */
.ws__panes :deep(.phos-page) {
	padding-top: 8px;
}

.ws__panes :deep(.ebooks__viewer),
.ws__panes :deep(.ebooks__pdf) {
	height: calc(100% - 70px);
	min-height: 300px;
}

@media (max-width: 1300px) {
	.reading__side {
		flex-basis: 300px;
		width: 300px;
	}
}

/* phones and small windows: one window at a time (swipe), library and side panel over the text */
@media (max-width: 900px) {
	.ws__lib,
	.reading__side {
		position: absolute;
		top: 0;
		bottom: 0;
		z-index: 20;
		width: min(340px, 92vw);
		box-shadow: 0 0 12px var(--color-box-shadow);
	}

	.ws__lib {
		left: 0;
	}

	.reading__side {
		right: 0;
	}

	.ws__main {
		position: relative;
	}

	.ws__panes {
		scroll-snap-type: x mandatory;

		> :deep(.phos-pane) {
			flex: 0 0 100% !important;
			scroll-snap-align: start;
		}
	}
}
</style>
