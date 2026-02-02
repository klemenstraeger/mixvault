<template>
	<div class="space-y-1">
		<div class="flex items-center justify-between text-xs">
			<span class="font-medium capitalize">{{ stage }}</span>
			<span class="text-muted">
				{{ progress.completed }}/{{ total }}
				<span v-if="progress.failed > 0" class="text-error"> ({{ progress.failed }} failed)</span>
			</span>
		</div>
		<div class="flex h-2 rounded-full overflow-hidden bg-muted/30">
			<div
				v-if="progress.completed > 0"
				class="bg-success transition-all"
				:style="{ width: `${(progress.completed / total) * 100}%` }"
			/>
			<div
				v-if="progress.inProgress > 0"
				class="bg-primary animate-pulse transition-all"
				:style="{ width: `${(progress.inProgress / total) * 100}%` }"
			/>
			<div
				v-if="progress.failed > 0"
				class="bg-error transition-all"
				:style="{ width: `${(progress.failed / total) * 100}%` }"
			/>
			<div
				v-if="progress.skipped > 0"
				class="bg-warning/50 transition-all"
				:style="{ width: `${(progress.skipped / total) * 100}%` }"
			/>
		</div>
	</div>
</template>

<script lang="ts" setup>
	import type { StageProgress } from "~/types/pipeline";

	defineProps<{
		stage: string
		progress: StageProgress
		total: number
	}>();
</script>
