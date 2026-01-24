<p align="center">
    <img width="150" src="./public/logo.png" alt="MixVault Logo">
</p>

<h1 align="center">MixVault</h1>

<p align="center">
<strong>DJ Audio Import Automation</strong><br>
Seamlessly import tracks from Spotify to Rekordbox with AI-powered matching
</p>

<br />

<p align="center">
    <img src="https://img.shields.io/badge/version-0.1.0-blue" alt="Version" />
    <img src="https://img.shields.io/badge/platform-macOS%20%7C%20Windows%20%7C%20Linux-lightgrey" alt="Platform" />
    <img src="https://img.shields.io/badge/license-MIT-green" alt="License" />
</p>

<br />

## Overview

MixVault automates the tedious workflow of getting music from Spotify playlists into Rekordbox. Instead of manually searching for each track, downloading, and importing, MixVault handles it all with AI-powered track matching.

**The Workflow:**
1. **Connect Spotify** → Select a playlist
2. **AI Matching** → GPT-4o automatically finds the best YouTube Music matches
3. **Download** → High-quality audio files (MP3/FLAC/WAV/AAC)
4. **Import** → Directly into your Rekordbox database

<br />

## Features

- **🎵 Spotify Integration** - OAuth 2.0 authentication with PKCE, browse playlists, select tracks
- **🤖 AI-Powered Matching** - Uses GPT-4o-mini to intelligently match Spotify tracks with YouTube Music results
- **⬇️ Batch Downloads** - Download multiple tracks with progress tracking and quality control
- **🎛️ Rekordbox Integration** - Direct database integration to import tracks without manual file handling
- **📊 Library Management** - Track your entire library with status indicators, search, and filters
- **⚙️ Customizable Settings** - Audio format, bitrate, download paths, automation toggles
- **🔄 Sync Support** - Bidirectional sync between MixVault and Rekordbox

<br />

## Tech Stack

| Category | Technology |
|----------|------------|
| **Frontend** | [Nuxt 4](https://nuxt.com), [Vue 3](https://vuejs.org), [TypeScript](https://www.typescriptlang.org) |
| **UI** | [Nuxt UI v4](https://ui.nuxt.com), [TailwindCSS v4](https://tailwindcss.com), [Lucide Icons](https://lucide.dev) |
| **Desktop** | [Tauri 2](https://v2.tauri.app) (Rust backend) |
| **State** | [Pinia](https://pinia.vuejs.org) with persistence |
| **AI** | [OpenAI GPT-4o-mini](https://openai.com) |
| **External Tools** | [yt-dlp](https://github.com/yt-dlp/yt-dlp), [ffmpeg](https://ffmpeg.org) |

<br />

## Prerequisites

Before running MixVault, ensure you have the following installed:

### Required

- **[Bun](https://bun.sh)** (v1.3+) - Package manager (enforced)
- **[Rust](https://www.rust-lang.org/tools/install)** - For Tauri compilation
- **[yt-dlp](https://github.com/yt-dlp/yt-dlp#installation)** - YouTube downloading
- **[ffmpeg](https://ffmpeg.org/download.html)** - Audio encoding
- **[Rekordbox](https://rekordbox.com)** - DJ software (for import functionality)

### API Keys

- **[Spotify Developer Account](https://developer.spotify.com/dashboard)** - Create an app to get Client ID & Secret
- **[OpenAI API Key](https://platform.openai.com/api-keys)** - For AI track matching

<br />

## Installation

### 1. Clone the repository

```bash
git clone https://github.com/your-username/mixvault.git
cd mixvault
```

### 2. Install dependencies

```bash
bun install
```

### 3. Configure environment variables

```bash
cp .env.example .env
```

Edit `.env` with your credentials:

```env
# Spotify API credentials (https://developer.spotify.com/dashboard)
SPOTIFY_CLIENT_ID=your_client_id
SPOTIFY_CLIENT_SECRET=your_client_secret
SPOTIFY_REDIRECT_URI=mixvault://callback

# OpenAI API key (https://platform.openai.com/api-keys)
OPENAI_API_KEY=your_openai_key

# Download settings (optional)
DOWNLOAD_PATH=~/Music/MixVault
```

> **Note:** Add `mixvault://callback` to your Spotify app's Redirect URIs in the Spotify Developer Dashboard.

### 4. Install system dependencies

**macOS (Homebrew):**
```bash
brew install yt-dlp ffmpeg
```

**Windows (Chocolatey):**
```bash
choco install yt-dlp ffmpeg
```

**Linux (apt):**
```bash
sudo apt install ffmpeg
pip install yt-dlp
```

<br />

## Development

### Start development server

```bash
bun run tauri:dev
```

This launches the Nuxt frontend on `localhost:3000` and opens the Tauri desktop window.

### Available scripts

| Command | Description |
|---------|-------------|
| `bun run dev` | Start Nuxt dev server only |
| `bun run tauri:dev` | Start full Tauri development environment |
| `bun run tauri:build` | Build production binary |
| `bun run tauri:build:debug` | Build with debug capabilities |
| `bun run generate` | Generate static Nuxt output |
| `bun run lint` | Run ESLint with auto-fix |
| `bun run bump` | Bump version number |

<br />

## Building

### Production build

```bash
bun run tauri:build
```

The compiled application will be available in `src-tauri/target/release/bundle/`.

- **macOS:** `.dmg` and `.app`
- **Windows:** `.msi` and `.exe`
- **Linux:** `.deb`, `.AppImage`, `.rpm`

### Debug build

```bash
bun run tauri:build:debug
```

Creates a build with DevTools accessible for debugging.

<br />

## Usage Guide

### 1. Initial Setup

1. Launch MixVault
2. Go to **Settings** and enter your OpenAI API key
3. Click **Connect Spotify** on the Dashboard
4. Authorize MixVault to access your Spotify account

### 2. Import Workflow

1. Go to **Import** in the sidebar
2. **Step 1:** Select a Spotify playlist
3. **Step 2:** Choose tracks to import (or select all)
4. **Step 3:** AI automatically matches tracks with YouTube Music
5. **Step 4:** Download matched tracks (configurable format/bitrate)
6. **Step 5:** Import to Rekordbox

### 3. Library Management

- View all imported tracks in the **Library**
- Filter by status: New, Matched, Downloaded, Imported
- Search by title, artist, album, key, or genre
- Bulk actions: download, export, delete
- Open track location in Finder/Explorer

### 4. Settings

- **Download Path:** Where audio files are saved
- **Audio Format:** MP3, FLAC, WAV, or AAC
- **Bitrate:** 128, 192, 256, or 320 kbps
- **Default Playlist:** Pre-select a playlist for quick imports
- **Automation:**
  - Auto-match tracks after selection
  - Auto-download high-confidence matches
  - Quality check after download

<br />

## Project Structure

```
mixvault/
├── app/                          # Nuxt frontend
│   ├── components/               # Vue components
│   │   ├── Import/               # 5-step import wizard
│   │   ├── Modal/                # Dialog components
│   │   └── Layout/               # Layout components
│   ├── composables/              # Vue composition functions
│   │   ├── useSpotify.ts         # Spotify OAuth & API
│   │   ├── useYouTube.ts         # yt-dlp integration
│   │   ├── useDownloader.ts      # Download management
│   │   ├── useRekordbox.ts       # Rekordbox DB integration
│   │   └── useAIMatcher.ts       # OpenAI track matching
│   ├── pages/                    # Route pages
│   │   ├── index.vue             # Dashboard
│   │   ├── import.vue            # Import wizard
│   │   ├── library.vue           # Track library
│   │   └── settings.vue          # App settings
│   ├── stores/                   # Pinia stores
│   │   └── tracks.ts             # Main state store
│   └── types/                    # TypeScript definitions
│
├── src-tauri/                    # Rust backend (Tauri)
│   ├── src/
│   │   ├── main.rs               # Entry point
│   │   ├── download.rs           # Download commands
│   │   └── rekordbox.rs          # Rekordbox integration
│   ├── capabilities/             # Permission definitions
│   └── tauri.conf.json           # Tauri configuration
│
├── public/                       # Static assets
├── nuxt.config.ts                # Nuxt configuration
└── package.json                  # Dependencies
```

<br />

## Configuration

### Spotify App Setup

1. Go to [Spotify Developer Dashboard](https://developer.spotify.com/dashboard)
2. Create a new application
3. Add `mixvault://callback` to Redirect URIs
4. Copy Client ID and Client Secret to your `.env` file

### Rekordbox Integration

MixVault reads and writes directly to the Rekordbox SQLite database. Ensure Rekordbox is closed during import operations to prevent database conflicts.

Default database locations:
- **macOS:** `~/Library/Pioneer/rekordbox/master.db`
- **Windows:** `%APPDATA%/Pioneer/rekordbox/master.db`

<br />

## Troubleshooting

### "yt-dlp not found"
Ensure yt-dlp is installed and available in your PATH:
```bash
which yt-dlp  # macOS/Linux
where yt-dlp  # Windows
```

### "ffmpeg not found"
Install ffmpeg and verify:
```bash
ffmpeg -version
```

### Spotify authentication fails
- Verify your Client ID and Secret in `.env`
- Ensure `mixvault://callback` is added to your Spotify app's Redirect URIs
- Check that the deep link protocol is registered (restart app after first build)

### Rekordbox import doesn't show tracks
- Close Rekordbox before importing
- Reopen Rekordbox and let it rebuild the database

<br />

## License

MIT License © 2024-present

---

<p align="center">
Built with ❤️ using <a href="https://nuxt.com">Nuxt</a> + <a href="https://v2.tauri.app">Tauri</a>
</p>
