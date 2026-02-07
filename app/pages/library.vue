<template>
	<div class="py-6">
		<!-- Header -->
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

		<!-- Filter Bar -->
		<div class="mb-6">
			<LibraryFilterBar :filters="filters" />
		</div>

		<!-- Tracks Table -->
		<UCard :ui="{ body: 'p-0' }">
			<LoadingState v-if="tracksStore.isLoading" message="Loading tracks..." />

			<EmptyState
				v-else-if="filters.filteredTracks.value.length === 0"
				icon="lucide:music"
				:title="tracksStore.tracks.length === 0 ? 'Your library is empty' : 'No matches'"
				:description="tracksStore.tracks.length === 0 ? 'Import some tracks to get started!' : 'No tracks match your filters.'"
			/>

			<template v-else>
				<!-- Table toolbar -->
				<div class="flex items-center justify-between text-sm text-muted py-3 px-4 border-b border-muted">
					<span>Showing {{ filters.paginatedTracks.value.length }} of {{ filters.filteredTracks.value.length }} tracks</span>
					<LibraryColumnToggle v-model="filters.columnVisibility.value" />
				</div>

				<UTable
					:data="filters.paginatedTracks.value"
					:columns="visibleColumns"
					v-model:sorting="filters.sorting.value"
					:sorting-options="{ manualSorting: true }"
					sticky="header"
					@select="onRowSelect"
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
							@click.stop
							@update:model-value="toggleTrack(row.original.id)"
						/>
					</template>

					<template #title-cell="{ row }">
						<div class="min-w-0 py-1">
							<div class="font-medium truncate" v-html="filters.highlightSearch(row.original.title)" />
							<div class="text-sm text-muted truncate" v-html="filters.highlightSearch(row.original.artist)" />
							<div v-if="row.original.tags?.length" class="flex gap-1 mt-0.5">
								<UBadge
									v-for="tag in row.original.tags.slice(0, 3)"
									:key="tag"
									variant="subtle"
									size="xs"
								>
									{{ tag }}
								</UBadge>
								<span v-if="row.original.tags.length > 3" class="text-xs text-muted">
									+{{ row.original.tags.length - 3 }}
								</span>
							</div>
						</div>
					</template>

					<template #album-cell="{ row }">
						<span class="text-sm text-muted truncate" v-html="filters.highlightSearch(row.original.album)" />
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

					<template #energy-cell="{ row }">
						<UBadge
							v-if="row.original.energy"
							:color="energyColorMap[row.original.energy] || 'neutral'"
							variant="subtle"
							size="xs"
						>
							{{ row.original.energy }}
						</UBadge>
						<span v-else class="text-sm text-muted">-</span>
					</template>

					<template #rating-cell="{ row }">
						<StarRating
							:model-value="row.original.rating"
							size="xs"
							@update:model-value="setRating(row.original.id, $event)"
						/>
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

				</UTable>

				<!-- Load More -->
				<div v-if="filters.hasMoreTracks.value" class="flex justify-center py-4 border-t border-muted">
					<UButton variant="outline" @click="filters.loadMore()">
						<UIcon name="lucide:chevrons-down" class="size-4 mr-2" />
						Load {{ Math.min(filters.PAGE_SIZE, filters.remainingCount.value) }} more ({{ filters.remainingCount.value }} remaining)
					</UButton>
				</div>
			</template>
		</UCard>

		<!-- Bulk Actions -->
		<div v-if="selectedTracks.length > 0" class="fixed bottom-6 left-1/2 -translate-x-1/2 z-50 max-w-[calc(100vw-2rem)]">
			<UCard class="flex items-center gap-3 px-6 py-3 shadow-lg">
				<span class="text-sm font-medium whitespace-nowrap">{{ selectedTracks.length }} selected</span>
				<UPopover v-model:open="showBulkTagPopover">
					<UButton size="sm" variant="outline" icon="lucide:tag">
						Tag
					</UButton>
					<template #content>
						<div class="p-3 w-56">
							<TagEditor
								:model-value="[]"
								:all-tags="tracksStore.allTags"
								placeholder="Add tags to selected..."
								@update:model-value="bulkAddTags($event)"
							/>
						</div>
					</template>
				</UPopover>
				<UButton size="sm" variant="outline" icon="lucide:download" :disabled="!canDownloadSelected" @click="downloadSelected">
					Download
				</UButton>
				<UDropdownMenu :items="bulkMoreActions">
					<UButton size="sm" variant="outline" icon="lucide:chevron-down" trailing>
						More
					</UButton>
				</UDropdownMenu>
				<UButton size="sm" variant="outline" color="error" icon="lucide:trash-2" @click="deleteSelected">
					Delete
				</UButton>
				<UButton size="sm" variant="ghost" @click="clearSelection">
					Cancel
				</UButton>
			</UCard>
		</div>

		<!-- Track Detail Drawer -->
		<LibraryTrackDrawer
			:track="drawerTrack"
			@close="drawerTrack = null"
			@edit-metadata="(t) => { drawerTrack = null; editingTrack = t; }"
			@change-match="(t) => { drawerTrack = null; openChangeMatch(t); }"
			@delete="(t) => { drawerTrack = null; confirmDelete(t); }"
			@cue-points="(t) => { drawerTrack = null; cuePointTrack = t; }"
			@add-to-playlist="(t) => { drawerTrack = null; playlistTrack = t; showPlaylistModal = true; }"
			@spectrogram="(t) => { drawerTrack = null; spectrogramTrack = t; }"
		/>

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

		<!-- Cue Point Editor Modal -->
		<UModal :open="!!cuePointTrack" @update:open="(v: boolean) => !v && (cuePointTrack = null)">
			<template #content>
				<UCard class="w-full max-w-2xl">
					<template #header>
						<div class="flex items-center justify-between">
							<div>
								<h3 class="font-semibold">
									Cue Points
								</h3>
								<p class="text-sm text-muted">
									{{ cuePointTrack?.title }} - {{ cuePointTrack?.artist || '-' }}
								</p>
							</div>
							<UButton variant="ghost" icon="lucide:x" size="sm" @click="cuePointTrack = null" />
						</div>
					</template>
					<RekordboxCuePointEditor
						v-if="cuePointTrack?.rekordboxId && cuePointTrack?.localPath"
						:track-id="cuePointTrack.id"
						:rekordbox-id="cuePointTrack.rekordboxId"
						:file-path="cuePointTrack.localPath"
					/>
				</UCard>
			</template>
		</UModal>

		<!-- Metadata Editor Modal -->
		<ModalMetadataEditor
			:track="editingTrack"
			@close="editingTrack = null"
			@saved="editingTrack = null"
		/>

		<!-- Playlist Selector Modal -->
		<UModal v-model:open="showPlaylistModal">
			<template #content>
				<UCard>
					<template #header>
						<div class="flex items-center justify-between">
							<h3 class="font-semibold">
								Add to Rekordbox Playlist
							</h3>
							<UButton variant="ghost" icon="lucide:x" size="sm" @click="showPlaylistModal = false" />
						</div>
					</template>
					<RekordboxPlaylistSelector
						@selected="handlePlaylistSelect"
					/>
				</UCard>
			</template>
		</UModal>

		<!-- Manual Match Modal -->
		<TasksManualMatchModal
			:open="showChangeMatch"
			:title="changeMatchTrack?.title || ''"
			:artist="changeMatchTrack?.artist || ''"
			:duration="changeMatchTrack?.duration || 0"
			:current-youtube-id="changeMatchTrack?.youtubeId || undefined"
			:current-confidence="changeMatchTrack?.matchConfidence || undefined"
			@close="showChangeMatch = false"
			@select="handleChangeMatchSelect"
		/>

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
	import type { TableColumn } from "@nuxt/ui";
	import type { Row as TableRow, Column } from "@tanstack/table-core";
	import type { Track, YouTubeSearchResult } from "~/types/track";
	import { h } from "vue";

	definePageMeta({ layout: "wide" });

	const tracksStore = useTracksStore();
	const rekordbox = useRekordbox();
	const downloader = useDownloader();
	const trackStatus = useTrackStatus();
	const notify = useNotifications();
	const filters = useLibraryFilters();

	// Local state
	const selectedTracks = ref<string[]>([]);
	const showBulkTagPopover = ref(false);
	const showPlaylistModal = ref(false);
	const drawerTrack = ref<Track | null>(null);

	const showDeleteModal = ref(false);
	const trackToDelete = ref<Track | null>(null);
	const editingTrack = ref<Track | null>(null);
	const cuePointTrack = ref<Track | null>(null);
	const spectrogramTrack = ref<Track | null>(null);
	const showSpectrogram = computed(() => spectrogramTrack.value !== null);
	const playlistTrack = ref<Track | null>(null);

	const showExportModal = ref(false);
	const tracksToExport = ref<Track[]>([]);

	const showChangeMatch = ref(false);
	const changeMatchTrack = ref<Track | null>(null);

	const energyColorMap: Record<string, "info" | "success" | "warning" | "error"> = {
		chill: "info",
		medium: "success",
		high: "warning",
		peak: "error"
	};

	// Clear selection when filters change
	watch(() => filters.activeFilterCount.value, () => {
		selectedTracks.value = [];
	});

	// Sortable header render function — TanStack FlexRender calls this to render clickable headers
	function sortableHeader(label: string) {
		return ({ column }: { column: Column<Track> }) => h("button", {
			class: "flex items-center gap-1 cursor-pointer select-none",
			onClick: column.getToggleSortingHandler()
		}, [
			label,
			column.getIsSorted() === "asc" ? " \u2191" : column.getIsSorted() === "desc" ? " \u2193" : ""
		]);
	}

	// All columns definition
	const allColumns: TableColumn<Track>[] = [
		{ id: "checkbox", label: "", class: "w-10", enableSorting: false },
		{ id: "title", accessorKey: "title", header: sortableHeader("Title / Artist"), enableSorting: true },
		{ id: "album", accessorKey: "album", header: sortableHeader("Album"), enableSorting: true, class: "w-[120px]" },
		{ id: "duration", accessorKey: "duration", header: sortableHeader("Time"), enableSorting: true, class: "w-[70px]" },
		{ id: "bpm", accessorKey: "bpm", header: sortableHeader("BPM"), enableSorting: true, class: "w-[55px]" },
		{ id: "key", accessorKey: "key", header: sortableHeader("Key"), enableSorting: true, class: "w-[55px]" },
		{ id: "energy", accessorKey: "energy", header: sortableHeader("Energy"), enableSorting: true, class: "w-[70px]" },
		{ id: "rating", accessorKey: "rating", header: sortableHeader("Rating"), enableSorting: true, class: "w-[90px]" },
		{ id: "status", accessorKey: "status", header: sortableHeader("Status"), enableSorting: true, class: "w-[90px]" },
		{ id: "createdAt", accessorKey: "createdAt", header: sortableHeader("Added"), enableSorting: true, class: "w-[90px]" }
	];

	const visibleColumns = computed(() => {
		const alwaysVisible = new Set(["checkbox", "title"]);
		return allColumns.filter((col) =>
			alwaysVisible.has(col.id!) || filters.columnVisibility.value[col.id!] !== false
		);
	});

	// Selection
	const allSelected = computed(() => {
		return filters.paginatedTracks.value.length > 0
			&& filters.paginatedTracks.value.every((t) => selectedTracks.value.includes(t.id));
	});

	const someSelected = computed(() => {
		return filters.paginatedTracks.value.some((t) => selectedTracks.value.includes(t.id));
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
			const ids = filters.paginatedTracks.value.map((t) => t.id);
			selectedTracks.value = [...new Set([...selectedTracks.value, ...ids])];
		} else {
			const ids = new Set(filters.paginatedTracks.value.map((t) => t.id));
			selectedTracks.value = selectedTracks.value.filter((id) => !ids.has(id));
		}
	}

	function clearSelection() {
		selectedTracks.value = [];
	}

	// Row click → open drawer
	function onRowSelect(_e: Event, row: TableRow<Track>) {
		drawerTrack.value = row.original;
	}

	// Keyboard shortcuts
	useEventListener("keydown", (e: KeyboardEvent) => {
		const target = e.target as HTMLElement;
		if (target.tagName === "INPUT" || target.tagName === "TEXTAREA" || target.isContentEditable) return;
		const meta = e.metaKey || e.ctrlKey;
		if (meta && e.key === "a") {
			e.preventDefault();
			toggleAllVisible(true);
		} else if (e.key === "Delete" || e.key === "Backspace") {
			if (selectedTracks.value.length > 0) {
				e.preventDefault();
				deleteSelected();
			}
		}
	});

	// Formatting
	function formatDuration(ms: number | null): string {
		if (!ms) return "-";
		const totalSeconds = Math.floor(ms / 1000);
		const minutes = Math.floor(totalSeconds / 60);
		const seconds = totalSeconds % 60;
		return `${minutes}:${seconds.toString().padStart(2, "0")}`;
	}

	function formatDate(dateStr: string): string {
		return new Date(dateStr).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "2-digit" });
	}

	function setRating(trackId: string, rating: number | null) {
		tracksStore.updateTrack(trackId, { rating });
	}

	// Bulk actions
	const downloadedTracks = computed(() => tracksStore.tracks.filter((t) => t.status === "downloaded"));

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

	const canPushSelected = computed(() =>
		selectedTracks.value.some((id) => {
			const track = tracksStore.tracks.find((t) => t.id === id);
			return !!track?.rekordboxId;
		})
	);

	const canReimportSelected = computed(() =>
		selectedTracks.value.some((id) => {
			const track = tracksStore.tracks.find((t) => t.id === id);
			return track?.status === "deleted_from_rekordbox" && track.localPath;
		})
	);

	const canAddToPlaylist = computed(() =>
		selectedTracks.value.some((id) => {
			const track = tracksStore.tracks.find((t) => t.id === id);
			return !!track?.rekordboxId;
		})
	);

	const bulkMoreActions = computed(() => {
		const rekordboxOps = [
			{ label: "Export to Rekordbox", icon: "lucide:hard-drive-upload", disabled: !canExportSelected.value, onSelect: () => exportSelected() },
			{ label: "Push to Rekordbox", icon: "lucide:upload", disabled: !canPushSelected.value, onSelect: () => pushSelectedToRekordbox() },
			{ label: "Re-import to Rekordbox", icon: "lucide:undo-2", disabled: !canReimportSelected.value, onSelect: () => reimportSelected() }
		];
		const playlistOps = [
			{ label: "Add to RB Playlist", icon: "lucide:list-music", disabled: !canAddToPlaylist.value, onSelect: () => { showPlaylistModal.value = true; } }
		];
		return [rekordboxOps, playlistOps];
	});

	function bulkAddTags(newTags: string[]) {
		for (const id of selectedTracks.value) {
			const track = tracksStore.tracks.find((t) => t.id === id);
			if (track) {
				const existing = track.tags || [];
				const merged = [...new Set([...existing, ...newTags])];
				tracksStore.updateTrack(id, { tags: merged });
			}
		}
		showBulkTagPopover.value = false;
	}

	// Track actions
	async function downloadSelected() {
		const tracks = tracksStore.tracks.filter((t) =>
			selectedTracks.value.includes(t.id) && t.status === "matched" && t.youtubeId && !t.localPath
		);
		await downloader.downloadTracks(tracks);
		notify.success(`Downloaded ${tracks.length} tracks`);
		clearSelection();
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

	// Rekordbox actions
	async function syncFromRekordbox() {
		try {
			const result = await rekordbox.syncAndSave();
			let msg = `Synced ${result.addedCount} new tracks from Rekordbox`;
			if (result.removedCount > 0) msg += `, ${result.removedCount} removed`;
			notify.success(msg);
		} catch {
			notify.error("Failed to sync from Rekordbox");
		}
	}

	async function exportToRekordbox() {
		tracksToExport.value = downloadedTracks.value;
		await rekordbox.checkStatus();
		showExportModal.value = true;
	}

	async function exportSelected() {
		tracksToExport.value = tracksStore.tracks.filter((t) =>
			selectedTracks.value.includes(t.id) && t.localPath && t.status === "downloaded"
		);
		await rekordbox.checkStatus();
		showExportModal.value = true;
	}

	async function doExport() {
		try {
			await rekordbox.importToRekordbox(tracksToExport.value);
			notify.success(`Exported ${tracksToExport.value.length} tracks to Rekordbox`);
			showExportModal.value = false;
			clearSelection();
		} catch {
			notify.error("Failed to export to Rekordbox");
		}
	}

	async function pushSelectedToRekordbox() {
		const tracks = tracksStore.tracks.filter((t) => selectedTracks.value.includes(t.id) && t.rekordboxId);
		if (tracks.length === 0) return;
		try {
			const result = await rekordbox.pushBulkMetadataToRekordbox(tracks);
			notify.success(`Pushed ${result.success} tracks to Rekordbox${result.failed > 0 ? `, ${result.failed} failed` : ""}`);
			clearSelection();
		} catch {
			notify.error("Failed to push metadata");
		}
	}

	async function reimportSelected() {
		const tracks = tracksStore.tracks.filter((t) =>
			selectedTracks.value.includes(t.id) && t.status === "deleted_from_rekordbox" && t.localPath
		);
		if (tracks.length === 0) return;
		try {
			const result = await rekordbox.importToRekordbox(tracks);
			if (result.success) {
				for (const track of tracks) {
					await tracksStore.updateTrack(track.id, { status: "imported" });
				}
				notify.success(`Re-imported ${result.imported_count} tracks to Rekordbox`);
			}
			clearSelection();
		} catch (e) {
			notify.error(`Failed to re-import: ${e instanceof Error ? e.message : e}`);
		}
	}

	// Match change
	function openChangeMatch(track: Track) {
		changeMatchTrack.value = track;
		showChangeMatch.value = true;
	}

	async function handleChangeMatchSelect(result: YouTubeSearchResult) {
		if (!changeMatchTrack.value) return;
		await tracksStore.setMatch(changeMatchTrack.value.id, result.id, "high", "Manual selection");
		await tracksStore.updateTrack(changeMatchTrack.value.id, { status: "matched" });
		showChangeMatch.value = false;
		changeMatchTrack.value = null;
		notify.success("Match updated successfully");
	}

	// Playlist handling (from drawer or bulk)
	async function handlePlaylistSelect(playlist: { id: string | null; name: string }) {
		showPlaylistModal.value = false;
		if (!playlist.id) return;

		// If from drawer (single track)
		if (playlistTrack.value) {
			if (!playlistTrack.value.rekordboxId) return;
			try {
				const added = await rekordbox.addToPlaylist(playlist.id, [playlistTrack.value.rekordboxId]);
				notify.success(`Added to "${playlist.name}"`);
			} catch (e) {
				notify.error(`Failed to add to playlist: ${e instanceof Error ? e.message : e}`);
			}
			playlistTrack.value = null;
			return;
		}

		// Bulk
		const contentIds = tracksStore.tracks
			.filter((t) => selectedTracks.value.includes(t.id) && t.rekordboxId)
			.map((t) => t.rekordboxId!);
		if (contentIds.length === 0) return;
		try {
			const added = await rekordbox.addToPlaylist(playlist.id, contentIds);
			notify.success(`Added ${added} tracks to "${playlist.name}"`);
			clearSelection();
		} catch (e) {
			notify.error(`Failed to add to playlist: ${e instanceof Error ? e.message : e}`);
		}
	}

	// Initialize
	onMounted(async () => {
		await tracksStore.loadTracks();
		await filters.loadPersistedState();
	});
</script>
