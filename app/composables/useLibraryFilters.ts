import type { ColumnSort } from "@tanstack/table-core";
import type { Track, TrackStatus, EnergyLevel, ColumnVisibilityState, LibraryFilterPreset, FilterChip } from "~/types/track";
import { SETTINGS_KEYS } from "~/types/track";

const PAGE_SIZE = 50;

const DEFAULT_COLUMN_VISIBILITY: ColumnVisibilityState = {
	album: true,
	duration: true,
	bpm: true,
	key: true,
	energy: true,
	rating: true,
	status: true,
	createdAt: true
};

export function useLibraryFilters() {
	const tracksStore = useTracksStore();

	// Filter state
	const filterStatus = ref<TrackStatus | "all">("all");
	const filterRating = ref<string>("all");
	const filterEnergy = ref<EnergyLevel[]>([]);
	const filterTags = ref<string[]>([]);
	const searchQuery = ref("");
	const bpmMin = ref<number | null>(null);
	const bpmMax = ref<number | null>(null);
	const filterKeys = ref<string[]>([]);

	// Sort state — TanStack SortingState format (persisted)
	const sorting = ref<ColumnSort[]>([{ id: "createdAt", desc: true }]);

	// Column visibility (persisted)
	const columnVisibility = ref<ColumnVisibilityState>({ ...DEFAULT_COLUMN_VISIBILITY });

	// Pagination
	const displayCount = ref(PAGE_SIZE);

	// Presets
	const savedPresets = ref<LibraryFilterPreset[]>([]);

	// Load persisted state
	async function loadPersistedState() {
		const sortRaw = await tracksStore.getSetting(SETTINGS_KEYS.LIBRARY_SORT);
		if (sortRaw) {
			try {
				sorting.value = JSON.parse(sortRaw);
			} catch {}
		}

		const colRaw = await tracksStore.getSetting(SETTINGS_KEYS.COLUMN_VISIBILITY);
		if (colRaw) {
			try {
				columnVisibility.value = { ...DEFAULT_COLUMN_VISIBILITY, ...JSON.parse(colRaw) };
			} catch {}
		}

		const presetsRaw = await tracksStore.getSetting(SETTINGS_KEYS.LIBRARY_FILTER_PRESETS);
		if (presetsRaw) {
			try {
				savedPresets.value = JSON.parse(presetsRaw);
			} catch {}
		}
	}

	// Auto-persist sort and column visibility on change
	watch(sorting, (val) => {
		tracksStore.setSetting(SETTINGS_KEYS.LIBRARY_SORT, JSON.stringify(val));
	}, { deep: true });

	watch(columnVisibility, (val) => {
		tracksStore.setSetting(SETTINGS_KEYS.COLUMN_VISIBILITY, JSON.stringify(val));
	}, { deep: true });

	// Reset pagination when filters change
	watch([filterStatus, filterRating, filterEnergy, filterTags, searchQuery, sorting, bpmMin, bpmMax, filterKeys], () => {
		displayCount.value = PAGE_SIZE;
	});

	// Filtered + sorted tracks
	const filteredTracks = computed(() => {
		let tracks = [...tracksStore.tracks];

		if (filterStatus.value !== "all") {
			tracks = tracks.filter((t) => t.status === filterStatus.value);
		}

		if (filterRating.value !== "all") {
			if (filterRating.value === "unrated") {
				tracks = tracks.filter((t) => !t.rating);
			} else {
				const minRating = parseInt(filterRating.value);
				tracks = tracks.filter((t) => (t.rating || 0) >= minRating);
			}
		}

		if (filterEnergy.value.length > 0) {
			tracks = tracks.filter((t) => t.energy && filterEnergy.value.includes(t.energy));
		}

		if (filterTags.value.length > 0) {
			tracks = tracks.filter((t) =>
				filterTags.value.every((tag) => t.tags?.includes(tag))
			);
		}

		if (bpmMin.value !== null) {
			tracks = tracks.filter((t) => t.bpm !== null && t.bpm >= bpmMin.value!);
		}
		if (bpmMax.value !== null) {
			tracks = tracks.filter((t) => t.bpm !== null && t.bpm <= bpmMax.value!);
		}

		if (filterKeys.value.length > 0) {
			tracks = tracks.filter((t) => t.key && filterKeys.value.includes(t.key));
		}

		if (searchQuery.value) {
			const query = searchQuery.value.toLowerCase();
			tracks = tracks.filter((t) =>
				t.title.toLowerCase().includes(query)
				|| (t.artist?.toLowerCase() || "").includes(query)
				|| (t.album?.toLowerCase() || "").includes(query)
				|| (t.key?.toLowerCase() || "").includes(query)
				|| (t.genre?.toLowerCase() || "").includes(query)
				|| (t.tags?.some((tag) => tag.toLowerCase().includes(query)))
			);
		}

		// Sort using TanStack SortingState format
		if (sorting.value.length > 0) {
			const { id: sortCol, desc: sortDesc } = sorting.value[0];
			const energyOrder: Record<string, number> = { chill: 1, medium: 2, high: 3, peak: 4 };
			tracks.sort((a, b) => {
				let aVal: string | number | null = null;
				let bVal: string | number | null = null;

				switch (sortCol) {
				case "title":
					aVal = a.title.toLowerCase();
					bVal = b.title.toLowerCase();
					break;
				case "album":
					aVal = a.album?.toLowerCase() || "";
					bVal = b.album?.toLowerCase() || "";
					break;
				case "duration":
					aVal = a.duration || 0;
					bVal = b.duration || 0;
					break;
				case "bpm":
					aVal = a.bpm || 0;
					bVal = b.bpm || 0;
					break;
				case "key":
					aVal = a.key || "";
					bVal = b.key || "";
					break;
				case "energy":
					aVal = a.energy ? energyOrder[a.energy] || 0 : 0;
					bVal = b.energy ? energyOrder[b.energy] || 0 : 0;
					break;
				case "rating":
					aVal = a.rating || 0;
					bVal = b.rating || 0;
					break;
				case "status":
					aVal = a.status;
					bVal = b.status;
					break;
				case "createdAt":
					aVal = new Date(a.createdAt).getTime();
					bVal = new Date(b.createdAt).getTime();
					break;
				}

				if (aVal === null || bVal === null) return 0;
				if (aVal < bVal) return sortDesc ? 1 : -1;
				if (aVal > bVal) return sortDesc ? -1 : 1;
				return 0;
			});
		}

		return tracks;
	});

	const paginatedTracks = computed(() => filteredTracks.value.slice(0, displayCount.value));

	const hasMoreTracks = computed(() => displayCount.value < filteredTracks.value.length);

	const remainingCount = computed(() => filteredTracks.value.length - displayCount.value);

	// Active filter chips
	const activeFilterChips = computed<FilterChip[]>(() => {
		const chips: FilterChip[] = [];

		if (filterStatus.value !== "all") {
			chips.push({ id: "status", label: `Status: ${filterStatus.value}`, category: "status", value: filterStatus.value });
		}
		if (filterRating.value !== "all") {
			const label = filterRating.value === "unrated" ? "Unrated" : `${filterRating.value}+ Stars`;
			chips.push({ id: "rating", label: `Rating: ${label}`, category: "rating", value: filterRating.value });
		}
		for (const energy of filterEnergy.value) {
			chips.push({ id: `energy-${energy}`, label: `Energy: ${energy}`, category: "energy", value: energy });
		}
		for (const tag of filterTags.value) {
			chips.push({ id: `tag-${tag}`, label: `Tag: ${tag}`, category: "tag", value: tag });
		}
		if (bpmMin.value !== null || bpmMax.value !== null) {
			const label = bpmMin.value !== null && bpmMax.value !== null
				? `BPM: ${bpmMin.value}–${bpmMax.value}`
				: bpmMin.value !== null ? `BPM: ${bpmMin.value}+` : `BPM: ≤${bpmMax.value}`;
			chips.push({ id: "bpm", label, category: "bpm", value: "" });
		}
		for (const key of filterKeys.value) {
			chips.push({ id: `key-${key}`, label: `Key: ${key}`, category: "key", value: key });
		}

		return chips;
	});

	const activeFilterCount = computed(() => activeFilterChips.value.length);

	const hasActiveFilters = computed(() => activeFilterCount.value > 0);

	// Actions
	function loadMore() {
		displayCount.value = Math.min(displayCount.value + PAGE_SIZE, filteredTracks.value.length);
	}

	function resetFilters() {
		filterStatus.value = "all";
		filterRating.value = "all";
		filterEnergy.value = [];
		filterTags.value = [];
		searchQuery.value = "";
		bpmMin.value = null;
		bpmMax.value = null;
		filterKeys.value = [];
	}

	function removeFilter(chip: FilterChip) {
		switch (chip.category) {
		case "status":
			filterStatus.value = "all";
			break;
		case "rating":
			filterRating.value = "all";
			break;
		case "energy":
			filterEnergy.value = filterEnergy.value.filter((e) => e !== chip.value);
			break;
		case "tag":
			filterTags.value = filterTags.value.filter((t) => t !== chip.value);
			break;
		case "bpm":
			bpmMin.value = null;
			bpmMax.value = null;
			break;
		case "key":
			filterKeys.value = filterKeys.value.filter((k) => k !== chip.value);
			break;
		}
	}

	function toggleTagFilter(tag: string) {
		const index = filterTags.value.indexOf(tag);
		if (index >= 0) {
			filterTags.value.splice(index, 1);
		} else {
			filterTags.value.push(tag);
		}
	}

	function highlightSearch(text: string | null | undefined): string {
		if (!text) return "-";
		if (!searchQuery.value) return escapeHtml(text);

		const escaped = escapeHtml(text);
		const query = escapeHtml(searchQuery.value);
		const regex = new RegExp(`(${escapeRegex(query)})`, "gi");
		return escaped.replace(regex, '<mark class="bg-yellow-200 dark:bg-yellow-800/60 rounded-sm px-0.5">$1</mark>');
	}

	// Presets
	async function saveCurrentAsPreset(name: string) {
		const preset: LibraryFilterPreset = {
			id: `lp_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
			name,
			filterStatus: filterStatus.value,
			filterRating: filterRating.value,
			filterEnergy: [...filterEnergy.value],
			filterTags: [...filterTags.value],
			searchQuery: searchQuery.value,
			bpmMin: bpmMin.value,
			bpmMax: bpmMax.value,
			filterKeys: [...filterKeys.value],
			columnVisibility: { ...columnVisibility.value },
			sort: sorting.value.map((s) => ({ id: s.id, desc: s.desc })),
			createdAt: new Date().toISOString()
		};
		savedPresets.value.push(preset);
		await tracksStore.setSetting(SETTINGS_KEYS.LIBRARY_FILTER_PRESETS, JSON.stringify(savedPresets.value));
	}

	function loadPreset(preset: LibraryFilterPreset) {
		filterStatus.value = preset.filterStatus;
		filterRating.value = preset.filterRating;
		filterEnergy.value = [...preset.filterEnergy];
		filterTags.value = [...preset.filterTags];
		searchQuery.value = preset.searchQuery;
		bpmMin.value = preset.bpmMin;
		bpmMax.value = preset.bpmMax;
		filterKeys.value = [...preset.filterKeys];
		columnVisibility.value = { ...DEFAULT_COLUMN_VISIBILITY, ...preset.columnVisibility };
		sorting.value = preset.sort.map((s) => ({ id: s.id, desc: s.desc }));
	}

	async function deletePreset(id: string) {
		savedPresets.value = savedPresets.value.filter((p) => p.id !== id);
		await tracksStore.setSetting(SETTINGS_KEYS.LIBRARY_FILTER_PRESETS, JSON.stringify(savedPresets.value));
	}

	return {
		// Filter state
		filterStatus,
		filterRating,
		filterEnergy,
		filterTags,
		searchQuery,
		bpmMin,
		bpmMax,
		filterKeys,
		// Sort (TanStack SortingState)
		sorting,
		// Column visibility
		columnVisibility,
		// Computed
		filteredTracks,
		paginatedTracks,
		hasMoreTracks,
		remainingCount,
		activeFilterChips,
		activeFilterCount,
		hasActiveFilters,
		// Actions
		loadMore,
		resetFilters,
		removeFilter,
		toggleTagFilter,
		highlightSearch,
		// Presets
		savedPresets,
		saveCurrentAsPreset,
		loadPreset,
		deletePreset,
		// Persistence
		loadPersistedState,
		// Constants
		PAGE_SIZE
	};
}

function escapeHtml(str: string): string {
	return str
		.replace(/&/g, "&amp;")
		.replace(/</g, "&lt;")
		.replace(/>/g, "&gt;")
		.replace(/"/g, "&quot;");
}

function escapeRegex(str: string): string {
	return str.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}
