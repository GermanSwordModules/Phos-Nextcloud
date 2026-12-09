<template>
	<section ref="el"
		class="phos-pane"
		:class="{ 'phos-pane--focus': focused, 'phos-pane--multi': multi, 'phos-pane--narrow': width < 620, 'phos-pane--tight': width < 480 }"
		:style="paneStyle"
		@pointerdown.capture="$emit('focus')"
		@focusin="$emit('focus')">
		<div v-if="multi" class="phos-pane__head">
			<NcIconSvgWrapper :path="kindIcon" :size="16" />
			<span class="phos-pane__title">{{ title }}</span>
			<NcButton variant="tertiary"
				size="small"
				:aria-label="t('phos', 'Close this window')"
				:title="t('phos', 'Close this window')"
				@click="$emit('close')">
				<template #icon>
					<NcIconSvgWrapper :path="iconClose" :size="16" />
				</template>
			</NcButton>
		</div>
		<div class="phos-pane__body">
			<component :is="view" :key="pane.id + ':' + pane.loc.name" />
		</div>
	</section>
</template>

<script setup>
import { computed, onBeforeUnmount, onMounted, provide, ref } from 'vue'
import { t } from '@nextcloud/l10n'
import NcButton from '@nextcloud/vue/components/NcButton'
import NcIconSvgWrapper from '@nextcloud/vue/components/NcIconSvgWrapper'
import BibleView from '../views/BibleView.vue'
import BookView from '../views/BookView.vue'
import DictView from '../views/DictView.vue'
import EbooksView from '../views/EbooksView.vue'
import { PANE_KEY } from '../services/location.js'
import { modules } from '../services/phos.js'
import * as I from '../icons.js'

/**
 * One window of a workspace tab (the desktop's child panel): a Bible (with its
 * parallel columns), a commentary, a book, a lexicon or an e-book. It gives the
 * view inside its own place (services/location.js); where a link leads is the
 * tab's business (`navigate`).
 */
const props = defineProps({
	pane: { type: Object, required: true },
	focused: { type: Boolean, default: false },
	multi: { type: Boolean, default: false },
	/** back/forward of the browser drive this pane (the focused Bible) */
	routed: { type: Boolean, default: false },
})
const emit = defineEmits(['focus', 'close', 'navigate', 'position', 'back', 'forward'])
const iconClose = I.iconClose

const VIEWS = { bible: BibleView, commentary: BibleView, book: BookView, dict: DictView, ebooks: EbooksView }
const view = computed(() => VIEWS[props.pane.loc.name] || BibleView)

provide(PANE_KEY, {
	embedded: true,
	pane: props.pane,
	name: computed(() => props.pane.loc.name),
	params: computed(() => props.pane.loc.params),
	query: computed(() => props.pane.loc.query),
	push: loc => emit('navigate', loc, true),
	replace: loc => emit('navigate', loc, false),
	back: () => emit('back'),
	forward: () => emit('forward'),
	canBack: computed(() => props.routed || props.pane.hist.length > 0),
	canForward: computed(() => props.routed || props.pane.fwd.length > 0),
	onPosition: p => emit('position', p),
})

const title = computed(() => {
	const { name, params, query } = props.pane.loc
	if (name === 'ebooks') {
		return params.ref || t('phos', 'E-books')
	}
	const mods = [params.module, ...String(query.p || '').split(',').filter(Boolean)].filter(Boolean)
	return mods.map(n => modules.value.find(m => m.name === n)?.description || n).join(' · ') || ''
})

const kindIcon = computed(() => ({
	bible: I.iconBible, commentary: I.iconCommentary, book: I.iconBook, dict: I.iconDictionary, ebooks: I.iconEbooks,
})[props.pane.loc.name] || I.iconBible)

// how wide the window is: views lay themselves out narrower below 620 / 480 px
// (classes, not container queries -- those would make the view the containing block of
// its position:fixed popovers)
const el = ref(null)
const width = ref(1000)
let obs = null
onMounted(() => {
	if (window.ResizeObserver && el.value) {
		obs = new ResizeObserver(([e]) => { width.value = e.contentRect.width })
		obs.observe(el.value)
	}
})
onBeforeUnmount(() => obs?.disconnect())

const paneStyle = computed(() => ({ flex: props.pane.width > 0 ? `${props.pane.width} 1 0` : '1 1 0' }))
</script>

<style scoped lang="scss">
.phos-pane {
	display: flex;
	flex-direction: column;
	min-width: 280px;
	min-height: 0;
	border-left: 1px solid var(--color-border);

	&:first-child {
		border-left: none;
	}

	&__head {
		display: flex;
		align-items: center;
		gap: 6px;
		padding: 0 4px 0 10px;
		min-height: 30px;
		font-size: 0.9em;
		color: var(--color-text-maxcontrast);
		background: var(--color-background-dark);
		border-bottom: 2px solid transparent;
	}

	&--focus &__head {
		color: var(--color-main-text);
		border-bottom-color: var(--color-primary-element);
	}

	&__title {
		flex: 1;
		min-width: 0;
		overflow: hidden;
		white-space: nowrap;
		text-overflow: ellipsis;
	}

	&__body {
		flex: 1;
		min-height: 0;
		overflow: auto;
		position: relative;
	}
}
</style>
