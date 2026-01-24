<template>
	<div class="py-6">
		<div class="mb-6">
			<h1 class="text-2xl font-bold mb-2">Cuepoints</h1>
			<p class="text-muted">View and manage cue points from your Rekordbox library</p>
		</div>

		<!-- Status Bar -->
		<UCard class="mb-6">
			<div class="flex items-center justify-between">
				<div class="flex items-center gap-4">
					<div class="flex items-center gap-2">
						<UIcon name="lucide:disc-3" class="size-5" />
						<span>Rekordbox</span>
						<UBadge
							:color="rekordboxStatus?.rekordbox_running ? 'warning' : 'success'"
							variant="subtle"
							size="sm"
						>
							{{ rekordboxStatus?.rekordbox_running ? 'Running' : 'Closed' }}
						</UBadge>
					</div>
					<div v-if="rekordboxStatus?.database_accessible" class="text-muted text-sm">
						{{ rekordboxStatus.track_count }} tracks in database
					</div>
				</div>
				<div class="flex items-center gap-2">
					<UButton
						variant="outline"
						size="sm"
						:loading="isLoadingStatus"
						@click="refreshStatus"
					>
						<UIcon name="lucide:refresh-cw" class="size-4 mr-2" />
						Refresh
					</UButton>
					<UButton
						:disabled="!rekordboxStatus?.database_accessible || rekordboxStatus?.rekordbox_running"
						:loading="isLoadingTracks"
						@click="loadTracks"
					>
						<UIcon name="lucide:download" class="size-4 mr-2" />
						Load Tracks
					</UButton>
				</div>
			</div>
		</UCard>

		<!-- Warning if Rekordbox is running -->
		<UAlert
			v-if="rekordboxStatus?.rekordbox_running"
			color="warning"
			icon="lucide:alert-triangle"
			title="Rekordbox is running"
			description="Please close Rekordbox to access cuepoint data."
			class="mb-6"
		/>

		<!-- Track List with Cuepoints -->
		<div v-if="tracks.length > 0" class="space-y-4">
			<div class="flex items-center justify-between mb-4">
				<h2 class="text-xl font-semibold">Tracks with Cuepoints</h2>
				<UInput
					v-model="searchQuery"
					placeholder="Search tracks..."
					icon="lucide:search"
					class="w-64"
				/>
			</div>

			<div class="space-y-2">
				<UCard
					v-for="track in filteredTracks"
					:key="track.id"
					class="cursor-pointer hover:bg-muted/50 transition-colors"
					:class="{ 'ring-2 ring-primary': selectedTrack?.id === track.id }"
					@click="selectTrack(track)"
				>
					<div class="flex items-center justify-between">
						<div class="flex items-center gap-4">
							<div>
								<div class="font-medium">{{ track.title || 'Unknown Title' }}</div>
								<div class="text-sm text-muted">{{ track.artist || 'Unknown Artist' }}</div>
							</div>
						</div>
						<div class="flex items-center gap-4">
							<div v-if="track.bpm" class="text-sm text-muted">
								{{ track.bpm.toFixed(1) }} BPM
							</div>
							<div class="flex items-center gap-1">
								<div
									v-for="cue in track.cuepoints.slice(0, 8)"
									:key="cue.id"
									class="w-3 h-3 rounded-full"
									:style="{ backgroundColor: cuepoints.getColorHex(cue.color) }"
									:title="cue.name || cuepoints.getCueTypeName(cue.cue_type)"
								/>
								<span v-if="track.cuepoints.length > 8" class="text-xs text-muted ml-1">
									+{{ track.cuepoints.length - 8 }}
								</span>
							</div>
							<UBadge variant="subtle" size="sm">
								{{ track.cuepoints.length }} cues
							</UBadge>
						</div>
					</div>
				</UCard>
			</div>
		</div>

		<!-- Empty State -->
		<UCard v-else-if="!isLoadingTracks && rekordboxStatus?.database_accessible">
			<EmptyState
				icon="lucide:map-pin"
				title="No tracks loaded"
				description="Click 'Load Tracks' to fetch tracks with cuepoints from Rekordbox"
			/>
		</UCard>

		<!-- Cuepoint Detail Slideover -->
		<USlideover v-model:open="showDetail" :ui="{ width: 'max-w-xl' }">
			<template #content>
				<UCard v-if="selectedTrack" class="h-full">
					<template #header>
						<div class="flex items-center justify-between">
							<div>
								<h3 class="font-semibold text-lg">{{ selectedTrack.title }}</h3>
								<p class="text-sm text-muted">{{ selectedTrack.artist }}</p>
							</div>
							<UButton
								variant="ghost"
								icon="lucide:x"
								@click="showDetail = false"
							/>
						</div>
					</template>

					<div class="space-y-6">
						<!-- Track Info -->
						<div class="grid grid-cols-2 gap-4 text-sm">
							<div>
								<span class="text-muted">Duration:</span>
								<span class="ml-2">{{ selectedTrack.duration ? cuepoints.formatTime(selectedTrack.duration * 1000) : 'N/A' }}</span>
							</div>
							<div>
								<span class="text-muted">BPM:</span>
								<span class="ml-2">{{ selectedTrack.bpm?.toFixed(1) || 'N/A' }}</span>
							</div>
						</div>

						<!-- Cuepoints by Type -->
						<div v-for="(cues, type) in groupedCuepoints" :key="type" class="space-y-2">
							<h4 class="font-medium flex items-center gap-2">
								<UIcon
									:name="type === 'hot_cue' ? 'lucide:zap' : type === 'loop' ? 'lucide:repeat' : 'lucide:bookmark'"
									class="size-4"
								/>
								{{ type === 'hot_cue' ? 'Hot Cues' : type === 'loop' ? 'Loops' : 'Memory Cues' }}
								<UBadge variant="subtle" size="xs">{{ cues.length }}</UBadge>
							</h4>
							<div class="space-y-1">
								<div
									v-for="cue in cues"
									:key="cue.id"
									class="flex items-center gap-3 p-2 rounded-lg bg-muted/30 hover:bg-muted/50 transition-colors"
								>
									<div
										class="w-4 h-4 rounded-full flex-shrink-0"
										:style="{ backgroundColor: cuepoints.getColorHex(cue.color) }"
									/>
									<div class="flex-1 min-w-0">
										<div class="font-mono text-sm">
											{{ cuepoints.formatTime(cue.time_ms) }}
											<span v-if="cue.loop_end_ms" class="text-muted">
												→ {{ cuepoints.formatTime(cue.loop_end_ms) }}
											</span>
										</div>
										<div v-if="cue.name" class="text-sm text-muted truncate">
											{{ cue.name }}
										</div>
									</div>
									<div v-if="cue.hot_cue_number !== null" class="text-xs font-mono bg-muted px-2 py-0.5 rounded">
										{{ String.fromCharCode(65 + cue.hot_cue_number) }}
									</div>
								</div>
							</div>
						</div>

						<!-- Empty State -->
						<div v-if="selectedTrack.cuepoints.length === 0" class="text-center py-8 text-muted">
							No cuepoints found for this track
						</div>
					</div>
				</UCard>
			</template>
		</USlideover>
	</div>
</template>

<script lang="ts" setup>
import type { TrackWithCues } from '~/composables/useCuepoints'

const rekordbox = useRekordbox()
const cuepoints = useCuepoints()

const tracks = ref<TrackWithCues[]>([])
const selectedTrack = ref<TrackWithCues | null>(null)
const showDetail = ref(false)
const searchQuery = ref('')
const isLoadingStatus = ref(false)
const isLoadingTracks = ref(false)
const rekordboxStatus = ref<{
	rekordbox_running: boolean
	database_accessible: boolean
	track_count: number
	error: string | null
} | null>(null)

const filteredTracks = computed(() => {
	if (!searchQuery.value)
		return tracks.value

	const query = searchQuery.value.toLowerCase()
	return tracks.value.filter(
		track =>
			track.title?.toLowerCase().includes(query)
			|| track.artist?.toLowerCase().includes(query),
	)
})

const groupedCuepoints = computed(() => {
	if (!selectedTrack.value)
		return {}
	return cuepoints.groupByType(cuepoints.sortByTime(selectedTrack.value.cuepoints))
})

async function refreshStatus() {
	isLoadingStatus.value = true
	try {
		rekordboxStatus.value = await rekordbox.checkStatus()
	}
	catch (e) {
		console.error('Failed to check status:', e)
	}
	finally {
		isLoadingStatus.value = false
	}
}

async function loadTracks() {
	isLoadingTracks.value = true
	try {
		// Get all tracks from Rekordbox
		const rbTracks = await rekordbox.readRekordboxTracks()

		// Load cuepoints for each track
		const tracksWithCues: TrackWithCues[] = []
		for (const track of rbTracks) {
			try {
				const trackWithCues = await cuepoints.getTrackWithCues(track.rekordbox_id)
				if (trackWithCues.cuepoints.length > 0) {
					tracksWithCues.push(trackWithCues)
				}
			}
			catch (e) {
				// Skip tracks that fail to load
				console.warn(`Failed to load cuepoints for track ${track.rekordbox_id}:`, e)
			}
		}

		// Sort by number of cuepoints
		tracks.value = tracksWithCues.sort((a, b) => b.cuepoints.length - a.cuepoints.length)
	}
	catch (e) {
		console.error('Failed to load tracks:', e)
	}
	finally {
		isLoadingTracks.value = false
	}
}

function selectTrack(track: TrackWithCues) {
	selectedTrack.value = track
	showDetail.value = true
}

onMounted(async () => {
	await refreshStatus()
})
</script>
