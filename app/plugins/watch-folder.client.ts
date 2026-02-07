import { SETTINGS_KEYS } from "~/types/track";

export default defineNuxtPlugin(async () => {
	const tracksStore = useTracksStore();
	// Ensure settings are loaded
	await tracksStore.loadTracks();

	const enabled = tracksStore.settings[SETTINGS_KEYS.WATCH_FOLDER_ENABLED] === "true";
	const autoStart = tracksStore.settings[SETTINGS_KEYS.WATCH_FOLDER_AUTO_START] === "true";
	const path = tracksStore.settings[SETTINGS_KEYS.WATCH_FOLDER_PATH];

	if (enabled && autoStart && path) {
		const watchFolder = useWatchFolder();
		await watchFolder.startWatching(path);
	}
});
