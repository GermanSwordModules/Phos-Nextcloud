<template>
	<div ref="el" class="phos-toggles" role="toolbar" :aria-label="t('phos', 'Display')">
		<button v-for="b in buttons"
			:key="b.id"
			type="button"
			class="phos-toggles__btn"
			:class="{ 'phos-toggles__btn--on': b.on }"
			:data-toggle="b.id"
			:aria-pressed="b.on ? 'true' : 'false'"
			:aria-label="b.hint"
			:title="b.hint"
			@click="b.flip()">
			{{ b.glyph }}
		</button>
	</div>
</template>

<script setup>
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { t } from '@nextcloud/l10n'
import { displayOptions, setDisplayOption } from '../services/phos.js'

/**
 * The desktop's display-toggle row of a Bible/commentary window (unit_child.pas DISP_TOGGLES,
 * the chrome buttons "a b c", "1 2 3", ¶, H#, H, ⊕, ●, F, ✎, ▣): one button per switch, same
 * glyphs and hints. What does not fit is dropped from the right (still in the View menu),
 * like the desktop's LayoutDispToggles.
 */
const props = defineProps({
	versePerLine: { type: Boolean, default: true },
	/** Bible (true) or commentary: person markers and project marks are Bible-only */
	bible: { type: Boolean, default: true },
	/** which marker kinds have data on this server: { geo, person } */
	markers: { type: Object, default: () => ({}) },
})
const emit = defineEmits(['update:versePerLine'])

const opt = (id, glyph, hint, when = true) => ({
	id, glyph, hint, when, on: !!displayOptions[id], flip: () => setDisplayOption(id, !displayOptions[id]),
})
const buttons = computed(() => [
	opt('xrefs', 'a b c', t('phos', 'Show or hide cross references')),
	opt('notes', '1 2 3', t('phos', 'Show or hide footnotes')),
	{
		id: 'versePerLine', glyph: '¶', hint: t('phos', 'Each verse on its own line (instead of paragraphs)'), when: true,
		on: props.versePerLine, flip: () => emit('update:versePerLine', !props.versePerLine),
	},
	opt('chapterNum', 'H#', t('phos', 'Chapter number in the margin')),
	opt('headings', 'H', t('phos', 'Show or hide the module’s own headings')),
	opt('geoMarkers', '⊕', t('phos', 'Mark places in the text'), !!props.markers.geo),
	opt('personMarkers', '●', t('phos', 'Mark persons in the text'), props.bible && !!props.markers.person),
	opt('sideNotes', 'F', t('phos', 'Footnotes in the margin instead of inline')),
	opt('noteMarkers', '✎', t('phos', 'Mark my notes in the text')),
	opt('projectMarks', '▣', t('phos', 'Mark the pericopes of study projects'), props.bible),
].filter(b => b.when))

// drop buttons from the right while they do not fit
const el = ref(null)
let ro = null
function layout() {
	const box = el.value
	if (!box) {
		return
	}
	const btns = [...box.children]
	btns.forEach(b => { b.style.display = '' })
	const right = box.getBoundingClientRect().right
	for (let i = btns.length - 1; i >= 0 && btns[i].getBoundingClientRect().right > right + 1; i--) {
		btns[i].style.display = 'none'
	}
}
onMounted(() => {
	ro = new ResizeObserver(() => layout())
	ro.observe(el.value)
	layout()
})
onBeforeUnmount(() => ro?.disconnect())
watch(buttons, () => nextTick(layout))
</script>

<style scoped lang="scss">
.phos-toggles {
	display: flex;
	flex: 1 1 0;
	min-width: 0;
	overflow: hidden;
	gap: 2px;
	align-items: center;

	&__btn {
		all: unset;
		flex: none;
		box-sizing: border-box;
		min-width: 30px;
		height: 30px;
		padding: 0 5px;
		display: flex;
		align-items: center;
		justify-content: center;
		font-size: 0.85em;
		font-weight: bold;
		white-space: nowrap;
		cursor: pointer;
		color: var(--color-text-maxcontrast);
		border: 1px solid transparent;
		border-radius: var(--border-radius);

		&:hover,
		&:focus-visible {
			background: var(--color-background-hover);
		}

		&--on {
			color: var(--color-main-text);
			background: var(--color-primary-element-light);
			border-color: var(--color-primary-element-light-hover, var(--color-border));
		}
	}
}
</style>
