<template>
	<UHeader>
		<template #title>
			<NuxtLink to="/" class="flex items-center gap-2 group/logo">
				<UIcon name="lucide:disc-3" class="size-6 text-primary opacity-70 group-hover/logo:opacity-100 transition-opacity" />
				<span class="font-bold text-lg">MixVault</span>
			</NuxtLink>
		</template>
		<UNavigationMenu
			:items="navItems"
			variant="link"
			:ui="{
				viewportWrapper: 'w-2xl absolute-center-h',
				list: 'gap-x-3'
			}"
		/>
		<template #body>
			<UNavigationMenu
				:items="navItems"
				orientation="vertical"
				variant="link"
			/>
		</template>
		<template #right>
			<div class="flex items-center gap-2">
				<UBadge v-if="stats.total > 0" variant="subtle" size="sm">
					{{ stats.total }} tracks
				</UBadge>
				<UButton
					variant="ghost"
					size="sm"
					:icon="colorModeIcon"
					@click="cycleColorMode"
				/>
				<UButton
					to="/settings"
					variant="ghost"
					size="sm"
					icon="lucide:settings"
				/>
			</div>
		</template>
	</UHeader>
</template>

<script lang="ts" setup>
	const tracksStore = useTracksStore();
	const pipelineStore = usePipelineStore();
	const colorMode = useColorMode();
	const stats = computed(() => tracksStore.stats);
	const activeBatchCount = computed(() => pipelineStore.activeBatchCount);

	const colorModeIcon = computed(() => {
		if (colorMode.preference === "system") return "lucide:monitor";
		if (colorMode.preference === "dark") return "lucide:moon";
		return "lucide:sun";
	});

	function cycleColorMode() {
		const modes = ["system", "light", "dark"] as const;
		const current = modes.indexOf(colorMode.preference as typeof modes[number]);
		colorMode.preference = modes[(current + 1) % modes.length] ?? "system";
	}

	const navItems = computed(() => [
		{
			label: "Dashboard",
			icon: "lucide:home",
			to: "/"
		},
		{
			label: "Import",
			icon: "lucide:download",
			to: "/import"
		},
		{
			label: "Tasks",
			icon: "lucide:list-todo",
			to: "/tasks",
			badge: activeBatchCount.value > 0 ? String(activeBatchCount.value) : undefined
		},
		{
			label: "Activity",
			icon: "lucide:scroll-text",
			to: "/activity"
		},
		{
			label: "Library",
			icon: "lucide:library",
			to: "/library"
		}
	]);
</script>
