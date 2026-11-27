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
					<NcButton type="tertiary" class="planner__edit" @click="startEdit(e)">
						{{ t('phos', 'Edit') }}
					</NcButton>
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
		<NcDialog v-if="edit" :name="t('phos', 'Edit')" @closing="edit = null">
			<div class="planner__form">
				<NcTextField v-model="edit.summary" :label="t('phos', 'Title')" />
				<NcTextField v-model="edit.location" :label="t('phos', 'Place')" />
				<NcTextField v-model="edit.theme" :label="t('phos', 'Theme')" />
				<NcTextArea v-model="edit.passages" :label="t('phos', 'Passages (one per line)')" />
				<NcTextField v-for="(r, i) in edit.roles" :key="i" v-model="r.person" :label="r.role" />
				<NcTextArea v-model="edit.songs" :label="t('phos', 'Songs (one per line)')" />
				<NcTextArea v-model="edit.notes" :label="t('phos', 'Notes')" />
			</div>
			<template #actions>
				<NcButton type="primary" @click="saveEdit">
					{{ t('phos', 'Save') }}
				</NcButton>
			</template>
		</NcDialog>
	</div>
</template>

<script setup>
import { computed, onMounted, ref } from 'vue'
import { useRouter } from 'vue-router'
import { t } from '@nextcloud/l10n'
import NcLoadingIcon from '@nextcloud/vue/components/NcLoadingIcon'
import NcNoteCard from '@nextcloud/vue/components/NcNoteCard'
import NcEmptyContent from '@nextcloud/vue/components/NcEmptyContent'
import NcButton from '@nextcloud/vue/components/NcButton'
import NcDialog from '@nextcloud/vue/components/NcDialog'
import NcTextField from '@nextcloud/vue/components/NcTextField'
import NcTextArea from '@nextcloud/vue/components/NcTextArea'
import { upcoming, updateEvent } from '../planner/dav.js'
import { icalEscape, phosList } from '../planner/ical.js'
import { defaultBible, lang } from '../services/phos.js'
import { parseRef } from '../bible/books.js'

const router = useRouter()
const list = ref([])
const loading = ref(true)
const error = ref('')

const edit = ref(null)

async function load() {
	loading.value = true
	try {
		list.value = await upcoming(120)
	} catch (e) {
		error.value = t('phos', 'The calendars could not be read: {msg}', { msg: e.message })
	} finally {
		loading.value = false
	}
}
onMounted(load)

/** What a date carries, edited into its X-PHOS fields -- Phos Desktop reads them as the plan. */
function startEdit(e) {
	edit.value = {
		e,
		summary: e.summary,
		location: e.location,
		theme: e.theme,
		passages: e.passages.join('\n'),
		songs: e.songs.join('\n'),
		notes: e.notes,
		roles: e.roles.map(r => ({ ...r })),
	}
}

async function saveEdit() {
	const x = edit.value
	const lines = s => s.split('\n').map(l => l.trim()).filter(Boolean)
	const opt = s => s.trim() ? icalEscape(s.trim()) : null
	const changes = {
		SUMMARY: icalEscape(x.summary.trim()),
		LOCATION: opt(x.location),
		'X-PHOS-THEME': opt(x.theme),
		'X-PHOS-PASSAGES': lines(x.passages).length ? phosList(lines(x.passages)) : null,
		'X-PHOS-SONGS': lines(x.songs).length ? phosList(lines(x.songs)) : null,
		'X-PHOS-NOTES': opt(x.notes),
	}
	if (x.roles.length) {
		changes['X-PHOS-ROLES'] = phosList(x.roles.map((r, i) => r.person === x.e.roles[i].person ? r : { ...r, email: '', partstat: '' }))
	}
	if (!x.e.phos) {
		changes['X-PHOS-STATUS'] = 'planned'
	}
	try {
		await updateEvent(x.e.href, changes)
		edit.value = null
		await load()
	} catch (err) {
		error.value = t('phos', 'Could not save: {msg}', { msg: err.message })
		edit.value = null
		await load()
	}
}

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
	&__edit { order: 10; }
	&__form { display: flex; flex-direction: column; gap: 8px; min-width: min(480px, 80vw); }
	&__theme { font-style: italic; margin-top: 2px; }
	&__passages { display: flex; gap: 6px; flex-wrap: wrap; margin-top: 6px; }
	&__roles { margin: 6px 0 0; padding-inline-start: 18px; list-style: disc; }
	&__songs, &__place { color: var(--color-text-maxcontrast); margin-top: 4px; font-size: .92em; }
}
</style>
