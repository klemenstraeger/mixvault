<template>
	<UModal :open="!!track" @update:open="(v: boolean) => !v && $emit('close')">
		<template #content>
			<UCard>
				<template #header>
					<div class="flex items-center justify-between">
						<h3 class="font-semibold">
							Edit Metadata
						</h3>
						<UButton variant="ghost" icon="lucide:x" size="sm" @click="$emit('close')" />
					</div>
				</template>

				<div v-if="track" class="space-y-4">
					<UFormField label="Title">
						<UInput v-model="form.title" />
					</UFormField>
					<UFormField label="Artist">
						<UInput v-model="form.artist" />
					</UFormField>
					<UFormField label="Album">
						<UInput v-model="form.album" />
					</UFormField>
					<UFormField label="Genre">
						<UInput v-model="form.genre" />
					</UFormField>
					<div class="grid grid-cols-2 gap-4">
						<UFormField label="BPM">
							<UInput v-model.number="form.bpm" type="number" step="0.1" />
						</UFormField>
						<UFormField label="Key">
							<USelect v-model="form.key" :items="keyOptions" />
						</UFormField>
					</div>
				</div>

				<template #footer>
					<div class="flex items-center justify-between w-full">
						<UCheckbox
							v-if="track?.rekordboxId"
							v-model="syncToRekordbox"
							label="Sync to Rekordbox"
						/>
						<span v-else />
						<div class="flex gap-2">
							<UButton variant="outline" @click="$emit('close')">
								Cancel
							</UButton>
							<UButton :loading="saving" @click="save">
								Save
							</UButton>
						</div>
					</div>
				</template>
			</UCard>
		</template>
	</UModal>
</template>

<script lang="ts" setup>
	import type { Track } from "~/types/track";
	import { invoke } from "@tauri-apps/api/core";

	const props = defineProps<{
		track: Track | null
	}>();

	const emit = defineEmits<{
		close: []
		saved: []
	}>();

	const tracksStore = useTracksStore();
	const notify = useNotifications();

	const saving = ref(false);
	const syncToRekordbox = ref(false);

	const form = reactive({
		title: "",
		artist: "",
		album: "",
		genre: "",
		bpm: null as number | null,
		key: "__none__"
	});

	const keyOptions = [
		{ label: "-", value: "__none__" },
		...["C", "Cm", "C#", "C#m", "D", "Dm", "D#", "D#m",
			"E", "Em", "F", "Fm", "F#", "F#m", "G", "Gm",
			"G#", "G#m", "A", "Am", "A#", "A#m", "B", "Bm"
		].map((k) => ({ label: k, value: k }))
	];

	watch(() => props.track, (t) => {
		if (t) {
			form.title = t.title;
			form.artist = t.artist || "";
			form.album = t.album || "";
			form.genre = t.genre || "";
			form.bpm = t.bpm;
			form.key = t.key || "__none__";
			syncToRekordbox.value = false;
		}
	}, { immediate: true });

	async function save() {
		if (!props.track) return;
		saving.value = true;

		try {
			const keyValue = form.key === "__none__" ? null : form.key || null;
			const updates: Partial<Track> = {
				title: form.title,
				artist: form.artist || null,
				album: form.album || null,
				genre: form.genre || null,
				bpm: form.bpm,
				key: keyValue
			};

			await tracksStore.updateTrack(props.track.id, updates);

			if (syncToRekordbox.value && props.track.rekordboxId) {
				await invoke("update_rekordbox_track", {
					update: {
						rekordbox_id: props.track.rekordboxId,
						title: form.title || null,
						artist: form.artist || null,
						album: form.album || null,
						genre: form.genre || null,
						key: keyValue,
						bpm: form.bpm,
						comment: props.track.tags?.length ? props.track.tags.join(", ") : null,
						rating: props.track.rating || null
					}
				});
			}

			notify.success("Metadata updated");
			emit("saved");
			emit("close");
		} catch (e) {
			notify.error(`Failed to update metadata: ${e instanceof Error ? e.message : e}`);
		} finally {
			saving.value = false;
		}
	}
</script>
