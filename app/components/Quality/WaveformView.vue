<template>
	<div
		ref="containerRef"
		class="relative h-24 bg-neutral-100 dark:bg-neutral-800 rounded-lg overflow-hidden"
	>
		<!-- Loading State -->
		<div v-if="loading" class="absolute inset-0 flex items-center justify-center">
			<UIcon name="lucide:loader-2" class="size-8 animate-spin text-primary" />
		</div>

		<canvas
			ref="canvasRef"
			class="w-full h-full"
		/>
	</div>
</template>

<script lang="ts" setup>
	import { invoke } from "@tauri-apps/api/core";

	interface WaveformData {
		peaks: number[]
		duration_ms: number
		sample_rate: number
	}

	const props = defineProps<{
		filePath: string
		trackId: string
	}>();

	// Module-level waveform cache (shared across instances)
	const waveformViewCache = new Map<string, WaveformData>();

	const containerRef = ref<HTMLDivElement>();
	const canvasRef = ref<HTMLCanvasElement>();
	const loading = ref(false);
	const waveformData = ref<WaveformData | null>(null);

	const resizeObserver = ref<ResizeObserver | null>(null);

	onMounted(async () => {
		resizeObserver.value = new ResizeObserver(() => {
			drawWaveform();
		});
		if (containerRef.value) {
			resizeObserver.value.observe(containerRef.value);
		}
		await loadWaveform();
	});

	onUnmounted(() => {
		resizeObserver.value?.disconnect();
	});

	async function loadWaveform() {
		const cached = waveformViewCache.get(props.trackId);
		if (cached) {
			waveformData.value = cached;
			drawWaveform();
			return;
		}

		loading.value = true;
		try {
			const data = await invoke<WaveformData>("generate_waveform", {
				path: props.filePath,
				numPeaks: 800
			});
			waveformData.value = data;
			waveformViewCache.set(props.trackId, data);
			drawWaveform();
		} catch (e) {
			console.error("Failed to generate waveform:", e);
		} finally {
			loading.value = false;
		}
	}

	function drawWaveform() {
		const canvas = canvasRef.value;
		const data = waveformData.value;
		if (!canvas || !data) return;

		const dpr = window.devicePixelRatio || 1;
		const rect = canvas.getBoundingClientRect();
		canvas.width = rect.width * dpr;
		canvas.height = rect.height * dpr;

		const ctx = canvas.getContext("2d");
		if (!ctx) return;

		ctx.scale(dpr, dpr);
		ctx.clearRect(0, 0, rect.width, rect.height);

		const peaks = data.peaks;
		const barWidth = rect.width / peaks.length;
		const midY = rect.height / 2;

		ctx.fillStyle = "#6366f1"; // indigo-500

		for (let i = 0; i < peaks.length; i++) {
			const x = i * barWidth;
			const barHeight = peaks[i]! * midY * 0.9;
			ctx.fillRect(x, midY - barHeight, Math.max(barWidth - 0.5, 1), barHeight * 2);
		}
	}
</script>
