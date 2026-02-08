import type { ActivityEntry, ActivityType } from "~/types/activity";
import { defineStore } from "pinia";
import {
	loadActivityEntries,
	persistActivityEntry,
	clearActivityEntries
} from "~/plugins/activity-persistence.client";

export const useActivityStore = defineStore("activity", () => {
	const entries = ref<ActivityEntry[]>([]);
	const isLoaded = ref(false);

	const recentEntries = computed(() => entries.value.slice(0, 50));

	async function loadActivity(): Promise<void> {
		if (isLoaded.value) return;
		try {
			entries.value = await loadActivityEntries();
			isLoaded.value = true;
		} catch (e) {
			console.error("Failed to load activity data:", e);
		}
	}

	async function addEntry(
		type: ActivityType,
		message: string,
		opts?: { detail?: string; trackId?: string; batchId?: string }
	): Promise<void> {
		const entry: ActivityEntry = {
			id: `act_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
			type,
			message,
			detail: opts?.detail,
			trackId: opts?.trackId,
			batchId: opts?.batchId,
			timestamp: new Date().toISOString()
		};

		entries.value.unshift(entry);

		// Cap at 1000 entries
		if (entries.value.length > 1000) {
			entries.value.length = 1000;
		}

		await persistActivityEntry(entry);
	}

	async function clearAll(): Promise<void> {
		entries.value = [];
		await clearActivityEntries();
	}

	return {
		entries,
		isLoaded,
		recentEntries,
		loadActivity,
		addEntry,
		clearAll
	};
});
