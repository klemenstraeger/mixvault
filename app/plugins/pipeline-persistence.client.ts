import type { Store } from "@tauri-apps/plugin-store";
import type { BatchJob, TaskItem } from "~/types/pipeline";
import { load } from "@tauri-apps/plugin-store";

let pipelineStore: Store | null = null;
let saveTimeout: ReturnType<typeof setTimeout> | null = null;

const SAVE_DEBOUNCE_MS = 100;

async function getPipelineStore(): Promise<Store> {
	if (!pipelineStore) {
		pipelineStore = await load("mixvault-pipeline.json", { autoSave: false, defaults: {} });
		const batchJobs = await pipelineStore.get<Record<string, BatchJob>>("batchJobs");
		if (!batchJobs) {
			await pipelineStore.set("batchJobs", {});
		}
		const taskItems = await pipelineStore.get<Record<string, TaskItem>>("taskItems");
		if (!taskItems) {
			await pipelineStore.set("taskItems", {});
		}
		await pipelineStore.save();
	}
	return pipelineStore;
}

function debouncedSave() {
	if (saveTimeout) {
		clearTimeout(saveTimeout);
	}
	saveTimeout = setTimeout(async () => {
		try {
			const store = await getPipelineStore();
			await store.save();
		} catch (e) {
			console.error("Failed to save pipeline store:", e);
		}
	}, SAVE_DEBOUNCE_MS);
}

export async function loadPipelineData(): Promise<{
	batchJobs: BatchJob[]
	taskItems: TaskItem[]
}> {
	const store = await getPipelineStore();

	const batchJobsRecord = await store.get<Record<string, BatchJob>>("batchJobs") || {};
	const batchJobs = Object.values(batchJobsRecord)
		.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());

	const taskItemsRecord = await store.get<Record<string, TaskItem>>("taskItems") || {};
	const taskItems = Object.values(taskItemsRecord);

	return { batchJobs, taskItems };
}

export async function persistBatchJob(job: BatchJob): Promise<void> {
	const store = await getPipelineStore();
	const jobs = await store.get<Record<string, BatchJob>>("batchJobs") || {};
	jobs[job.id] = job;
	await store.set("batchJobs", jobs);
	debouncedSave();
}

export async function persistBatchJobUpdate(id: string, updates: Partial<BatchJob>): Promise<void> {
	const store = await getPipelineStore();
	const jobs = await store.get<Record<string, BatchJob>>("batchJobs") || {};
	if (jobs[id]) {
		jobs[id] = { ...jobs[id], ...updates };
		await store.set("batchJobs", jobs);
		debouncedSave();
	}
}

export async function persistTaskItem(item: TaskItem): Promise<void> {
	const store = await getPipelineStore();
	const items = await store.get<Record<string, TaskItem>>("taskItems") || {};
	items[item.id] = item;
	await store.set("taskItems", items);
	debouncedSave();
}

export async function persistTaskItemBatch(itemsToSave: TaskItem[]): Promise<void> {
	const store = await getPipelineStore();
	const items = await store.get<Record<string, TaskItem>>("taskItems") || {};
	for (const item of itemsToSave) {
		items[item.id] = item;
	}
	await store.set("taskItems", items);
	debouncedSave();
}

export async function persistTaskItemUpdate(id: string, updates: Partial<TaskItem>): Promise<void> {
	const store = await getPipelineStore();
	const items = await store.get<Record<string, TaskItem>>("taskItems") || {};
	if (items[id]) {
		items[id] = { ...items[id], ...updates };
		await store.set("taskItems", items);
		debouncedSave();
	}
}

export async function deleteBatchJob(id: string): Promise<void> {
	const store = await getPipelineStore();
	const jobs = await store.get<Record<string, BatchJob>>("batchJobs") || {};
	delete jobs[id];
	await store.set("batchJobs", jobs);
	debouncedSave();
}

export async function deleteTaskItems(ids: string[]): Promise<void> {
	const store = await getPipelineStore();
	const items = await store.get<Record<string, TaskItem>>("taskItems") || {};
	for (const id of ids) {
		delete items[id];
	}
	await store.set("taskItems", items);
	debouncedSave();
}

export default defineNuxtPlugin(() => {
	// Client-side only plugin — persistence handled via exported functions
});
