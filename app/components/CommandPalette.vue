<template>
	<UModal v-model:open="open">
		<template #content>
			<div class="p-0">
				<UCommandPalette
					:groups="groups"
					placeholder="Type a command or search..."
					class="h-80"
					@update:model-value="onSelect"
				/>
			</div>
		</template>
	</UModal>
</template>

<script lang="ts" setup>
	const open = useState("commandPaletteOpen", () => false);
	const router = useRouter();
	const tracksStore = useTracksStore();

	const groups = computed(() => {
		const nav = [
			{ id: "nav-dashboard", label: "Dashboard", icon: "lucide:home", to: "/", kbds: [] as string[] },
			{ id: "nav-import", label: "Import", icon: "lucide:download", to: "/import", kbds: ["meta", "I"] },
			{ id: "nav-tasks", label: "Tasks", icon: "lucide:list-todo", to: "/tasks", kbds: ["meta", "T"] },
			{ id: "nav-activity", label: "Activity", icon: "lucide:scroll-text", to: "/activity", kbds: [] as string[] },
			{ id: "nav-library", label: "Library", icon: "lucide:library", to: "/library", kbds: ["meta", "L"] },
			{ id: "nav-settings", label: "Settings", icon: "lucide:settings", to: "/settings", kbds: ["meta", ","] }
		];

		const recentTracks = tracksStore.tracks.slice(0, 10).map((t) => ({
			id: `track-${t.id}`,
			label: `${t.title} — ${t.artist || "Unknown"}`,
			icon: "lucide:music",
			to: "/library",
			kbds: [] as string[]
		}));

		const result = [
			{ id: "navigation", label: "Navigation", items: nav }
		];

		if (recentTracks.length > 0) {
			result.push({ id: "recent", label: "Recent Tracks", items: recentTracks });
		}

		return result;
	});

	function onSelect(item: any) {
		if (item?.to) {
			router.push(item.to);
		}
		open.value = false;
	}
</script>
