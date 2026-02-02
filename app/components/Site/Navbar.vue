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
	const stats = computed(() => tracksStore.stats);
	const activeBatchCount = computed(() => pipelineStore.activeBatchCount);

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
			label: "Library",
			icon: "lucide:library",
			to: "/library"
		}
	]);
</script>
