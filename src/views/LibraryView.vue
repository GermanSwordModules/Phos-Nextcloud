<template>
	<div class="library" :class="embedded ? 'library--embedded' : 'phos-page'">
		<div class="library__head">
			<h2 v-if="!embedded">{{ t('phos', 'Library') }}</h2>
			<NcTextField v-model="filter"
				class="library__filter"
				:label="t('phos', 'Filter')"
				:show-trailing-button="!!filter"
				trailing-button-icon="close"
				@trailing-button-click="filter = ''" />
		</div>
		<NcEmptyContent v-if="!tree.length"
			:name="filter ? t('phos', 'No module matches') : t('phos', 'No module on the server yet')"
			:description="filter ? '' : t('phos', 'Modules appear here once you store them online in Phos Desktop (library → right-click a module → “Online speichern (Nextcloud)”).')" />
		<ul v-else class="library__tree" role="tree">
			<li v-for="g in tree" :key="g.id" role="treeitem" :aria-expanded="isOpen(g.id)">
				<button type="button" class="library__node library__node--group" @click="toggle(g.id)">
					<NcIconSvgWrapper :path="isOpen(g.id) ? iconDown : iconNext" :size="18" />
					<NcIconSvgWrapper :path="g.icon" :size="20" />
					<span>{{ g.label }}</span>
					<span class="library__count">{{ g.count }}</span>
				</button>
				<ul v-if="isOpen(g.id)" role="group">
					<li v-for="l in g.langs" :key="l.id" role="treeitem" :aria-expanded="isOpen(l.id)">
						<button type="button" class="library__node library__node--lang" @click="toggle(l.id)">
							<NcIconSvgWrapper :path="isOpen(l.id) ? iconDown : iconNext" :size="18" />
							<span>{{ l.label }}</span>
							<span class="library__count">{{ l.modules.length }}</span>
						</button>
						<ul v-if="isOpen(l.id)" role="group">
							<li v-for="m in l.modules" :key="m.name" role="treeitem" class="library__modrow">
								<component :is="rowTag(m)"
									v-bind="rowAttrs(m)"
									class="library__node library__node--module"
									:class="{ 'library__node--off': m.locked || !m.route, 'library__node--local': m.localOnly }"
									:title="m.localOnly ? t('phos', 'Only on {device}, not stored online — in Phos Desktop: right-click → “Online speichern (Nextcloud)”', { device: m.devices.join(', ') || 'Desktop' }) : m.locked ? t('phos', 'Ciphered: the key is not on the server yet') : m.name"
									@click="m.route && !m.locked && embedded && emit('open', m.route, 'here')">
									<NcIconSvgWrapper v-if="m.locked" :path="iconLock" :size="16" />
									<span class="library__desc">{{ m.description || m.name }}</span>
									<span v-if="m.description && m.description !== m.name && !embedded" class="library__name">{{ m.name }}</span>
									<NcIconSvgWrapper v-if="m.shared" :path="iconPerson" :size="16" :title="t('phos', 'Shared with you')" />
									<span v-if="m.localOnly" class="library__local">{{ t('phos', 'only on {device}', { device: m.devices.join(', ') || 'Desktop' }) }}</span>
								</component>
								<template v-if="embedded && m.route && !m.locked">
									<NcButton variant="tertiary"
										size="small"
										class="library__act"
										:aria-label="besideLabel(m)"
										:title="besideLabel(m)"
										@click="emit('open', m.route, m.route.name === 'bible' || m.route.name === 'commentary' ? 'column' : 'pane')">
										<template #icon>
											<NcIconSvgWrapper :path="iconAddColumn" :size="16" />
										</template>
									</NcButton>
									<NcButton variant="tertiary"
										size="small"
										class="library__act"
										:aria-label="t('phos', 'Open in a new tab')"
										:title="t('phos', 'Open in a new tab')"
										@click="emit('open', m.route, 'tab')">
										<template #icon>
											<NcIconSvgWrapper :path="iconNewTab" :size="16" />
										</template>
									</NcButton>
								</template>
								<ShareButton v-else-if="!m.localOnly && m.collection && isMine(m.collection)"
									compact
									type="module"
									:record-key="'module:' + m.name"
									:collection="m.collection"
									:title="m.description || m.name" />
							</li>
						</ul>
					</li>
				</ul>
				<!-- e-books have no language level (book.conf carries none) -->
				<ul v-if="isOpen(g.id) && g.items" role="group">
					<li v-for="m in g.items" :key="m.name" role="treeitem" class="library__modrow">
						<component :is="rowTag(m)"
							v-bind="rowAttrs(m)"
							class="library__node library__node--module library__node--flat"
							:title="m.name"
							@click="embedded && emit('open', m.route, 'here')">
							<span class="library__desc">{{ m.description }}</span>
							<span class="library__name">{{ m.format }}</span>
						</component>
						<template v-if="embedded">
							<NcButton variant="tertiary"
								size="small"
								class="library__act"
								:aria-label="t('phos', 'Open next to the active window')"
								:title="t('phos', 'Open next to the active window')"
								@click="emit('open', m.route, 'pane')">
								<template #icon>
									<NcIconSvgWrapper :path="iconAddColumn" :size="16" />
								</template>
							</NcButton>
							<NcButton variant="tertiary"
								size="small"
								class="library__act"
								:aria-label="t('phos', 'Open in a new tab')"
								:title="t('phos', 'Open in a new tab')"
								@click="emit('open', m.route, 'tab')">
								<template #icon>
									<NcIconSvgWrapper :path="iconNewTab" :size="16" />
								</template>
							</NcButton>
						</template>
					</li>
				</ul>
			</li>
		</ul>
	</div>
</template>

<script setup>
import { computed, reactive, ref, watch } from 'vue'
import { t } from '@nextcloud/l10n'
import NcTextField from '@nextcloud/vue/components/NcTextField'
import NcEmptyContent from '@nextcloud/vue/components/NcEmptyContent'
import NcIconSvgWrapper from '@nextcloud/vue/components/NcIconSvgWrapper'
import { modules, localOnlyModules, state, prefs, lang, LIBRARY_GROUPS, libraryGroup, moduleRoute } from '../services/phos.js'
import * as I from '../icons.js'
import { isMine } from '../services/share.js'
import ShareButton from '../components/ShareButton.vue'
import NcButton from '@nextcloud/vue/components/NcButton'
import { ebooks, ebookInfo } from '../services/docs.js'

/**
 * embedded: the library beside the workspace tabs (ReadingView) -- a click opens the
 * module in the active tab, the row's buttons next to the active window or in a new tab
 * (`open`, a location + 'here' | 'column' | 'pane' | 'tab'). Standalone rows are links.
 */
const props = defineProps({ embedded: { type: Boolean, default: false } })
const emit = defineEmits(['open'])
const iconAddColumn = I.iconAddColumn
const iconNewTab = I.iconNewTab
const rowTag = m => !m.route || m.locked ? 'span' : props.embedded ? 'button' : 'router-link'
const rowAttrs = m => !m.route || m.locked ? {} : props.embedded ? { type: 'button' } : { to: m.route }
const besideLabel = m => m.route.name === 'bible' || m.route.name === 'commentary'
	? t('phos', 'Add as a column of the active window')
	: t('phos', 'Open next to the active window')

const ebookTitles = reactive({})
watch(ebooks, list => {
	for (const b of list) {
		if (!(b.key in ebookTitles)) {
			ebookTitles[b.key] = ''
			ebookInfo(b).then(i => { ebookTitles[b.key] = i.Title || '' })
		}
	}
}, { immediate: true })

/**
 * The library like the desktop's tree: group → language → module. Reading
 * plans live on their own page, as on the desktop.
 */
const iconDown = I.iconExpand
const iconNext = I.iconNext
const iconLock = I.iconLock
const iconPerson = I.iconPerson

const GROUPS = {
	bible: { label: t('phos', 'Bible'), icon: I.iconBible },
	commentary: { label: t('phos', 'Commentaries'), icon: I.iconCommentary },
	book: { label: t('phos', 'Books'), icon: I.iconBook },
	dictionary: { label: t('phos', 'Lexicons and dictionaries'), icon: I.iconDictionary },
	map: { label: t('phos', 'Maps and pictures'), icon: I.iconMap },
	ebook: { label: t('phos', 'E-books'), icon: I.iconEbooks },
}

const filter = ref('')
const open = reactive(new Set(prefs.get('libraryOpen', ['g:bible'])))
watch(open, () => prefs.set('libraryOpen', [...open]), { deep: true })

let names = null
function langName(code) {
	try {
		names ??= new Intl.DisplayNames([lang], { type: 'language' })
		return names.of(code) || code
	} catch {
		return code
	}
}

const tree = computed(() => {
	const f = filter.value.trim().toLowerCase()
	const groups = new Map(LIBRARY_GROUPS.map(id => [id, new Map()]))
	for (const m of [...modules.value, ...localOnlyModules.value]) {
		if (m.readingPlan) {
			continue
		}
		if (f && !`${m.name} ${m.description}`.toLowerCase().includes(f)) {
			continue
		}
		const g = groups.get(libraryGroup(m))
		const code = (m.lang || 'und').split('-')[0]
		if (!g.has(code)) {
			g.set(code, [])
		}
		g.get(code).push(m.localOnly
			? { ...m, route: null, shared: false }
			: { ...m, route: moduleRoute(m), shared: !isMine(m.collection) })
	}
	const out = []
	for (const [id, langs] of groups) {
		if (!langs.size) {
			continue
		}
		const ls = [...langs].map(([code, mods]) => ({
			id: `l:${id}:${code}`,
			label: langName(code),
			own: code === lang.split(/[-_]/)[0],
			modules: mods.sort((a, b) => (a.description || a.name).localeCompare(b.description || b.name, lang)),
		})).sort((a, b) => (b.own - a.own) || a.label.localeCompare(b.label, lang))
		out.push({ id: `g:${id}`, ...GROUPS[id], langs: ls, count: ls.reduce((n, l) => n + l.modules.length, 0) })
	}
	const books = ebooks.value.map(b => ({
		name: b.ref, description: ebookTitles[b.key] || b.ref.replace(/-/g, ' '), format: b.format.toUpperCase(),
		route: { name: 'ebooks', params: { ref: b.ref }, query: {} },
	})).filter(b => !f || `${b.name} ${b.description}`.toLowerCase().includes(f))
		.sort((a, b) => a.description.localeCompare(b.description, lang))
	if (books.length) {
		out.push({ id: 'g:ebook', ...GROUPS.ebook, langs: [], items: books, count: books.length })
	}
	return out
})

// while filtering, everything that matches is shown
const isOpen = id => !!filter.value.trim() || open.has(id)
function toggle(id) {
	open.has(id) ? open.delete(id) : open.add(id)
}
</script>

<style scoped lang="scss">
.library {
	&__head {
		display: flex;
		flex-wrap: wrap;
		align-items: flex-end;
		gap: 16px;
		margin-bottom: 8px;

		h2 {
			margin: 0;
		}
	}

	&__filter {
		max-width: 300px;
	}

	&__tree,
	&__tree ul {
		list-style: none;
		padding: 0;
		margin: 0;
	}

	&__tree ul {
		padding-left: 22px;
	}

	&__node {
		all: unset;
		box-sizing: border-box;
		display: flex;
		align-items: center;
		gap: 6px;
		width: 100%;
		min-height: 34px;
		padding: 2px 8px;
		border-radius: var(--border-radius-element, 8px);
		cursor: pointer;
		color: var(--color-main-text);

		&:hover,
		&:focus-visible {
			background: var(--color-background-hover);
		}

		&--group {
			font-weight: bold;
			font-size: 1.05em;
		}

		&--module {
			padding-left: 30px;
		}

		&--off {
			cursor: default;
			color: var(--color-text-maxcontrast);
		}
	}

	&__modrow {
		display: flex;
		align-items: center;

		> :first-child {
			flex: 1;
			min-width: 0;
		}
	}

	&__node--local {
		opacity: 0.6;
		font-style: italic;
	}

	&__local {
		color: var(--color-text-maxcontrast);
		font-size: 0.85em;
		margin-inline-start: auto;
		white-space: nowrap;
	}

	&__count,
	&__name {
		color: var(--color-text-maxcontrast);
		font-size: 0.9em;
		font-weight: normal;
	}

	&__count {
		margin-left: auto;
	}

	&__desc {
		overflow: hidden;
		text-overflow: ellipsis;
	}

	&__node--flat {
		padding-left: 30px;
	}

	&__act {
		opacity: 0;
	}

	&__modrow:hover &__act,
	&__modrow:focus-within &__act {
		opacity: 1;
	}

	&--embedded {
		padding: 8px 6px 24px;

		.library__head {
			margin-bottom: 4px;
		}

		.library__filter {
			max-width: none;
			flex: 1;
		}

		.library__tree ul {
			padding-left: 12px;
		}

		.library__node {
			min-height: 30px;
		}

		.library__node--module {
			padding-left: 14px;
		}

		.library__desc {
			white-space: nowrap;
		}
	}
}

@media (hover: none) {
	.library__act {
		opacity: 1;
	}
}
</style>
