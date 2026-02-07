<template>
	<div class="py-6">
		<div class="mb-6 flex items-center justify-between">
			<div>
				<h1 class="text-2xl font-bold mb-2">
					Activity Log
				</h1>
				<p class="text-muted">
					History of imports, syncs, and other events.
				</p>
			</div>
			<div class="flex items-center gap-2">
				<UButton
					v-if="activityStore.entries.length > 0"
					variant="ghost"
					size="sm"
					color="error"
					icon="lucide:trash-2"
					@click="confirmClear = true"
				>
					Clear All
				</UButton>
			</div>
		</div>

		<!-- Filters -->
		<div v-if="activityStore.entries.length > 0" class="flex items-center gap-3 mb-6">
			<UInput
				v-model="searchQuery"
				placeholder="Search activity..."
				icon="lucide:search"
				size="sm"
				class="w-64"
			/>
			<USelect
				v-model="filterType"
				:items="typeFilterOptions"
				placeholder="All types"
				size="sm"
				class="w-48"
			/>
		</div>

		<!-- Activity list -->
		<div v-if="filteredEntries.length > 0" class="space-y-2">
			<div
				v-for="entry in paginatedEntries"
				:key="entry.id"
				class="flex items-start gap-3 p-3 rounded-lg border border-muted hover:border-primary/30 transition-colors"
			>
				<div class="shrink-0 mt-0.5">
					<UIcon
						:name="getIcon(entry.type)"
						:class="['size-5', getIconColor(entry.type)]"
					/>
				</div>
				<div class="flex-1 min-w-0">
					<div class="text-sm font-medium">
						{{ entry.message }}
					</div>
					<div v-if="entry.detail" class="text-xs text-muted mt-0.5">
						{{ entry.detail }}
					</div>
				</div>
				<div class="text-xs text-muted shrink-0">
					{{ formatRelativeTime(entry.timestamp) }}
				</div>
			</div>

			<!-- Load more -->
			<div v-if="filteredEntries.length > displayCount" class="pt-4 pb-2">
				<UButton
					variant="outline"
					block
					@click="displayCount += 50"
				>
					Load more ({{ filteredEntries.length - displayCount }} remaining)
				</UButton>
			</div>
		</div>

		<!-- Empty State -->
		<EmptyState
			v-else
			icon="lucide:scroll-text"
			title="No activity yet"
			description="Activity will appear here as you import tracks and sync with Rekordbox."
		/>

		<!-- Confirm clear modal -->
		<ModalConfirm
			v-model="confirmClear"
			title="Clear Activity Log"
			message="Are you sure you want to clear all activity history?"
			description="This action cannot be undone."
			confirm-label="Clear All"
			confirm-color="error"
			@confirm="handleClear"
		/>
	</div>
</template>

<script lang="ts" setup>
	import type { ActivityType } from "~/types/activity";

	const activityStore = useActivityStore();
	const searchQuery = ref("");
	const filterType = ref("all");
	const displayCount = ref(50);
	const confirmClear = ref(false);

	onMounted(async () => {
		await activityStore.loadActivity();
	});

	const typeFilterOptions = [
		{ label: "All types", value: "all" },
		{ label: "Matched", value: "track_matched" },
		{ label: "Downloaded", value: "track_downloaded" },
		{ label: "Imported", value: "track_imported" },
		{ label: "Failed", value: "track_failed" },
		{ label: "Batch started", value: "batch_started" },
		{ label: "Batch completed", value: "batch_completed" },
		{ label: "Batch failed", value: "batch_failed" },
		{ label: "Rekordbox sync", value: "rekordbox_sync" },
		{ label: "Rekordbox export", value: "rekordbox_export" },
		{ label: "Rekordbox push", value: "rekordbox_push" },
		{ label: "Playlist created", value: "playlist_created" },
		{ label: "Auto-sync", value: "auto_sync" },
		{ label: "Watch folder", value: "watch_folder_import" }
	];

	const filteredEntries = computed(() => {
		let result = activityStore.entries;

		if (filterType.value !== "all") {
			result = result.filter((e) => e.type === filterType.value);
		}

		if (searchQuery.value.trim()) {
			const q = searchQuery.value.toLowerCase();
			result = result.filter(
				(e) => e.message.toLowerCase().includes(q)
					|| (e.detail && e.detail.toLowerCase().includes(q))
			);
		}

		return result;
	});

	const paginatedEntries = computed(() =>
		filteredEntries.value.slice(0, displayCount.value)
	);

	function getIcon(type: ActivityType): string {
		switch (type) {
			case "track_matched": return "lucide:link";
			case "track_downloaded": return "lucide:download";
			case "track_imported": return "lucide:check-circle";
			case "track_failed": return "lucide:alert-circle";
			case "batch_started": return "lucide:play";
			case "batch_completed": return "lucide:check-circle-2";
			case "batch_failed": return "lucide:x-circle";
			case "rekordbox_sync": return "lucide:refresh-cw";
			case "rekordbox_export": return "lucide:upload";
			case "rekordbox_push": return "lucide:arrow-up-circle";
			case "playlist_created": return "lucide:list-music";
			case "settings_changed": return "lucide:settings";
			case "auto_sync": return "lucide:timer";
			case "watch_folder_import": return "lucide:folder-input";
			default: return "lucide:activity";
		}
	}

	function getIconColor(type: ActivityType): string {
		switch (type) {
			case "track_imported":
			case "batch_completed": return "text-success";
			case "track_failed":
			case "batch_failed": return "text-error";
			case "batch_started":
			case "auto_sync": return "text-info";
			case "rekordbox_sync":
			case "rekordbox_export":
			case "rekordbox_push": return "text-primary";
			case "watch_folder_import": return "text-warning";
			default: return "text-muted";
		}
	}

	function formatRelativeTime(isoDate: string): string {
		const diff = Date.now() - new Date(isoDate).getTime();
		const seconds = Math.floor(diff / 1000);
		if (seconds < 60) return "just now";
		const minutes = Math.floor(seconds / 60);
		if (minutes < 60) return `${minutes}m ago`;
		const hours = Math.floor(minutes / 60);
		if (hours < 24) return `${hours}h ago`;
		const days = Math.floor(hours / 24);
		if (days < 7) return `${days}d ago`;
		return new Date(isoDate).toLocaleDateString();
	}

	async function handleClear() {
		await activityStore.clearAll();
		confirmClear.value = false;
	}
</script>
