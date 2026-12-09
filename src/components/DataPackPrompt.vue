<template>
	<div v-if="pack" class="datapack" :class="{ 'datapack--compact': compact }" data-datapack-prompt>
		<template v-if="dataPacks.canManage">
			<p>
				{{ t('phos', 'For this feature Phos needs the sentence analysis data ({source}, {size} MB). Download it to the server now?', { source: pack.source, size: mb }) }}
			</p>
			<div class="datapack__actions">
				<NcButton variant="primary" :disabled="busy" @click="install(null)">
					<template #icon>
						<NcLoadingIcon v-if="busy" :size="20" />
					</template>
					{{ t('phos', 'Download') }}
				</NcButton>
				<NcButton v-if="!compact" variant="tertiary" :disabled="busy" @click="fileInput.click()">
					{{ t('phos', 'Upload the file') }}
				</NcButton>
				<input ref="fileInput"
					type="file"
					accept=".tar"
					hidden
					@change="e => e.target.files[0] && install(e.target.files[0])">
			</div>
			<p v-if="!compact" class="datapack__hint">
				{{ t('phos', 'Server without internet access: fetch the file yourself and upload it here, or on the server run {cmd}.', { cmd: 'occ phos:data install --file=…' }) }}
				<a :href="pack.url" target="_blank" rel="noopener">{{ fileName }}</a>
			</p>
		</template>
		<p v-else>
			{{ t('phos', 'For this feature Phos needs the sentence analysis data ({source}). Please ask the administration of your Nextcloud to download it in Phos.', { source: pack.source }) }}
		</p>
		<p v-if="error" class="datapack__error" role="alert">
			{{ error }}
		</p>
	</div>
</template>

<script setup>
import { computed, ref } from 'vue'
import { t } from '@nextcloud/l10n'
import NcButton from '@nextcloud/vue/components/NcButton'
import NcLoadingIcon from '@nextcloud/vue/components/NcLoadingIcon'
import { dataPacks, installPack } from '../services/datapacks.js'

/**
 * "This feature needs data X -- download it?" (DataPackService): an admin downloads the pack
 * to the server (or uploads the file), everyone else is asked to turn to the admin.
 */
const props = defineProps({
	id: { type: String, default: 'syntax' },
	compact: { type: Boolean, default: false },
})
const emit = defineEmits(['installed'])

const pack = computed(() => dataPacks.packs[props.id])
const mb = computed(() => (pack.value.size / 1048576).toLocaleString(undefined, { maximumFractionDigits: 1 }))
const fileName = computed(() => String(pack.value.url).split('/').pop())
const busy = ref(false)
const error = ref('')
const fileInput = ref(null)

async function install(file) {
	busy.value = true
	error.value = ''
	try {
		await installPack(props.id, file)
		emit('installed')
	} catch (e) {
		error.value = t('phos', 'That did not work: {error}', { error: e.message })
	} finally {
		busy.value = false
	}
}
</script>

<style scoped lang="scss">
.datapack {
	max-width: 640px;
	margin: 24px auto;
	padding: 16px;
	border: 1px solid var(--color-border);
	border-radius: var(--border-radius-large);
	background: var(--color-background-hover);

	p {
		margin: 0 0 10px;
	}

	&__actions {
		display: flex;
		gap: 8px;
		flex-wrap: wrap;
		margin-bottom: 10px;
	}

	&__hint {
		font-size: 0.85em;
		color: var(--color-text-maxcontrast);

		a {
			text-decoration: underline;
		}
	}

	&__error {
		color: var(--color-error-text, var(--color-error));
	}

	&--compact {
		margin: 0;
		padding: 8px 10px;
		font-size: 0.9em;
	}
}
</style>
