<template>
	<div class="phos-page syntaxview">
		<div class="syntaxview__head">
			<h2>{{ t('phos', 'Sentence structure') }}</h2>
			<NcButton variant="tertiary" :disabled="!data?.prev" :aria-label="t('phos', 'Previous verse')" @click="go(data.prev)">
				<template #icon>
					<NcIconSvgWrapper :path="iconPrev" />
				</template>
			</NcButton>
			<strong class="syntaxview__ref">{{ refLabel }}</strong>
			<NcButton variant="tertiary" :disabled="!data?.next" :aria-label="t('phos', 'Next verse')" @click="go(data.next)">
				<template #icon>
					<NcIconSvgWrapper :path="iconNext" />
				</template>
			</NcButton>
			<form class="syntaxview__goto" @submit.prevent="gotoInput">
				<NcTextField v-model="input" :label="t('phos', 'Passage (e.g. Joh 3,16)')" :error="inputError" />
			</form>
		</div>
		<PassageText v-if="passage" :passage="passage" :module="bible" compact class="syntaxview__text" />
		<SyntaxDiagramPanel v-if="osis"
			:osis="osis"
			full
			@data="d => data = d"
			@word="openWord" />
		<p class="syntaxview__credit">
			{{ t('phos', 'Syntax data: Macula Greek and Hebrew (Clear Bible / Biblica), CC BY 4.0.') }}
		</p>
	</div>
</template>

<script setup>
import { computed, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { t } from '@nextcloud/l10n'
import NcButton from '@nextcloud/vue/components/NcButton'
import NcIconSvgWrapper from '@nextcloud/vue/components/NcIconSvgWrapper'
import NcTextField from '@nextcloud/vue/components/NcTextField'
import PassageText from '../components/PassageText.vue'
import SyntaxDiagramPanel from '../components/SyntaxDiagramPanel.vue'
import { formatRef, parseRef } from '../bible/books.js'
import { defaultBible, lang } from '../services/phos.js'
import { normStrong } from '../wordstudy/wordstudy.js'
import { iconNext, iconPrev } from '../icons.js'

/** The syntax tool (desktop: unit_syntaxview.pas) for one verse: /syntax/John.3.16 */
const route = useRoute()
const router = useRouter()
const osis = computed(() => String(route.params.osis || 'John.3.16'))
const passage = computed(() => {
	const r = parseRef(osis.value)
	return r ? { book: r.book, c1: r.c1, v1: r.v1, c2: r.c1, v2: r.v1 } : null
})
const refLabel = computed(() => passage.value ? formatRef(passage.value, lang) : osis.value)
const bible = computed(() => defaultBible())
const data = ref(null)

function go(o) {
	if (o) {
		router.push({ name: 'syntax', params: { osis: o } })
	}
}

const input = ref('')
const inputError = ref(false)
function gotoInput() {
	const r = parseRef(input.value.trim())
	inputError.value = !r
	if (r) {
		input.value = ''
		go(`${r.book}.${r.c1}.${r.v1 || 1}`)
	}
}

function openWord(w) {
	const n = normStrong(w?.s)
	if (n) {
		router.push({ name: 'wordstudy', params: { strong: n } })
	}
}
</script>

<style scoped lang="scss">
.syntaxview {
	&__head {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 6px;

		h2 {
			margin: 0 12px 0 0;
		}
	}

	&__ref {
		min-width: 7em;
		text-align: center;
	}

	&__goto {
		margin-inline-start: auto;
		min-width: 200px;
	}

	&__text {
		margin: 8px 0;
	}

	&__credit {
		font-size: 0.8em;
		color: var(--color-text-maxcontrast);
		margin-top: 8px;
	}
}
</style>
