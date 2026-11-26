<template>
	<div class="phos-page planner">
		<h2>{{ t('phos', 'Planner') }}</h2>
		<p class="planner__hint">
			{{ t('phos', 'Dates from your Nextcloud calendars for the next months, with what Phos Desktop planned into them. The service plan itself is edited in Phos Desktop.') }}
		</p>
		<NcLoadingIcon v-if="loading" />
		<NcNoteCard v-if="error" type="error">
			{{ error }}
		</NcNoteCard>
		<NcEmptyContent v-if="!loading && !error && !list.length" :name="t('phos', 'No dates in the next months')" />
		<section v-for="day in days" :key="day.date" class="planner__day">
			<h3>{{ day.label }}</h3>
			<article v-for="e in day.events" :key="e.href + e.start" class="planner__event" :style="{ '--cal': e.color || 'var(--color-primary-element)' }">
				<header>
					<span class="planner__time">{{ e.start.length > 10 ? e.start.slice(11) : t('phos', 'all day') }}</span>
					<strong>{{ e.summary || '—' }}</strong>
					<span class="planner__cal">{{ e.calendar }}</span>
				</header>
				<div v-if="e.theme" class="planner__theme">
					{{ e.theme }}
				</div>
				<div v-if="e.passages.length" class="planner__passages">
					<a v-for="p in e.passages" :key="p" href="#" class="phos-chip" @click.prevent="openPassage(p)">{{ p }}</a>
				</div>
				<ul v-if="e.roles.length" class="planner__roles">
					<li v-for="r in e.roles" :key="r.role + r.person">
						{{ r.role }}: {{ r.person }}<span v-if="r.partstat === 'ACCEPTED'"> ✓</span><span v-else-if="r.partstat === 'DECLINED'"> ✗</span>
					</li>
				</ul>
				<div v-if="e.songs.length" class="planner__songs">
					♪ {{ e.songs.join(' · ') }}
				</div>
				<div v-if="e.location || e.room" class="planner__place">
					{{ [e.location, e.room].filter(Boolean).join(' · ') }}
				</div>
			</article>
		</section>
	</div>
</template>

<script setup>
import { computed, onMounted, ref } from 'vue'
import { useRouter } from 'vue-router'
import { t } from '@nextcloud/l10n'
import NcLoadingIcon from '@nextcloud/vue/components/NcLoadingIcon'
import NcNoteCard from '@nextcloud/vue/components/NcNoteCard'
import NcEmptyContent from '@nextcloud/vue/components/NcEmptyContent'
import { upcoming } from '../planner/dav.js'
import { defaultBible, lang } from '../services/phos.js'
import { parseRef } from '../bible/books.js'

const router = useRouter()
const list = ref([])
const loading = ref(true)
const error = ref('')

onMounted(async () => {
	try {
		list.value = await upcoming(120)
	} catch (e) {
		error.value = t('phos', 'The calendars could not be read: {msg}', { msg: e.message })
	} finally {
		loading.value = false
	}
})

const days = computed(() => {
	const by = new Map()
	for (const e of list.value) {
		const d = e.start.slice(0, 10)
		if (!by.has(d)) {
			by.set(d, [])
		}
		by.get(d).push(e)
	}
	const fmt = new Intl.DateTimeFormat(lang, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })
	return [...by].map(([date, events]) => ({ date, events, label: fmt.format(new Date(date + 'T12:00:00')) }))
})

function openPassage(text) {
	const r = parseRef(text)
	if (r?.book) {
		router.push({ name: 'bible', params: { module: defaultBible(), book: r.book, chapter: r.c1 || 1 }, query: r.v1 ? { v: r.v1 } : {} })
	}
}
</script>

<style scoped lang="scss">
.planner {
	&__hint { color: var(--color-text-maxcontrast); max-width: 70ch; }
	&__day h3 { margin: 18px 0 6px; color: var(--color-primary-element); font-size: 1.05em; }
	&__event {
		border-inline-start: 4px solid var(--cal);
		background: var(--color-background-dark);
		border-radius: var(--border-radius-large);
		padding: 8px 12px;
		margin-bottom: 8px;
		header { display: flex; gap: 10px; align-items: baseline; flex-wrap: wrap; }
	}
	&__time, &__cal { color: var(--color-text-maxcontrast); font-size: .9em; }
	&__cal { margin-inline-start: auto; }
	&__theme { font-style: italic; margin-top: 2px; }
	&__passages { display: flex; gap: 6px; flex-wrap: wrap; margin-top: 6px; }
	&__roles { margin: 6px 0 0; padding-inline-start: 18px; list-style: disc; }
	&__songs, &__place { color: var(--color-text-maxcontrast); margin-top: 4px; font-size: .92em; }
}
</style>
