<template>
	<div class="bookbars" @mouseleave="hover = null">
		<svg :viewBox="`0 0 ${W} ${H}`" role="img" :aria-label="t('phos', 'Occurrences per book')">
			<!-- y scale: 0, half, max -->
			<g class="bookbars__grid">
				<line v-for="g in grid" :key="g.v" :x1="PADL" :x2="W" :y1="g.y" :y2="g.y" />
				<text v-for="g in grid" :key="'l' + g.v" :x="PADL - 4" :y="g.y + 3">{{ g.v }}</text>
			</g>
			<g v-for="(b, i) in bars"
				:key="b.osis"
				class="bookbars__book"
				:class="{ 'bookbars__book--on': selected === b.osis, 'bookbars__book--dim': selected && selected !== b.osis, 'bookbars__book--hover': hover === i }"
				@mouseenter="hover = i"
				@click="$emit('select', selected === b.osis ? null : b.osis)">
				<!-- full-height hit target, so thin and empty bars can be pointed at -->
				<rect :x="x(i)" :y="TOP" :width="bw" :height="PLOT" fill="transparent" />
				<rect class="bookbars__bar"
					:x="x(i) + bw * 0.12"
					:y="TOP + PLOT - h(b.n)"
					:width="bw * 0.76"
					:height="h(b.n)"
					:fill="i < 39 ? OT : NT" />
			</g>
			<line class="bookbars__axis" :x1="PADL" :x2="W" :y1="TOP + PLOT" :y2="TOP + PLOT" />
			<line class="bookbars__divider" :x1="x(39)" :x2="x(39)" :y1="TOP" :y2="TOP + PLOT + 6" />
			<!-- book ticks: every book a short tick, the first of each group named -->
			<g class="bookbars__ticks">
				<template v-for="(b, i) in bars" :key="'t' + b.osis">
					<line :x1="x(i) + bw / 2" :x2="x(i) + bw / 2" :y1="TOP + PLOT" :y2="TOP + PLOT + 3" />
					<text v-if="LABELED.has(b.osis)"
						:x="b.osis === 'Rev' ? W : x(i) + 1"
						:y="TOP + PLOT + 15"
						:text-anchor="b.osis === 'Rev' ? 'end' : 'start'">{{ bookName(b.osis, lang) }}</text>
				</template>
			</g>
			<text class="bookbars__testament" :x="(x(0) + x(39)) / 2" :y="H - 4">{{ t('phos', 'Old Testament') }}</text>
			<text class="bookbars__testament" :x="(x(39) + x(66)) / 2" :y="H - 4">{{ t('phos', 'New Testament') }}</text>
		</svg>
		<div v-if="hover !== null"
			class="bookbars__tip"
			:style="{ left: Math.min(88, Math.max(12, 100 * (x(hover) + bw / 2) / W)) + '%' }">
			<b>{{ bookName(bars[hover].osis, lang) }}</b>: {{ bars[hover].n }}
			<span v-if="total"> ({{ Math.round(1000 * bars[hover].n / total) / 10 }} %)</span>
		</div>
	</div>
</template>

<script setup>
import { computed, ref } from 'vue'
import { t } from '@nextcloud/l10n'
import { bookName, KJV_ORDER } from '../bible/books.js'
import { lang } from '../services/phos.js'

/**
 * Occurrences per book over the whole canon (desktop: BookBarsChart, unit_wordstudy_render.pas):
 * one bar per book in canonical order, OT warm / NT cool, a divider between Malachi and Matthew,
 * a y scale, hover shows book, count and share; a click selects (or unselects) the book.
 */
const props = defineProps({
	counts: { type: Object, required: true },   // { osis: n }
	selected: { type: String, default: null },
})
defineEmits(['select'])

const W = 900
const H = 222
const PADL = 34
const TOP = 10
const PLOT = 160
const OT = '#C9863E'
const NT = '#4C7CCB'
// group starts named on the axis: Law, History, Writings, Prophets / Gospels, Paul, the last book
const LABELED = new Set(['Gen', 'Josh', 'Job', 'Isa', 'Matt', 'Rom', 'Rev'])

const hover = ref(null)
const bars = computed(() => KJV_ORDER.map(osis => ({ osis, n: props.counts[osis] || 0 })))
const max = computed(() => Math.max(1, ...bars.value.map(b => b.n)))
const total = computed(() => bars.value.reduce((s, b) => s + b.n, 0))
const bw = (W - PADL) / KJV_ORDER.length
const x = i => PADL + i * bw
const h = n => (n > 0 ? Math.max(2, PLOT * n / max.value) : 0)
const grid = computed(() => {
	const m = max.value
	const vals = m >= 2 ? [0, Math.round(m / 2), m] : [0, m]
	return [...new Set(vals)].map(v => ({ v, y: TOP + PLOT - PLOT * v / m }))
})
</script>

<style scoped lang="scss">
.bookbars {
	position: relative;
	max-width: 900px;

	svg {
		width: 100%;
		height: auto;
		display: block;
	}

	&__book {
		cursor: pointer;

		&--dim .bookbars__bar {
			opacity: 0.35;
		}

		&--hover .bookbars__bar,
		&--on .bookbars__bar {
			opacity: 1;
			stroke: var(--color-main-text);
			stroke-width: 1;
		}

		&--hover > rect:first-child {
			fill: var(--color-background-hover);
		}
	}

	&__grid {
		line {
			stroke: var(--color-border);
			stroke-dasharray: 2 3;
		}

		text {
			font-size: 10px;
			text-anchor: end;
			fill: var(--color-text-maxcontrast);
		}
	}

	&__axis {
		stroke: var(--color-border-dark);
	}

	&__divider {
		stroke: var(--color-border-dark);
		stroke-dasharray: 3 3;
	}

	&__ticks {
		line {
			stroke: var(--color-border-dark);
		}

		text {
			font-size: 10px;
			fill: var(--color-text-maxcontrast);
		}
	}

	&__testament {
		font-size: 12px;
		text-anchor: middle;
		fill: var(--color-text-maxcontrast);
	}

	&__tip {
		position: absolute;
		top: 0;
		transform: translateX(-50%);
		pointer-events: none;
		white-space: nowrap;
		padding: 2px 8px;
		font-size: 0.85em;
		border-radius: var(--border-radius);
		background: var(--color-main-background);
		border: 1px solid var(--color-border-dark);
		box-shadow: 0 1px 4px rgba(0, 0, 0, 0.15);
	}
}
</style>
