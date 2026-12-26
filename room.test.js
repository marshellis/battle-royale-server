// node --test room.test.js (after `npm run build`): the tests every room server has, then what is this one's own.
const { test } = require('node:test');
const { Client } = require('colyseus.js');
const { standardTests, start, pass, sleep, assert } = require('./kit/try');
const { flow, until, quiet } = require('./flow');

const cmd = ['node', 'dist/index.js'];
const player = (room, name) => { const saw = []; for (const t of ['timeup', 'renewed']) room.onMessage(t, () => saw.push(t));
  return { room, name, saw: (t) => until(t, () => saw.includes(t)), renew: (p) => room.send('renew', { pass: p }), closed: async () => { await until('closed', () => room.leftWith); return room.leftWith; }, leave: () => room.leave() }; };
const party = async (url, p) => { const r = quiet(await new Client(url.replace(/\/$/, '')).create('party', { displayName: 'Typed', pass: p })); await until('in', () => r.state.members?.get(r.sessionId)); return r; };

standardTests({ room: 'battle-royale', guest: /^Guest-\d{4}$/, flow, cmd, enter: async (url, p) => { const r = await party(url, p); return player(r, r.state.members.get(r.sessionId).displayName); } });

const withServer = (f) => async () => { const s = await start({}, cmd); try { await f(s, new Client(s.url.replace(/\/$/, ''))); assert.ok(!s.dead(), s.out); } finally { s.stop(); } };
const matchOf = async (s, client, token) => { const p = await party(s.url, token); const seat = new Promise((ok) => p.onMessage('match-ready', ok)); p.send('start-match'); return quiet(await client.consumeSeatReservation(await seat)); };

test('a match is entered only from its party: nobody can borrow a name or make one', withServer(async (s, client) => {
  const m = await matchOf(s, client);
  for (const go of [() => client.joinById(m.roomId, { displayName: 'Zoe' }), () => client.joinOrCreate('match', { teams: [] }), () => client.create('match', { teams: [] }), () => client.join('match')]) await assert.rejects(go);
  await m.leave();
}));

test('"Create party" is a party of your own, not a stranger\'s', withServer(async (s, client) => {
  const [a, b] = [quiet(await client.joinOrCreate('party')), quiet(await client.joinOrCreate('party'))];
  assert.notEqual(a.roomId, b.roomId); await a.leave(); await b.leave();
}));

test('the pass goes along into the match: name, renew, and 4003 when time is up', withServer(async (s, client) => {
  const now = () => Math.floor(Date.now() / 1000), exp = now() + 5;
  const [a, b] = await Promise.all([matchOf(s, client, pass('battle-royale', 'zoe', { exp })), matchOf(s, client, pass('battle-royale', 'ann', { exp }))]);
  const pa = player(a), pb = player(b);
  await until('named', () => a.state.players?.get(a.sessionId)?.displayName === 'zoe');
  pb.renew(pass('battle-royale', 'ann')); await pb.saw('renewed'); await pa.saw('timeup');
  assert.equal(await pa.closed(), 4003); await sleep(1000); assert.equal(b.leftWith, undefined); await b.leave();
}));

test('odd messages and floods stop nobody else\'s game', withServer(async (s, client) => {
  const p = await party(s.url), q = await party(s.url), m = await matchOf(s, client);
  for (const t of ['select-mode', 'kick', 'renew']) for (const v of [undefined, null, 3, { mode: 'constructor' }, { sessionId: {} }]) p.send(t, v);
  for (const t of ['state', 'hit-report', 'revive-start', 'renew']) for (const v of [undefined, null, 'x', { x: 'a', y: {}, z: 1, yaw: 1, pitch: 1 }, { targetId: m.sessionId, damage: NaN }]) m.send(t, v);
  await sleep(500);
  assert.equal(m.leftWith, undefined); assert.equal(m.state.players.get(m.sessionId).x > -500, true); assert.equal(p.leftWith, undefined);
  for (let i = 0; i < 1500; i++) q.send('kick', {});
  await until('flood cut off', () => q.leftWith); assert.equal(q.leftWith, 4008);
  p.send('select-mode', { mode: 'trios', pad: 'x'.repeat(5000) }); await until('too big cut off', () => p.leftWith);
  assert.equal((await s.health()).players, 1); await m.leave();
}));
