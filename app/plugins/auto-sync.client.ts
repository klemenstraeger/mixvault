export default defineNuxtPlugin(async () => {
	const tracksStore = useTracksStore();
	// Ensure tracks/settings are loaded before checking auto-sync
	await tracksStore.loadTracks();

	const autoSync = useAutoSync();
	await autoSync.startAutoSync();
});
