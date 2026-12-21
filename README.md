# Chameleon Online — multiplayer build

This build keeps the original Babylon.js game and adds a Node.js + Socket.IO multiplayer service. The server serves the game and handles room membership and round events from the same URL.

## Implemented in this build

- Five-character private room codes; up to 8 connected players.
- Server assigns one seeker and the remaining players as hiders when a second player joins.
- Remote chameleon GLB avatars and live position/rotation/crouch movement updates.
- Paint atlas snapshots are sent after a brush stroke and when painting locks, then applied to the corresponding remote avatar.
- The host broadcasts the seek phase; connected clients switch according to their assigned role.
- The seeker gets a first-person camera, embedded shotgun model, fire/reload controls and ray-based targeting of remote player meshes.
- Server checks seeker role, round phase, fire cooldown, magazine and reload state before accepting a shot/elimination.
- Eliminations and round end are broadcast to all players.
- Room state, player disconnect cleanup, host reassignment, and `/health` endpoint.

## Still limited / not production-authoritative

- The seeker client reports which remote mesh its ray hit. The server validates role, phase, ammo and fire timing, but does not independently reconstruct the Babylon scene or verify line-of-sight. This is suitable for private playtests, not competitive anti-cheat play.
- The hide countdown is started locally by each client; the host's phase broadcast synchronizes the transition, but the countdown display is not driven by a server clock. Start the map on both devices close together.
- The game transmits crouch and pose labels, but every custom pose is not yet guaranteed to reproduce identically on remote avatars.
- Everyone must choose the same map. Map choice is not yet server-locked.
- Room state is in memory and disappears when the server restarts. There is no account system, persistence, voice chat, or reconnect resume.
- A free host can sleep when idle, and internet/network conditions may interrupt a match.

## Run locally

Requires Node.js 18 or newer.

```bash
npm install
npm start
```

Open `http://localhost:3000` on two browsers/devices on the same network. For internet play, deploy this folder as one Node web service and enter its HTTPS URL in the Server address field on both phones. Do not deploy this as a static-only website: Socket.IO requires the Node server to remain available.

## Render deployment

This repository includes `render.yaml`. Create a GitHub repository containing these files, then in Render choose **New → Blueprint**, connect the repository, and deploy the `chameleon-online` web service on the Free plan. The service runs `npm install` and `npm start`; Render provides HTTPS automatically. Free services may take about a minute to wake after idle periods.
