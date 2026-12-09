<template>
	<div v-if="state !== 'none'" class="syn-panel" :class="{ 'syn-panel--full': full }">
		<div v-if="!full" class="syn-panel__head">
			<h4>{{ t('phos', 'Sentence structure') }}</h4>
			<NcButton v-if="state === 'saved'" variant="tertiary" size="small" @click="emit('open', osis)">
				{{ t('phos', 'Open in the syntax tool') }}
			</NcButton>
		</div>
		<div v-if="full && state === 'data'" class="syn-panel__modes" role="toolbar" :aria-label="t('phos', 'Sentence structure')">
			<button v-for="m in MODES"
				:key="m.id"
				type="button"
				class="syn-panel__mode"
				:class="{ 'syn-panel__mode--on': mode === m.id }"
				:aria-pressed="mode === m.id ? 'true' : 'false'"
				@click="setMode(m.id)">
				{{ m.label }}
			</button>
			<span class="syn-panel__spacer" />
			<NcButton variant="tertiary" size="small" @click="exportAs('svg')">
				SVG
			</NcButton>
			<NcButton variant="tertiary" size="small" @click="exportAs('png')">
				PNG
			</NcButton>
		</div>
		<DataPackPrompt v-if="showPrompt" :compact="!full" />
		<p v-if="state === 'saved'" class="syn-panel__hint">
			{{ t('phos', 'Your saved diagram -- edit it in the syntax tool.') }}
		</p>
		<p v-if="savedNote" class="syn-panel__hint syn-panel__hint--ok" role="status">
			{{ savedNote }}
		</p>
		<NcLoadingIcon v-if="state === 'loading'" :size="20" />
		<iframe v-if="state !== 'nopack'"
			v-show="state !== 'loading'"
			:key="osis + '|' + full"
			ref="frame"
			class="syn-panel__frame"
			:style="full ? { '--syn-h': frameH + 'px' } : null"
			:src="frameUrl"
			:title="t('phos', 'Sentence structure')"
			@load="onFrameLoad" />
	</div>
</template>

<script setup>
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { t } from '@nextcloud/l10n'
import { generateUrl } from '@nextcloud/router'
import NcButton from '@nextcloud/vue/components/NcButton'
import NcLoadingIcon from '@nextcloud/vue/components/NcLoadingIcon'
import { lang, prefs, readerTheme, syntaxDiagramFor } from '../services/phos.js'
import { saveSyntaxDiagram, syntaxOf } from '../services/syntax.js'
import { dataPacks, loadDataPacks, onPackInstalled, packMissing } from '../services/datapacks.js'
import DataPackPrompt from './DataPackPrompt.vue'
import { syntaxLabels } from '../syntax/labels.js'

/**
 * The sentence structure of one verse in the shared syntax bundle (BVC web/syntax/): Macula
 * tree, clause blocks, Reed-Kellogg and the free, editable diagram, as the desktop's syntax
 * tool (unit_syntaxview.pas). `full`: the tool page (all four modes, saving, export);
 * otherwise the small embedded view of the verse panel with "open in the syntax tool".
 * A verse without Macula data still shows a diagram saved on the desktop, read-only.
 */
const props = defineProps({
	osis: { type: String, required: true },
	full: { type: Boolean, default: false },
})
const emit = defineEmits(['data', 'open', 'word'])

const MODES = [
	{ id: 'tree', label: t('phos', 'Tree') },
	{ id: 'blocks', label: t('phos', 'Blocks') },
	{ id: 'rk', label: 'Reed-Kellogg' },
	{ id: 'free', label: t('phos', 'Free') },
]

const frameUrl = generateUrl('/apps/phos/syntax-bundle/syntax.html')
const frame = ref(null)
const data = ref(null)
const loading = ref(true)
const mode = ref(prefs.get('syntaxMode', 'tree'))
const savedNote = ref('')
const saved = computed(() => syntaxDiagramFor(props.osis))

/**
 * 'loading' | 'data' (Macula tree) | 'saved' (only a desktop diagram) | 'nopack' (the Macula
 * data pack is not on the server yet: DataPackPrompt; in the verse panel only for admins) | 'none'
 */
const state = computed(() => {
	if (loading.value) {
		return 'loading'
	}
	// the verse panel shows a diagram of one's own first, the tool page the tree data
	if (saved.value && (!props.full || !data.value)) {
		return 'saved'
	}
	if (!data.value && packMissing('syntax') && (props.full || dataPacks.canManage)) {
		return 'nopack'
	}
	return data.value ? 'data' : 'none'
})

// the tool page offers the download also above a diagram of one's own
const showPrompt = computed(() => state.value === 'nopack'
	|| (props.full && state.value === 'saved' && !data.value && packMissing('syntax')))

async function fetchData() {
	loading.value = true
	savedNote.value = ''
	try {
		await loadDataPacks()
		data.value = await syntaxOf(props.osis)
	} catch {
		data.value = null
	}
	loading.value = false
	emit('data', data.value)
}
watch(() => props.osis, fetchData, { immediate: true })
// (not the prompt's event: the prompt is gone as soon as the pack counts as installed)
onBeforeUnmount(onPackInstalled(() => fetchData()))

function dark() {
	const th = readerTheme()
	if (th === 'dark') {
		return true
	}
	if (th === 'light' || th === 'sepia') {
		return false
	}
	const bg = getComputedStyle(document.body).getPropertyValue('--color-main-background').trim()
	const m = /^#?([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})/i.exec(bg)
	return m ? (parseInt(m[1], 16) + parseInt(m[2], 16) + parseInt(m[3], 16)) / 3 < 128 : false
}

function download(name, blob) {
	const a = document.createElement('a')
	a.href = URL.createObjectURL(blob)
	a.download = name
	a.click()
	setTimeout(() => URL.revokeObjectURL(a.href), 2000)
}

/** what the bundle reports (its `bvcMsg` channel, desktop: TBVCHtmlView messages) */
function onMsg(ch, p) {
	switch (ch) {
	case 'syntax.save':
		try {
			saveSyntaxDiagram(props.osis, JSON.parse(p))
			savedNote.value = t('phos', 'Diagram saved -- it reaches your other devices with the next sync.')
		} catch {
			savedNote.value = ''
		}
		break
	case 'syntax.svg':
		download(`${props.osis}.svg`, new Blob([p], { type: 'image/svg+xml' }))
		break
	case 'syntax.png':
		if (p) {
			download(`${props.osis}.png`, new Blob([Uint8Array.from(atob(p), c => c.charCodeAt(0))], { type: 'image/png' }))
		}
		break
	case 'syntax.mode':
		mode.value = p
		prefs.set('syntaxMode', p)
		break
	case 'syntax.open':
		emit('open', props.osis)
		break
	case 'syntax.word':
		try {
			emit('word', JSON.parse(p))
		} catch {
			// not a word
		}
		break
	}
}

function onFrameLoad() {
	const win = frame.value?.contentWindow
	if (!win?.PhosSyntax || state.value === 'loading' || state.value === 'nopack') {
		return
	}
	win.bvcMsg = onMsg
	if (dark()) {
		win.document.documentElement.setAttribute('data-theme', 'dark')
	}
	const readOnly = state.value === 'saved'
	win.PhosSyntax.load({
		data: data.value || { sentences: [] },
		labels: syntaxLabels(lang),
		mode: readOnly ? 'free' : (props.full ? mode.value : (mode.value === 'free' ? 'tree' : mode.value)),
		saved: saved.value,
		opts: readOnly
			? { readOnly: true, maxH: 480 }
			: props.full ? { maxH: 4000 } : { embed: true, toolLink: true, maxH: 420 },
	})
}
// the data came after the frame: hand it over now
watch(state, s => {
	if (s !== 'loading') {
		onFrameLoad()
	}
})

function setMode(m) {
	mode.value = m
	prefs.set('syntaxMode', m)
	frame.value?.contentWindow?.PhosSyntax?.mode(m)
}

function exportAs(kind) {
	const S = frame.value?.contentWindow?.PhosSyntax
	if (kind === 'svg') {
		S?.exportSvg()
	} else {
		S?.exportPng()
	}
}

// the tool page: the frame fills the window
const frameH = ref(600)
function fit() {
	const top = frame.value?.getBoundingClientRect().top || 0
	frameH.value = Math.max(360, window.innerHeight - top - 16)
}
onMounted(() => {
	if (props.full) {
		window.addEventListener('resize', fit)
		setTimeout(fit, 0)
	}
})
onBeforeUnmount(() => window.removeEventListener('resize', fit))
watch(state, () => props.full && setTimeout(fit, 0))
</script>

<style scoped lang="scss">
.syn-panel {
	border-bottom: 1px solid var(--color-border);
	padding-bottom: 12px;
	margin-bottom: 16px;

	&--full {
		border: 0;
		margin: 0;
		padding: 0;
	}

	&__head {
		display: flex;
		align-items: center;
		justify-content: space-between;
	}

	h4 {
		margin: 0 0 2px;
		font-size: 1em;
		font-weight: bold;
		color: var(--color-text-maxcontrast);
	}

	&__modes {
		display: flex;
		gap: 4px;
		align-items: center;
		flex-wrap: wrap;
		margin-bottom: 6px;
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

	&__spacer {
		flex: 1;
	}

	&__hint {
		margin: 0 0 6px;
		font-size: 0.85em;
		color: var(--color-text-maxcontrast);

		&--ok {
			color: var(--color-success-text, var(--color-success));
		}
	}

	&__frame {
		width: 100%;
		min-height: 180px;
		border: 0;
		display: block;
	}

	/* the bundle sizes its frame to the content (fitFrame); the tool page fills the window */
	&--full &__frame {
		height: var(--syn-h) !important;
	}
}
</style>
