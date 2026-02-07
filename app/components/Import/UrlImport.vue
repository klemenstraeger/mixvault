<template>
	<UCard class="min-h-[400px]">
		<div class="space-y-6">
			<div>
				<h3 class="text-lg font-semibold mb-2">
					Import from URLs
				</h3>
				<p class="text-sm text-muted">
					Paste YouTube, SoundCloud, or Bandcamp URLs to import audio directly.
				</p>
			</div>

			<!-- URL input -->
			<UFormField label="URLs" hint="One URL per line">
				<UTextarea
					v-model="urlInput"
					placeholder="https://www.youtube.com/watch?v=...
https://soundcloud.com/artist/track
https://artist.bandcamp.com/track/..."
					:rows="5"
				/>
			</UFormField>

			<div class="flex gap-2">
				<UButton
					:loading="fetching"
					:disabled="!urlInput.trim()"
					@click="fetchMetadata"
				>
					Fetch Info
				</UButton>
				<UButton v-if="tracks.length > 0" variant="outline" @click="tracks = []">
					Clear All
				</UButton>
			</div>

			<!-- Errors -->
			<UAlert
				v-if="fetchErrors.length > 0"
				color="warning"
				icon="lucide:alert-triangle"
				title="Some URLs failed"
				:description="fetchErrors.join(', ')"
			/>

			<!-- Track list -->
			<div v-if="tracks.length > 0" class="space-y-4">
				<div class="text-sm text-muted">
					{{ tracks.length }} track{{ tracks.length !== 1 ? 's' : '' }} ready
				</div>

				<div class="max-h-[300px] overflow-y-auto space-y-2">
					<div
						v-for="(track, index) in tracks"
						:key="index"
						class="flex items-center gap-3 p-3 rounded-lg border border-muted"
					>
						<!-- Source icon -->
						<UIcon :name="sourceIcon(track.sourceType)" class="size-5 shrink-0" />

						<!-- Thumbnail -->
						<img
							v-if="track.thumbnail"
							:src="track.thumbnail"
							class="w-16 h-12 rounded object-cover shrink-0"
						>

						<!-- Info -->
						<div class="flex-1 min-w-0">
							<div class="font-medium text-sm truncate">
								{{ track.title }}
							</div>
							<div class="text-xs text-muted truncate">
								{{ track.artist }}
							</div>
						</div>

						<!-- Duration -->
						<div class="text-sm text-muted font-mono whitespace-nowrap">
							{{ formatDuration(track.durationSecs) }}
						</div>

						<!-- Source badge -->
						<UBadge variant="subtle" size="xs">
							{{ track.sourceType }}
						</UBadge>

						<!-- Remove -->
						<UButton
							variant="ghost"
							size="xs"
							color="error"
							icon="lucide:x"
							@click="tracks.splice(index, 1)"
						/>
					</div>
				</div>

				<!-- Import button -->
				<div class="flex justify-end">
					<UButton
						size="lg"
						icon="lucide:download"
						:loading="importing"
						@click="startImport"
					>
						Import {{ tracks.length }} Track{{ tracks.length !== 1 ? 's' : '' }}
					</UButton>
				</div>
			</div>
		</div>
	</UCard>
</template>

<script lang="ts" setup>
	import { invoke } from "@tauri-apps/api/core";

	interface UrlTrack {
		url: string
		title: string
		artist: string
		album: string
		durationSecs: number
		thumbnail: string | null
		sourceId: string | null
		sourceType: "youtube" | "soundcloud" | "bandcamp" | "url"
	}

	interface UrlMetadata {
		title: string | null
		artist: string | null
		album: string | null
		duration_secs: number | null
		thumbnail: string | null
		source_id: string | null
	}

	const tracksStore = useTracksStore();
	const pipelineStore = usePipelineStore();
	const executor = usePipelineExecutor();
	const router = useRouter();
	const notify = useNotifications();

	const urlInput = ref("");
	const tracks = ref<UrlTrack[]>([]);
	const fetching = ref(false);
	const importing = ref(false);
	const fetchErrors = ref<string[]>([]);

	function detectSourceType(url: string): "youtube" | "soundcloud" | "bandcamp" | "url" {
		if (/youtube\.com|youtu\.be|music\.youtube\.com/i.test(url)) return "youtube";
		if (/soundcloud\.com/i.test(url)) return "soundcloud";
		if (/\.bandcamp\.com/i.test(url)) return "bandcamp";
		return "url";
	}

	async function fetchMetadata() {
		const urls = urlInput.value
			.split("\n")
			.map((u) => u.trim())
			.filter((u) => u.length > 0);

		if (urls.length === 0) return;

		fetching.value = true;
		fetchErrors.value = [];

		try {
			for (const url of urls) {
				try {
					const metadata = await invoke<UrlMetadata>("extract_url_metadata", { url });
					tracks.value.push({
						url,
						title: metadata.title || "Unknown Title",
						artist: metadata.artist || "Unknown Artist",
						album: metadata.album || "",
						durationSecs: metadata.duration_secs || 0,
						thumbnail: metadata.thumbnail,
						sourceId: metadata.source_id,
						sourceType: detectSourceType(url)
					});
				} catch (e) {
					fetchErrors.value.push(url);
					console.error(`Failed to fetch metadata for ${url}:`, e);
				}
			}
		} finally {
			fetching.value = false;
		}
	}

	async function startImport() {
		if (tracks.value.length === 0) return;
		importing.value = true;

		try {
			const pipelineItems = [];

			for (const track of tracks.value) {
				const trackId = `url_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`;

				await tracksStore.addTrack({
					id: trackId,
					spotifyId: null,
					rekordboxId: null,
					title: track.title,
					artist: track.artist,
					album: track.album,
					duration: track.durationSecs ? track.durationSecs * 1000 : null,
					bpm: null,
					key: null,
					genre: null,
					energy: null,
					rating: null,
					tags: null,
					youtubeId: track.sourceType === "youtube" ? track.sourceId : null,
					localPath: null,
					status: "new",
					matchConfidence: null,
					matchReason: null,
					sourceType: track.sourceType,
					sourceUrl: track.url,
					addedToSpotifyAt: null,
					matchedAt: null,
					downloadedAt: null,
					importedAt: null
				});

				pipelineItems.push({
					trackId,
					title: track.title,
					artist: track.artist,
					album: track.album,
					duration: track.durationSecs ? track.durationSecs * 1000 : 0,
					sourceUrl: track.url,
					sourceType: track.sourceType
				});
			}

			const batch = await pipelineStore.createUrlBatchJob({
				items: pipelineItems
			});

			executor.startBatch(batch.id);
			router.push("/tasks");
		} catch (e) {
			notify.error("Failed to start URL import");
			console.error("URL import error:", e);
		} finally {
			importing.value = false;
		}
	}

	function sourceIcon(type: string): string {
		switch (type) {
		case "youtube": return "logos:youtube-icon";
		case "soundcloud": return "logos:soundcloud";
		case "bandcamp": return "lucide:disc";
		default: return "lucide:link";
		}
	}

	function formatDuration(secs: number): string {
		if (!secs) return "--:--";
		const minutes = Math.floor(secs / 60);
		const seconds = Math.floor(secs % 60);
		return `${minutes}:${seconds.toString().padStart(2, "0")}`;
	}
</script>
