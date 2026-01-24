<template>
	<div>
		<!-- Downloading -->
		<div v-if="isDownloading" class="flex flex-col items-center justify-center py-12">
			<UIcon name="lucide:download" class="size-12 mb-4 text-primary animate-bounce" />
			<h3 class="text-lg font-semibold mb-2">Downloading Tracks</h3>
			<p class="text-muted mb-4">
				{{ progress.completed }} of {{ progress.total }} completed
			</p>
			<UProgress :value="(progress.completed / progress.total) * 100" class="w-64" />
			<div v-if="currentDownloadProgress !== undefined" class="mt-4 text-sm text-muted">
				Current: {{ currentDownloadProgress.toFixed(0) }}%
			</div>
		</div>

		<!-- Download complete -->
		<div v-else class="space-y-4">
			<div class="flex items-center justify-between">
				<h3 class="text-lg font-semibold">Download Complete</h3>
				<UBadge color="success" variant="subtle">
					{{ progress.completed }} tracks downloaded
				</UBadge>
			</div>

			<div class="text-center py-8">
				<UIcon name="lucide:check-circle" class="size-16 text-success mx-auto mb-4" />
				<p class="text-lg mb-4">All tracks have been downloaded!</p>
				<p class="text-muted">
					Files saved to: {{ downloadPath }}
				</p>
				<p class="text-sm text-muted mt-2">
					Click "Import to Rekordbox" to add these tracks to your Rekordbox library.
				</p>
			</div>
		</div>
	</div>
</template>

<script lang="ts" setup>
defineProps<{
	isDownloading: boolean
	progress: { completed: number; total: number }
	currentDownloadProgress?: number
	downloadPath: string
}>()
</script>
