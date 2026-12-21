# Deploy from an Android phone (free Render test server)

You can do this in Chrome on your phone. You need a GitHub account and a Render account. Render's free web service supports WebSockets, but it sleeps after 15 minutes without inbound HTTP/WebSocket messages; waking it can take about a minute. This is for testing, not guaranteed always-on hosting.

## 1. Extract the ZIP

1. Download `chameleon_online_stage2.zip` from this chat.
2. Open your Android Files app and extract it.
3. You should see `package.json`, `server.js`, `render.yaml`, `README.md`, `ANDROID_DEPLOY.md`, and a `public` folder containing `index.html` and `multiplayer-client.js`.

## 2. Create a GitHub repository

1. Open `https://github.com` in Chrome and sign in.
2. Create a new repository named `chameleon-online`. Set it to **Private** if you want to keep the source private. Do not add a README, license, or .gitignore during repository creation.
3. Open the empty repository and choose **Add file → Upload files**.
4. From the extracted folder, select and upload the root files: `package.json`, `server.js`, `render.yaml`, `README.md`, and `ANDROID_DEPLOY.md`. Commit the upload.
5. Create the `public` folder: choose **Add file → Create new file**, enter `public/.gitkeep` as the filename, type a single dot in the file, and commit it.
6. Open the new `public` folder. Choose **Add file → Upload files** and upload both `index.html` and `multiplayer-client.js` from the extracted `public` folder. Commit the upload. The final repository must contain `public/index.html` and `public/multiplayer-client.js` beneath the root files.

## 3. Deploy on Render

1. Open `https://render.com` and sign in.
2. Choose **New → Blueprint**.
3. Connect GitHub and select your `chameleon-online` repository.
4. Render reads `render.yaml`. Confirm the service is named `chameleon-online` and the plan is **Free**, then deploy.
5. Wait until the deploy says **Live**. Open the generated `https://....onrender.com/health` URL. It should show JSON containing `"ok":true`.
6. Copy the base URL only, for example `https://chameleon-online-xxxx.onrender.com` (do not include `/health`).

## 4. Join from two phones

1. Open the base URL on both phones and let the game finish loading.
2. On phone A, enter a player name and tap **Create room**.
3. Copy the five-character room code and send it to phone B.
4. On phone B, enter the same server URL, enter the code, and tap **Join**.
5. Wait until both names appear and the role labels show one **SEEKER** and one **HIDER**. The map buttons become available when the second player joins.
6. Both players choose the same map. The hider paints and hides. The host's hide phase transitions the room into the seek phase. The seeker uses the on-screen **Fire** and **Reload** controls.

## Troubleshooting

- If the first connection is slow, wait about 60 seconds and retry; the free service may be waking from sleep.
- Both players must use exactly the same Render URL and room code.
- If the game loads but the room cannot connect, check that `/health` works and that Render shows the service as Live.
- Keep the Render dashboard open to check deploy logs if startup fails.
- If a device reloads or loses its connection, create/join the room again. Reconnect resume is not implemented.
