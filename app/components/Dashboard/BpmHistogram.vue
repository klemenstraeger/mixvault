<template>
	<UCard>
		<template #header>
			<div class="flex items-center gap-2">
				<UIcon name="lucide:bar-chart-3" class="size-5" />
				<span class="font-semibold">BPM Distribution</span>
			</div>
		</template>
		<div class="h-48">
			<Bar :data="chartData" :options="chartOptions" />
		</div>
	</UCard>
</template>

<script lang="ts" setup>
	import { Bar } from "vue-chartjs";

	const tracksStore = useTracksStore();
	const colorMode = useColorMode();

	const isDark = computed(() => colorMode.value === "dark");

	const buckets = [
		{ label: "60-80", min: 60, max: 80 },
		{ label: "80-100", min: 80, max: 100 },
		{ label: "100-120", min: 100, max: 120 },
		{ label: "120-140", min: 120, max: 140 },
		{ label: "140-160", min: 140, max: 160 },
		{ label: "160+", min: 160, max: Infinity }
	];

	const chartData = computed(() => {
		const tracks = tracksStore.tracks.filter((t) => t.bpm);
		const counts = buckets.map((b) =>
			tracks.filter((t) => t.bpm! >= b.min && t.bpm! < b.max).length
		);

		return {
			labels: buckets.map((b) => b.label),
			datasets: [{
				label: "Tracks",
				data: counts,
				backgroundColor: "#8b5cf6",
				borderRadius: 4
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
				ticks: { color: isDark.value ? "#a1a1aa" : "#71717a" },
				grid: { display: false }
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
