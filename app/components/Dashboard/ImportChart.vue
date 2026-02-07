<template>
	<UCard>
		<template #header>
			<div class="flex items-center gap-2">
				<UIcon name="lucide:trending-up" class="size-5" />
				<span class="font-semibold">Imports Over Time</span>
			</div>
		</template>
		<div class="h-48">
			<Line :data="chartData" :options="chartOptions" />
		</div>
	</UCard>
</template>

<script lang="ts" setup>
	import { Line } from "vue-chartjs";

	const tracksStore = useTracksStore();
	const colorMode = useColorMode();

	const isDark = computed(() => colorMode.value === "dark");

	const chartData = computed(() => {
		const tracks = tracksStore.tracks;
		const today = new Date();
		const labels: string[] = [];
		const counts: number[] = [];

		for (let i = 29; i >= 0; i--) {
			const date = new Date(today);
			date.setDate(date.getDate() - i);
			const key = date.toISOString().slice(0, 10);
			labels.push(date.toLocaleDateString(undefined, { month: "short", day: "numeric" }));

			const count = tracks.filter((t) => t.createdAt?.startsWith(key)).length;
			counts.push(count);
		}

		return {
			labels,
			datasets: [{
				label: "Tracks imported",
				data: counts,
				borderColor: "#8b5cf6",
				backgroundColor: "rgba(139, 92, 246, 0.1)",
				fill: true,
				tension: 0.3,
				pointRadius: 0,
				pointHitRadius: 10
			}]
		};
	});

	const chartOptions = computed(() => ({
		responsive: true,
		maintainAspectRatio: false,
		plugins: {
			legend: { display: false }
		},
		scales: {
			x: {
				ticks: {
					color: isDark.value ? "#a1a1aa" : "#71717a",
					maxTicksLimit: 7
				},
				grid: { color: isDark.value ? "#27272a" : "#e4e4e7" }
			},
			y: {
				beginAtZero: true,
				ticks: {
					color: isDark.value ? "#a1a1aa" : "#71717a",
					stepSize: 1
				},
				grid: { color: isDark.value ? "#27272a" : "#e4e4e7" }
			}
		}
	}));
</script>
