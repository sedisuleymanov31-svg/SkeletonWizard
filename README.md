# Skeleton Wizard — Multiplayer starter (Forest test)

This package preserves the original game and adds an **experimental four-player online test layer**.

## What's included

- `index.html` — the original game plus a small multiplayer panel and remote-player rendering.
- `SkeWiz_Beforethechange.html` — untouched original upload, kept as a backup.
- `server.js` — a small Node.js WebSocket room server.
- `package.json` — server dependency and start command.

## What this first version does

- Creates rooms identified by a short room code (default `FOREST1`).
- Allows up to four connected players per room.
- Shows other players as Skeleton Wizards in the Forest.
- Synchronizes player position, height, facing direction, casting/blocking pose.
- Relays visible fireball/water-projectile effects to other players.
- Keeps the original single-player game playable when nobody joins.

**Not implemented yet:** server-authoritative movement, hit detection, damage, health synchronization, anti-cheat, matchmaking, accounts, persistence, or production security. The first milestone is seeing each other move and seeing each other's projectiles. Don't use this as a public production server yet.

## Run it in a cloud coding workspace (phone-friendly route)

1. Create a new Node.js project in a cloud coding workspace such as Replit.
2. Upload/import the contents of this folder. Make sure `index.html`, `server.js`, and `package.json` are at the project root (not nested in another folder).
3. Run the project with `npm start` (or the workspace's Run button, which should use the `start` script).
4. Open the generated website URL. The game and WebSocket server use the same host, so the multiplayer panel connects automatically over `wss://` on an HTTPS site.
5. On your iPhone, open the URL and press **Forest** in the game's start screen. In the multiplayer panel, leave the room code as `FOREST1` and press **Join**.
6. On a second phone, open the exact same URL, start Forest, enter the same room code, and press **Join**.
7. Both phones should show the other Skeleton Wizard. Move around and hold the fire button to see projectile effects replicated.

If the workspace provides a temporary preview URL, the second phone must be able to open that same URL. If it cannot, publish/deploy the app using the workspace's supported deployment flow. Keep the server process running while testing.

## Local computer run (optional)

Requires Node.js 18 or newer:

```bash
npm install
npm start
```

Then open `http://localhost:3000`. For a second phone on the same Wi-Fi, use the computer's LAN IP address and make sure its firewall allows port 3000. Do not use `localhost` on the second phone; that points to the phone itself.

## Important notes

- Both players must use the same website URL and room code.
- This starter only synchronizes the Forest map. Other maps remain local and are hidden from the remote-player view.
- A phone browser may suspend a tab in the background. Keep both test tabs open and active.
- The HTML still loads Three.js r128 from its existing CDN, just like the original project.
