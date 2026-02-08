<template>
	<UCard>
		<template #header>
			<div class="flex items-center gap-2">
				<UIcon name="lucide:target" class="size-5" />
				<span class="font-semibold">Key Distribution</span>
			</div>
		</template>
		<div class="h-48">
			<PolarArea :data="chartData" :options="chartOptions" />
		</div>
	</UCard>
</template>

<script lang="ts" setup>
	import { PolarArea } from "vue-chartjs";

	const tracksStore = useTracksStore();
	const colorMode = useColorMode();

	const isDark = computed(() => colorMode.value === "dark");

	// Camelot wheel keys in order
	const camelotKeys = [
		"1A", "1B", "2A", "2B", "3A", "3B",
		"4A", "4B", "5A", "5B", "6A", "6B",
		"7A", "7B", "8A", "8B", "9A", "9B",
		"10A", "10B", "11A", "11B", "12A", "12B"
	];

	// Standard keys mapping (for non-camelot notation)
	const standardKeys = [
		"Abm", "B", "Ebm", "F#", "Bbm", "Db",
		"Fm", "Ab", "Cm", "Eb", "Gm", "Bb",
		"Dm", "F", "Am", "C", "Em", "G",
		"Bm", "D", "F#m", "A", "C#m", "E"
	];

	const keyColors = [
		"#ef4444", "#f97316", "#f59e0b", "#eab308",
		"#84cc16", "#22c55e", "#10b981", "#14b8a6",
		"#06b6d4", "#0ea5e9", "#3b82f6", "#6366f1",
		"#8b5cf6", "#a855f7", "#d946ef", "#ec4899",
		"#f43f5e", "#fb7185", "#fda4af", "#fecdd3",
		"#a3e635", "#4ade80", "#2dd4bf", "#38bdf8"
	];

	const chartData = computed(() => {
		const tracks = tracksStore.tracks.filter((t) => t.key);

		const counts = camelotKeys.map((camelotKey, i) => {
			const standardKey = standardKeys[i];
			return tracks.filter((t) =>
				t.key === camelotKey || t.key === standardKey
			).length;
		});

		return {
			labels: camelotKeys,
			datasets: [{
				data: counts,
				backgroundColor: keyColors.map((c) => c + "80"),
				borderColor: keyColors,
				borderWidth: 1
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
			r: {
				ticks: {
					color: isDark.value ? "#a1a1aa" : "#71717a",
					backdropColor: "transparent",
					stepSize: 1
				},
				grid: { color: isDark.value ? "#27272a" : "#e4e4e7" },
				pointLabels: {
					color: isDark.value ? "#a1a1aa" : "#71717a",
					font: { size: 9 }
				}
			}
		}
	}));
</script>
