# MixVault - Copilot Instructions

## Project Overview

MixVault is a desktop application for DJ audio import automation that seamlessly imports tracks from Spotify to Rekordbox with AI-powered matching. It's built as a modern cross-platform desktop app using Nuxt 4 (Vue 3) for the frontend and Tauri 2 (Rust) for the desktop backend.

**Key Features:**
- Spotify integration with OAuth 2.0 (PKCE)
- AI-powered track matching using OpenAI GPT-4o-mini
- YouTube Music downloading via yt-dlp
- Direct Rekordbox database integration
- Library management with status tracking and search

## Tech Stack

- **Frontend:** Nuxt 4, Vue 3, TypeScript
- **UI Framework:** Nuxt UI v4, TailwindCSS v4, Lucide Icons
- **Desktop:** Tauri 2 (Rust 2021 edition)
- **State Management:** Pinia with persistence
- **Package Manager:** Bun (v1.3.5) - strictly enforced via preinstall hook
- **External Tools:** yt-dlp, ffmpeg (required system dependencies)

## Build & Development

### Prerequisites
1. **Bun v1.3+** is required (enforced by `preinstall` script)
2. **Rust** (2021 edition) for Tauri compilation
3. **System dependencies:** yt-dlp and ffmpeg must be installed and available in PATH

### Initial Setup
```bash
# Install dependencies (uses Bun - other package managers will fail)
bun install

# Copy and configure environment variables
cp .env.example .env
# Edit .env with your Spotify API credentials and OpenAI API key
```

### Development Commands

**Start full development environment (recommended):**
```bash
bun run tauri:dev
```
This launches both the Nuxt dev server (localhost:3000) and the Tauri desktop window. The Nuxt server uses HMR on port 3001.

**Frontend only (for UI work):**
```bash
bun run dev
```
Starts only the Nuxt dev server on localhost:3000 without Tauri.

**Generate static build:**
```bash
bun run generate
```
Generates static output in `dist/` directory. This is automatically run before Tauri builds.

**Build production binary:**
```bash
bun run tauri:build
```
Creates production-ready binaries in `src-tauri/target/release/bundle/` (`.dmg`/`.app` for macOS, `.msi`/`.exe` for Windows, `.deb`/`.AppImage`/`.rpm` for Linux).

**Build debug binary:**
```bash
bun run tauri:build:debug
```
Creates a debug build with DevTools accessible.

### Linting

**Run ESLint with auto-fix:**
```bash
bun run lint
```

**ESLint Configuration:** Uses `@antfu/eslint-config` with custom rules defined in `eslint.config.mjs`:
- Tabs for indentation (not spaces)
- Double quotes (not single)
- Semicolons required
- 1TBS brace style
- Vue file order: template, script, style
- No curly braces requirement for single-line statements
- Console statements allowed

**Important:** Always run linting after making code changes. The codebase follows strict style conventions.

## Project Structure

```
mixvault/
├── .github/
│   └── workflows/
│       └── release.yml          # CI/CD: Tag-based release workflow
├── app/                         # Nuxt 4 frontend application
│   ├── components/              # Vue components
│   │   ├── Import/              # 5-step import wizard components
│   │   ├── Modal/               # Dialog/modal components
│   │   ├── Design/              # UI decoration components
│   │   └── Quality/             # Quality review components
│   ├── composables/             # Vue composition functions
│   │   ├── useSpotify.ts        # Spotify OAuth & API integration
│   │   ├── useYouTube.ts        # yt-dlp wrapper for YouTube downloads
│   │   ├── useDownloader.ts     # Download queue management
│   │   ├── useRekordbox.ts      # Rekordbox database integration
│   │   ├── useAIMatcher.ts      # OpenAI GPT-4o-mini track matching
│   │   ├── usePipelineExecutor.ts  # Pipeline orchestration
│   │   ├── usePipelineInit.ts   # Pipeline initialization
│   │   ├── useTrackStatus.ts    # Track status management
│   │   ├── useSpectrogram.ts    # Spectrogram generation
│   │   └── useNotifications.ts  # Native notifications
│   ├── pages/                   # Route pages (Nuxt pages directory)
│   │   ├── index.vue            # Dashboard
│   │   ├── import.vue           # Import wizard
│   │   ├── library.vue          # Track library
│   │   └── settings.vue         # App settings
│   ├── stores/                  # Pinia state stores
│   │   └── tracks.ts            # Main application state
│   ├── types/                   # TypeScript type definitions
│   ├── layouts/                 # Nuxt layouts
│   ├── modules/                 # Nuxt modules
│   ├── plugins/                 # Nuxt plugins
│   ├── assets/                  # Static assets (CSS, images)
│   ├── constants/               # Application constants
│   └── app.vue                  # Root Vue component
├── src-tauri/                   # Tauri 2 Rust backend
│   ├── src/
│   │   ├── main.rs              # Tauri app entry point
│   │   ├── lib.rs               # Library entry point
│   │   ├── download.rs          # Download-related Tauri commands
│   │   ├── rekordbox.rs         # Rekordbox database operations
│   │   └── spectrogram.rs       # Spectrogram generation
│   ├── capabilities/            # Tauri permission definitions
│   ├── gen/                     # Generated code (do not edit)
│   ├── icons/                   # App icons
│   ├── Cargo.toml               # Rust dependencies
│   └── tauri.conf.json          # Tauri configuration
├── public/                      # Public static assets
├── .env.example                 # Environment variables template
├── .gitignore                   # Git ignore rules
├── .nuxtignore                  # Nuxt ignore rules
├── .nvmrc                       # Node version (not used, Bun required)
├── eslint.config.mjs            # ESLint configuration
├── nuxt.config.ts               # Nuxt configuration
├── tsconfig.json                # TypeScript configuration
├── package.json                 # Dependencies and scripts
├── bun.lock                     # Bun lockfile
├── bump.config.ts               # Version bump configuration
├── LICENSE                      # MIT License
└── README.md                    # Project documentation
```

## Key Configuration Files

- **nuxt.config.ts:** Nuxt 4 configuration with SSR disabled, modules, runtime config, and Vite settings for Tauri integration
- **tauri.conf.json:** Tauri configuration including bundle settings, deep-link protocol (`mixvault://`), and build commands
- **eslint.config.mjs:** ESLint rules (tabs, double quotes, semicolons, 1TBS)
- **tsconfig.json:** TypeScript project references (uses Nuxt's generated configs)
- **.env:** Environment variables (not in repo, copy from `.env.example`)

## Environment Variables

Required environment variables (set in `.env` file):

```env
# Spotify API (from https://developer.spotify.com/dashboard)
SPOTIFY_CLIENT_ID=your_client_id
SPOTIFY_CLIENT_SECRET=your_client_secret
SPOTIFY_REDIRECT_URI=mixvault://callback  # Deep link for desktop

# OpenAI API (from https://platform.openai.com/api-keys)
OPENAI_API_KEY=your_openai_key

# Optional: Download location
DOWNLOAD_PATH=~/Music/MixVault
```

**Important:** 
- Add `mixvault://callback` to your Spotify app's Redirect URIs in the Spotify Developer Dashboard
- These environment variables are accessed via Nuxt's `runtimeConfig` in `nuxt.config.ts`
- Never commit real credentials to the repository

## Testing

**Current State:** No automated test suite exists in this repository. Manual testing is performed through the Tauri development environment.

**Manual Testing Process:**
1. Start the development environment: `bun run tauri:dev`
2. Test the full workflow:
   - Connect Spotify account
   - Select a playlist
   - Run AI matching
   - Download tracks
   - Import to Rekordbox
3. Verify each step completes successfully

## CI/CD

**GitHub Actions Workflow:** `.github/workflows/release.yml`

**Trigger:** Tag push matching `v*` pattern (e.g., `v0.1.0`)

**Build Matrix:**
- macOS (universal binary: x86_64 + ARM64)
- Windows (x64)

**Build Process:**
1. Setup Bun (v1.3.5)
2. Install Rust stable with macOS cross-compilation targets if needed
3. Install frontend dependencies (`bun install`)
4. Build and release using `tauri-apps/tauri-action@v0`

**Environment Variables:** Requires `SPOTIFY_CLIENT_ID` secret for builds.

**Output:** Creates draft releases with platform-specific binaries.

## Common Workflows

### Adding a New Feature
1. Make changes to Vue components in `app/components/` or pages in `app/pages/`
2. Add or modify composables in `app/composables/` if needed
3. Update Pinia stores in `app/stores/` for state changes
4. If Rust backend changes needed, edit files in `src-tauri/src/`
5. Run `bun run lint` to fix style issues
6. Test with `bun run tauri:dev`

### Adding a New Tauri Command
1. Define the command function in the appropriate Rust file (`src-tauri/src/*.rs`)
2. Export it in `src-tauri/src/lib.rs`
3. Add the command to the Tauri builder in `src-tauri/src/main.rs`
4. Call it from the frontend using `@tauri-apps/api`

### Working with External Dependencies
- **Frontend packages:** Use `bun add <package>` or `bun add -d <package>` for dev dependencies
- **Rust crates:** Add to `src-tauri/Cargo.toml` and run `cargo build` in the `src-tauri` directory
- **System dependencies:** Document in README.md under prerequisites

## Important Notes

1. **Package Manager:** Only Bun is supported. The `preinstall` script will reject npm, yarn, or pnpm.

2. **SSR:** Disabled (`ssr: false` in `nuxt.config.ts`) because this is a desktop app, not a web app.

3. **Deep Links:** The app registers the `mixvault://` protocol for Spotify OAuth callbacks.

4. **Database Access:** Rekordbox database should be closed during import operations to prevent conflicts.

5. **File Paths:** 
   - Frontend code is in `app/` (not the typical `src/`)
   - Nuxt modules are in `app/modules/` (custom directory configured)
   - Static files in `public/` are served from the root URL

6. **Development Server:** 
   - Frontend: `http://localhost:3000`
   - HMR WebSocket: `ws://0.0.0.0:3001`
   - Configured for Tauri's localhost restrictions

7. **TypeScript:** Uses composite projects with Nuxt's generated tsconfig files.

8. **Version Management:** Use `bun run bump` to bump version across package.json and Cargo.toml.

## Troubleshooting

### "only-allow: Invalid package manager" error
- You must use Bun. Install it from https://bun.sh

### "yt-dlp not found" or "ffmpeg not found"
- Install these system dependencies:
  - macOS: `brew install yt-dlp ffmpeg`
  - Windows: `choco install yt-dlp ffmpeg`
  - Linux: `sudo apt install ffmpeg && pip install yt-dlp`

### Tauri build fails
- Ensure Rust is installed: `rustc --version`
- Check that all frontend dependencies are installed: `bun install`
- For macOS universal builds, ensure cross-compilation targets are installed

### Linting failures
- Run `bun run lint` to auto-fix most issues
- Check `eslint.config.mjs` for style rules (tabs, double quotes, semicolons)

### HMR not working in development
- Check that port 3001 is available for the HMR WebSocket
- Restart the dev server: `bun run tauri:dev`

## Best Practices

1. **Always use Bun** for package management - no other package managers are supported
2. **Run linting** before committing: `bun run lint`
3. **Test in Tauri** even for frontend-only changes: `bun run tauri:dev`
4. **Follow existing code style:** tabs, double quotes, semicolons, 1TBS braces
5. **Use composables** for reusable logic instead of putting it in components
6. **Keep components focused** on presentation, logic in composables or stores
7. **Update README.md** when adding new features or changing setup requirements
8. **Never commit `.env`** - only commit `.env.example` with placeholder values
