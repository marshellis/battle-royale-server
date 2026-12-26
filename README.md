# battle-royale-server

Colyseus server for Battle Royale's party multiplayer (Duos/Trios/Squads). Two room
types: `party` (lobby — invite code, member list, mode select) and `match` (the actual
game — bot-filled teams, knock/revive, storm, elimination). See
`fortnite-again/docs/2026-09-19-party-multiplayer-design.md` for the full design and
`docs/plans/2026-09-26-party-multiplayer.md` for how this was built.

## Develop

    npm install
    npm test        # vitest — all game logic is unit/integration tested without a real client
    npm run dev      # starts the server on :2567

## Deploy
Merging to `main` tests, deploys to Fly when nobody is playing, and plays `flow.js` against the live server; if that fails the previous
version comes back. By hand: `node <room-kit>/bin/deploy.mjs <this checkout>`. Never a bare `flyctl deploy`.
`kit/` (the game pass and what all room servers share) comes from [marshellis/room-kit](https://github.com/marshellis/room-kit): change it there, not here.
