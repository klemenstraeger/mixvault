<template>
	<USlideover
		:open="!!track"
		side="right"
		:ui="{ width: 'max-w-lg' }"
		@update:open="(v: boolean) => !v && emit('close')"
	>
		<template #header>
			<div v-if="track" class="flex items-center gap-3 min-w-0 pr-2">
				<div class="min-w-0 flex-1">
					<h3 class="font-semibold truncate">
						{{ track.title }}
					</h3>
					<p class="text-sm text-muted truncate">
						{{ track.artist || 'Unknown Artist' }}
					</p>
				</div>
				<UBadge
					:color="trackStatus.getStatusBadgeColor(track.status)"
					variant="subtle"
					size="sm"
				>
					{{ trackStatus.getStatusLabel(track.status) }}
				</UBadge>
			</div>
		</template>

		<template #body>
			<div v-if="track" class="space-y-6">
				<!-- Waveform Player -->
				<div v-if="track.localPath">
					<WaveformPlayer
						:file-path="track.localPath"
						:track-id="track.id"
						compact
					/>
				</div>

				<!-- Quick Actions -->
				<div class="flex flex-wrap gap-1.5">
					<UButton
						v-if="track.status === 'matched' && !track.localPath"
						size="sm"
						variant="outline"
						icon="lucide:download"
						:loading="isDownloading"
						@click="handleDownload"
					>
						Download
					</UButton>
					<UButton
						v-if="track.localPath"
						size="sm"
						variant="outline"
						icon="lucide:folder-open"
						@click="openInFinder"
					>
						Finder
					</UButton>
					<UButton
						size="sm"
						variant="outline"
						icon="lucide:pencil"
						@click="emit('editMetadata', track)"
					>
						Edit
					</UButton>
					<UButton
						v-if="track.rekordboxId && track.status !== 'deleted_from_rekordbox'"
						size="sm"
						variant="outline"
						icon="lucide:upload"
						:loading="isPushing"
						@click="handlePushToRB"
					>
						Push to RB
					</UButton>
					<UButton
						v-if="track.status === 'matched'"
						size="sm"
						variant="outline"
						icon="lucide:search"
						@click="emit('changeMatch', track)"
					>
						Re-match
					</UButton>
					<UButton
						v-if="track.status === 'deleted_from_rekordbox' && track.localPath"
						size="sm"
						variant="outline"
						icon="lucide:undo-2"
						:loading="isReimporting"
						@click="handleReimport"
					>
						Re-import
					</UButton>
					<UButton
						size="sm"
						variant="outline"
						color="error"
						icon="lucide:trash-2"
						@click="emit('delete', track)"
					>
						Delete
					</UButton>
				</div>

				<!-- Metadata Grid -->
				<div class="grid grid-cols-2 gap-x-4 gap-y-2 text-sm">
					<div>
						<span class="text-muted">BPM</span>
						<p class="font-mono">{{ track.bpm ? track.bpm.toFixed(0) : '-' }}</p>
					</div>
					<div>
						<span class="text-muted">Key</span>
						<p>
							<UBadge v-if="track.key" variant="subtle" size="xs">{{ track.key }}</UBadge>
							<span v-else>-</span>
						</p>
					</div>
					<div>
						<span class="text-muted">Duration</span>
						<p class="font-mono">{{ formatDuration(track.duration) }}</p>
					</div>
					<div>
						<span class="text-muted">Energy</span>
						<p>
							<UBadge
								v-if="track.energy"
								:color="energyColorMap[track.energy] || 'neutral'"
								variant="subtle"
								size="xs"
							>
								{{ track.energy }}
							</UBadge>
							<span v-else>-</span>
						</p>
					</div>
					<div>
						<span class="text-muted">Genre</span>
						<p>{{ track.genre || '-' }}</p>
					</div>
					<div>
						<span class="text-muted">Album</span>
						<p class="truncate">{{ track.album || '-' }}</p>
					</div>
					<div v-if="track.sourceType">
						<span class="text-muted">Source</span>
						<p class="capitalize">{{ track.sourceType }}</p>
					</div>
					<div v-if="track.matchConfidence">
						<span class="text-muted">Match</span>
						<p>
							<UBadge
								:color="track.matchConfidence === 'high' ? 'success' : track.matchConfidence === 'medium' ? 'warning' : 'error'"
								variant="subtle"
								size="xs"
							>
								{{ track.matchConfidence }}
							</UBadge>
						</p>
					</div>
				</div>

				<!-- Rating -->
				<div>
					<p class="text-xs font-semibold text-muted uppercase tracking-wide mb-1.5">Rating</p>
					<StarRating
						:model-value="track.rating"
						@update:model-value="tracksStore.updateTrack(track!.id, { rating: $event })"
					/>
				</div>

				<!-- Tags -->
				<div>
					<p class="text-xs font-semibold text-muted uppercase tracking-wide mb-1.5">Tags</p>
					<TagEditor
						:model-value="track.tags"
						:all-tags="tracksStore.allTags"
						placeholder="Add tag..."
						@update:model-value="tracksStore.updateTrack(track!.id, { tags: $event })"
					/>
				</div>

				<!-- Rekordbox Section -->
				<div v-if="track.rekordboxId" class="space-y-2">
					<p class="text-xs font-semibold text-muted uppercase tracking-wide">Rekordbox</p>
					<div class="flex flex-wrap gap-1.5">
						<UButton
							v-if="track.localPath"
							size="sm"
							variant="outline"
							icon="lucide:map-pin"
							@click="emit('cuePoints', track)"
						>
							Cue Points
						</UButton>
						<UButton
							size="sm"
							variant="outline"
							icon="lucide:list-music"
							@click="emit('addToPlaylist', track)"
						>
							Add to Playlist
						</UButton>
						<UButton
							v-if="track.localPath"
							size="sm"
							variant="outline"
							icon="lucide:scan-eye"
							@click="emit('spectrogram', track)"
						>
							Spectrogram
						</UButton>
					</div>
				</div>

				<!-- Timestamps -->
				<div class="text-xs text-muted space-y-1 pt-2 border-t border-muted">
					<p>Added: {{ formatDateFull(track.createdAt) }}</p>
					<p v-if="track.matchedAt">Matched: {{ formatDateFull(track.matchedAt) }}</p>
					<p v-if="track.downloadedAt">Downloaded: {{ formatDateFull(track.downloadedAt) }}</p>
					<p v-if="track.importedAt">Imported: {{ formatDateFull(track.importedAt) }}</p>
				</div>
			</div>
		</template>
	</USlideover>
</template>

<script lang="ts" setup>
	import type { Track } from "~/types/track";
	import { open } from "@tauri-apps/plugin-shell";

	const props = defineProps<{
		track: Track | null
	}>();

	const emit = defineEmits<{
		close: []
		editMetadata: [track: Track]
		changeMatch: [track: Track]
		delete: [track: Track]
		cuePoints: [track: Track]
		addToPlaylist: [track: Track]
		spectrogram: [track: Track]
	}>();

	const tracksStore = useTracksStore();
	const trackStatus = useTrackStatus();
	const downloader = useDownloader();
	const rekordbox = useRekordbox();
	const notify = useNotifications();

	const isDownloading = ref(false);
	const isPushing = ref(false);
	const isReimporting = ref(false);

	const energyColorMap: Record<string, "info" | "success" | "warning" | "error"> = {
		chill: "info",
		medium: "success",
		high: "warning",
		peak: "error"
	};

	async function handleDownload() {
		if (!props.track) return;
		isDownloading.value = true;
		try {
			await downloader.downloadTrack(props.track);
			notify.success(`Downloaded "${props.track.title}"`);
		} catch {
			notify.error(`Failed to download "${props.track.title}"`);
		} finally {
			isDownloading.value = false;
		}
	}

	async function handlePushToRB() {
		if (!props.track) return;
		isPushing.value = true;
		try {
			await rekordbox.pushMetadataToRekordbox(props.track);
			notify.success(`Pushed "${props.track.title}" to Rekordbox`);
		} catch {
			notify.error("Failed to push metadata");
		} finally {
			isPushing.value = false;
		}
	}

	async function handleReimport() {
		if (!props.track) return;
		isReimporting.value = true;
		try {
			const result = await rekordbox.importToRekordbox([props.track]);
			if (result.success) {
				await tracksStore.updateTrack(props.track.id, { status: "imported" });
				notify.success(`Re-imported "${props.track.title}" to Rekordbox`);
			} else {
				notify.error(`Failed to re-import: ${result.message}`);
			}
		} catch (e) {
			notify.error(`Failed to re-import: ${e instanceof Error ? e.message : e}`);
		} finally {
			isReimporting.value = false;
		}
	}

	async function openInFinder() {
		if (!props.track?.localPath) return;
		const folder = props.track.localPath.substring(0, props.track.localPath.lastIndexOf("/"));
		await open(folder);
	}

	function formatDuration(ms: number | null): string {
		if (!ms) return "-";
		const totalSeconds = Math.floor(ms / 1000);
		const minutes = Math.floor(totalSeconds / 60);
		const seconds = totalSeconds % 60;
		return `${minutes}:${seconds.toString().padStart(2, "0")}`;
	}

	function formatDateFull(dateStr: string): string {
		return new Date(dateStr).toLocaleDateString("en-US", {
			month: "short",
			day: "numeric",
			year: "numeric",
			hour: "2-digit",
			minute: "2-digit"
		});
	}
</script>
