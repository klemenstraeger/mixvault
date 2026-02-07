<template>
	<div class="space-y-6">
		<div class="text-center py-4">
			<UIcon name="lucide:rocket" class="size-12 text-primary mx-auto mb-4" />
			<h3 class="text-lg font-semibold mb-2">
				Ready to Import
			</h3>
			<p class="text-muted">
				{{ tracksCount }} track{{ tracksCount > 1 ? 's' : '' }} will be matched, downloaded, and imported to Rekordbox.
			</p>
		</div>

		<!-- Preset Selector -->
		<div class="max-w-md mx-auto">
			<h4 class="font-medium text-sm text-muted uppercase tracking-wide mb-3">
				Presets
			</h4>
			<PipelinePresetSelector
				:current-config="currentPresetConfig"
				@apply="applyPreset"
			/>
		</div>

		<!-- Concurrency Settings -->
		<div class="space-y-4 max-w-md mx-auto">
			<h4 class="font-medium text-sm text-muted uppercase tracking-wide">
				Pipeline Settings
			</h4>

			<UFormField label="Matching Concurrency" hint="Parallel YouTube search & AI matching operations">
				<div class="flex items-center gap-4">
					<URange
						v-model="matchingConcurrency"
						:min="1"
						:max="5"
						:step="1"
						class="flex-1"
					/>
					<span class="text-sm font-mono w-6 text-center">{{ matchingConcurrency }}</span>
				</div>
			</UFormField>

			<UFormField label="Download Concurrency" hint="Parallel audio downloads">
				<div class="flex items-center gap-4">
					<URange
						v-model="downloadConcurrency"
						:min="1"
						:max="5"
						:step="1"
						class="flex-1"
					/>
					<span class="text-sm font-mono w-6 text-center">{{ downloadConcurrency }}</span>
				</div>
			</UFormField>
		</div>

		<!-- Rekordbox Playlist -->
		<div class="space-y-4 max-w-md mx-auto">
			<h4 class="font-medium text-sm text-muted uppercase tracking-wide">
				Rekordbox Playlist
			</h4>
			<UFormField label="Target Playlist" hint="Tracks will be added to this playlist after import">
				<RekordboxPlaylistSelector
					v-model="targetPlaylistId"
					:default-new-name="playlistName"
					@selected="handlePlaylistSelected"
				/>
			</UFormField>
		</div>

		<!-- Summary -->
		<div class="p-4 rounded-lg bg-muted/30 max-w-md mx-auto">
			<div class="flex items-center justify-between text-sm mb-2">
				<span class="text-muted">Playlist</span>
				<span class="font-medium">{{ playlistName }}</span>
			</div>
			<div class="flex items-center justify-between text-sm mb-2">
				<span class="text-muted">Tracks</span>
				<span class="font-medium">{{ tracksCount }}</span>
			</div>
			<div class="flex items-center justify-between text-sm">
				<span class="text-muted">Rekordbox Import</span>
				<span class="font-medium">Automatic</span>
			</div>
		</div>
	</div>
</template>

<script lang="ts" setup>
	import type { PipelinePreset } from "~/types/pipeline";
	import { PIPELINE } from "~/constants";

	const props = defineProps<{
		tracksCount: number
		playlistName: string
		audioFormat: string
		audioQuality: string
		qualityCheckEnabled: boolean
		autoApproveThreshold: string
		normalizationEnabled: boolean
		normalizationTargetLufs: string
	}>();

	const emit = defineEmits<{
		"apply-preset": [preset: PipelinePreset]
		"update:targetPlaylistId": [value: string | null]
		"update:targetPlaylistName": [value: string | null]
	}>();

	const targetPlaylistId = ref<string | null>(null);
	const targetPlaylistName = ref<string | null>(null);

	function handlePlaylistSelected(playlist: { id: string | null; name: string }) {
		targetPlaylistId.value = playlist.id;
		targetPlaylistName.value = playlist.name || null;
		emit("update:targetPlaylistId", playlist.id);
		emit("update:targetPlaylistName", playlist.name || null);
	}

	const matchingConcurrency = defineModel<number>("matchingConcurrency", {
		default: PIPELINE.DEFAULT_MATCHING_CONCURRENCY
	});
	const downloadConcurrency = defineModel<number>("downloadConcurrency", {
		default: PIPELINE.DEFAULT_DOWNLOAD_CONCURRENCY
	});

	const currentPresetConfig = computed(() => ({
		concurrency: {
			matching: matchingConcurrency.value,
			downloading: downloadConcurrency.value,
			importing: PIPELINE.DEFAULT_IMPORT_CONCURRENCY
		},
		audioFormat: props.audioFormat,
		audioQuality: props.audioQuality,
		qualityCheckEnabled: props.qualityCheckEnabled,
		autoApproveThreshold: props.autoApproveThreshold,
		normalizationEnabled: props.normalizationEnabled,
		normalizationTargetLufs: props.normalizationTargetLufs
	}));

	function applyPreset(preset: PipelinePreset) {
		matchingConcurrency.value = preset.concurrency.matching;
		downloadConcurrency.value = preset.concurrency.downloading;
		emit("apply-preset", preset);
	}
</script>
