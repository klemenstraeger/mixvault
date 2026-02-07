let initialized = false;

export function useKeyboardShortcuts() {
	const router = useRouter();
	const commandPaletteOpen = useState("commandPaletteOpen", () => false);

	function init() {
		if (initialized) return;
		initialized = true;

		useEventListener("keydown", (e: KeyboardEvent) => {
			const meta = e.metaKey || e.ctrlKey;

			// Cmd+K always opens command palette, even in inputs
			if (meta && e.key === "k") {
				e.preventDefault();
				commandPaletteOpen.value = !commandPaletteOpen.value;
				return;
			}

			// Skip other shortcuts when focus is in an input
			const target = e.target as HTMLElement;
			if (
				target.tagName === "INPUT"
				|| target.tagName === "TEXTAREA"
				|| target.isContentEditable
			) return;

			if (meta) {
				switch (e.key) {
					case "i":
						e.preventDefault();
						router.push("/import");
						break;
					case "l":
						e.preventDefault();
						router.push("/library");
						break;
					case "t":
						e.preventDefault();
						router.push("/tasks");
						break;
					case ",":
						e.preventDefault();
						router.push("/settings");
						break;
				}
			}
		});
	}

	return { init, commandPaletteOpen };
}
