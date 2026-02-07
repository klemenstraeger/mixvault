<template>
	<div class="space-y-2">
		<!-- Existing tags -->
		<div v-if="currentTags.length > 0" class="flex flex-wrap gap-1">
			<UBadge
				v-for="tag in currentTags"
				:key="tag"
				variant="subtle"
				size="sm"
				class="gap-1"
			>
				{{ tag }}
				<button type="button" class="hover:text-red-500 ml-0.5" @click="removeTag(tag)">
					<UIcon name="lucide:x" class="size-3" />
				</button>
			</UBadge>
		</div>

		<!-- Input with autocomplete -->
		<div class="relative">
			<UInput
				v-model="inputValue"
				:placeholder="placeholder"
				size="sm"
				@keydown.enter.prevent="addFromInput"
				@keydown.,="addFromInput"
				@focus="showSuggestions = true"
				@blur="handleBlur"
			/>
			<div
				v-if="showSuggestions && suggestions.length > 0"
				class="absolute z-10 mt-1 w-full bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-700 rounded-md shadow-lg max-h-32 overflow-y-auto"
			>
				<button
					v-for="tag in suggestions"
					:key="tag"
					type="button"
					class="w-full text-left px-3 py-1.5 text-sm hover:bg-neutral-100 dark:hover:bg-neutral-800"
					@mousedown.prevent="addTag(tag)"
				>
					{{ tag }}
				</button>
			</div>
		</div>
	</div>
</template>

<script lang="ts" setup>
	const props = withDefaults(defineProps<{
		modelValue: string[] | null
		allTags: string[]
		placeholder?: string
	}>(), {
		placeholder: "Add tag..."
	});

	const emit = defineEmits<{
		"update:modelValue": [value: string[]]
	}>();

	const inputValue = ref("");
	const showSuggestions = ref(false);

	const currentTags = computed(() => props.modelValue || []);

	const suggestions = computed(() => {
		const query = inputValue.value.toLowerCase().trim();
		return props.allTags.filter((tag) =>
			!currentTags.value.includes(tag)
			&& (query === "" || tag.toLowerCase().includes(query))
		).slice(0, 8);
	});

	function addTag(tag: string) {
		const normalized = tag.toLowerCase().trim().slice(0, 30);
		if (!normalized || currentTags.value.includes(normalized)) return;
		emit("update:modelValue", [...currentTags.value, normalized]);
		inputValue.value = "";
	}

	function removeTag(tag: string) {
		emit("update:modelValue", currentTags.value.filter((t) => t !== tag));
	}

	function addFromInput() {
		const value = inputValue.value.replace(",", "").trim();
		if (value) addTag(value);
	}

	function handleBlur() {
		setTimeout(() => { showSuggestions.value = false; }, 150);
	}
</script>
