import { defineConfig } from "bumpp";

export default defineConfig({
	release: "prompt",
	commit: "release: v%s",
	tag: true,
	push: true,
	all: true,
	files: [
		"package.json",
		"src-tauri/tauri.conf.json",
		"src-tauri/Cargo.toml"
	]
});
