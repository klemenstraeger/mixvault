<template>
	<UModal v-model:open="modelValue">
		<template #content>
			<UCard>
				<template #header>
					<h3 class="font-semibold">
						{{ title }}
					</h3>
				</template>
				<p>{{ message }}</p>
				<p v-if="description" class="text-sm text-muted mt-2">
					{{ description }}
				</p>
				<template #footer>
					<div class="flex justify-end gap-2">
						<UButton variant="outline" @click="handleCancel">
							{{ cancelLabel }}
						</UButton>
						<UButton
							:color="confirmColor"
							:loading="loading"
							@click="handleConfirm"
						>
							{{ confirmLabel }}
						</UButton>
					</div>
				</template>
			</UCard>
		</template>
	</UModal>
</template>

<script lang="ts" setup>
	const props = withDefaults(defineProps<{
		title: string
		message: string
		description?: string
		confirmLabel?: string
		cancelLabel?: string
		confirmColor?: "primary" | "error" | "warning" | "success"
		loading?: boolean
	}>(), {
		confirmLabel: "Confirm",
		cancelLabel: "Cancel",
		confirmColor: "primary",
		loading: false
	});

	const emit = defineEmits<{
		confirm: []
		cancel: []
	}>();

	const modelValue = defineModel<boolean>({ default: false });

	function handleConfirm() {
		emit("confirm");
	}

	function handleCancel() {
		modelValue.value = false;
		emit("cancel");
	}
</script>
