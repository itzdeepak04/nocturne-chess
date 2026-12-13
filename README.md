# Nocturne Chess UI

React + TypeScript + Vite frontend for **Nocturne Chess**, supporting offline play (vs local AI or two-player pass-and-play) and realtime online multiplayer with friends, match chat, WebRTC voice, clocks, and 2D/3D boards.

## Features

- **Practice Mode (No Login Required)**
  - Play against a Web Worker alpha-beta chess engine (`Easy`, `Medium`, `Hard`) or local two-player mode.
  - Choose White or Black, optional chess clocks (`Untimed`, `3 + 2`, `5 min`, `10 min`), undo moves, resign, and review end-of-game result modals.
- **Online Multiplayer Club**
  - JWT authentication (register / sign in) and unique `NC-XXXXXX` player IDs.
  - Create private 6-character match rooms with optional time controls, join by code, or send/receive realtime friend invitations.
  - Realtime move sync via Socket.IO with HTTP fallback, premoves, draw offers (`Offer`, `Accept`, `Decline`), resignation, timeout claims, rematch invites, and match history / W-D-L record.
  - Friends manager with live online presence, request accept/decline, and friend removal.
  - In-match text chat and peer-to-peer WebRTC voice chat with independent microphone and headset controls.
- **Board, Audio & Accessibility**
  - Seamless switching between **3D** (Three.js with orbit/zoom) and **2D** (tap-to-move and pointer drag-and-drop) boards, plus an accessible flat board.
  - Captured piece trays and net material advantage badges (`+3`, `+5`).
  - Move history replay (`|<`, `<`, `>`, `>|`, clickable moves) and 1-click **PGN** / **FEN** export.
  - Synthesized Web Audio sound effects (move, capture, castling, check, checkmate, draw) with an animated volume control (`Mute`, `Low`, `Medium`, `High`, `0–100%`).
  - Responsive layout and fullscreen mode across desktop, tablet, and phone (portrait & landscape).

## Tech Stack

- **Framework**: React 19, TypeScript 5.9, Vite 8
- **Chess & 3D**: `chess.js`, `three`
- **Realtime**: `socket.io-client`, native `RTCPeerConnection` (WebRTC)
- **UI & Styling**: Tailwind CSS v4, Radix UI primitives, `lucide-react`
- **Testing**: Playwright (`@playwright/test`)

## Folder Structure

```text
chess-ui/
├── index.html
├── package.json
├── tsconfig.json
├── vite.config.ts                  # Vite config with @ -> ./src alias
├── playwright.config.ts
├── postcss.config.mjs
├── .env.example
├── public/
│   └── favicon.svg
├── tests/
│   ├── communication.spec.ts       # Chat & WebRTC voice E2E tests
│   └── lobby.spec.ts               # Practice, online lobby, modals & mobile E2E tests
└── src/
    ├── main.tsx                    # React entry point
    ├── app/
    │   └── App.tsx                 # Top-level navigation, route & session lifecycle
    ├── features/
    │   ├── auth/
    │   │   └── AuthPage.tsx        # Sign in / registration form
    │   ├── practice/
    │   │   └── PracticePage.tsx    # Offline chess mode (vs AI / local 2-player)
    │   └── online/
    │       ├── OnlinePage.tsx      # Online lobby, rooms, friends & realtime match
    │       └── useCommunication.ts # Match chat & WebRTC voice state hook
    ├── components/
    │   ├── chess/
    │   │   ├── Board.tsx           # 2D (tap-to-move) + 3D Three.js board
    │   │   └── MatchUi.tsx         # MoveHistory, ResultDialog, SettingsDialog, VolumeControl, helpers
    │   └── ui/                     # Reusable Radix + Tailwind UI primitives
    │       ├── button.tsx
    │       ├── dialog.tsx
    │       └── radio-group.tsx
    ├── engine/
    │   ├── engine.mjs              # Alpha-beta chess search & positional evaluation
    │   ├── engine.d.mts            # TypeScript declarations for engine
    │   └── chess.worker.ts         # Web Worker wrapper for AI moves
    ├── services/
    │   ├── apiClient.ts            # REST API fetch wrapper
    │   ├── realtime.ts             # Socket.IO /game client singleton
    │   └── voice.ts                # WebRTC peer connection & audio stream controller
    ├── lib/
    │   ├── fullscreen.ts           # Fullscreen API helpers with mobile fallback
    │   ├── sound.ts                # Web Audio sound synthesizer & volume persistence
    │   └── utils.ts                # Classname helper (cn)
    ├── styles/
    │   ├── globals.css             # Theme variables, Practice, Auth & shared responsive rules
    │   └── online.css              # Navigation, Online club, fullscreen & widget styles
    └── types/
        └── worker-import.d.ts      # Vite ?worker ambient module type
```

## Prerequisites

- **Node.js** `>= 22.13.0` and `npm`
- **Nocturne Chess API** (`../chess-api`) running locally if you want to use Online Lobby features (Practice mode works completely standalone).

## Running Locally

1. Install dependencies:
   ```sh
   npm ci
   ```
2. (Optional) Copy `.env.example` to `.env` if your API is not on `http://localhost:3000`:
   ```sh
   cp .env.example .env
   ```
3. Start the Vite development server:
   ```sh
   npm run dev
   ```
4. Open [http://localhost:5173](http://localhost:5173).

## Environment Variables

| Variable | Default | Description |
| --- | --- | --- |
| `VITE_API_URL` | `http://localhost:3000/api` | Base URL for REST API calls |
| `VITE_SOCKET_URL` | `http://localhost:3000` | Base URL for Socket.IO `/game` connection |

## Available Scripts

| Script | Description |
| --- | --- |
| `npm run dev` | Start Vite dev server on `http://localhost:5173` |
| `npm run build` | Run TypeScript type check (`tsc --noEmit`) and build `dist/` |
| `npm run preview` | Serve the production `dist/` build locally on port `4173` |

## Testing

End-to-end tests use Playwright (Chromium/Chrome):

```sh
npx playwright test
```

Run a specific suite:

```sh
npx playwright test tests/lobby.spec.ts
npx playwright test tests/communication.spec.ts
```

## Keyboard Shortcuts (In Match)

- `←` / `→` — Step backward / forward through move history
- `F` — Flip board orientation
- `M` — Mute / unmute game sound effects
- `Esc` — Clear selection, cancel premove, exit move replay, or exit fullscreen

## Install as Mobile App (PWA)

Nocturne Chess ships as an installable Progressive Web App configured via `public/manifest.webmanifest`, `public/sw.js`, `public/icons/`, and `src/lib/pwa.ts`:

- **Android (Chrome / Edge / Brave)**: Open the site over HTTPS (or `localhost`), then tap **Install app** in the top navigation bar or choose **Install app / Add to Home screen** in the browser menu.
- **iPhone & iPad (Safari)**: Open the site in Safari, tap **Install app** (or Safari's **Share** button), then choose **Add to Home Screen**.
- **Offline Support & Auto-Updates**: `public/sw.js` caches static app shell assets while using network-first HTML navigation and bypassing `/api/` and `/socket.io/`. Normal frontend deploys apply automatically on fresh launch, and `usePwaUpdate()` checks on initial open and idle resume (without background polling or interrupting active games) to display an **Update available** dialog (`Update now` / `Later`).
