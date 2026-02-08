<template>
	<UPopover v-model:open="open">
		<UButton variant="outline" icon="lucide:bookmark">
			Presets
		</UButton>
		<template #content>
			<div class="p-3 w-64 space-y-3">
				<!-- Saved presets list -->
				<div v-if="filters.savedPresets.value.length > 0" class="space-y-1">
					<div
						v-for="preset in filters.savedPresets.value"
						:key="preset.id"
						class="group flex items-center justify-between px-2 py-1.5 rounded hover:bg-elevated cursor-pointer text-sm"
						@click="loadPreset(preset)"
					>
						<span class="truncate">{{ preset.name }}</span>
						<UButton
							variant="ghost"
							size="xs"
							icon="lucide:trash-2"
							color="error"
							class="opacity-0 group-hover:opacity-100 transition-opacity"
							@click.stop="filters.deletePreset(preset.id)"
						/>
					</div>
				</div>
				<p v-else class="text-xs text-muted text-center py-2">
					No saved presets
				</p>

				<!-- Save current -->
				<div class="border-t border-muted pt-3">
					<div v-if="isSaving" class="flex gap-2">
						<UInput
							v-model="presetName"
							placeholder="Preset name..."
							size="sm"
							class="flex-1"
							autofocus
							@keydown.enter="savePreset"
						/>
						<UButton size="sm" icon="lucide:check" @click="savePreset" />
					</div>
					<UButton
						v-else
						variant="outline"
						size="sm"
						icon="lucide:plus"
						block
						:disabled="!filters.hasActiveFilters.value"
						@click="isSaving = true"
					>
						Save current filters
					</UButton>
				</div>
			</div>
		</template>
	</UPopover>
</template>

<script lang="ts" setup>
	import type { LibraryFilterPreset } from "~/types/track";

	const props = defineProps<{
		filters: ReturnType<typeof useLibraryFilters>
	}>();

	const open = ref(false);
	const isSaving = ref(false);
	const presetName = ref("");

	function loadPreset(preset: LibraryFilterPreset) {
		props.filters.loadPreset(preset);
		open.value = false;
	}

	async function savePreset() {
		if (!presetName.value.trim()) return;
		await props.filters.saveCurrentAsPreset(presetName.value.trim());
		presetName.value = "";
		isSaving.value = false;
	}

	watch(open, (v) => {
		if (!v) {
			isSaving.value = false;
			presetName.value = "";
		}
	});
</script>
