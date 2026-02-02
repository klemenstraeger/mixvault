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
	import { PIPELINE } from "~/constants";

	defineProps<{
		tracksCount: number
		playlistName: string
	}>();

	const matchingConcurrency = defineModel<number>("matchingConcurrency", {
		default: PIPELINE.DEFAULT_MATCHING_CONCURRENCY
	});
	const downloadConcurrency = defineModel<number>("downloadConcurrency", {
		default: PIPELINE.DEFAULT_DOWNLOAD_CONCURRENCY
	});
</script>
