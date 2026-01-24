<template>
	<div>
		<!-- Matching in progress -->
		<div v-if="isMatching" class="flex flex-col items-center justify-center py-12">
			<UIcon name="lucide:brain" class="size-12 mb-4 text-primary animate-pulse" />
			<h3 class="text-lg font-semibold mb-2">AI Matching in Progress</h3>
			<p class="text-muted mb-4">
				Matching {{ progress.current }} of {{ progress.total }} tracks...
			</p>
			<UProgress :value="(progress.current / progress.total) * 100" class="w-64" />
		</div>

		<!-- Results view -->
		<div v-else class="space-y-4">
			<div class="flex items-center justify-between">
				<h3 class="text-lg font-semibold">Review Matches</h3>
				<div class="flex gap-2">
					<UBadge color="success" variant="subtle">
						{{ stats.high }} high confidence
					</UBadge>
					<UBadge color="warning" variant="subtle">
						{{ stats.medium }} medium
					</UBadge>
					<UBadge color="error" variant="subtle">
						{{ stats.low }} low/none
					</UBadge>
				</div>
			</div>

			<div class="max-h-[400px] overflow-y-auto space-y-3">
				<div
					v-for="match in results"
					:key="match.trackId"
					class="p-4 rounded-lg border border-muted"
				>
					<div class="flex items-start justify-between gap-4">
						<div class="flex-1 min-w-0">
							<div class="font-medium">{{ match.spotifyTrack?.title }}</div>
							<div class="text-sm text-muted">{{ match.spotifyTrack?.artist }}</div>
						</div>
						<UBadge
							:color="getConfidenceColor(match.matchResult?.confidence)"
							variant="subtle"
						>
							{{ match.matchResult?.confidence || 'unknown' }}
						</UBadge>
					</div>
					<div v-if="match.youtubeResult" class="mt-3 p-3 bg-muted/30 rounded">
						<div class="flex items-center gap-3">
							<img
								v-if="match.youtubeResult.thumbnail"
								:src="match.youtubeResult.thumbnail"
								class="size-12 rounded object-cover"
							/>
							<div class="flex-1 min-w-0">
								<div class="text-sm font-medium truncate">{{ match.youtubeResult.title }}</div>
								<div class="text-xs text-muted truncate">{{ match.youtubeResult.artist }}</div>
							</div>
						</div>
						<div class="mt-2 text-xs text-muted">{{ match.matchResult?.reason }}</div>
					</div>
					<div v-else class="mt-3 p-3 bg-error/10 text-error rounded text-sm">
						No match found: {{ match.matchResult?.reason || 'Unknown error' }}
					</div>
				</div>
			</div>
		</div>
	</div>
</template>

<script lang="ts" setup>
import type { SpotifyTrack, YouTubeSearchResult, AIMatchResult, MatchConfidence } from '~/types/track'

export interface MatchResultItem {
	trackId: string
	spotifyTrack?: SpotifyTrack
	youtubeResult: YouTubeSearchResult | null
	matchResult: AIMatchResult | null
}

defineProps<{
	isMatching: boolean
	progress: { current: number; total: number }
	results: MatchResultItem[]
	stats: { high: number; medium: number; low: number }
}>()

function getConfidenceColor(confidence?: MatchConfidence | null): 'success' | 'warning' | 'error' {
	switch (confidence) {
		case 'high': return 'success'
		case 'medium': return 'warning'
		default: return 'error'
	}
}
</script>
