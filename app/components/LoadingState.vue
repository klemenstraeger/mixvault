<template>
	<div class="flex flex-col items-center justify-center py-12">
		<UIcon
			:name="icon"
			class="size-8 mb-4"
			:class="[spinning ? 'animate-spin' : '', iconClass]"
		/>
		<p v-if="message" class="text-muted">
			{{ message }}
		</p>
		<UProgress
			v-if="progress !== undefined"
			:value="progress"
			class="w-64 mt-4"
			:indeterminate="indeterminate"
		/>
	</div>
</template>

<script lang="ts" setup>
	withDefaults(defineProps<{
		icon?: string
		message?: string
		progress?: number
		indeterminate?: boolean
		spinning?: boolean
		iconClass?: string
	}>(), {
		icon: "lucide:loader-2",
		spinning: true,
		indeterminate: false
	});
</script>
