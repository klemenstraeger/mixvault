<template>
	<div class="flex justify-between mt-6">
		<UButton
			v-if="showBack"
			variant="outline"
			:disabled="disabled"
			@click="$emit('back')"
		>
			<UIcon name="lucide:arrow-left" class="size-4 mr-2" />
			Back
		</UButton>
		<div v-else />

		<UButton
			v-if="showNext"
			:disabled="!canProceed || disabled"
			:loading="loading"
			@click="$emit('next')"
		>
			{{ nextLabel }}
			<UIcon :name="nextIcon" class="size-4 ml-2" />
		</UButton>
	</div>
</template>

<script lang="ts" setup>
	withDefaults(defineProps<{
		showBack: boolean
		showNext: boolean
		canProceed: boolean
		loading: boolean
		disabled: boolean
		nextLabel: string
		nextIcon?: string
	}>(), {
		nextIcon: "lucide:arrow-right"
	});

	defineEmits<{
		back: []
		next: []
	}>();
</script>
