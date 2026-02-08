export default defineNuxtConfig({
								modules: [
																"@vueuse/nuxt",
																"@nuxt/ui",
																"nuxt-svgo",
																"reka-ui/nuxt",
																"@nuxt/eslint",
																"@pinia/nuxt"
								],
								app: {
																head: {
																								title: "MixVault",
																								charset: "utf-8",
																								viewport: "width=device-width, initial-scale=1",
																								meta: [
																																{ name: "format-detection", content: "no" }
																								]
																},
																pageTransition: {
																								name: "page",
																								mode: "out-in"
																},
																layoutTransition: {
																								name: "layout",
																								mode: "out-in"
																}
								},
								runtimeConfig: {
																public: {
																								spotifyClientId: process.env.SPOTIFY_CLIENT_ID || "",
																								spotifyRedirectUri: process.env.SPOTIFY_REDIRECT_URI || "mixvault://callback"
																},
																spotifyClientSecret: process.env.SPOTIFY_CLIENT_SECRET || "",
																openaiApiKey: process.env.OPENAI_API_KEY || ""
								},
								colorMode: {
																preference: "system",
																fallback: "dark"
								},
								css: [
																"@/assets/css/main.css"
								],
								svgo: {
																autoImportPath: "@/assets/"
								},
								ssr: false,
								dir: {
																modules: "app/modules"
								},
								imports: {
																presets: [
																								{
																																from: "zod",
																																imports: [
																																								"z",
																																								{
																																																name: "infer",
																																																as: "zInfer",
																																																type: true
																																								}
																																]
																								}
																]
								},
								vite: {
																clearScreen: false,
																envPrefix: ["VITE_", "TAURI_"],
																server: {
																								strictPort: true,
																								hmr: {
																																protocol: "ws",
																																host: "0.0.0.0",
																																port: 3001
																								},
																								watch: {
																																ignored: ["**/src-tauri/**"]
																								}
																}
								},
								devServer: {
																host: "0.0.0.0"
								},
								router: {
																options: {
																								scrollBehaviorType: "smooth"
																}
								},
								eslint: {
																config: {
																								standalone: false
																}
								},
								devtools: {
																enabled: false
								},
								experimental: {
																typedPages: true
								},
								compatibilityDate: "2026-01-01"
});
