<template>
	<UModal :open="show" @update:open="(v: boolean) => !v && handleClose()">
		<template #content>
			<UCard class="w-full max-w-3xl max-h-[90vh] flex flex-col">
				<template #header>
					<div class="flex items-center justify-between">
						<div>
							<h2 class="text-lg font-semibold">
								Audio Quality Check
							</h2>
							<p class="text-sm text-muted mt-1">
								{{ trackArtist }} - {{ trackTitle }}
							</p>
						</div>
						<UButton
							variant="ghost"
							icon="lucide:x"
							size="sm"
							@click="handleClose"
						/>
					</div>
				</template>

				<!-- Scrollable Content -->
				<div class="overflow-y-auto flex-1 -mx-6 px-6">
					<!-- Loading State -->
					<div v-if="state.isAnalyzing" class="flex flex-col items-center py-12">
						<UIcon name="lucide:loader-2" class="size-12 animate-spin text-primary" />
						<p class="mt-4 text-muted">
							Analyzing audio quality...
						</p>
					</div>

					<!-- Error State -->
					<div v-else-if="state.error" class="text-center py-8">
						<UIcon name="lucide:alert-triangle" class="size-12 text-red-500 mx-auto mb-2" />
						<p class="text-red-400">
							{{ state.error }}
						</p>
					</div>

					<!-- Results -->
					<div v-else-if="state.result" class="space-y-4 py-2">
						<!-- View Mode Toggle -->
						<div class="flex gap-1 p-0.5 bg-muted/30 rounded-lg w-fit">
							<UButton
								size="xs"
								:variant="viewMode === 'spectrogram' ? 'solid' : 'ghost'"
								@click="viewMode = 'spectrogram'"
							>
								<UIcon name="lucide:scan-eye" class="size-3.5 mr-1" />
								Spectrogram
							</UButton>
							<UButton
								size="xs"
								:variant="viewMode === 'waveform' ? 'solid' : 'ghost'"
								@click="viewMode = 'waveform'"
							>
								<UIcon name="lucide:audio-waveform" class="size-3.5 mr-1" />
								Waveform
							</UButton>
						</div>

						<!-- Spectrogram Image -->
						<div v-if="viewMode === 'spectrogram'" class="rounded-lg overflow-hidden bg-black aspect-[2.5/1]">
							<img
								v-if="imageUrl"
								:src="imageUrl"
								alt="Audio Spectrogram"
								class="w-full h-full object-contain"
							>
							<div v-else class="h-full flex items-center justify-center text-muted">
								<div class="text-center">
									<UIcon name="lucide:image-off" class="size-8 mx-auto mb-2" />
									<p>No spectrogram available</p>
									<p class="text-xs mt-1">
										{{ state.result.image_path }}
									</p>
								</div>
							</div>
						</div>

						<!-- Waveform View -->
						<QualityWaveformView
							v-if="viewMode === 'waveform' && filePath"
							:file-path="filePath"
							:track-id="filePath"
						/>

						<!-- Quality Meter -->
						<div class="space-y-2">
							<div class="flex justify-between text-sm">
								<span class="text-muted">Frequency Rolloff (85% energy)</span>
								<span class="font-medium" :class="qualityTextClass">
									{{ formatRolloff(state.result.rolloff_hz) }}
								</span>
							</div>
							<div class="h-3 bg-muted rounded-full overflow-hidden">
								<div
									class="h-full transition-all duration-500"
									:class="qualityColorClass"
									:style="{ width: `${qualityPercent}%` }"
								/>
							</div>
							<div class="flex justify-between text-xs text-muted">
								<span>10 kHz</span>
								<span>16 kHz</span>
								<span>22 kHz</span>
							</div>
						</div>

						<!-- Quality Assessment -->
						<div class="grid grid-cols-2 gap-3">
							<div class="bg-muted/30 rounded-lg p-3">
								<div class="text-xs text-muted mb-1">
									Quality Rating
								</div>
								<div class="text-base font-semibold" :class="qualityTextClass">
									{{ getQualityLabel(state.result.rolloff_hz) }}
								</div>
							</div>
							<div class="bg-muted/30 rounded-lg p-3">
								<div class="text-xs text-muted mb-1">
									Sample Rate
								</div>
								<div class="text-base font-semibold">
									{{ (state.result.sample_rate / 1000).toFixed(1) }} kHz
								</div>
							</div>
						</div>

						<!-- Format Estimate -->
						<div class="bg-muted/30 rounded-lg p-3">
							<div class="text-xs text-muted mb-1">
								Estimated Source Quality
							</div>
							<div class="text-sm">
								{{ state.result.estimated_format }}
							</div>
						</div>

						<!-- Warning for low quality -->
						<UAlert
							v-if="!state.result.quality_ok"
							color="error"
							icon="lucide:alert-triangle"
							title="Low Quality Warning"
							:description="state.result.quality_message"
						/>
					</div>
				</div>

				<template #footer>
					<div class="flex justify-between items-center w-full">
						<div class="text-xs text-muted">
							<span v-if="state.result">{{ (state.result.duration_secs / 60).toFixed(1) }} min</span>
						</div>
						<div v-if="viewOnly" class="flex gap-2">
							<UButton @click="handleClose">
								Close
							</UButton>
						</div>
						<div v-else class="flex gap-2">
							<UButton
								variant="outline"
								@click="handleClose"
							>
								Skip
							</UButton>
							<UButton
								color="error"
								:disabled="state.isAnalyzing || !state.result"
								@click="handleReject"
							>
								<UIcon name="lucide:trash-2" class="size-4 mr-1" />
								Reject
							</UButton>
							<UButton
								color="success"
								:disabled="state.isAnalyzing || !state.result"
								@click="handleApprove"
							>
								<UIcon name="lucide:check" class="size-4 mr-1" />
								Approve
							</UButton>
						</div>
					</div>
				</template>
			</UCard>
		</template>
	</UModal>
</template>

<script setup lang="ts">
	import { convertFileSrc } from "@tauri-apps/api/core";

	interface Props {
		show: boolean
		trackTitle: string
		trackArtist: string
		filePath: string
		viewOnly?: boolean
	}

	const props = defineProps<Props>();

	const emit = defineEmits<{
		(e: "approve"): void
		(e: "reject"): void
		(e: "close"): void
	}>();

	const {
		state,
		analyzeQuality,
		getQualityColor,
		getQualityLabel,
		formatRolloff,
		reset
	} = useSpectrogram();

	const imageUrl = ref<string | null>(null);
	const viewMode = ref<"spectrogram" | "waveform">("spectrogram");

	// Auto-analyze when modal opens
	watch(() => props.show, async (show) => {
		if (show && props.filePath) {
			try {
				const result = await analyzeQuality(props.filePath);
				// Convert the image path to a URL that Tauri webview can display
				if (result.image_path) {
					imageUrl.value = convertFileSrc(result.image_path);
					console.log("Spectrogram image path:", result.image_path);
					console.log("Converted URL:", imageUrl.value);
				}
			} catch (e) {
				console.error("Failed to analyze:", e);
			}
		} else if (!show) {
			reset();
			imageUrl.value = null;
			viewMode.value = "spectrogram";
		}
	});

	function handleApprove() {
		emit("approve");
	}

	function handleReject() {
		emit("reject");
	}

	function handleClose() {
		emit("close");
	}

	// Quality meter percentage (0-100)
	const qualityPercent = computed(() => {
		if (!state.result) return 0;
		// Map 10kHz-22kHz to 0-100%
		const minHz = 10000;
		const maxHz = 22000;
		const clamped = Math.max(minHz, Math.min(maxHz, state.result.rolloff_hz));
		return ((clamped - minHz) / (maxHz - minHz)) * 100;
	});

	const qualityColorClass = computed(() => {
		if (!state.result) return "bg-neutral-400";
		const color = getQualityColor(state.result.rolloff_hz);
		const colors: Record<string, string> = {
			green: "bg-green-500",
			yellow: "bg-yellow-500",
			orange: "bg-orange-500",
			red: "bg-red-500"
		};
		return colors[color] || "bg-neutral-400";
	});

	const qualityTextClass = computed(() => {
		if (!state.result) return "text-neutral-400";
		const color = getQualityColor(state.result.rolloff_hz);
		const colors: Record<string, string> = {
			green: "text-green-500",
			yellow: "text-yellow-500",
			orange: "text-orange-500",
			red: "text-red-500"
		};
		return colors[color] || "text-neutral-400";
	});
</script>
