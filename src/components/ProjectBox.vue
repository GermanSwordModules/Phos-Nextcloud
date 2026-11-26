<template>
	<!-- 0.9: a study project in the notes list -- a greyed box, closed by default. Stacked sheet
	     edges (one to three, by note count), the count and the start of the newest note show at a
	     glance whether anything is inside. -->
	<button type="button"
		class="pbox"
		:class="['pbox--s' + sheets, { 'pbox--open': open }]"
		:aria-expanded="open"
		@click="$emit('toggle')">
		<img class="pbox__icon" :src="icon" alt="">
		<span class="pbox__text">
			<span class="pbox__title">{{ title }}</span>
			<span class="pbox__meta">{{ countText }}<template v-if="preview"> · {{ preview }}</template></span>
		</span>
		<span class="pbox__chevron">{{ open ? '▾' : '▸' }}</span>
	</button>
</template>

<script setup>
import { computed } from 'vue'
import { imagePath } from '@nextcloud/router'
import { n, t } from '@nextcloud/l10n'

const props = defineProps({
	title: { type: String, required: true },
	notes: { type: Array, required: true },
	open: { type: Boolean, default: false },
})
defineEmits(['toggle'])

const icon = imagePath('phos', 'projects.png')
const sheets = computed(() => Math.min(3, props.notes.length))
const countText = computed(() => props.notes.length
	? n('phos', '%n note', '%n notes', props.notes.length)
	: t('phos', 'no notes yet'))
const preview = computed(() => {
	const newest = props.notes.filter(b => b.noteMd).sort((a, b) => (b.modified || 0) - (a.modified || 0))[0]
	const s = (newest?.noteMd || '').replace(/\s+/g, ' ').trim()
	return s.length > 80 ? s.slice(0, 80) + '…' : s
})
</script>

<style scoped lang="scss">
.pbox {
	display: flex;
	align-items: center;
	gap: 10px;
	width: 100%;
	text-align: start;
	padding: 10px 12px;
	margin: 6px 0;
	border: 1px solid var(--color-border-dark);
	border-radius: var(--border-radius-large);
	background: var(--color-background-dark);
	color: var(--color-main-text);
	cursor: pointer;

	&--s1 { box-shadow: 3px 3px 0 -1px var(--color-background-darker), 3px 3px 0 0 var(--color-border-dark); }
	&--s2 { box-shadow: 3px 3px 0 -1px var(--color-background-darker), 3px 3px 0 0 var(--color-border-dark), 6px 6px 0 -1px var(--color-background-darker), 6px 6px 0 0 var(--color-border-dark); }
	&--s3 { box-shadow: 3px 3px 0 -1px var(--color-background-darker), 3px 3px 0 0 var(--color-border-dark), 6px 6px 0 -1px var(--color-background-darker), 6px 6px 0 0 var(--color-border-dark), 9px 9px 0 -1px var(--color-background-darker), 9px 9px 0 0 var(--color-border-dark); }

	&__icon { width: 24px; height: 24px; flex: none; }
	&__text { display: flex; flex-direction: column; min-width: 0; flex: 1; }
	&__title { font-weight: bold; }
	&__meta {
		color: var(--color-text-maxcontrast);
		font-size: 0.9em;
		white-space: nowrap;
		overflow: hidden;
		text-overflow: ellipsis;
	}
	&__chevron { color: var(--color-text-maxcontrast); }
}
</style>
