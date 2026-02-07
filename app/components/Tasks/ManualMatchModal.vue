<template>
	<UModal :open="open" @update:open="(v: boolean) => !v && $emit('close')">
		<template #content>
			<UCard class="w-full max-w-2xl">
				<template #header>
					<div class="flex items-center justify-between">
						<div>
							<h3 class="font-semibold">
								Manual Match
							</h3>
							<p class="text-sm text-muted">
								{{ artist }} — {{ title }}
							</p>
						</div>
						<UButton variant="ghost" icon="lucide:x" size="sm" @click="$emit('close')" />
					</div>
				</template>

				<div class="space-y-4">
					<!-- Current match -->
					<div v-if="currentYoutubeId" class="p-3 rounded-lg border border-muted">
						<div class="text-xs text-muted mb-2">
							Current Match
						</div>
						<div class="flex items-center gap-3">
							<img
								:src="`https://img.youtube.com/vi/${currentYoutubeId}/default.jpg`"
								class="w-20 h-15 rounded object-cover"
							>
							<div class="flex-1 min-w-0">
								<div class="text-sm font-medium truncate">
									{{ currentYoutubeId }}
								</div>
								<UBadge
									v-if="currentConfidence"
									:color="confidenceColor(currentConfidence)"
									variant="subtle"
									size="sm"
								>
									{{ currentConfidence }}
								</UBadge>
							</div>
						</div>
					</div>

					<!-- Search -->
					<div class="flex gap-2">
						<UInput
							v-model="searchQuery"
							placeholder="Search YouTube..."
							class="flex-1"
							@keyup.enter="search"
						/>
						<UButton :loading="searching" @click="search">
							Search
						</UButton>
					</div>

					<!-- Results -->
					<div v-if="results.length > 0" class="max-h-[300px] overflow-y-auto space-y-2">
						<div
							v-for="result in results"
							:key="result.id"
							class="flex items-center gap-3 p-3 rounded-lg border cursor-pointer transition-colors"
							:class="selectedResult?.id === result.id ? 'border-primary bg-primary/5' : 'border-muted hover:border-primary/50'"
							@click="selectedResult = result"
						>
							<img
								:src="`https://img.youtube.com/vi/${result.id}/default.jpg`"
								class="w-20 h-15 rounded object-cover shrink-0"
							>
							<div class="flex-1 min-w-0">
								<div class="text-sm font-medium truncate">
									{{ result.title }}
								</div>
								<div class="text-xs text-muted truncate">
									{{ result.artist }}
								</div>
							</div>
							<div class="text-right shrink-0">
								<div class="text-sm font-mono">
									{{ formatDuration(result.duration * 1000) }}
								</div>
								<UBadge
									v-if="duration"
									:color="durationDiffColor(result.duration)"
									variant="subtle"
									size="xs"
								>
									{{ formatDurationDiff(result.duration) }}
								</UBadge>
							</div>
							<UIcon
								v-if="selectedResult?.id === result.id"
								name="lucide:check-circle"
								class="size-5 text-primary shrink-0"
							/>
						</div>
					</div>

					<div v-if="searched && results.length === 0" class="text-center text-sm text-muted py-4">
						No results found. Try a different search.
					</div>
				</div>

				<template #footer>
					<div class="flex justify-end gap-2">
						<UButton variant="outline" @click="$emit('close')">
							Cancel
						</UButton>
						<UButton :disabled="!selectedResult" @click="confirmSelection">
							Select Match
						</UButton>
					</div>
				</template>
			</UCard>
		</template>
	</UModal>
</template>

<script lang="ts" setup>
	import type { MatchConfidence, YouTubeSearchResult } from "~/types/track";

	const props = defineProps<{
		open: boolean
		title: string
		artist: string
		duration: number
		currentYoutubeId?: string
		currentConfidence?: MatchConfidence
	}>();

	const emit = defineEmits<{
		close: []
		select: [result: YouTubeSearchResult]
	}>();

	const youtube = useYouTube();

	const searchQuery = ref(`${props.artist} ${props.title}`.trim());
	const searching = ref(false);
	const searched = ref(false);
	const results = ref<YouTubeSearchResult[]>([]);
	const selectedResult = ref<YouTubeSearchResult | null>(null);

	// Reset when modal opens
	watch(() => props.open, (isOpen) => {
		if (isOpen) {
			searchQuery.value = `${props.artist} ${props.title}`.trim();
			results.value = [];
			selectedResult.value = null;
			searched.value = false;
		}
	});

	async function search() {
		if (!searchQuery.value.trim()) return;
		searching.value = true;
		searched.value = false;
		try {
			results.value = await youtube.searchTrack(searchQuery.value, "", 10);
			searched.value = true;
		} catch (e) {
			console.error("Search failed:", e);
		} finally {
			searching.value = false;
		}
	}

	function confirmSelection() {
		if (selectedResult.value) {
			emit("select", selectedResult.value);
		}
	}

	function confidenceColor(confidence: MatchConfidence) {
		const map = { high: "success", medium: "warning", low: "error" } as const;
		return map[confidence] || "neutral";
	}

	function formatDuration(ms: number): string {
		const totalSeconds = Math.floor(ms / 1000);
		const minutes = Math.floor(totalSeconds / 60);
		const seconds = totalSeconds % 60;
		return `${minutes}:${seconds.toString().padStart(2, "0")}`;
	}

	function durationDiffColor(ytDurationSecs: number) {
		if (!props.duration) return "neutral" as const;
		const diff = Math.abs(ytDurationSecs - props.duration / 1000);
		if (diff <= 5) return "success" as const;
		if (diff <= 15) return "warning" as const;
		return "error" as const;
	}

	function formatDurationDiff(ytDurationSecs: number): string {
		if (!props.duration) return "";
		const diff = ytDurationSecs - props.duration / 1000;
		const sign = diff >= 0 ? "+" : "-";
		return `${sign}${Math.abs(diff).toFixed(0)}s`;
	}
</script>
