<template>
	<div class="space-y-3">
		<!-- Waveform Canvas -->
		<div
			ref="containerRef"
			class="relative h-24 bg-neutral-100 dark:bg-neutral-800 rounded-lg overflow-hidden cursor-pointer"
			@click="seekTo"
			@mousemove="onHover"
			@mouseleave="hoverX = null"
		>
			<!-- Loading State -->
			<div v-if="loading" class="absolute inset-0 flex items-center justify-center">
				<UIcon name="lucide:loader-2" class="size-8 animate-spin text-primary" />
			</div>

			<canvas
				ref="canvasRef"
				class="w-full h-full"
			/>

			<!-- Hover time tooltip -->
			<div
				v-if="hoverX !== null && waveformData"
				class="absolute top-1 px-1.5 py-0.5 bg-black/75 text-white text-xs rounded pointer-events-none"
				:style="{ left: `${Math.min(Math.max(hoverX, 24), containerWidth - 24)}px`, transform: 'translateX(-50%)' }"
			>
				{{ formatTime(hoverTime) }}
			</div>
		</div>

		<!-- Controls -->
		<div class="flex items-center gap-3">
			<UButton
				variant="ghost"
				size="sm"
				:icon="isPlaying ? 'lucide:pause' : 'lucide:play'"
				@click="togglePlay"
			/>
			<span class="text-sm font-mono text-muted min-w-[90px]">
				{{ formatTime(currentTime) }} / {{ formatTime(duration) }}
			</span>
			<UButton
				variant="ghost"
				size="sm"
				:icon="isMuted ? 'lucide:volume-x' : 'lucide:volume-2'"
				@click="isMuted = !isMuted"
			/>
		</div>

		<!-- Hidden audio element -->
		<audio
			ref="audioRef"
			:src="audioSrc"
			:muted="isMuted"
			preload="auto"
			@loadedmetadata="onMetadata"
			@ended="isPlaying = false"
		/>
	</div>
</template>

<script lang="ts" setup>
	import { convertFileSrc, invoke } from "@tauri-apps/api/core";

	interface WaveformData {
		peaks: number[]
		duration_ms: number
		sample_rate: number
	}

	const props = defineProps<{
		filePath: string
		trackId: string
		compact?: boolean
	}>();

	// Module-level waveform cache
	const waveformCache = new Map<string, WaveformData>();

	const containerRef = ref<HTMLDivElement>();
	const canvasRef = ref<HTMLCanvasElement>();
	const audioRef = ref<HTMLAudioElement>();

	const loading = ref(false);
	const waveformData = ref<WaveformData | null>(null);
	const isPlaying = ref(false);
	const isMuted = ref(false);
	const currentTime = ref(0);
	const duration = ref(0);
	const hoverX = ref<number | null>(null);
	const containerWidth = ref(0);

	const audioSrc = computed(() => convertFileSrc(props.filePath));

	const hoverTime = computed(() => {
		if (hoverX.value === null || !duration.value || !containerWidth.value) return 0;
		return (hoverX.value / containerWidth.value) * duration.value;
	});

	let animationFrame: number | null = null;

	// Observe container size for responsive canvas
	const resizeObserver = ref<ResizeObserver | null>(null);

	onMounted(async () => {
		resizeObserver.value = new ResizeObserver((entries) => {
			for (const entry of entries) {
				containerWidth.value = entry.contentRect.width;
				drawWaveform();
			}
		});
		if (containerRef.value) {
			resizeObserver.value.observe(containerRef.value);
		}

		await loadWaveform();
	});

	onUnmounted(() => {
		if (animationFrame) cancelAnimationFrame(animationFrame);
		resizeObserver.value?.disconnect();
		if (audioRef.value) {
			audioRef.value.pause();
		}
	});

	async function loadWaveform() {
		// Check cache first
		const cached = waveformCache.get(props.trackId);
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
			waveformCache.set(props.trackId, data);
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
		const playProgress = duration.value > 0 ? currentTime.value / duration.value : 0;
		const hoverProgress = hoverX.value !== null ? hoverX.value / rect.width : -1;

		for (let i = 0; i < peaks.length; i++) {
			const x = i * barWidth;
			const peakProgress = i / peaks.length;
			const barHeight = peaks[i]! * midY * 0.9;

			if (peakProgress <= playProgress) {
				ctx.fillStyle = "#6366f1"; // indigo-500 (played)
			} else if (hoverProgress >= 0 && peakProgress <= hoverProgress) {
				ctx.fillStyle = "#a5b4fc"; // indigo-300 (hover)
			} else {
				ctx.fillStyle = "#cbd5e1"; // slate-300 (unplayed)
			}

			ctx.fillRect(x, midY - barHeight, Math.max(barWidth - 0.5, 1), barHeight * 2);
		}
	}

	function togglePlay() {
		if (!audioRef.value) return;
		if (isPlaying.value) {
			audioRef.value.pause();
			isPlaying.value = false;
			if (animationFrame) {
				cancelAnimationFrame(animationFrame);
				animationFrame = null;
			}
		} else {
			audioRef.value.play();
			isPlaying.value = true;
			updatePlayback();
		}
	}

	function updatePlayback() {
		if (!audioRef.value || !isPlaying.value) return;
		currentTime.value = audioRef.value.currentTime;
		drawWaveform();
		animationFrame = requestAnimationFrame(updatePlayback);
	}

	function seekTo(event: MouseEvent) {
		if (!audioRef.value || !duration.value || !containerRef.value) return;
		const rect = containerRef.value.getBoundingClientRect();
		const x = event.clientX - rect.left;
		const progress = x / rect.width;
		audioRef.value.currentTime = progress * duration.value;
		currentTime.value = audioRef.value.currentTime;
		drawWaveform();
	}

	function onHover(event: MouseEvent) {
		if (!containerRef.value) return;
		const rect = containerRef.value.getBoundingClientRect();
		hoverX.value = event.clientX - rect.left;
		drawWaveform();
	}

	function onMetadata() {
		if (audioRef.value) {
			duration.value = audioRef.value.duration;
		}
	}

	function formatTime(seconds: number): string {
		const mins = Math.floor(seconds / 60);
		const secs = Math.floor(seconds % 60);
		return `${mins}:${secs.toString().padStart(2, "0")}`;
	}
</script>
