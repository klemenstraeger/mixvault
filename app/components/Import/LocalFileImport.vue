<template>
	<UCard class="min-h-[400px]">
		<div class="space-y-6">
			<div>
				<h3 class="text-lg font-semibold mb-2">
					Import Local Audio Files
				</h3>
				<p class="text-sm text-muted">
					Select audio files from your computer to import directly into your library and Rekordbox.
				</p>
			</div>

			<!-- File picker -->
			<div class="flex gap-3">
				<UButton icon="lucide:folder-open" @click="selectFiles">
					Select Files
				</UButton>
				<UButton v-if="files.length > 0" variant="outline" @click="files = []">
					Clear All
				</UButton>
			</div>

			<!-- Loading metadata -->
			<LoadingState v-if="extractingMetadata" message="Extracting metadata..." />

			<!-- File list -->
			<div v-if="files.length > 0 && !extractingMetadata" class="space-y-4">
				<div class="text-sm text-muted">
					{{ files.length }} file{{ files.length !== 1 ? 's' : '' }} selected
				</div>

				<div class="max-h-[350px] overflow-y-auto space-y-2">
					<div
						v-for="(file, index) in files"
						:key="file.path"
						class="flex items-center gap-3 p-3 rounded-lg border border-muted"
					>
						<UIcon name="lucide:music" class="size-5 text-muted shrink-0" />
						<div class="flex-1 min-w-0 space-y-1">
							<UInput
								v-model="file.title"
								placeholder="Title"
								size="sm"
								class="w-full"
							/>
							<UInput
								v-model="file.artist"
								placeholder="Artist"
								size="sm"
								class="w-full"
							/>
						</div>
						<div class="text-sm text-muted font-mono whitespace-nowrap">
							{{ formatDuration(file.durationMs) }}
						</div>
						<UButton
							variant="ghost"
							size="xs"
							color="error"
							icon="lucide:x"
							@click="files.splice(index, 1)"
						/>
					</div>
				</div>

				<!-- Start Import -->
				<div class="flex justify-end">
					<UButton
						size="lg"
						icon="lucide:upload"
						:loading="importing"
						:disabled="files.length === 0"
						@click="startImport"
					>
						Start Import ({{ files.length }} files)
					</UButton>
				</div>
			</div>

			<!-- Empty state -->
			<EmptyState
				v-if="files.length === 0 && !extractingMetadata"
				icon="lucide:file-audio"
				title="No files selected"
				description="Click 'Select Files' to choose audio files to import."
			/>
		</div>
	</UCard>
</template>

<script lang="ts" setup>
	import { invoke } from "@tauri-apps/api/core";
	import { open } from "@tauri-apps/plugin-dialog";

	interface LocalFile {
		path: string
		title: string
		artist: string
		album: string
		durationMs: number | null
		bpm: number | null
		key: string | null
	}

	interface FileMetadata {
		title: string | null
		artist: string | null
		album: string | null
		genre: string | null
		duration_ms: number | null
		bpm: number | null
		key: string | null
	}

	const tracksStore = useTracksStore();
	const pipelineStore = usePipelineStore();
	const executor = usePipelineExecutor();
	const router = useRouter();
	const notify = useNotifications();

	const files = ref<LocalFile[]>([]);
	const extractingMetadata = ref(false);
	const importing = ref(false);

	async function selectFiles() {
		const selected = await open({
			multiple: true,
			filters: [{
				name: "Audio",
				extensions: ["mp3", "flac", "wav", "aac", "ogg", "m4a"]
			}]
		});

		if (!selected) return;

		const paths = Array.isArray(selected) ? selected : [selected];
		if (paths.length === 0) return;

		extractingMetadata.value = true;
		try {
			const newFiles: LocalFile[] = [];
			for (const path of paths) {
				try {
					const metadata = await invoke<FileMetadata>("extract_metadata", { path });
					newFiles.push({
						path,
						title: metadata.title || getFilename(path),
						artist: metadata.artist || "",
						album: metadata.album || "",
						durationMs: metadata.duration_ms,
						bpm: metadata.bpm,
						key: metadata.key
					});
				} catch (e) {
					// Fallback: use filename
					newFiles.push({
						path,
						title: getFilename(path),
						artist: "",
						album: "",
						durationMs: null,
						bpm: null,
						key: null
					});
				}
			}
			files.value = [...files.value, ...newFiles];
		} finally {
			extractingMetadata.value = false;
		}
	}

	async function startImport() {
		if (files.value.length === 0) return;
		importing.value = true;

		try {
			const pipelineItems = [];

			for (const file of files.value) {
				const trackId = `local_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`;

				await tracksStore.addTrack({
					id: trackId,
					spotifyId: null,
					rekordboxId: null,
					title: file.title,
					artist: file.artist,
					album: file.album,
					duration: file.durationMs,
					bpm: file.bpm,
					key: file.key,
					genre: null,
					energy: null,
					rating: null,
					tags: null,
					youtubeId: null,
					localPath: file.path,
					status: "downloaded",
					matchConfidence: null,
					matchReason: null,
					addedToSpotifyAt: null,
					matchedAt: null,
					downloadedAt: new Date().toISOString(),
					importedAt: null
				});

				pipelineItems.push({
					trackId,
					title: file.title,
					artist: file.artist,
					album: file.album,
					duration: file.durationMs || 0,
					localPath: file.path
				});
			}

			const batch = await pipelineStore.createLocalBatchJob({
				items: pipelineItems
			});

			executor.startBatch(batch.id);
			router.push("/tasks");
		} catch (e) {
			notify.error("Failed to start local import");
			console.error("Local import error:", e);
		} finally {
			importing.value = false;
		}
	}

	function getFilename(path: string): string {
		const parts = path.split("/");
		const name = parts[parts.length - 1] || "";
		return name.replace(/\.[^.]+$/, "");
	}

	function formatDuration(ms: number | null): string {
		if (!ms) return "--:--";
		const totalSeconds = Math.floor(ms / 1000);
		const minutes = Math.floor(totalSeconds / 60);
		const seconds = totalSeconds % 60;
		return `${minutes}:${seconds.toString().padStart(2, "0")}`;
	}
</script>
