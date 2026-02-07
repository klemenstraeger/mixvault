import type { Track } from "~/types/track";

export interface DuplicateResult {
	isDuplicate: boolean
	existingTrack: Track | null
	matchType: "exact_id" | "exact_text" | "fuzzy" | null
	confidence: number
}

function normalize(str: string): string {
	return str
		.toLowerCase()
		.replace(/\((?:remix|edit|mix|version|original mix|radio edit|extended|dub|vip|bootleg|rework|remaster|remastered)\)/gi, "")
		.replace(/\[(?:remix|edit|mix|version|original mix|radio edit|extended|dub|vip|bootleg|rework|remaster|remastered)\]/gi, "")
		.replace(/\b(?:feat\.?|ft\.?|featuring)\b.*/gi, "")
		.replace(/\s+/g, " ")
		.trim();
}

function levenshtein(a: string, b: string): number {
	const m = a.length;
	const n = b.length;
	const dp: number[][] = Array.from({ length: m + 1 }, () => Array<number>(n + 1).fill(0));

	for (let i = 0; i <= m; i++) dp[i]![0] = i;
	for (let j = 0; j <= n; j++) dp[0]![j] = j;

	for (let i = 1; i <= m; i++) {
		for (let j = 1; j <= n; j++) {
			dp[i]![j] = a[i - 1] === b[j - 1]
				? dp[i - 1]![j - 1]!
				: 1 + Math.min(dp[i - 1]![j]!, dp[i]![j - 1]!, dp[i - 1]![j - 1]!);
		}
	}

	return dp[m]![n]!;
}

function similarity(a: string, b: string): number {
	if (a === b) return 1;
	const maxLen = Math.max(a.length, b.length);
	if (maxLen === 0) return 1;
	return 1 - levenshtein(a, b) / maxLen;
}

export function useDuplicateDetection() {
	const tracksStore = useTracksStore();

	function checkDuplicate(title: string, artist: string, spotifyId?: string | null): DuplicateResult {
		const tracks = tracksStore.tracks;

		// 1. Exact spotifyId match
		if (spotifyId) {
			const match = tracks.find((t) => t.spotifyId === spotifyId);
			if (match) {
				return { isDuplicate: true, existingTrack: match, matchType: "exact_id", confidence: 1 };
			}
		}

		const normTitle = normalize(title);
		const normArtist = normalize(artist);

		// 2. Exact normalized text match
		const exactMatch = tracks.find((t) => {
			return normalize(t.title) === normTitle
				&& normalize(t.artist || "") === normArtist;
		});
		if (exactMatch) {
			return { isDuplicate: true, existingTrack: exactMatch, matchType: "exact_text", confidence: 1 };
		}

		// 3. Fuzzy match
		const THRESHOLD = 0.85;
		for (const t of tracks) {
			const titleSim = similarity(normTitle, normalize(t.title));
			const artistSim = similarity(normArtist, normalize(t.artist || ""));
			if (titleSim >= THRESHOLD && artistSim >= THRESHOLD) {
				const confidence = (titleSim + artistSim) / 2;
				return { isDuplicate: true, existingTrack: t, matchType: "fuzzy", confidence };
			}
		}

		return { isDuplicate: false, existingTrack: null, matchType: null, confidence: 0 };
	}

	return { checkDuplicate };
}
