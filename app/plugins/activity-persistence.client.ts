import type { Store } from "@tauri-apps/plugin-store";
import type { ActivityEntry } from "~/types/activity";
import { load } from "@tauri-apps/plugin-store";

let activityStore: Store | null = null;
let saveTimeout: ReturnType<typeof setTimeout> | null = null;

const SAVE_DEBOUNCE_MS = 100;

async function getActivityStore(): Promise<Store> {
	if (!activityStore) {
		activityStore = await load("mixvault-activity.json", { autoSave: false, defaults: {} });
		const entries = await activityStore.get<ActivityEntry[]>("entries");
		if (!entries) {
			await activityStore.set("entries", []);
			await activityStore.save();
		}
	}
	return activityStore;
}

function debouncedSave() {
	if (saveTimeout) clearTimeout(saveTimeout);
	saveTimeout = setTimeout(async () => {
		try {
			const store = await getActivityStore();
			await store.save();
		} catch (e) {
			console.error("Failed to save activity store:", e);
		}
	}, SAVE_DEBOUNCE_MS);
}

export async function loadActivityEntries(): Promise<ActivityEntry[]> {
	const store = await getActivityStore();
	return await store.get<ActivityEntry[]>("entries") || [];
}

export async function persistActivityEntry(entry: ActivityEntry): Promise<void> {
	const store = await getActivityStore();
	const entries = await store.get<ActivityEntry[]>("entries") || [];

	entries.unshift(entry);

	// Cap at 1000 entries
	if (entries.length > 1000) {
		entries.length = 1000;
	}

	await store.set("entries", entries);
	debouncedSave();
}

export async function clearActivityEntries(): Promise<void> {
	const store = await getActivityStore();
	await store.set("entries", []);
	debouncedSave();
}

export default defineNuxtPlugin(() => {
	// Client-side only plugin — persistence handled via exported functions
});
