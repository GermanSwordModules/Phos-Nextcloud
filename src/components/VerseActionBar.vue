<template>
	<div v-if="bar"
		ref="el"
		class="phos-actbar"
		role="toolbar"
		:aria-label="t('phos', 'Actions for the marked text')"
		:style="{ left: (bar.x - origin.x) + 'px', top: (bar.y - origin.y) + 'px' }"
		@mousedown.prevent>
		<div v-for="(row, ri) in rows" :key="ri" class="phos-actbar__row">
			<button v-for="a in row"
				:key="a.id"
				type="button"
				class="phos-actbar__btn"
				:data-action="a.id"
				:aria-label="a.label"
				:title="a.label"
				@click="$emit('action', a.id)">
				<img v-if="a.png" :src="a.png" alt="">
				<NcIconSvgWrapper v-else :path="a.icon" :size="20" />
			</button>
			<template v-if="ri === rows.length - 1 && bar.ctx.book">
				<button v-for="l in quickLabels"
					:key="'q' + l.collection + l.name"
					type="button"
					class="phos-actbar__btn"
					:aria-label="t('phos', 'Highlight: {label}', { label: labelDisplay(l.name) })"
					:title="t('phos', 'Highlight: {label}', { label: labelDisplay(l.name) })"
					@click="$emit('highlight', l)">
					<span class="phos-actbar__dot" :style="{ background: l.color }" />
				</button>
				<NcActions v-if="colorLabels.length"
					force-menu
					:aria-label="t('phos', 'Highlight')"
					:title="t('phos', 'Highlight')">
					<template #icon>
						<NcIconSvgWrapper :path="I.iconHighlight" :size="20" />
					</template>
					<NcActionButton v-for="l in colorLabels"
						:key="l.collection + l.name"
						close-after-click
						@click="$emit('highlight', l)">
						<template #icon>
							<span class="phos-actbar__dot" :style="{ background: l.color }" />
						</template>
						{{ labelDisplay(l.name) }}
					</NcActionButton>
				</NcActions>
			</template>
		</div>
	</div>
</template>

<script setup>
import { computed, nextTick, ref, watch } from 'vue'
import { fixedOrigin } from '../services/fixedOrigin.js'
import { t } from '@nextcloud/l10n'
import { imagePath } from '@nextcloud/router'
import NcActions from '@nextcloud/vue/components/NcActions'
import NcActionButton from '@nextcloud/vue/components/NcActionButton'
import NcIconSvgWrapper from '@nextcloud/vue/components/NcIconSvgWrapper'
import { assignableLabels, labelDisplay, isProjectLabel } from '../services/phos.js'
import { actionsFor } from '../services/textActions.js'
import * as I from '../icons.js'

/**
 * The bar over marked text, the desktop's TVerseActionBar: row 1 acts on the marked
 * text (copy, Facts, search, read aloud, word study, interlinear, sentence structure),
 * row 2 on its verses (bookmark, note, copy the reference, highlighters). The desktop's
 * own pictures where there are some. The host decides what each does (`action`, `highlight`).
 */
const props = defineProps({
	/** { x, y, ctx } (ctx: services/textActions.js) or null */
	bar: { type: Object, default: null },
	/** what the host supports beyond the common actions, e.g. { interlinear: true } */
	has: { type: Object, default: () => ({}) },
})
defineEmits(['action', 'highlight'])

const png = id => imagePath('phos', `actionbar/${id}.png`)
const LOOK = {
	copyText: { png: 'copytext', label: () => t('phos', 'Copy the marked text') },
	copyTextRef: { png: 'copytextref', label: () => t('phos', 'Copy the text with its reference') },
	facts: { png: 'info', label: () => t('phos', 'Open in “Facts”') },
	search: { png: 'search', label: () => t('phos', 'Search for the marked text') },
	readAloud: { icon: I.iconReadAloud, label: () => t('phos', 'Read aloud') },
	wordstudy: { icon: I.iconWordStudy, label: () => t('phos', 'Word study') },
	interlinear: { icon: I.iconInterlinear, label: () => t('phos', 'Show this verse interlinear') },
	syntax: { icon: I.iconSyntax, label: () => t('phos', 'Sentence structure of this verse') },
	bookmark: { png: 'bookmark', label: () => t('phos', 'Bookmark with label') },
	note: { png: 'note', label: () => t('phos', 'Add a note') },
	copyRef: { png: 'reference', label: () => t('phos', 'Copy the reference') },
}

const rows = computed(() => {
	if (!props.bar) {
		return []
	}
	const { row1, row2 } = actionsFor(props.bar.ctx, props.has)
	const look = a => ({ ...a, label: LOOK[a.id].label(), icon: LOOK[a.id].icon, png: LOOK[a.id].png && png(LOOK[a.id].png) })
	return [row1.map(look), row2.map(look)].filter((r, i) => r.length || (i === 1 && props.bar.ctx.book))
})

// x/y are viewport coordinates; correct for the fixed-position origin of where it sits
const el = ref(null)
const origin = ref({ x: 0, y: 0 })
watch(() => props.bar && [props.bar.x, props.bar.y], async v => {
	if (v) {
		await nextTick()
		const o = fixedOrigin(el.value)
		if (o.x !== origin.value.x || o.y !== origin.value.y) {
			origin.value = o
		}
	}
})

const colorLabels = computed(() => assignableLabels.value.filter(l => l.color && !isProjectLabel(l.name)).slice(0, 12))
/** labels marked "in the action bar" (desktop: InActionBar) sit in the bar as coloured buttons */
const quickLabels = computed(() => colorLabels.value.filter(l => l.actionBar).slice(0, 6))
</script>

<style scoped lang="scss">
.phos-actbar {
	position: fixed;
	z-index: 9000;
	display: flex;
	flex-direction: column;
	gap: 3px;
	padding: 4px;
	background: var(--color-main-background);
	border: 1px solid var(--color-border);
	border-radius: var(--border-radius-large);
	box-shadow: 0 2px 10px var(--color-box-shadow);
	transform: translateX(-50%);

	&__row {
		display: flex;
		align-items: center;
		gap: 2px;
	}

	&__btn {
		all: unset;
		box-sizing: border-box;
		width: 32px;
		height: 32px;
		display: flex;
		align-items: center;
		justify-content: center;
		border-radius: var(--border-radius);
		cursor: pointer;

		&:hover,
		&:focus-visible {
			background: var(--color-background-hover);
		}

		img {
			width: 22px;
			height: 22px;
			object-fit: contain;
		}
	}

	&__dot {
		display: inline-block;
		width: 16px;
		height: 16px;
		border-radius: 50%;
		border: 1px solid var(--color-border-dark);
	}
}
</style>

<style lang="scss">
/* the desktop's pictures are dark line art: on a dark theme they get a light backdrop */
[data-phos-theme="dark"] .phos-actbar__btn img,
body[data-themes*="dark"] .phos-actbar__btn img {
	background: #e8e8e8;
	border-radius: 4px;
	padding: 1px;
}
@media (prefers-color-scheme: dark) {
	body[data-themes*="default"] .phos-actbar__btn img {
		background: #e8e8e8;
		border-radius: 4px;
		padding: 1px;
	}
}
[data-phos-theme="light"] .phos-actbar__btn img,
[data-phos-theme="sepia"] .phos-actbar__btn img {
	background: none !important;
}
</style>
