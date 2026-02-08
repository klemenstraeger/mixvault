<template>
	<div class="flex items-center gap-0.5" @mouseleave="hoveredStar = 0">
		<button
			v-for="star in 5"
			:key="star"
			type="button"
			:disabled="readonly"
			class="focus:outline-none transition-colors"
			:class="readonly ? 'cursor-default' : 'cursor-pointer'"
			@mouseenter="!readonly && (hoveredStar = star)"
			@click="!readonly && handleClick(star)"
		>
			<UIcon
				name="lucide:star"
				:class="[
					sizeClass,
					isFilled(star) ? 'text-amber-400' : 'text-neutral-300'
				]"
			/>
		</button>
	</div>
</template>

<script lang="ts" setup>
	const props = withDefaults(defineProps<{
		modelValue: number | null
		readonly?: boolean
		size?: "xs" | "sm" | "md"
	}>(), {
		readonly: false,
		size: "sm"
	});

	const emit = defineEmits<{
		"update:modelValue": [value: number | null]
	}>();

	const hoveredStar = ref(0);

	const sizeClass = computed(() => {
		const sizes = { xs: "size-3", sm: "size-4", md: "size-5" };
		return sizes[props.size];
	});

	function isFilled(star: number): boolean {
		if (hoveredStar.value > 0) return star <= hoveredStar.value;
		return star <= (props.modelValue || 0);
	}

	function handleClick(star: number) {
		if (props.readonly) return;
		emit("update:modelValue", star === props.modelValue ? null : star);
	}
</script>
