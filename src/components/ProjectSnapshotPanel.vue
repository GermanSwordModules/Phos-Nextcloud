<template>
	<section v-if="snap" class="snap">
		<h3>{{ t('phos', 'Desktop analysis') }}</h3>
		<p class="snap__meta">
			{{ t('phos', 'As of {when} · {device}', { when: when, device: snap.deviceName || 'Phos Desktop' }) }}
			<span v-if="stale" class="snap__stale">
				· {{ t('phos', 'Out of date: the pericopes have changed since.') }}
			</span>
		</p>
		<p v-if="!snap.corpus" class="snap__meta">
			{{ t('phos', 'Word statistics missing (OSHB/SBLG_th are not installed on the desktop).') }}
		</p>
		<div v-if="keyness.length">
			<h4>{{ t('phos', 'Key words (unusually frequent, measured against the whole OT/NT)') }}</h4>
			<table class="snap__kw">
				<tr v-for="l in keyness" :key="l.s">
					<td class="snap__orig">
						{{ l.o }}
					</td>
					<td>{{ l.l }}</td>
					<td class="snap__meta">
						{{ l.s }}
					</td>
					<td class="snap__meta">
						{{ t('phos', '{here}× here, {total}× in all', { here: l.h, total: l.t }) }}
					</td>
				</tr>
			</table>
		</div>
		<details v-for="p in pericopes" :key="p.uuid" class="snap__peri">
			<summary>{{ p.label }}</summary>
			<p v-if="p.people.length">
				<b>{{ t('phos', 'Persons') }}:</b> {{ p.people.map(x => x.n).join(', ') }}
			</p>
			<p v-if="p.places.length">
				<b>{{ t('phos', 'Places') }}:</b> {{ p.places.map(x => x.n).join(', ') }}
			</p>
			<p v-if="(p.keyness || []).length">
				<b>{{ t('phos', 'Key words') }}:</b> {{ p.keyness.slice(0, 10).map(x => x.o || x.s).join(' · ') }}
			</p>
			<button v-if="p.payload" type="button" @click="tree = tree === p.uuid ? '' : p.uuid">
				{{ t('phos', 'View syntax ({n} sentences)', { n: p.syntax.sentences.length }) }}
			</button>
			<p v-else-if="p.syntaxOmitted" class="snap__meta">
				{{ t('phos', 'Syntax only on the desktop (too large to sync).') }}
			</p>
			<iframe v-if="tree === p.uuid"
				class="snap__frame"
				:src="frameUrl"
				:title="t('phos', 'Syntax')"
				@load="ev => load(ev, p.payload)" />
		</details>
	</section>
</template>

<script setup>
import { computed, ref, watch } from 'vue'
import { t } from '@nextcloud/l10n'
import { generateUrl } from '@nextcloud/router'
import { engine, lang } from '../services/phos.js'
import { exegeses, pericopeRef, fullPayload } from '../services/docs.js'
import { snapshotStale, syntaxPayload } from '../docs/snapshot.js'

/** "Unterwegs" phase 5: what Phos Desktop computed for this study project (read only). */
const props = defineProps({ project: { type: String, required: true } })

const frameUrl = generateUrl('/apps/phos/syntax-bundle/syntax.html')
const tree = ref('')
const rec = computed(() => engine.list('projectSnapshot').find(r => r.key === 'projectSnapshot:' + props.project) || null)
const snap = ref(null)
watch(rec, async r => {
	snap.value = null
	if (!r) {
		return
	}
	try {
		snap.value = await fullPayload(r)
	} catch {
		snap.value = null
	}
}, { immediate: true })

const own = computed(() => exegeses.value.filter(e => e.p.project === props.project))
const stale = computed(() => !!snap.value && snapshotStale(snap.value, own.value.map(e => ({ uuid: e.id, ...e.p }))))
const when = computed(() => (snap.value?.at ? new Date(snap.value.at).toLocaleString() : '–'))
const keyness = computed(() => (snap.value?.keyness || []).slice(0, 15))
const pericopes = computed(() => (snap.value?.pericopes || []).map(p => {
	const e = own.value.find(x => x.id === p.uuid)
	return {
		...p,
		people: p.people || [],
		places: p.places || [],
		label: e ? pericopeRef(e.p, lang) : (p.title || p.ref),
		payload: syntaxPayload(snap.value, p),
	}
}))

function load(ev, payload) {
	ev.target?.contentWindow?.PhosSyntax?.load(payload)
}
</script>

<style scoped lang="scss">
.snap {
	&__meta {
		color: var(--color-text-maxcontrast);
	}

	&__stale {
		color: var(--color-error);
	}

	&__kw td {
		padding: 1px 10px 1px 0;
	}

	&__orig {
		font-size: 1.15em;
	}

	&__peri {
		margin-top: 8px;

		summary {
			cursor: pointer;
			font-weight: bold;
		}
	}

	&__frame {
		width: 100%;
		height: 480px;
		border: 1px solid var(--color-border);
	}

	h4 {
		margin: 8px 0 2px;
		font-weight: bold;
	}
}
</style>
