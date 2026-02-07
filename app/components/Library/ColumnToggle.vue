<template>
	<UPopover>
		<UButton variant="ghost" size="sm" icon="lucide:settings-2" />
		<template #content>
			<div class="p-3 w-48 space-y-1">
				<p class="text-xs font-semibold text-muted uppercase tracking-wide mb-2">Columns</p>
				<label
					v-for="col in toggleableColumns"
					:key="col.id"
					class="flex items-center gap-2 px-1 py-0.5 rounded hover:bg-elevated cursor-pointer text-sm"
				>
					<UCheckbox
						:model-value="visibility[col.id]"
						@update:model-value="visibility[col.id] = $event"
					/>
					{{ col.label }}
				</label>
			</div>
		</template>
	</UPopover>
</template>

<script lang="ts" setup>
	import type { ColumnVisibilityState } from "~/types/track";

	const visibility = defineModel<ColumnVisibilityState>({ required: true });

	const toggleableColumns = [
		{ id: "album", label: "Album" },
		{ id: "duration", label: "Duration" },
		{ id: "bpm", label: "BPM" },
		{ id: "key", label: "Key" },
		{ id: "energy", label: "Energy" },
		{ id: "rating", label: "Rating" },
		{ id: "status", label: "Status" },
		{ id: "createdAt", label: "Added" }
	];
</script>
