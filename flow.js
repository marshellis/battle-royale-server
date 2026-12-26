// What the published page does, played by two pretend players: a party with a code, the leader starts, both land in one match, leave.
// Part of the tests, and played against the live server after every deploy: node flow.js wss://battle-royale-server.fly.dev/
const { Client } = require('colyseus.js');
const { live, sleep, assert } = require('./kit/try');

const until = async (what, ok, ms = 10000) => { for (const end = Date.now() + ms; !ok();) { if (Date.now() > end) throw new Error('never: ' + what); await sleep(20); } };
const quiet = (room) => { room.onMessage('*', () => {}); room.onLeave((code) => { room.leftWith = code; }); return room; };

async function flow(url) {
  const client = () => new Client(url.replace(/\/$/, ''));
  const a = quiet(await client().joinOrCreate('party', { displayName: 'Typed' }));   // "Create party"
  await until('the code', () => a.state.code && a.state.members?.size === 1);
  const listed = (await client().getAvailableRooms('party')).find((r) => r.metadata?.code === a.state.code);
  const b = quiet(await client().joinById(listed.roomId, { displayName: 'Typed' }));   // "Join party"
  await until('two in the party', () => a.state.members.size === 2 && b.state.members?.size === 2);
  for (const m of a.state.members.values()) assert.match(m.displayName, /^Guest-\d{4}$/);
  assert.equal(b.state.leaderId, a.sessionId);
  const seats = Promise.all([a, b].map((p) => new Promise((ok) => p.onMessage('match-ready', ok))));
  b.send('start-match'); a.send('select-mode', { mode: 'duos' }); a.send('start-match');
  const [ma, mb] = (await Promise.all((await seats).map((s) => client().consumeSeatReservation(s)))).map(quiet);
  assert.equal(ma.roomId, mb.roomId);
  const me = (m) => m.state.players?.get(m.sessionId);
  await until('both in the match', () => me(ma) && ma.state.players.get(mb.sessionId) && me(mb));
  assert.equal(me(ma).teamId, ma.state.players.get(mb.sessionId).teamId);
  ma.send('state', { x: 12.5, y: 2, z: -3, yaw: 0, pitch: 0 });
  await until('b sees a move', () => mb.state.players.get(ma.sessionId).x === 12.5);
  await ma.leave(); await until('b sees a leave', () => !mb.state.players.get(ma.sessionId));
  await mb.leave();
}

module.exports = { flow, until, quiet };
if (require.main === module) live(flow);
