<template>
	<div class="space-y-2">
		<div v-if="loading" class="flex items-center gap-2 text-sm text-muted">
			<UIcon name="lucide:loader-2" class="size-4 animate-spin" />
			Loading playlists...
		</div>
		<template v-else>
			<USelect
				v-if="!creatingNew"
				:model-value="modelValue || '__none__'"
				:items="selectItems"
				:placeholder="placeholder"
				@update:model-value="handleSelect"
			/>
			<div v-else class="flex gap-2">
				<UInput
					v-model="newPlaylistName"
					placeholder="New playlist name..."
					class="flex-1"
					@keydown.enter="createNew"
				/>
				<UButton size="sm" :loading="creating" @click="createNew">
					Create
				</UButton>
				<UButton size="sm" variant="ghost" @click="creatingNew = false">
					Cancel
				</UButton>
			</div>
		</template>
	</div>
</template>

<script lang="ts" setup>
	import type { RekordboxPlaylist } from "~/types/track";

	const props = withDefaults(defineProps<{
		modelValue?: string | null
		placeholder?: string
		defaultNewName?: string
	}>(), {
		modelValue: null,
		placeholder: "Select Rekordbox playlist...",
		defaultNewName: ""
	});

	const emit = defineEmits<{
		"update:modelValue": [value: string | null]
		selected: [playlist: { id: string; name: string } | { id: null; name: string }]
	}>();

	const rekordbox = useRekordbox();

	const playlists = ref<RekordboxPlaylist[]>([]);
	const loading = ref(false);
	const creatingNew = ref(false);
	const creating = ref(false);
	const newPlaylistName = ref("");

	const selectItems = computed(() => {
		const items: Array<{ label: string; value: string }> = [
			{ label: "-- None --", value: "__none__" },
			{ label: "+ Create new...", value: "__create_new__" }
		];

		// Add non-folder playlists
		for (const p of playlists.value) {
			if (!p.is_folder) {
				items.push({
					label: `${p.name} (${p.track_count})`,
					value: p.id
				});
			}
		}

		return items;
	});

	onMounted(async () => {
		loading.value = true;
		try {
			playlists.value = await rekordbox.getPlaylists();
		} catch {
			// Silently fail — user might not have Rekordbox configured
		} finally {
			loading.value = false;
		}
	});

	function handleSelect(value: string) {
		if (value === "__create_new__") {
			creatingNew.value = true;
			newPlaylistName.value = props.defaultNewName;
			return;
		}

		if (value === "__none__") {
			emit("update:modelValue", null);
			emit("selected", { id: null, name: "" });
			return;
		}

		emit("update:modelValue", value);
		const playlist = playlists.value.find((p) => p.id === value);
		if (playlist) {
			emit("selected", { id: playlist.id, name: playlist.name });
		}
	}

	async function createNew() {
		if (!newPlaylistName.value.trim()) return;

		creating.value = true;
		try {
			const playlist = await rekordbox.createPlaylist(newPlaylistName.value.trim());
			playlists.value.push(playlist);
			creatingNew.value = false;
			emit("update:modelValue", playlist.id);
			emit("selected", { id: playlist.id, name: playlist.name });
		} catch (e) {
			const notify = useNotifications();
			notify.error(`Failed to create playlist: ${e instanceof Error ? e.message : e}`);
		} finally {
			creating.value = false;
		}
	}
</script>
