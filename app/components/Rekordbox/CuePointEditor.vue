<template>
	<div class="space-y-4">
		<!-- Waveform with Cue Markers -->
		<div
			ref="containerRef"
			class="relative h-28 bg-neutral-100 dark:bg-neutral-800 rounded-lg overflow-hidden cursor-pointer"
			@click="seekTo"
			@mousemove="onHover"
			@mouseleave="hoverX = null"
		>
			<div v-if="loadingWaveform" class="absolute inset-0 flex items-center justify-center">
				<UIcon name="lucide:loader-2" class="size-8 animate-spin text-primary" />
			</div>

			<canvas ref="canvasRef" class="w-full h-full" />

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
			<div class="flex-1" />
			<UButton
				size="sm"
				variant="outline"
				icon="lucide:map-pin"
				@click="addCueAtCursor"
			>
				Add Cue at Cursor
			</UButton>
		</div>

		<!-- Cue List -->
		<div v-if="loadingCues" class="flex items-center gap-2 text-sm text-muted py-4">
			<UIcon name="lucide:loader-2" class="size-4 animate-spin" />
			Loading cue points...
		</div>

		<div v-else-if="cues.length === 0" class="text-center py-4 text-sm text-muted">
			No cue points found. Click "Add Cue at Cursor" to create one.
		</div>

		<div v-else class="space-y-2">
			<div
				v-for="(cue, index) in cues"
				:key="index"
				class="flex items-center gap-3 p-2 rounded-lg bg-muted/30"
			>
				<!-- Slot label -->
				<span
					class="font-mono text-xs font-bold w-6 h-6 flex items-center justify-center rounded"
					:style="{ backgroundColor: rgbToHex(cue.color_rgb), color: isLightColor(cue.color_rgb) ? '#000' : '#fff' }"
				>
					{{ cue.id === 0 ? 'M' : String.fromCharCode(64 + cue.id) }}
				</span>

				<!-- Time -->
				<span class="text-sm font-mono text-muted w-16">
					{{ formatTimeMs(cue.time_ms) }}
				</span>

				<!-- Type badge -->
				<UBadge :color="cue.cue_type === 'loop' ? 'info' : 'neutral'" variant="subtle" size="xs">
					{{ cue.cue_type }}
				</UBadge>
				<span v-if="cue.cue_type === 'loop'" class="text-xs text-muted">
					&rarr; {{ formatTimeMs(cue.loop_time_ms || 0) }}
				</span>

				<!-- Name -->
				<UInput
					:model-value="cue.name"
					size="xs"
					placeholder="Cue name..."
					class="flex-1"
					@update:model-value="updateCueName(index, $event as string)"
				/>

				<!-- Color picker -->
				<UPopover>
					<button
						class="w-5 h-5 rounded-full border border-muted cursor-pointer"
						:style="{ backgroundColor: rgbToHex(cue.color_rgb) }"
					/>
					<template #content>
						<div class="grid grid-cols-4 gap-1 p-2">
							<button
								v-for="(color, ci) in REKORDBOX_CUE_COLORS"
								:key="ci"
								class="w-6 h-6 rounded-full border border-muted cursor-pointer hover:scale-110 transition-transform"
								:style="{ backgroundColor: `rgb(${color[0]},${color[1]},${color[2]})` }"
								@click="updateCueColor(index, ci, color)"
							/>
						</div>
					</template>
				</UPopover>

				<!-- Seek to cue -->
				<UButton
					variant="ghost"
					size="xs"
					icon="lucide:play"
					title="Jump to cue"
					@click="seekToMs(cue.time_ms)"
				/>

				<!-- Delete -->
				<UButton
					variant="ghost"
					size="xs"
					icon="lucide:trash-2"
					color="error"
					@click="removeCue(index)"
				/>
			</div>
		</div>

		<!-- Save / Discard -->
		<div v-if="hasChanges" class="flex justify-end gap-2 pt-2 border-t border-muted">
			<UButton variant="outline" @click="reloadCues">
				Discard Changes
			</UButton>
			<UButton :loading="saving" @click="saveCues">
				Save Cue Points
			</UButton>
		</div>

		<!-- Audio element -->
		<audio
			ref="audioRef"
			:src="audioSrc"
			preload="auto"
			@loadedmetadata="onMetadata"
			@ended="isPlaying = false"
		/>
	</div>
</template>

<script lang="ts" setup>
	import type { CuePoint } from "~/types/track";
	import { convertFileSrc, invoke } from "@tauri-apps/api/core";

	interface WaveformData {
		peaks: number[]
		duration_ms: number
		sample_rate: number
	}

	const REKORDBOX_CUE_COLORS: [number, number, number][] = [
		[214, 0, 1],     // Red
		[240, 75, 1],    // Orange
		[255, 165, 0],   // Yellow-Orange
		[255, 227, 1],   // Yellow
		[96, 184, 1],    // Green
		[0, 200, 127],   // Teal
		[0, 186, 212],   // Cyan
		[0, 148, 255],   // Blue
		[51, 92, 255],   // Indigo
		[123, 74, 238],  // Purple
		[173, 62, 198],  // Magenta
		[240, 28, 146],  // Pink
		[242, 107, 163], // Light Pink
		[168, 168, 168], // Gray
		[128, 128, 128], // Dark Gray
		[64, 64, 64]     // Charcoal
	];

	const props = defineProps<{
		trackId: string
		rekordboxId: string
		filePath: string
	}>();

	const rekordbox = useRekordbox();
	const notify = useNotifications();

	// Waveform cache (shared with WaveformPlayer)
	const waveformCache = new Map<string, WaveformData>();

	const containerRef = ref<HTMLDivElement>();
	const canvasRef = ref<HTMLCanvasElement>();
	const audioRef = ref<HTMLAudioElement>();

	const loadingWaveform = ref(false);
	const loadingCues = ref(false);
	const saving = ref(false);
	const waveformData = ref<WaveformData | null>(null);
	const isPlaying = ref(false);
	const currentTime = ref(0);
	const duration = ref(0);
	const hoverX = ref<number | null>(null);
	const containerWidth = ref(0);

	const cues = ref<CuePoint[]>([]);
	const originalCues = ref<string>("[]"); // JSON snapshot for change detection
	const hasChanges = computed(() => JSON.stringify(cues.value) !== originalCues.value);

	const audioSrc = computed(() => convertFileSrc(props.filePath));

	const hoverTime = computed(() => {
		if (hoverX.value === null || !duration.value || !containerWidth.value) return 0;
		return (hoverX.value / containerWidth.value) * duration.value;
	});

	let animationFrame: number | null = null;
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

		await Promise.all([loadWaveform(), reloadCues()]);
	});

	onUnmounted(() => {
		if (animationFrame) cancelAnimationFrame(animationFrame);
		resizeObserver.value?.disconnect();
		if (audioRef.value) audioRef.value.pause();
	});

	async function loadWaveform() {
		const cached = waveformCache.get(props.trackId);
		if (cached) {
			waveformData.value = cached;
			drawWaveform();
			return;
		}

		loadingWaveform.value = true;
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
			loadingWaveform.value = false;
		}
	}

	async function reloadCues() {
		loadingCues.value = true;
		try {
			cues.value = await rekordbox.getCuePoints(props.rekordboxId);
			originalCues.value = JSON.stringify(cues.value);
			drawWaveform();
		} catch (e) {
			console.warn("Failed to load cue points:", e);
			cues.value = [];
			originalCues.value = "[]";
		} finally {
			loadingCues.value = false;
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
		const durationMs = data.duration_ms;

		// Draw loop ranges first (behind waveform)
		for (const cue of cues.value) {
			if (cue.cue_type === "loop" && cue.loop_time_ms && durationMs > 0) {
				const startX = (cue.time_ms / durationMs) * rect.width;
				const endX = (cue.loop_time_ms / durationMs) * rect.width;
				const rgb = cue.color_rgb;
				ctx.fillStyle = `rgba(${rgb[0]},${rgb[1]},${rgb[2]},0.15)`;
				ctx.fillRect(startX, 0, endX - startX, rect.height);
			}
		}

		// Draw waveform bars
		for (let i = 0; i < peaks.length; i++) {
			const x = i * barWidth;
			const peakProgress = i / peaks.length;
			const barHeight = peaks[i]! * midY * 0.85;

			if (peakProgress <= playProgress) {
				ctx.fillStyle = "#6366f1";
			} else {
				ctx.fillStyle = "#cbd5e1";
			}

			ctx.fillRect(x, midY - barHeight, Math.max(barWidth - 0.5, 1), barHeight * 2);
		}

		// Draw cue markers on top
		for (const cue of cues.value) {
			if (durationMs <= 0) continue;
			const x = (cue.time_ms / durationMs) * rect.width;
			const rgb = cue.color_rgb;
			const color = `rgb(${rgb[0]},${rgb[1]},${rgb[2]})`;

			// Vertical line
			ctx.strokeStyle = color;
			ctx.lineWidth = 2;
			ctx.beginPath();
			ctx.moveTo(x, 0);
			ctx.lineTo(x, rect.height);
			ctx.stroke();

			// Triangle marker at top
			ctx.fillStyle = color;
			ctx.beginPath();
			ctx.moveTo(x - 5, 0);
			ctx.lineTo(x + 5, 0);
			ctx.lineTo(x, 8);
			ctx.closePath();
			ctx.fill();

			// Slot label
			ctx.fillStyle = "#fff";
			ctx.font = "bold 8px monospace";
			ctx.textAlign = "center";
			const label = cue.id === 0 ? "M" : String.fromCharCode(64 + cue.id);
			ctx.fillText(label, x, 6);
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

	function seekToMs(ms: number) {
		if (!audioRef.value) return;
		audioRef.value.currentTime = ms / 1000;
		currentTime.value = audioRef.value.currentTime;
		drawWaveform();
	}

	function onHover(event: MouseEvent) {
		if (!containerRef.value) return;
		const rect = containerRef.value.getBoundingClientRect();
		hoverX.value = event.clientX - rect.left;
	}

	function onMetadata() {
		if (audioRef.value) {
			duration.value = audioRef.value.duration;
		}
	}

	function addCueAtCursor() {
		const timeMs = Math.round(currentTime.value * 1000);
		// Find next available hot cue slot (1-8)
		const usedSlots = new Set(cues.value.filter((c) => c.id > 0).map((c) => c.id));
		let slot = 0;
		for (let i = 1; i <= 8; i++) {
			if (!usedSlots.has(i)) {
				slot = i;
				break;
			}
		}

		if (slot === 0) {
			notify.warning("All 8 hot cue slots are full");
			return;
		}

		const defaultColor = REKORDBOX_CUE_COLORS[(slot - 1) % REKORDBOX_CUE_COLORS.length]!;

		cues.value.push({
			id: slot,
			cue_type: "point",
			time_ms: timeMs,
			loop_time_ms: null,
			name: "",
			color_index: (slot - 1) % 16,
			color_rgb: defaultColor
		});

		drawWaveform();
	}

	function updateCueName(index: number, name: string) {
		if (cues.value[index]) {
			cues.value[index].name = name;
		}
	}

	function updateCueColor(index: number, colorIndex: number, rgb: [number, number, number]) {
		if (cues.value[index]) {
			cues.value[index].color_index = colorIndex;
			cues.value[index].color_rgb = rgb;
			drawWaveform();
		}
	}

	function removeCue(index: number) {
		cues.value.splice(index, 1);
		drawWaveform();
	}

	async function saveCues() {
		saving.value = true;
		try {
			// Save each cue point
			for (const cue of cues.value) {
				await rekordbox.setCuePoint(props.rekordboxId, cue);
			}
			originalCues.value = JSON.stringify(cues.value);
			notify.success("Cue points saved");
		} catch (e) {
			notify.error(`Failed to save cue points: ${e instanceof Error ? e.message : e}`);
		} finally {
			saving.value = false;
		}
	}

	function formatTime(seconds: number): string {
		const mins = Math.floor(seconds / 60);
		const secs = Math.floor(seconds % 60);
		return `${mins}:${secs.toString().padStart(2, "0")}`;
	}

	function formatTimeMs(ms: number): string {
		const totalSeconds = Math.floor(ms / 1000);
		const minutes = Math.floor(totalSeconds / 60);
		const seconds = totalSeconds % 60;
		return `${minutes}:${seconds.toString().padStart(2, "0")}`;
	}

	function rgbToHex(rgb: [number, number, number]): string {
		return `rgb(${rgb[0]},${rgb[1]},${rgb[2]})`;
	}

	function isLightColor(rgb: [number, number, number]): boolean {
		const luminance = (0.299 * rgb[0] + 0.587 * rgb[1] + 0.114 * rgb[2]) / 255;
		return luminance > 0.5;
	}
</script>
