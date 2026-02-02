<template>
	<div class="text-center py-12">
		<UIcon
			:name="icon"
			class="size-12 mx-auto mb-4 opacity-50"
			:class="iconClass"
		/>
		<h3 v-if="title" class="text-lg font-medium mb-2">
			{{ title }}
		</h3>
		<p v-if="description" class="text-muted mb-4 max-w-md mx-auto">
			{{ description }}
		</p>
		<slot name="action" />
	</div>
</template>

<script lang="ts" setup>
	defineProps<{
		icon?: string
		title?: string
		description?: string
		iconClass?: string
	}>();
</script>
