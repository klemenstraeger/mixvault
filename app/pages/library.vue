<template>
	<div class="py-6">
		<div class="flex items-center justify-between mb-6">
			<div>
				<h1 class="text-2xl font-bold mb-2">
					Library
				</h1>
				<p class="text-muted">
					{{ tracksStore.tracks.length }} tracks in your library
				</p>
			</div>
			<div class="flex gap-2">
				<UButton
					variant="outline"
					icon="lucide:refresh-cw"
					:loading="rekordbox.isLoading.value"
					@click="syncFromRekordbox"
				>
					Sync from Rekordbox
				</UButton>
				<UButton
					icon="lucide:upload"
					:disabled="downloadedTracks.length === 0"
					@click="exportToRekordbox"
				>
					Export to Rekordbox
				</UButton>
			</div>
		</div>

		<!-- Filters -->
		<div class="flex gap-4 mb-6">
			<UFormField label="Status">
				<USelect
					v-model="filterStatus"
					:items="statusOptions"
					class="w-40"
				/>
			</UFormField>
			<UFormField label="Search" class="flex-1">
				<UInput
					v-model="searchQuery"
					placeholder="Search tracks..."
					icon="lucide:search"
				/>
			</UFormField>
		</div>

		<!-- Tracks Table -->
		<UCard :ui="{ body: 'p-0' }">
			<LoadingState v-if="tracksStore.isLoading" message="Loading tracks..." />

			<EmptyState
				v-else-if="filteredTracks.length === 0"
				icon="lucide:music"
				:title="tracksStore.tracks.length === 0 ? 'Your library is empty' : 'No matches'"
				:description="tracksStore.tracks.length === 0 ? 'Import some tracks to get started!' : 'No tracks match your filters.'"
			/>

			<template v-else>
				<!-- Showing count indicator -->
				<div class="text-sm text-muted py-3 px-4 border-b border-muted">
					Showing {{ paginatedTracks.length }} of {{ filteredTracks.length }} tracks
				</div>

				<UTable
					:data="paginatedTracks"
					:columns="columns"
					:sort="sort"
					@update:sort="handleSort"
				>
					<template #checkbox-header>
						<UCheckbox
							:model-value="allSelected"
							:indeterminate="someSelected && !allSelected"
							@update:model-value="toggleAllVisible"
						/>
					</template>

					<template #checkbox-cell="{ row }">
						<UCheckbox
							:model-value="selectedTracks.includes(row.original.id)"
							@update:model-value="toggleTrack(row.original.id)"
						/>
					</template>

					<template #title-cell="{ row }">
						<div class="min-w-0">
							<div class="font-medium truncate">
								{{ row.original.title }}
							</div>
							<div class="text-sm text-muted truncate">
								{{ row.original.artist || '-' }}
							</div>
						</div>
					</template>

					<template #album-cell="{ row }">
						<span class="text-sm text-muted truncate">{{ row.original.album || '-' }}</span>
					</template>

					<template #duration-cell="{ row }">
						<span class="text-sm text-muted font-mono">{{ formatDuration(row.original.duration) }}</span>
					</template>

					<template #bpm-cell="{ row }">
						<span class="text-sm text-muted font-mono">{{ row.original.bpm ? row.original.bpm.toFixed(0) : '-' }}</span>
					</template>

					<template #key-cell="{ row }">
						<UBadge v-if="row.original.key" variant="subtle" size="xs">
							{{ row.original.key }}
						</UBadge>
						<span v-else class="text-sm text-muted">-</span>
					</template>

					<template #status-cell="{ row }">
						<UBadge
							:color="trackStatus.getStatusBadgeColor(row.original.status)"
							variant="subtle"
							size="sm"
						>
							{{ row.original.status }}
						</UBadge>
					</template>

					<template #createdAt-cell="{ row }">
						<span class="text-sm text-muted">{{ formatDate(row.original.createdAt) }}</span>
					</template>

					<template #actions-cell="{ row }">
						<div class="flex gap-1 justify-end">
							<UButton
								v-if="row.original.status === 'matched' && !row.original.localPath"
								variant="ghost"
								size="xs"
								icon="lucide:download"
								:loading="downloadingTrack === row.original.id"
								@click="downloadSingleTrack(row.original)"
							/>
							<UButton
								v-if="row.original.localPath"
								variant="ghost"
								size="xs"
								icon="lucide:audio-waveform"
								@click="spectrogramTrack = row.original"
							/>
							<UButton
								v-if="row.original.localPath"
								variant="ghost"
								size="xs"
								icon="lucide:folder-open"
								@click="openInFinder(row.original.localPath)"
							/>
							<UButton
								variant="ghost"
								size="xs"
								icon="lucide:trash-2"
								color="error"
								@click="confirmDelete(row.original)"
							/>
						</div>
					</template>
				</UTable>

				<!-- Load More Button -->
				<div v-if="hasMoreTracks" class="flex justify-center py-4 border-t border-muted">
					<UButton variant="outline" @click="loadMore">
						<UIcon name="lucide:chevrons-down" class="size-4 mr-2" />
						Load {{ Math.min(PAGE_SIZE, remainingCount) }} more ({{ remainingCount }} remaining)
					</UButton>
				</div>
			</template>
		</UCard>

		<!-- Bulk Actions -->
		<div v-if="selectedTracks.length > 0" class="fixed bottom-6 left-1/2 -translate-x-1/2 z-50">
			<UCard class="flex items-center gap-4 px-6 py-3 shadow-lg">
				<span class="text-sm">{{ selectedTracks.length }} selected</span>
				<UButton size="sm" variant="outline" :disabled="!canDownloadSelected" @click="downloadSelected">
					Download
				</UButton>
				<UButton size="sm" variant="outline" :disabled="!canExportSelected" @click="exportSelected">
					Export
				</UButton>
				<UButton size="sm" variant="outline" color="error" @click="deleteSelected">
					Delete
				</UButton>
				<UButton size="sm" variant="ghost" @click="clearSelection">
					Cancel
				</UButton>
			</UCard>
		</div>

		<!-- Delete Confirmation Modal -->
		<ModalConfirm
			v-model="showDeleteModal"
			title="Delete Track"
			:message="`Are you sure you want to delete &quot;${trackToDelete?.title}&quot;?`"
			description="This will remove the track from your library but won't delete the downloaded file."
			confirm-label="Delete"
			confirm-color="error"
			@confirm="deleteTrack"
		/>

		<!-- Export Modal -->
		<UModal v-model:open="showExportModal">
			<template #content>
				<UCard>
					<template #header>
						<h3 class="font-semibold">
							Export to Rekordbox
						</h3>
					</template>
					<div class="space-y-4">
						<UAlert
							v-if="rekordbox.status.value?.rekordbox_running"
							color="warning"
							icon="lucide:alert-triangle"
							title="Rekordbox is Running"
							description="Please close Rekordbox before importing tracks."
						/>
						<div v-else>
							<p class="mb-4">
								Ready to export {{ tracksToExport.length }} tracks to Rekordbox.
							</p>
							<p class="text-sm text-muted">
								Make sure Rekordbox is closed before proceeding.
							</p>
						</div>
					</div>
					<template #footer>
						<div class="flex justify-end gap-2">
							<UButton variant="outline" @click="showExportModal = false">
								Cancel
							</UButton>
							<UButton
								:disabled="rekordbox.status.value?.rekordbox_running"
								:loading="rekordbox.isLoading.value"
								@click="doExport"
							>
								Export
							</UButton>
						</div>
					</template>
				</UCard>
			</template>
		</UModal>

		<!-- Spectrogram Viewer Modal -->
		<QualityReviewModal
			:show="showSpectrogram"
			:track-title="spectrogramTrack?.title ?? ''"
			:track-artist="spectrogramTrack?.artist ?? ''"
			:file-path="spectrogramTrack?.localPath ?? ''"
			:view-only="true"
			@close="spectrogramTrack = null"
		/>
	</div>
</template>

<script lang="ts" setup>
	import type { TableColumn, TableSort } from "@nuxt/ui";
	import type { Track, TrackStatus } from "~/types/track";
	import { open } from "@tauri-apps/plugin-shell";

	const tracksStore = useTracksStore();
	const rekordbox = useRekordbox();
	const downloader = useDownloader();
	const trackStatus = useTrackStatus();
	const notify = useNotifications();

	const filterStatus = ref<TrackStatus | "all">("all");
	const searchQuery = ref("");
	const selectedTracks = ref<string[]>([]);
	const downloadingTrack = ref<string | null>(null);

	const showDeleteModal = ref(false);
	const trackToDelete = ref<Track | null>(null);

	const spectrogramTrack = ref<Track | null>(null);
	const showSpectrogram = computed(() => spectrogramTrack.value !== null);

	const showExportModal = ref(false);
	const tracksToExport = ref<Track[]>([]);

	// Pagination
	const PAGE_SIZE = 50;
	const displayCount = ref(PAGE_SIZE);

	// Sorting
	const sort = ref<TableSort>({ column: "createdAt", direction: "desc" });

	// Table columns
	const columns: TableColumn<Track>[] = [
		{
			id: "checkbox",
			label: "",
			class: "w-10"
		},
		{
			id: "title",
			accessorKey: "title",
			header: "Title / Artist",
			sortable: true,
			class: "min-w-[200px]"
		},
		{
			id: "album",
			accessorKey: "album",
			header: "Album",
			sortable: true,
			class: "w-[120px]"
		},
		{
			id: "duration",
			accessorKey: "duration",
			header: "Time",
			sortable: true,
			class: "w-[70px]"
		},
		{
			id: "bpm",
			accessorKey: "bpm",
			header: "BPM",
			sortable: true,
			class: "w-[55px]"
		},
		{
			id: "key",
			accessorKey: "key",
			header: "Key",
			sortable: true,
			class: "w-[55px]"
		},
		{
			id: "status",
			accessorKey: "status",
			header: "Status",
			sortable: true,
			class: "w-[90px]"
		},
		{
			id: "createdAt",
			accessorKey: "createdAt",
			header: "Added",
			sortable: true,
			class: "w-[90px]"
		},
		{
			id: "actions",
			label: "",
			class: "w-[100px]"
		}
	];

	const statusOptions = [
		{ label: "All", value: "all" },
		{ label: "Existing", value: "existing" },
		{ label: "New", value: "new" },
		{ label: "Matched", value: "matched" },
		{ label: "Downloaded", value: "downloaded" },
		{ label: "Imported", value: "imported" }
	];

	// Reset pagination when filters or sorting change
	watch([filterStatus, searchQuery, sort], () => {
		displayCount.value = PAGE_SIZE;
	});

	function handleSort(newSort: TableSort) {
		sort.value = newSort;
	}

	const filteredTracks = computed(() => {
		let tracks = [...tracksStore.tracks];

		// Filter by status
		if (filterStatus.value !== "all") {
			tracks = tracks.filter((t) => t.status === filterStatus.value);
		}

		// Filter by search query
		if (searchQuery.value) {
			const query = searchQuery.value.toLowerCase();
			tracks = tracks.filter((t) =>
				t.title.toLowerCase().includes(query)
				|| (t.artist?.toLowerCase() || "").includes(query)
				|| (t.album?.toLowerCase() || "").includes(query)
				|| (t.key?.toLowerCase() || "").includes(query)
				|| (t.genre?.toLowerCase() || "").includes(query)
			);
		}

		// Sort tracks
		if (sort.value.column) {
			tracks.sort((a, b) => {
				let aVal: string | number | null = null;
				let bVal: string | number | null = null;

				switch (sort.value.column) {
				case "title":
					aVal = a.title.toLowerCase();
					bVal = b.title.toLowerCase();
					break;
				case "album":
					aVal = a.album?.toLowerCase() || "";
					bVal = b.album?.toLowerCase() || "";
					break;
				case "duration":
					aVal = a.duration || 0;
					bVal = b.duration || 0;
					break;
				case "bpm":
					aVal = a.bpm || 0;
					bVal = b.bpm || 0;
					break;
				case "key":
					aVal = a.key || "";
					bVal = b.key || "";
					break;
				case "status":
					aVal = a.status;
					bVal = b.status;
					break;
				case "createdAt":
					aVal = new Date(a.createdAt).getTime();
					bVal = new Date(b.createdAt).getTime();
					break;
				}

				if (aVal === null || bVal === null) return 0;
				if (aVal < bVal) return sort.value.direction === "asc" ? -1 : 1;
				if (aVal > bVal) return sort.value.direction === "asc" ? 1 : -1;
				return 0;
			});
		}

		return tracks;
	});

	// Paginated tracks for display
	const paginatedTracks = computed(() => {
		return filteredTracks.value.slice(0, displayCount.value);
	});

	const hasMoreTracks = computed(() => {
		return displayCount.value < filteredTracks.value.length;
	});

	const remainingCount = computed(() => {
		return filteredTracks.value.length - displayCount.value;
	});

	// Selection helpers
	const allSelected = computed(() => {
		return paginatedTracks.value.length > 0
			&& paginatedTracks.value.every((t) => selectedTracks.value.includes(t.id));
	});

	const someSelected = computed(() => {
		return paginatedTracks.value.some((t) => selectedTracks.value.includes(t.id));
	});

	function loadMore() {
		displayCount.value = Math.min(
			displayCount.value + PAGE_SIZE,
			filteredTracks.value.length
		);
	}

	const downloadedTracks = computed(() =>
		tracksStore.tracks.filter((t) => t.status === "downloaded")
	);

	const canDownloadSelected = computed(() =>
		selectedTracks.value.some((id) => {
			const track = tracksStore.tracks.find((t) => t.id === id);
			return track?.status === "matched" && track.youtubeId && !track.localPath;
		})
	);

	const canExportSelected = computed(() =>
		selectedTracks.value.some((id) => {
			const track = tracksStore.tracks.find((t) => t.id === id);
			return track?.localPath && track.status === "downloaded";
		})
	);

	onMounted(async () => {
		await tracksStore.loadTracks();
	});

	function toggleTrack(id: string) {
		const index = selectedTracks.value.indexOf(id);
		if (index >= 0) {
			selectedTracks.value.splice(index, 1);
		} else {
			selectedTracks.value.push(id);
		}
	}

	function toggleAllVisible(selected: boolean) {
		if (selected) {
			const ids = paginatedTracks.value.map((t) => t.id);
			selectedTracks.value = [...new Set([...selectedTracks.value, ...ids])];
		} else {
			const ids = new Set(paginatedTracks.value.map((t) => t.id));
			selectedTracks.value = selectedTracks.value.filter((id) => !ids.has(id));
		}
	}

	function clearSelection() {
		selectedTracks.value = [];
	}

	function formatDuration(ms: number | null): string {
		if (!ms) return "-";
		const totalSeconds = Math.floor(ms / 1000);
		const minutes = Math.floor(totalSeconds / 60);
		const seconds = totalSeconds % 60;
		return `${minutes}:${seconds.toString().padStart(2, "0")}`;
	}

	function formatDate(dateStr: string): string {
		const date = new Date(dateStr);
		return date.toLocaleDateString("en-US", {
			month: "short",
			day: "numeric",
			year: "2-digit"
		});
	}

	async function downloadSingleTrack(track: Track) {
		downloadingTrack.value = track.id;
		try {
			await downloader.downloadTrack(track);
			notify.success(`Downloaded "${track.title}"`);
		} catch (e) {
			notify.error(`Failed to download "${track.title}"`);
		} finally {
			downloadingTrack.value = null;
		}
	}

	async function downloadSelected() {
		const tracks = tracksStore.tracks.filter((t) =>
			selectedTracks.value.includes(t.id)
			&& t.status === "matched"
			&& t.youtubeId
			&& !t.localPath
		);
		await downloader.downloadTracks(tracks);
		notify.success(`Downloaded ${tracks.length} tracks`);
		clearSelection();
	}

	async function openInFinder(path: string) {
		const folder = path.substring(0, path.lastIndexOf("/"));
		await open(folder);
	}

	function confirmDelete(track: Track) {
		trackToDelete.value = track;
		showDeleteModal.value = true;
	}

	async function deleteTrack() {
		if (trackToDelete.value) {
			await tracksStore.removeTrack(trackToDelete.value.id);
			notify.success(`Deleted "${trackToDelete.value.title}"`);
		}
		showDeleteModal.value = false;
		trackToDelete.value = null;
	}

	async function deleteSelected() {
		for (const id of selectedTracks.value) {
			await tracksStore.removeTrack(id);
		}
		notify.success(`Deleted ${selectedTracks.value.length} tracks`);
		clearSelection();
	}

	async function syncFromRekordbox() {
		try {
			const count = await rekordbox.syncFromRekordbox();
			notify.success(`Synced ${count} tracks from Rekordbox`);
		} catch (e) {
			notify.error("Failed to sync from Rekordbox");
			console.error("Failed to sync from Rekordbox:", e);
		}
	}

	async function exportToRekordbox() {
		tracksToExport.value = downloadedTracks.value;
		await rekordbox.checkStatus();
		showExportModal.value = true;
	}

	async function exportSelected() {
		const tracks = tracksStore.tracks.filter((t) =>
			selectedTracks.value.includes(t.id)
			&& t.localPath
			&& t.status === "downloaded"
		);
		tracksToExport.value = tracks;
		await rekordbox.checkStatus();
		showExportModal.value = true;
	}

	async function doExport() {
		try {
			const result = await rekordbox.importToRekordbox(tracksToExport.value);
			notify.success(`Exported ${tracksToExport.value.length} tracks to Rekordbox`);
			showExportModal.value = false;
			clearSelection();
		} catch (e) {
			notify.error("Failed to export to Rekordbox");
			console.error("Failed to export:", e);
		}
	}
</script>
