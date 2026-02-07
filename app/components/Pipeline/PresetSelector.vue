<template>
	<div class="space-y-3">
		<div class="flex items-center gap-2">
			<USelect
				v-model="selectedPresetId"
				:items="presetOptions"
				placeholder="Load a preset..."
				class="flex-1"
			/>
			<UButton
				v-if="selectedPresetId"
				variant="outline"
				size="sm"
				icon="lucide:check"
				@click="applyPreset"
			>
				Apply
			</UButton>
		</div>

		<!-- Save current as preset -->
		<div v-if="showSaveInput" class="flex items-center gap-2">
			<UInput
				v-model="newPresetName"
				placeholder="Preset name..."
				class="flex-1"
				@keydown.enter="saveCurrentAsPreset"
			/>
			<UButton
				size="sm"
				:disabled="!newPresetName.trim()"
				@click="saveCurrentAsPreset"
			>
				Save
			</UButton>
			<UButton
				variant="ghost"
				size="sm"
				icon="lucide:x"
				@click="showSaveInput = false"
			/>
		</div>
		<UButton
			v-else
			variant="ghost"
			size="sm"
			icon="lucide:save"
			@click="showSaveInput = true"
		>
			Save Current as Preset
		</UButton>
	</div>
</template>

<script lang="ts" setup>
	import type { PipelinePreset, PipelineConcurrency } from "~/types/pipeline";

	interface PresetConfig {
		concurrency: PipelineConcurrency
		audioFormat: string
		audioQuality: string
		qualityCheckEnabled: boolean
		autoApproveThreshold: string
		normalizationEnabled: boolean
		normalizationTargetLufs: string
	}

	const props = defineProps<{
		currentConfig: PresetConfig
	}>();

	const emit = defineEmits<{
		apply: [preset: PipelinePreset]
	}>();

	const tracksStore = useTracksStore();
	const notify = useNotifications();

	const selectedPresetId = ref("");
	const showSaveInput = ref(false);
	const newPresetName = ref("");

	const presets = computed(() => tracksStore.getPresets());

	const presetOptions = computed(() =>
		presets.value.map((p) => ({ label: p.name, value: p.id }))
	);

	function applyPreset() {
		const preset = presets.value.find((p) => p.id === selectedPresetId.value);
		if (preset) {
			emit("apply", preset);
			notify.info(`Applied preset "${preset.name}"`);
		}
	}

	async function saveCurrentAsPreset() {
		const name = newPresetName.value.trim();
		if (!name) return;

		await tracksStore.savePreset({ name, ...props.currentConfig });
		newPresetName.value = "";
		showSaveInput.value = false;
		notify.success(`Preset "${name}" saved`);
	}
</script>
