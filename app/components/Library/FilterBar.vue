<template>
	<div class="space-y-3">
		<!-- Row 1: Search + Add Filter + Presets -->
		<div class="flex items-center gap-2">
			<UInput
				:model-value="filters.searchQuery.value"
				placeholder="Search tracks..."
				icon="lucide:search"
				size="lg"
				class="flex-1"
				@update:model-value="filters.searchQuery.value = $event"
			/>
			<UPopover v-model:open="showFilterPopover">
				<UButton variant="outline" icon="lucide:filter">
					Add Filter
					<UBadge v-if="filters.activeFilterCount.value > 0" size="xs" class="ml-1">
						{{ filters.activeFilterCount.value }}
					</UBadge>
				</UButton>
				<template #content>
					<div class="p-4 w-80 max-h-[70vh] overflow-y-auto space-y-5">
						<!-- Status -->
						<div>
							<p class="text-xs font-semibold text-muted uppercase tracking-wide mb-2">Status</p>
							<div class="flex flex-wrap gap-1.5">
								<UButton
									v-for="opt in statusOptions"
									:key="opt.value"
									size="xs"
									:variant="filters.filterStatus.value === opt.value ? 'solid' : 'outline'"
									@click="filters.filterStatus.value = opt.value as any"
								>
									{{ opt.label }}
								</UButton>
							</div>
						</div>

						<!-- Rating -->
						<div>
							<p class="text-xs font-semibold text-muted uppercase tracking-wide mb-2">Rating</p>
							<div class="flex flex-wrap gap-1.5">
								<UButton
									v-for="opt in ratingOptions"
									:key="opt.value"
									size="xs"
									:variant="filters.filterRating.value === opt.value ? 'solid' : 'outline'"
									@click="filters.filterRating.value = opt.value"
								>
									{{ opt.label }}
								</UButton>
							</div>
						</div>

						<!-- Energy -->
						<div>
							<p class="text-xs font-semibold text-muted uppercase tracking-wide mb-2">Energy</p>
							<div class="flex flex-wrap gap-1.5">
								<UButton
									v-for="opt in energyOptions"
									:key="opt.value"
									size="xs"
									:variant="filters.filterEnergy.value.includes(opt.value as EnergyLevel) ? 'solid' : 'outline'"
									:color="opt.color"
									@click="toggleEnergy(opt.value as EnergyLevel)"
								>
									{{ opt.label }}
								</UButton>
							</div>
						</div>

						<!-- BPM Range -->
						<div>
							<p class="text-xs font-semibold text-muted uppercase tracking-wide mb-2">BPM Range</p>
							<div class="flex items-center gap-2">
								<UInput
									type="number"
									placeholder="Min"
									size="sm"
									class="w-24"
									:model-value="filters.bpmMin.value ?? undefined"
									@update:model-value="filters.bpmMin.value = $event ? Number($event) : null"
								/>
								<span class="text-muted">–</span>
								<UInput
									type="number"
									placeholder="Max"
									size="sm"
									class="w-24"
									:model-value="filters.bpmMax.value ?? undefined"
									@update:model-value="filters.bpmMax.value = $event ? Number($event) : null"
								/>
							</div>
						</div>

						<!-- Key -->
						<div>
							<p class="text-xs font-semibold text-muted uppercase tracking-wide mb-2">Key</p>
							<div class="grid grid-cols-6 gap-1">
								<UButton
									v-for="key in musicalKeys"
									:key="key"
									size="xs"
									:variant="filters.filterKeys.value.includes(key) ? 'solid' : 'outline'"
									@click="toggleKey(key)"
								>
									{{ key }}
								</UButton>
							</div>
						</div>

						<!-- Tags -->
						<div v-if="tracksStore.allTags.length > 0">
							<p class="text-xs font-semibold text-muted uppercase tracking-wide mb-2">Tags</p>
							<UInput
								v-model="tagSearch"
								placeholder="Search tags..."
								size="sm"
								icon="lucide:search"
								class="mb-2"
							/>
							<div class="max-h-32 overflow-y-auto space-y-1">
								<label
									v-for="tag in filteredAvailableTags"
									:key="tag"
									class="flex items-center gap-2 px-1 py-0.5 rounded hover:bg-elevated cursor-pointer text-sm"
								>
									<UCheckbox
										:model-value="filters.filterTags.value.includes(tag)"
										@update:model-value="filters.toggleTagFilter(tag)"
									/>
									{{ tag }}
								</label>
							</div>
						</div>
					</div>
				</template>
			</UPopover>
			<LibraryFilterPresetSelector :filters="filters" />
		</div>

		<!-- Row 2: Active filter chips -->
		<div v-if="filters.hasActiveFilters.value" class="flex flex-wrap items-center gap-1.5">
			<UBadge
				v-for="chip in filters.activeFilterChips.value"
				:key="chip.id"
				variant="subtle"
				size="sm"
				class="gap-1 pr-1"
			>
				{{ chip.label }}
				<button
					type="button"
					class="ml-0.5 hover:text-red-500 transition-colors"
					@click="filters.removeFilter(chip)"
				>
					<UIcon name="lucide:x" class="size-3" />
				</button>
			</UBadge>
			<button
				type="button"
				class="text-xs text-muted hover:text-foreground transition-colors"
				@click="filters.resetFilters()"
			>
				Clear all
			</button>
		</div>
	</div>
</template>

<script lang="ts" setup>
	import type { EnergyLevel } from "~/types/track";

	const props = defineProps<{
		filters: ReturnType<typeof useLibraryFilters>
	}>();

	const tracksStore = useTracksStore();

	const showFilterPopover = ref(false);
	const tagSearch = ref("");

	const statusOptions = [
		{ label: "All", value: "all" },
		{ label: "Existing", value: "existing" },
		{ label: "New", value: "new" },
		{ label: "Matched", value: "matched" },
		{ label: "Downloaded", value: "downloaded" },
		{ label: "Imported", value: "imported" },
		{ label: "Removed from RB", value: "deleted_from_rekordbox" }
	];

	const ratingOptions = [
		{ label: "All", value: "all" },
		{ label: "5 Stars", value: "5" },
		{ label: "4+", value: "4" },
		{ label: "3+", value: "3" },
		{ label: "Unrated", value: "unrated" }
	];

	const energyOptions = [
		{ label: "Chill", value: "chill", color: "info" as const },
		{ label: "Medium", value: "medium", color: "success" as const },
		{ label: "High", value: "high", color: "warning" as const },
		{ label: "Peak", value: "peak", color: "error" as const }
	];

	const musicalKeys = [
		"C", "Cm", "C#", "C#m",
		"D", "Dm", "D#", "D#m",
		"E", "Em",
		"F", "Fm", "F#", "F#m",
		"G", "Gm", "G#", "G#m",
		"A", "Am", "A#", "A#m",
		"B", "Bm"
	];

	const filteredAvailableTags = computed(() => {
		if (!tagSearch.value) return tracksStore.allTags;
		const q = tagSearch.value.toLowerCase();
		return tracksStore.allTags.filter((t) => t.toLowerCase().includes(q));
	});

	function toggleEnergy(energy: EnergyLevel) {
		const idx = props.filters.filterEnergy.value.indexOf(energy);
		if (idx >= 0) {
			props.filters.filterEnergy.value.splice(idx, 1);
		} else {
			props.filters.filterEnergy.value.push(energy);
		}
	}

	function toggleKey(key: string) {
		const idx = props.filters.filterKeys.value.indexOf(key);
		if (idx >= 0) {
			props.filters.filterKeys.value.splice(idx, 1);
		} else {
			props.filters.filterKeys.value.push(key);
		}
	}
</script>
