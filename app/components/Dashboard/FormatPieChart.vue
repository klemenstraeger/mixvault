<template>
	<UCard>
		<template #header>
			<div class="flex items-center gap-2">
				<UIcon name="lucide:pie-chart" class="size-5" />
				<span class="font-semibold">Track Sources</span>
			</div>
		</template>
		<div class="h-48">
			<Doughnut :data="chartData" :options="chartOptions" />
		</div>
	</UCard>
</template>

<script lang="ts" setup>
	import { Doughnut } from "vue-chartjs";

	const tracksStore = useTracksStore();
	const colorMode = useColorMode();

	const isDark = computed(() => colorMode.value === "dark");

	const chartData = computed(() => {
		const tracks = tracksStore.tracks;
		const sources: Record<string, number> = {};

		for (const track of tracks) {
			let source = "Spotify";
			if (track.sourceType === "soundcloud") source = "SoundCloud";
			else if (track.sourceType === "bandcamp") source = "Bandcamp";
			else if (track.sourceType === "url") source = "URL";
			else if (track.rekordboxId && !track.spotifyId) source = "Rekordbox";
			else if (!track.spotifyId && track.localPath) source = "Local";

			sources[source] = (sources[source] || 0) + 1;
		}

		const labels = Object.keys(sources);
		const data = Object.values(sources);

		const colors = ["#8b5cf6", "#06b6d4", "#f97316", "#10b981", "#ef4444", "#eab308"];

		return {
			labels,
			datasets: [{
				data,
				backgroundColor: colors.slice(0, labels.length),
				borderColor: isDark.value ? "#18181b" : "#ffffff",
				borderWidth: 2
			}]
		};
	});

	const chartOptions = computed(() => ({
		responsive: true,
		maintainAspectRatio: false,
		plugins: {
			legend: {
				position: "right" as const,
				labels: {
					color: isDark.value ? "#a1a1aa" : "#71717a",
					padding: 12
				}
			}
		}
	}));
</script>
