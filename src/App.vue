<template>
	<NcContent app-name="phos">
		<NcAppNavigation v-if="!route.meta.bare" :aria-label="t('phos', 'Phos navigation')">
			<template #list>
				<template v-for="group in navGroups" :key="group.name">
					<NcAppNavigationCaption :name="group.name" />
					<NcAppNavigationItem v-for="item in group.items"
						:key="item.to || item.href"
						:name="item.name"
						:to="item.to"
						:href="item.href">
						<template #icon>
							<NcIconSvgWrapper :path="item.icon" />
						</template>
						<template v-if="item.count" #counter>
							<NcCounterBubble :count="item.count" :type="item.highlight ? 'highlighted' : ''" />
						</template>
					</NcAppNavigationItem>
				</template>
			</template>
			<template #footer>
				<div class="phos-syncstate" :class="{ 'phos-syncstate--off': !state.online }">
					<NcIconSvgWrapper :path="state.online ? iconSync : iconOffline" :size="18" :class="{ 'phos-spin': state.syncing }" />
					<span>{{ syncText }}</span>
					<NcButton variant="tertiary" :aria-label="t('phos', 'Sync now')" @click="syncNow">
						{{ t('phos', 'Sync') }}
					</NcButton>
				</div>
			</template>
		</NcAppNavigation>
		<NcAppContent :data-phos-theme="readerTheme() || null">
			<NcEmptyContent v-if="startError" :name="t('phos', 'Phos could not start')" :description="startError" />
			<NcEmptyContent v-else-if="!state.ready" :name="t('phos', 'Loading …')">
				<template #icon>
					<NcLoadingIcon />
				</template>
			</NcEmptyContent>
			<router-view v-else />
			<GlobalTextHover v-if="state.ready" />
			<GlobalSelectionBar v-if="state.ready" />
		</NcAppContent>
	</NcContent>
</template>

<script setup>
import GlobalTextHover from './components/GlobalTextHover.vue'
import GlobalSelectionBar from './components/GlobalSelectionBar.vue'
import { computed, onMounted, onBeforeUnmount, ref, watch } from 'vue'
import { t, n, getLanguage } from '@nextcloud/l10n'
import NcContent from '@nextcloud/vue/components/NcContent'
import NcAppNavigation from '@nextcloud/vue/components/NcAppNavigation'
import NcAppNavigationCaption from '@nextcloud/vue/components/NcAppNavigationCaption'
import NcAppNavigationItem from '@nextcloud/vue/components/NcAppNavigationItem'
import NcAppContent from '@nextcloud/vue/components/NcAppContent'
import NcIconSvgWrapper from '@nextcloud/vue/components/NcIconSvgWrapper'
import NcCounterBubble from '@nextcloud/vue/components/NcCounterBubble'
import NcEmptyContent from '@nextcloud/vue/components/NcEmptyContent'
import NcLoadingIcon from '@nextcloud/vue/components/NcLoadingIcon'
import NcButton from '@nextcloud/vue/components/NcButton'
import { showError, showWarning } from '@nextcloud/dialogs'
import { engine, state, start, loadModules, readerTheme } from './services/phos.js'
import { useRoute } from 'vue-router'
import * as I from './icons.js'

const route = useRoute()
const iconSync = I.iconSync
const iconOffline = I.iconOffline
const startError = ref('')

// grouped the way the desktop's own sectioned toolbar reads (unit_modulechrome.pas's
// hairline-separated button groups) -- a flat 17-route list read as one undifferentiated
// block, this doesn't.
const navGroups = computed(() => [
	{
		name: t('phos', 'Bible & study'),
		items: [
			{ to: '/read', name: t('phos', 'Bible reading'), icon: I.iconReading },
			{ to: '/search', name: t('phos', 'Search'), icon: I.iconSearch },
			{ to: '/facts', name: t('phos', 'Facts'), icon: I.iconFacts },
			{ to: '/synopsis', name: t('phos', 'Gospel synopsis'), icon: I.iconSynopsis },
			{ to: '/wordstudy', name: t('phos', 'Word study'), icon: I.iconWordStudy },
			{ to: '/interlinear', name: t('phos', 'Interlinear'), icon: I.iconInterlinear },
			{ to: '/syntax', name: t('phos', 'Sentence structure'), icon: I.iconSyntax },
		],
	},
	{
		name: t('phos', 'My own'),
		items: [
			{ to: '/bookmarks', name: t('phos', 'Bookmarks'), icon: I.iconBookmarks },
			{ to: '/notes', name: t('phos', 'Notes'), icon: I.iconNotes },
			{ to: '/pads', name: t('phos', 'Study pads'), icon: I.iconPads },
			{ to: '/plan', name: t('phos', 'Reading plan'), icon: I.iconPlan },
			{ to: '/projects', name: t('phos', 'Projects'), icon: I.iconProjects },
			{ to: '/sermons', name: t('phos', 'Sermons'), icon: I.iconSermon },
			{ to: '/planner', name: t('phos', 'Planner'), icon: I.iconToday },
		],
	},
	{
		name: t('phos', 'Presentation'),
		items: [
			{ to: '/decks', name: t('phos', 'Presentations'), icon: I.iconDecks },
			{ to: '/remote', name: t('phos', 'Remote'), icon: I.iconRemote },
		],
	},
	{
		name: t('phos', 'Nextcloud sync'),
		items: [
			{ to: '/shared', name: t('phos', 'Shared'), icon: I.iconShared },
			{ to: '/conflicts', name: t('phos', 'Conflicts'), icon: I.iconConflicts, count: state.conflicts?.length || 0, highlight: true },
			{ to: '/devices', name: t('phos', 'Devices'), icon: I.iconDevices },
			// The user guide lives on the project website (German or English pages).
			{ href: 'https://germanswordmodules.github.io/docs/nextcloud-web.html?lang=' + (getLanguage().startsWith('de') ? 'de' : 'en'), name: t('phos', 'Help'), icon: I.iconHelp },
		],
	},
])

const syncText = computed(() => {
	if (!state.online) {
		return state.outbox
			? n('phos', 'Offline – %n change waiting', 'Offline – %n changes waiting', state.outbox)
			: t('phos', 'Offline')
	}
	if (state.syncing) {
		return t('phos', 'Syncing …')
	}
	if (state.outbox) {
		return n('phos', '%n change waiting', '%n changes waiting', state.outbox)
	}
	return state.lastSync ? t('phos', 'Synced {time}', { time: new Date(state.lastSync).toLocaleTimeString() }) : ''
})

async function syncNow() {
	try {
		await engine.sync()
	} catch (e) {
		showError(t('phos', 'Sync failed: {error}', { error: e.message }))
	}
}

let timer = null
const onFocus = () => engine.sync().catch(() => {})
onMounted(async () => {
	try {
		await Promise.all([start(), loadModules()])
	} catch (e) {
		startError.value = e.message
		return
	}
	timer = setInterval(() => engine.sync().catch(() => {}), 30000)
	window.addEventListener('focus', onFocus)
})
onBeforeUnmount(() => {
	clearInterval(timer)
	window.removeEventListener('focus', onFocus)
})

// server answers that deserve a word
watch(() => state.lastProblem, p => {
	if (p) {
		if (p.status === 'conflict') {
			showWarning(t('phos', 'Your edit collided with another device. See “Conflicts”.'))
		} else if (p.status === 'forbidden') {
			showError(t('phos', 'This item is shared read-only; your change was undone.'))
		} else {
			showError(t('phos', 'The server rejected a change: {error}', { error: p.error || p.status }))
		}
	}
})
</script>

<style lang="scss">
@use './style.scss';
</style>

<style scoped lang="scss">
.phos-syncstate {
	display: flex;
	align-items: center;
	gap: 6px;
	padding: 6px 12px;
	font-size: 0.9em;
	color: var(--color-text-maxcontrast);

	span {
		flex: 1;
	}

	&--off {
		color: var(--color-warning-text);
	}
}

.phos-spin {
	animation: phos-spin 1.2s linear infinite;
}

@keyframes phos-spin {
	to { transform: rotate(360deg); }
}
</style>
