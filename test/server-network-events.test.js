const test = require('node:test');
const assert = require('node:assert/strict');
const ServerNetworkEvents = require('../server/ServerNetworkEvents');

function makePlayer(id, clientId, extra = {}) {
  const player = {
    _category: 'player',
    _stats: Object.assign({ clientId, name: 'p' + id, userId: 'u' + id }, extra),
    id() { return id; },
    getSelectedUnit() { return null; },
    streamUpdateData(updates) { player.updated = true; updates.forEach(u => Object.assign(player._stats, u)); }
  };
  return player;
}

function installIge(entities, { mod = null, sent = [] } = {}) {
  const calls = { send: sent, banUser: [], banIp: [], banChat: [], chat: [] };
  const players = Object.values(entities).filter(e => e._category === 'player');
  global.ige = {
    devLog() {},
    $: id => entities[id],
    $$: () => players,
    network: { send: (type, data, clientId) => calls.send.push({ type, data, clientId }) },
    chat: { sendToRoom: (...args) => calls.chat.push(args) },
    clusterClient: {
      banUser: d => calls.banUser.push(d),
      banIp: d => calls.banIp.push(d),
      banChat: d => calls.banChat.push(d)
    },
    server: { clients: {} },
    game: {
      getPlayerByClientId: cid => players.find(p => p._stats.clientId === cid),
      data: { defaultData: { owner: 'owner-x', invitedUsers: [] } }
    }
  };
  if (mod) {
    const modPlayer = players.find(p => p._stats.clientId === mod);
    modPlayer._stats.isUserMod = true;
  }
  return calls;
}

function trade(msg, clientId, entities) {
  installIge(entities);
  ServerNetworkEvents._onTrade(msg, clientId);
}

test('trade start is ignored when the sender does not own acceptedBy', () => {
  const a = makePlayer('A', 'cA');
  const b = makePlayer('B', 'cB');
  const calls = installIge({ A: a, B: b });
  ServerNetworkEvents._onTrade({ type: 'start', requestedBy: 'A', acceptedBy: 'B' }, 'cA');
  assert.equal(calls.send.length, 0);
  assert.equal(a.isTrading, undefined);
  assert.equal(b.isTrading, undefined);
});

test('trade start from the accepting player (acceptedBy) starts the trade', () => {
  // The client sends start from the player who accepts the request, with acceptedBy = itself.
  const a = makePlayer('A', 'cA');
  const b = makePlayer('B', 'cB');
  const calls = installIge({ A: a, B: b });
  ServerNetworkEvents._onTrade({ type: 'start', requestedBy: 'A', acceptedBy: 'B' }, 'cB');
  assert.equal(calls.send.length, 1);
  assert.equal(a.isTrading, true);
  assert.equal(b.tradingWith, 'A');
});

test('trade start clears a stale acceptance left from an earlier trade', () => {
  const a = makePlayer('A', 'cA');
  const b = makePlayer('B', 'cB');
  b.acceptTrading = true;
  installIge({ A: a, B: b });
  ServerNetworkEvents._onTrade({ type: 'start', requestedBy: 'A', acceptedBy: 'B' }, 'cB');
  assert.equal(b.acceptTrading, undefined);
});

test('trade cancel between players who are not trading with each other is ignored', () => {
  const a = makePlayer('A', 'cA');
  const b = makePlayer('B', 'cB');
  const c = makePlayer('C', 'cC');
  a.isTrading = true; a.tradingWith = 'C';
  c.isTrading = true; c.tradingWith = 'A';
  installIge({ A: a, B: b, C: c });
  ServerNetworkEvents._onTrade({ type: 'cancel', cancleBy: 'B', cancleTo: 'A' }, 'cB');
  assert.equal(a.isTrading, true);
  assert.equal(a.tradingWith, 'C');
});

test('trade offer from a non-player target is ignored', () => {
  const a = makePlayer('A', 'cA');
  const chest = { _category: 'unit', _stats: { clientId: 'cX' }, id() { return 'X'; } };
  a.tradingWith = 'X';
  const calls = installIge({ A: a, X: chest });
  ServerNetworkEvents._onTrade({ type: 'offer', from: 'A', to: 'X', tradeItems: [] }, 'cA');
  assert.equal(calls.send.length, 0);
});

test('trade offer from a sender who is not from is ignored', () => {
  const a = makePlayer('A', 'cA');
  const b = makePlayer('B', 'cB');
  a.tradingWith = 'B';
  const calls = installIge({ A: a, B: b });
  ServerNetworkEvents._onTrade({ type: 'offer', from: 'A', to: 'B', tradeItems: [] }, 'cEvil');
  assert.equal(calls.send.length, 0);
});

test('trade accept from a sender who is not acceptedBy is ignored', () => {
  const a = makePlayer('A', 'cA');
  const b = makePlayer('B', 'cB');
  a.tradingWith = 'B';
  const calls = installIge({ A: a, B: b });
  ServerNetworkEvents._onTrade({ type: 'accept', acceptedBy: 'A', acceptedFor: 'B' }, 'cEvil');
  assert.equal(a.acceptTrading, undefined);
  assert.equal(calls.send.length, 0);
});

test('trade cancel from a player outside the trade is ignored', () => {
  const a = makePlayer('A', 'cA');
  const b = makePlayer('B', 'cB');
  a.isTrading = true; a.tradingWith = 'B';
  b.isTrading = true; b.tradingWith = 'A';
  installIge({ A: a, B: b });
  ServerNetworkEvents._onTrade({ type: 'cancel', cancleBy: 'A', cancleTo: 'B' }, 'cEvil');
  assert.equal(a.isTrading, true);
  assert.equal(b.isTrading, true);
});

test('ban user does not throw when the target is not in the game', () => {
  const m = makePlayer('M', 'cM');
  const calls = installIge({ M: m }, { mod: 'cM' });
  assert.doesNotThrow(() => ServerNetworkEvents._onBanUser({ userId: 'x', kickuserId: 'missing' }, 'cM'));
  assert.equal(calls.banUser.length, 0);
});

test('ban ip does not throw when the target is not in the game', () => {
  const m = makePlayer('M', 'cM');
  const calls = installIge({ M: m }, { mod: 'cM' });
  assert.doesNotThrow(() => ServerNetworkEvents._onBanIp({ gameId: 'g', kickuserId: 'missing' }, 'cM'));
  assert.equal(calls.banIp.length, 0);
});

test('ban chat does not throw when the target is not in the game', () => {
  const m = makePlayer('M', 'cM');
  const calls = installIge({ M: m }, { mod: 'cM' });
  assert.doesNotThrow(() => ServerNetworkEvents._onBanChat({ gameId: 'g', kickuserId: 'missing' }, 'cM'));
  assert.equal(calls.banChat.length, 0);
});

test('swap inventory does not throw when the sender has no player', () => {
  installIge({});
  assert.doesNotThrow(() => ServerNetworkEvents._onSwapInventory({ from: 0, to: 1 }, 'nobody'));
});

// ---- success paths of handlers that were not changed by this work (for mutation coverage) ----
global._ = require('lodash');

function makeItem(id, slotIndex, extra = {}) {
  const item = {
    _category: 'item',
    _stats: Object.assign({ slotIndex, controls: undefined }, extra),
    id() { return id; },
    streamUpdateData(updates) { updates.forEach(u => Object.assign(item._stats, u)); }
  };
  return item;
}

function makeUnit(itemIds, extra = {}) {
  const unit = {
    _category: 'unit',
    _stats: Object.assign({ points: 0, skin: 'base', itemIds, inventorySize: 6 }, extra),
    inventory: {
      getTotalInventorySize: () => 6,
      getFirstAvailableSlotForItem: () => null
    },
    updateTexture(s) { unit.textured = s; },
    updateStats() {},
    streamUpdateData(updates) { updates.forEach(u => Object.assign(unit._stats, u)); },
    dropItem() {},
    changeItem() {},
    pickUpItem() { return true; },
    getSelectedUnit() { return unit; }
  };
  return unit;
}

function playerWithUnit(id, clientId, unit) {
  const p = makePlayer(id, clientId, { points: 0 });
  p.getSelectedUnit = () => unit;
  return p;
}

test('buy skin deducts the price and applies the skin when points are enough', () => {
  const unit = makeUnit([]);
  unit._stats.points = 100;
  const p = playerWithUnit('P', 'cP', unit);
  const calls = installIge({ P: p });
  global.ige.game.data.skins = { gold: { price: 30 } };
  ServerNetworkEvents._onBuySkin('gold', 'cP');
  assert.equal(unit._stats.points, 70);
  assert.equal(unit._stats.skin, 'gold');
  assert.equal(unit.textured, 'gold');
  assert.equal(calls.send.length, 1);
  assert.equal(calls.send[0].type, 'buySkin');
});

test('buy skin is refused when points are short, unknown, or already equipped', () => {
  const unit = makeUnit([]);
  unit._stats.points = 10;
  const p = playerWithUnit('P', 'cP', unit);
  const calls = installIge({ P: p });
  global.ige.game.data.skins = { gold: { price: 30 }, base: { price: 0 } };
  ServerNetworkEvents._onBuySkin('gold', 'cP');
  ServerNetworkEvents._onBuySkin('missing', 'cP');
  ServerNetworkEvents._onBuySkin('base', 'cP');
  assert.equal(unit._stats.points, 10);
  assert.equal(unit._stats.skin, 'base');
  assert.equal(calls.send.length, 0);
});

test('swapping two occupied inventory slots exchanges their items', () => {
  const a = makeItem('ia', 1);
  const b = makeItem('ib', 2);
  const unit = makeUnit(['ia', 'ib', null, null, null, null]);
  const p = playerWithUnit('P', 'cP', unit);
  installIge({ P: p, ia: a, ib: b });
  ServerNetworkEvents._onSwapInventory({ from: 0, to: 1 }, 'cP');
  assert.deepEqual(unit._stats.itemIds.slice(0, 2), ['ib', 'ia']);
  assert.equal(a._stats.slotIndex, 1);
  assert.equal(b._stats.slotIndex, 0);
});

test('moving an item into an empty slot updates its slot index', () => {
  const a = makeItem('ia', 0);
  const unit = makeUnit(['ia', null, null, null, null, null]);
  const p = playerWithUnit('P', 'cP', unit);
  installIge({ P: p, ia: a });
  ServerNetworkEvents._onSwapInventory({ from: 0, to: 2 }, 'cP');
  assert.equal(a._stats.slotIndex, 2);
});

test('ban user removes the player and bans the account', () => {
  const m = makePlayer('M', 'cM');
  const t = makePlayer('T', 'cT', { userId: 'victim' });
  const calls = installIge({ M: m, T: t }, { mod: 'cM' });
  ServerNetworkEvents._onBanUser({ userId: 'victim', kickuserId: 'cT' }, 'cM');
  assert.equal(t.updated, true);
  assert.deepEqual(calls.banUser, [{ userId: 'victim' }]);
});

test('ban ip bans the address of the connected client', () => {
  const m = makePlayer('M', 'cM');
  const t = makePlayer('T', 'cT', { userId: 'victim' });
  const calls = installIge({ M: m, T: t }, { mod: 'cM' });
  global.ige.server.clients = { cT: { ip: '1.2.3.4', _id: 'victim' } };
  ServerNetworkEvents._onBanIp({ gameId: 'g1', kickuserId: 'cT' }, 'cM');
  assert.equal(t.updated, true);
  assert.deepEqual(calls.banIp, [{ ipaddress: '1.2.3.4', gameId: 'g1', userId: 'victim' }]);
});

test('ban chat toggles the target chat ban and notifies the cluster', () => {
  const m = makePlayer('M', 'cM');
  const t = makePlayer('T', 'cT', { userId: 'victim', banChat: false });
  const calls = installIge({ M: m, T: t }, { mod: 'cM' });
  ServerNetworkEvents._onBanChat({ gameId: 'g1', kickuserId: 'cT' }, 'cM');
  assert.deepEqual(calls.banChat, [{ userId: 'victim', gameId: 'g1', status: true }]);
  assert.equal(t._stats.banChat, true);
});

test('a player who is not a moderator cannot ban anyone', () => {
  const m = makePlayer('M', 'cM');
  const t = makePlayer('T', 'cT', { userId: 'victim' });
  const calls = installIge({ M: m, T: t });
  ServerNetworkEvents._onBanUser({ userId: 'victim', kickuserId: 'cT' }, 'cM');
  ServerNetworkEvents._onBanChat({ gameId: 'g1', kickuserId: 'cT' }, 'cM');
  assert.equal(calls.banUser.length, 0);
  assert.equal(calls.banChat.length, 0);
  assert.equal(t.updated, undefined);
});

test('a valid trade offer is forwarded to the other player', () => {
  const a = makePlayer('A', 'cA');
  const b = makePlayer('B', 'cB');
  a.tradingWith = 'B';
  const calls = installIge({ A: a, B: b });
  ServerNetworkEvents._onTrade({ type: 'offer', from: 'A', to: 'B', tradeItems: [1] }, 'cA');
  assert.equal(calls.send.length, 1);
  assert.equal(calls.send[0].clientId, 'cB');
  assert.equal(calls.send[0].data.type, 'offer');
  assert.deepEqual(calls.send[0].data.tradeItems, [1]);
});

test('cancelling a trade clears both players and notifies the other one', () => {
  const a = makePlayer('A', 'cA');
  const b = makePlayer('B', 'cB');
  a.isTrading = true; a.tradingWith = 'B'; a.acceptTrading = true;
  b.isTrading = true; b.tradingWith = 'A'; b.acceptTrading = true;
  const calls = installIge({ A: a, B: b });
  ServerNetworkEvents._onTrade({ type: 'cancel', cancleBy: 'A', cancleTo: 'B' }, 'cA');
  assert.equal(a.isTrading, undefined);
  assert.equal(b.tradingWith, undefined);
  assert.equal(b.acceptTrading, undefined);
  assert.equal(calls.send.length, 1);
  assert.equal(calls.send[0].clientId, 'cB');
  assert.equal(calls.send[0].data.type, 'cancel');
});

// ---- mutation-gate coverage: join game, trade accept/cancel, swap inventory rules, moderator checks ----

function installJoin({ dupPlayer = null, training = undefined, existingGuest = undefined } = {}) {
  const calls = installIge({});
  const closed = [];
  const created = [];
  const socket = { id: 'cJ', close: r => closed.push(r) };
  global.ige.server.clients = { cJ: { ip: '9.9.9.9' } };
  global.ige.network._socketById = { cJ: socket };
  global.ige.training = training;
  global.ige.game.data.defaultData.banIps = [];
  global.ige.game.getPlayerByIp = () => dupPlayer;
  global.ige.game.getPlayerByClientId = () => existingGuest;
  global.ige.game.createPlayer = stats => {
    const p = { _stats: stats, joinGame() { p.joined = true; } };
    created.push(p);
    return p;
  };
  return { calls, closed, created };
}

function joinAsGuest(data, opts) {
  const env = installJoin(opts);
  const savedEnv = process.env.ENV;
  const savedLog = console.log;
  delete process.env.ENV;
  console.log = () => {};
  try {
    ServerNetworkEvents._onJoinGame(data, 'cJ');
  } finally {
    console.log = savedLog;
    if (savedEnv === undefined) delete process.env.ENV; else process.env.ENV = savedEnv;
  }
  return env;
}

test('join is refused with a duplicate IP reason when the IP already has 5 units', () => {
  const dup = { getUnitCount: () => 5 };
  const { calls, closed, created } = joinAsGuest({ number: 1 }, { dupPlayer: dup });
  assert.equal(closed.length, 1);
  assert.match(closed[0], /Duplicate IP detected/);
  const disc = calls.send.find(s => s.type === 'clientDisconnect');
  assert.ok(disc);
  assert.match(disc.data.reason, /Duplicate IP detected/);
  assert.equal(disc.data.clientId, 'cJ');
  assert.equal(created.length, 0);
});

test('join is allowed when the IP has fewer than 5 units', () => {
  const dup = { getUnitCount: () => 4 };
  const { closed, created } = joinAsGuest({ number: 1 }, { dupPlayer: dup });
  assert.equal(closed.length, 0);
  assert.equal(created.length, 1);
  assert.equal(created[0].joined, true);
});

test('guest joining a normal game is neither spectator nor on a training team', () => {
  const { created } = joinAsGuest({ number: 7, demoMode: 'fight' });
  assert.equal(created.length, 1);
  assert.equal(created[0]._stats.name, 'user7');
  assert.equal(created[0]._stats.clientId, 'cJ');
  assert.equal(created[0]._stats.isSpectator, false);
  assert.equal(created[0]._stats.trainingTeamId, null);
});

test('guest joining exhibition mode to fight is put on the blue team', () => {
  const { created } = joinAsGuest({ number: 7, demoMode: 'fight' }, { training: { isExhibitionMode: true } });
  assert.equal(created[0]._stats.isSpectator, false);
  assert.equal(created[0]._stats.trainingTeamId, 'blue');
});

test('guest joining exhibition mode without a demo mode fights on the blue team', () => {
  const { created } = joinAsGuest({ number: 7 }, { training: { isExhibitionMode: true } });
  assert.equal(created[0]._stats.isSpectator, false);
  assert.equal(created[0]._stats.trainingTeamId, 'blue');
});

test('guest joining exhibition mode to spectate has no team', () => {
  const { created } = joinAsGuest({ number: 7, demoMode: 'spectate' }, { training: { isExhibitionMode: true } });
  assert.equal(created[0]._stats.isSpectator, true);
  assert.equal(created[0]._stats.trainingTeamId, null);
});

test('guest asking to spectate outside exhibition mode is not a spectator and has no team', () => {
  const { created } = joinAsGuest({ number: 7, demoMode: 'spectate' }, { training: { isExhibitionMode: false } });
  assert.equal(created[0]._stats.isSpectator, false);
  assert.equal(created[0]._stats.trainingTeamId, null);
});

// ---- trade accept ----

function tradeUnit(itemIds, { pickUpOk = true } = {}) {
  const unit = makeUnit(itemIds);
  unit.dropped = [];
  unit.picked = [];
  unit.dropItem = slot => unit.dropped.push(slot);
  unit.pickUpItem = item => { unit.picked.push(item.id()); return typeof pickUpOk === 'function' ? pickUpOk(item) : pickUpOk; };
  return unit;
}

function setupAccept({ bPickUpOk = true, aPickUpOk = true } = {}) {
  const x1 = makeItem('x1', 6);
  const y1 = makeItem('y1', 6);
  const unitA = tradeUnit([null, null, null, null, null, null, 'x1'], { pickUpOk: aPickUpOk });
  const unitB = tradeUnit([null, null, null, null, null, null, 'y1'], { pickUpOk: bPickUpOk });
  const a = playerWithUnit('A', 'cA', unitA);
  const b = playerWithUnit('B', 'cB', unitB);
  a.isTrading = true; a.tradingWith = 'B';
  b.isTrading = true; b.tradingWith = 'A'; b.acceptTrading = true;
  const calls = installIge({ A: a, B: b, x1, y1 });
  return { a, b, unitA, unitB, calls };
}

test('trade accepted by both players moves the offered items and reports success', () => {
  const { a, b, unitA, unitB, calls } = setupAccept();
  ServerNetworkEvents._onTrade({ type: 'accept', acceptedBy: 'A', acceptedFor: 'B' }, 'cA');
  assert.deepEqual(unitA.dropped, [6]);
  assert.deepEqual(unitB.picked, ['x1']);
  assert.deepEqual(unitB.dropped, [6]);
  assert.deepEqual(unitA.picked, ['y1']);
  const types = calls.send.filter(s => s.type === 'trade').map(s => [s.data.type, s.clientId]);
  assert.deepEqual(types, [['success', 'cB'], ['success', 'cA']]);
  assert.deepEqual(calls.send[0].data.between, { playerA: 'A', playerB: 'B' });
  assert.equal(a.isTrading, undefined);
  assert.equal(a.tradingWith, undefined);
  assert.equal(a.acceptTrading, undefined);
  assert.equal(b.isTrading, undefined);
  assert.equal(b.tradingWith, undefined);
  assert.equal(b.acceptTrading, undefined);
  assert.equal(calls.chat.length, 1);
  assert.equal(calls.chat[0][2], 'cB');
});

test('trade accepted by only one player records the acceptance and waits', () => {
  const { a, b, unitA, calls } = setupAccept();
  delete b.acceptTrading;
  ServerNetworkEvents._onTrade({ type: 'accept', acceptedBy: 'A', acceptedFor: 'B' }, 'cA');
  assert.equal(a.acceptTrading, true);
  assert.deepEqual(unitA.dropped, []);
  assert.equal(calls.send.length, 0);
});

test('trade fails and returns the item when the second unit cannot take it', () => {
  // A's item reaches B, but B's item cannot be picked up by A, so B takes it back and both get an error.
  const { a, unitA, unitB, calls } = setupAccept({ aPickUpOk: item => item.id() !== 'y1' });
  ServerNetworkEvents._onTrade({ type: 'accept', acceptedBy: 'A', acceptedFor: 'B' }, 'cA');
  assert.deepEqual(unitA.picked, ['y1']);
  assert.deepEqual(unitB.picked, ['x1', 'y1']);
  const types = calls.send.filter(s => s.type === 'trade').map(s => [s.data.type, s.clientId]);
  assert.deepEqual(types, [['error', 'cB'], ['error', 'cA']]);
  assert.equal(a.isTrading, true);
});

test('trade fails and returns the item when the first unit cannot take it', () => {
  const { unitA, unitB, calls } = setupAccept({ bPickUpOk: false });
  ServerNetworkEvents._onTrade({ type: 'accept', acceptedBy: 'A', acceptedFor: 'B' }, 'cA');
  // B refuses x1, so A takes it back and stops its loop; B's own offer is still handled by the second loop
  assert.deepEqual(unitB.picked, ['x1']);
  assert.deepEqual(unitA.picked, ['x1', 'y1']);
  assert.equal(calls.send.filter(s => s.type === 'trade').length, 2);
});

test('guest fighting outside exhibition mode has no training team', () => {
  const { created } = joinAsGuest({ number: 7, demoMode: 'fight' }, { training: { isExhibitionMode: false } });
  assert.equal(created[0]._stats.isSpectator, false);
  assert.equal(created[0]._stats.trainingTeamId, null);
});

// ---- trade cancel returns offered items ----

test('cancelling a trade moves both players’ offered items back into free inventory slots', () => {
  const x1 = makeItem('x1', 6);
  const y1 = makeItem('y1', 10);
  const notItem = { _category: 'unit', _stats: {}, id() { return 'u9'; } };
  const unitA = makeUnit([null, null, null, null, null, null, 'x1', null, null, null, 'u9', 'zz']);
  unitA.inventory.getFirstAvailableSlotForItem = () => 2;
  const unitB = makeUnit([null, null, null, null, null, null, null, null, null, null, 'y1']);
  unitB.inventory.getFirstAvailableSlotForItem = () => 4;
  const a = playerWithUnit('A', 'cA', unitA);
  const b = playerWithUnit('B', 'cB', unitB);
  a.isTrading = true; a.tradingWith = 'B';
  b.isTrading = true; b.tradingWith = 'A';
  installIge({ A: a, B: b, x1, y1, u9: notItem });
  ServerNetworkEvents._onTrade({ type: 'cancel', cancleBy: 'A', cancleTo: 'B' }, 'cA');
  assert.equal(unitA._stats.itemIds[2], 'x1');
  assert.equal(unitA._stats.itemIds[6], undefined);
  // a non-item entity in the offer area and slots beyond the 5 offer slots are left alone
  assert.equal(unitA._stats.itemIds[10], 'u9');
  assert.equal(unitA._stats.itemIds[11], 'zz');
  assert.equal(unitB._stats.itemIds[4], 'y1');
  assert.equal(unitB._stats.itemIds[10], undefined);
});

test('cancelling a trade ignores item ids that are not entities', () => {
  const unitA = makeUnit([null, null, null, null, null, null, 'ghost']);
  unitA.inventory.getFirstAvailableSlotForItem = () => 1;
  const a = playerWithUnit('A', 'cA', unitA);
  const b = makePlayer('B', 'cB');
  a.isTrading = true; a.tradingWith = 'B';
  b.isTrading = true; b.tradingWith = 'A';
  installIge({ A: a, B: b });
  ServerNetworkEvents._onTrade({ type: 'cancel', cancleBy: 'A', cancleTo: 'B' }, 'cA');
  assert.equal(unitA._stats.itemIds[6], 'ghost');
  assert.equal(unitA._stats.itemIds[1], null);
});

// ---- swap inventory rules ----

// inventory slots 1..6 (indexes 0..5), backpack indexes 6..11
function swapSetup(items, itemIds) {
  const unit = makeUnit(itemIds);
  unit.inventory.getTotalInventorySize = () => 12;
  unit.statCalls = [];
  unit.updateStats = (...args) => unit.statCalls.push(args);
  const p = playerWithUnit('P', 'cP', unit);
  const entities = { P: p };
  items.forEach(i => { entities[i.id()] = i; });
  installIge(entities);
  return unit;
}

function slots(map) {
  const ids = new Array(12).fill(null);
  Object.entries(map).forEach(([k, v]) => { ids[k] = v; });
  return ids;
}

test('swap allows an item with an empty permitted-slot list', () => {
  const a = makeItem('ia', 0, { controls: { permittedInventorySlots: [] } });
  const b = makeItem('ib', 1);
  const unit = swapSetup([a, b], slots({ 0: 'ia', 1: 'ib' }));
  ServerNetworkEvents._onSwapInventory({ from: 0, to: 1 }, 'cP');
  assert.deepEqual(unit._stats.itemIds.slice(0, 2), ['ib', 'ia']);
});

test('swap allows the target item with an empty permitted-slot list', () => {
  const a = makeItem('ia', 0);
  const b = makeItem('ib', 1, { controls: { permittedInventorySlots: [] } });
  const unit = swapSetup([a, b], slots({ 0: 'ia', 1: 'ib' }));
  ServerNetworkEvents._onSwapInventory({ from: 0, to: 1 }, 'cP');
  assert.deepEqual(unit._stats.itemIds.slice(0, 2), ['ib', 'ia']);
});

test('swap allows items whose controls have no permitted-slot list', () => {
  const a = makeItem('ia', 0, { controls: {} });
  const b = makeItem('ib', 1, { controls: {} });
  const unit = swapSetup([a, b], slots({ 0: 'ia', 1: 'ib' }));
  ServerNetworkEvents._onSwapInventory({ from: 0, to: 1 }, 'cP');
  assert.deepEqual(unit._stats.itemIds.slice(0, 2), ['ib', 'ia']);
});

test('swap respects the permitted slots of the moved item', () => {
  const a = makeItem('ia', 0, { controls: { permittedInventorySlots: [3] } });
  const b = makeItem('ib', 1);
  let unit = swapSetup([a, b], slots({ 0: 'ia', 1: 'ib' }));
  ServerNetworkEvents._onSwapInventory({ from: 0, to: 1 }, 'cP');
  assert.deepEqual(unit._stats.itemIds.slice(0, 2), ['ia', 'ib']);
  const c = makeItem('ic', 2);
  unit = swapSetup([a, c], slots({ 0: 'ia', 2: 'ic' }));
  ServerNetworkEvents._onSwapInventory({ from: 0, to: 2 }, 'cP');
  assert.deepEqual(unit._stats.itemIds.slice(0, 3), ['ic', null, 'ia']);
});

test('swap respects the permitted slots of the target item', () => {
  const a = makeItem('ia', 0);
  const b = makeItem('ib', 1, { controls: { permittedInventorySlots: [2] } });
  let unit = swapSetup([a, b], slots({ 0: 'ia', 1: 'ib' }));
  ServerNetworkEvents._onSwapInventory({ from: 0, to: 1 }, 'cP');
  assert.deepEqual(unit._stats.itemIds.slice(0, 2), ['ia', 'ib']);
  const b2 = makeItem('ib', 1, { controls: { permittedInventorySlots: [1] } });
  unit = swapSetup([a, b2], slots({ 0: 'ia', 1: 'ib' }));
  ServerNetworkEvents._onSwapInventory({ from: 0, to: 1 }, 'cP');
  assert.deepEqual(unit._stats.itemIds.slice(0, 2), ['ib', 'ia']);
});

for (const [label, allowed, expected] of [
  ['true', true, true], ['undefined', undefined, true], ['null', null, true], ['false', false, false]
]) {
  test(`swap into a backpack slot with backpackAllowed ${label} is ${expected ? 'allowed' : 'refused'}`, () => {
    const a = makeItem('ia', 0, { controls: { permittedInventorySlots: [1], backpackAllowed: allowed } });
    const b = makeItem('ib', 7);
    const unit = swapSetup([a, b], slots({ 0: 'ia', 7: 'ib' }));
    ServerNetworkEvents._onSwapInventory({ from: 0, to: 7 }, 'cP');
    assert.equal(unit._stats.itemIds[7], expected ? 'ia' : 'ib');
    assert.equal(unit._stats.itemIds[0], expected ? 'ib' : 'ia');
  });

  test(`swap of a target item back into a backpack slot with backpackAllowed ${label} is ${expected ? 'allowed' : 'refused'}`, () => {
    const a = makeItem('ia', 7);
    const b = makeItem('ib', 0, { controls: { permittedInventorySlots: [1], backpackAllowed: allowed } });
    const unit = swapSetup([a, b], slots({ 7: 'ia', 0: 'ib' }));
    // a (in backpack) moves to slot 2, b (only allowed in slot 1) would move into the backpack
    ServerNetworkEvents._onSwapInventory({ from: 7, to: 0 }, 'cP');
    assert.equal(unit._stats.itemIds[0], expected ? 'ia' : 'ib');
    assert.equal(unit._stats.itemIds[7], expected ? 'ib' : 'ia');
  });

  test(`move into an empty backpack slot with backpackAllowed ${label} is ${expected ? 'allowed' : 'refused'}`, () => {
    const a = makeItem('ia', 0, { controls: { permittedInventorySlots: [1], backpackAllowed: allowed } });
    const unit = swapSetup([a], slots({ 0: 'ia' }));
    ServerNetworkEvents._onSwapInventory({ from: 0, to: 7 }, 'cP');
    assert.equal(unit._stats.itemIds[7], expected ? 'ia' : null);
    assert.equal(unit._stats.itemIds[0], expected ? undefined : 'ia');
  });
}

test('a non-boolean backpackAllowed value does not permit backpack slots', () => {
  const a = makeItem('ia', 0, { controls: { permittedInventorySlots: [1], backpackAllowed: -1 } });
  let unit = swapSetup([a], slots({ 0: 'ia' }));
  ServerNetworkEvents._onSwapInventory({ from: 0, to: 7 }, 'cP');
  assert.equal(unit._stats.itemIds[7], null);
  const b = makeItem('ib', 7);
  unit = swapSetup([a, b], slots({ 0: 'ia', 7: 'ib' }));
  ServerNetworkEvents._onSwapInventory({ from: 0, to: 7 }, 'cP');
  assert.equal(unit._stats.itemIds[7], 'ib');
  unit = swapSetup([b, a], slots({ 7: 'ib', 0: 'ia' }));
  ServerNetworkEvents._onSwapInventory({ from: 7, to: 0 }, 'cP');
  assert.equal(unit._stats.itemIds[7], 'ib');
});

test('backpack permission does not open a normal slot outside the permitted list', () => {
  // slot index 5 is slot 6 = the last normal slot (inventorySize 6), not a backpack slot
  const a = makeItem('ia', 0, { controls: { permittedInventorySlots: [1], backpackAllowed: true } });
  const b = makeItem('ib', 5);
  let unit = swapSetup([a, b], slots({ 0: 'ia', 5: 'ib' }));
  ServerNetworkEvents._onSwapInventory({ from: 0, to: 5 }, 'cP');
  assert.equal(unit._stats.itemIds[5], 'ib');
  unit = swapSetup([a], slots({ 0: 'ia' }));
  ServerNetworkEvents._onSwapInventory({ from: 0, to: 5 }, 'cP');
  assert.equal(unit._stats.itemIds[5], null);
  assert.equal(unit._stats.itemIds[0], 'ia');
  const b2 = makeItem('ib', 0, { controls: { permittedInventorySlots: [1], backpackAllowed: true } });
  const c = makeItem('ic', 5);
  unit = swapSetup([c, b2], slots({ 5: 'ic', 0: 'ib' }));
  ServerNetworkEvents._onSwapInventory({ from: 5, to: 0 }, 'cP');
  assert.equal(unit._stats.itemIds[0], 'ib');
});

test('move to an empty slot past the end of the inventory is refused', () => {
  const a = makeItem('ia', 0);
  let unit = swapSetup([a], slots({ 0: 'ia' }));
  ServerNetworkEvents._onSwapInventory({ from: 0, to: 12 }, 'cP');
  assert.equal(unit._stats.itemIds[12], undefined);
  assert.equal(unit._stats.itemIds[0], 'ia');
  unit = swapSetup([a], slots({ 0: 'ia' }));
  ServerNetworkEvents._onSwapInventory({ from: 0, to: 11 }, 'cP');
  assert.equal(unit._stats.itemIds[11], 'ia');
});

test('move to an empty slot respects the permitted slots and allows an empty list or no list', () => {
  const a = makeItem('ia', 0, { controls: { permittedInventorySlots: [3] } });
  let unit = swapSetup([a], slots({ 0: 'ia' }));
  ServerNetworkEvents._onSwapInventory({ from: 0, to: 1 }, 'cP');
  assert.equal(unit._stats.itemIds[1], null);
  ServerNetworkEvents._onSwapInventory({ from: 0, to: 2 }, 'cP');
  assert.equal(unit._stats.itemIds[2], 'ia');
  const e = makeItem('ie', 0, { controls: { permittedInventorySlots: [] } });
  unit = swapSetup([e], slots({ 0: 'ie' }));
  ServerNetworkEvents._onSwapInventory({ from: 0, to: 1 }, 'cP');
  assert.equal(unit._stats.itemIds[1], 'ie');
  const n = makeItem('in', 0, { controls: {} });
  unit = swapSetup([n], slots({ 0: 'in' }));
  ServerNetworkEvents._onSwapInventory({ from: 0, to: 1 }, 'cP');
  assert.equal(unit._stats.itemIds[1], 'in');
});

const disabledInBackpack = () => ({ bonus: { passive: { isDisabledInBackpack: true } } });

test('swap: moved item disabled in backpack loses its stats going into the backpack', () => {
  const a = makeItem('ia', 5, disabledInBackpack());
  const b = makeItem('ib', 6);
  const unit = swapSetup([a, b], slots({ 5: 'ia', 6: 'ib' }));
  ServerNetworkEvents._onSwapInventory({ from: 5, to: 6 }, 'cP');
  assert.deepEqual(unit.statCalls, [['ia', true]]);
});

test('swap: moved item disabled in backpack regains its stats coming out of the backpack', () => {
  const a = makeItem('ia', 6, disabledInBackpack());
  const b = makeItem('ib', 5);
  const unit = swapSetup([a, b], slots({ 6: 'ia', 5: 'ib' }));
  ServerNetworkEvents._onSwapInventory({ from: 6, to: 5 }, 'cP');
  assert.deepEqual(unit.statCalls, [['ia']]);
});

test('swap: target item disabled in backpack loses its stats going into the backpack', () => {
  const a = makeItem('ia', 6);
  const b = makeItem('ib', 5, disabledInBackpack());
  const unit = swapSetup([a, b], slots({ 6: 'ia', 5: 'ib' }));
  ServerNetworkEvents._onSwapInventory({ from: 6, to: 5 }, 'cP');
  assert.deepEqual(unit.statCalls, [['ib', true]]);
});

test('swap: target item disabled in backpack regains its stats coming out of the backpack', () => {
  const a = makeItem('ia', 5);
  const b = makeItem('ib', 6, disabledInBackpack());
  const unit = swapSetup([a, b], slots({ 5: 'ia', 6: 'ib' }));
  ServerNetworkEvents._onSwapInventory({ from: 5, to: 6 }, 'cP');
  assert.deepEqual(unit.statCalls, [['ib']]);
});

test('swap: items disabled in backpack keep their stats when both slots are on the same side', () => {
  const a = makeItem('ia', 0, disabledInBackpack());
  const b = makeItem('ib', 5, disabledInBackpack());
  let unit = swapSetup([a, b], slots({ 0: 'ia', 5: 'ib' }));
  ServerNetworkEvents._onSwapInventory({ from: 0, to: 5 }, 'cP');
  assert.deepEqual(unit.statCalls, []);
  assert.deepEqual([unit._stats.itemIds[0], unit._stats.itemIds[5]], ['ib', 'ia']);
  const c = makeItem('ic', 6, disabledInBackpack());
  const d = makeItem('id', 11, disabledInBackpack());
  unit = swapSetup([c, d], slots({ 6: 'ic', 11: 'id' }));
  ServerNetworkEvents._onSwapInventory({ from: 6, to: 11 }, 'cP');
  assert.deepEqual(unit.statCalls, []);
  assert.deepEqual([unit._stats.itemIds[6], unit._stats.itemIds[11]], ['id', 'ic']);
});

test('swap: items without the backpack flag never change stats', () => {
  const a = makeItem('ia', 5, { bonus: { passive: { isDisabledInBackpack: false } } });
  const b = makeItem('ib', 6, { bonus: { passive: {} } });
  const unit = swapSetup([a, b], slots({ 5: 'ia', 6: 'ib' }));
  ServerNetworkEvents._onSwapInventory({ from: 5, to: 6 }, 'cP');
  assert.deepEqual(unit.statCalls, []);
});

test('move to empty slot: item disabled in backpack loses its stats going into the backpack', () => {
  const a = makeItem('ia', 5, disabledInBackpack());
  const unit = swapSetup([a], slots({ 5: 'ia' }));
  ServerNetworkEvents._onSwapInventory({ from: 5, to: 6 }, 'cP');
  assert.deepEqual(unit.statCalls, [['ia', true]]);
  assert.equal(unit._stats.itemIds[6], 'ia');
});

test('move to empty slot: item disabled in backpack regains its stats coming out of the backpack', () => {
  const a = makeItem('ia', 6, disabledInBackpack());
  const unit = swapSetup([a], slots({ 6: 'ia' }));
  ServerNetworkEvents._onSwapInventory({ from: 6, to: 5 }, 'cP');
  assert.deepEqual(unit.statCalls, [['ia']]);
  assert.equal(unit._stats.itemIds[5], 'ia');
});

test('move to empty slot: item disabled in backpack keeps its stats on the same side', () => {
  const a = makeItem('ia', 0, disabledInBackpack());
  let unit = swapSetup([a], slots({ 0: 'ia' }));
  ServerNetworkEvents._onSwapInventory({ from: 0, to: 5 }, 'cP');
  assert.deepEqual(unit.statCalls, []);
  const b = makeItem('ib', 6, disabledInBackpack());
  unit = swapSetup([b], slots({ 6: 'ib' }));
  ServerNetworkEvents._onSwapInventory({ from: 6, to: 11 }, 'cP');
  assert.deepEqual(unit.statCalls, []);
});

// ---- moderator checks (owner, invited user, admin, mod) ----

const modHandlers = {
  kick: (calls, t) => { ServerNetworkEvents._onKick('cT', 'cM'); return t.updated === true; },
  banUser: (calls) => { ServerNetworkEvents._onBanUser({ userId: 'victim', kickuserId: 'cT' }, 'cM'); return calls.banUser.length === 1; },
  banIp: (calls) => { ServerNetworkEvents._onBanIp({ gameId: 'g', kickuserId: 'cT' }, 'cM'); return calls.banIp.length === 1; },
  banChat: (calls) => { ServerNetworkEvents._onBanChat({ gameId: 'g', kickuserId: 'cT' }, 'cM'); return calls.banChat.length === 1; }
};

const roles = {
  owner: { stats: { userId: 'owner-x' }, invited: [{ user: 'someone' }], allowed: true },
  invited: { stats: { userId: 'uM' }, invited: [{ user: 'someone' }, { user: 'uM' }], allowed: true },
  admin: { stats: { userId: 'uM', isUserAdmin: true }, invited: [{ user: 'someone' }], allowed: true },
  mod: { stats: { userId: 'uM', isUserMod: true }, invited: [{ user: 'someone' }], allowed: true },
  plain: { stats: { userId: 'uM' }, invited: [{ user: 'someone' }, { user: 'other' }], allowed: false },
  plainNoInvites: { stats: { userId: 'uM' }, invited: [], allowed: false }
};

for (const [hName, run] of Object.entries(modHandlers)) {
  for (const [rName, role] of Object.entries(roles)) {
    test(`${hName} by ${rName} is ${role.allowed ? 'allowed' : 'refused'}`, () => {
      const m = makePlayer('M', 'cM', role.stats);
      const t = makePlayer('T', 'cT', { userId: 'victim', banChat: false });
      const calls = installIge({ M: m, T: t });
      global.ige.game.data.defaultData.invitedUsers = role.invited;
      global.ige.server.clients = { cT: { ip: '1.2.3.4', _id: 'victim' } };
      const acted = run(calls, t);
      assert.equal(acted, role.allowed);
      assert.equal(t.updated === true, role.allowed);
    });
  }
}

test('kick by a moderator marks the target as not joined', () => {
  const m = makePlayer('M', 'cM');
  const t = makePlayer('T', 'cT', { playerJoined: true });
  installIge({ M: m, T: t }, { mod: 'cM' });
  ServerNetworkEvents._onKick('cT', 'cM');
  assert.equal(t._stats.playerJoined, false);
});

// ---- mouse, dialogue, key input ----

function mousePlayer() {
  const unit = makeUnit([]);
  const p = playerWithUnit('P', 'cP', unit);
  p.control = { input: { mouse: { x: 0, y: 0 } } };
  installIge({ P: p });
  return p;
}

test('mouse moves far from the unit update the player mouse on either axis', () => {
  for (const pos of [[30, 5], [5, 30], [-21, 0], [0, -21], [21, 21]]) {
    const p = mousePlayer();
    ServerNetworkEvents._onPlayerMouseMoved(pos, 'cP');
    assert.deepEqual([p.control.input.mouse.x, p.control.input.mouse.y], pos);
  }
});

test('mouse moves right above the unit are ignored', () => {
  for (const pos of [[20, 20], [-20, 0], [0, 0], [10, -10]]) {
    const p = mousePlayer();
    ServerNetworkEvents._onPlayerMouseMoved(pos, 'cP');
    assert.deepEqual([p.control.input.mouse.x, p.control.input.mouse.y], [0, 0]);
  }
});

function dialoguePlayer(extra = {}) {
  const p = makePlayer('P', 'cP', Object.assign({ controlledBy: 'human', lastOpenedDialogue: 'd1', playerJoined: true }, extra));
  const calls = installIge({ P: p });
  calls.scripts = [];
  global.ige.script = { runScript: name => calls.scripts.push(name) };
  global.ige.game.data.dialogues = { d1: { options: { o1: { scriptName: 's1' } } } };
  return { p, calls };
}

test('dialogue submit for the open dialogue runs the option script', () => {
  const { p, calls } = dialoguePlayer();
  ServerNetworkEvents._onPlayerDialogueSubmit({ status: 'submitted', dialogue: 'd1', option: 'o1' }, 'cP');
  assert.deepEqual(calls.scripts, ['s1']);
  assert.equal(p._stats.lastOpenedDialogue, null);
});

test('dialogue submit for a dialogue that is not open is ignored', () => {
  const { calls } = dialoguePlayer({ lastOpenedDialogue: 'd2' });
  global.ige.game.data.dialogues.d2 = { options: {} };
  ServerNetworkEvents._onPlayerDialogueSubmit({ status: 'submitted', dialogue: 'd1', option: 'o1' }, 'cP');
  assert.deepEqual(calls.scripts, []);
});

test('dialogue submit from a player who has not joined is ignored', () => {
  const { p, calls } = dialoguePlayer({ playerJoined: false });
  ServerNetworkEvents._onPlayerDialogueSubmit({ status: 'submitted', dialogue: 'd1', option: 'o1' }, 'cP');
  assert.deepEqual(calls.scripts, []);
  assert.equal(p._stats.lastOpenedDialogue, 'd1');
});

test('key down is passed to the player controls', () => {
  const p = makePlayer('P', 'cP');
  const keys = [];
  p.control = { keyDown: (d, k) => keys.push(['down', d, k]), keyUp: (d, k) => keys.push(['up', d, k]) };
  installIge({ P: p });
  ServerNetworkEvents._onPlayerKeyDown({ device: 'key', key: 'w' }, 'cP');
  ServerNetworkEvents._onPlayerKeyUp({ device: 'key', key: 'w' }, 'cP');
  assert.deepEqual(keys, [['down', 'key', 'w'], ['up', 'key', 'w']]);
  assert.doesNotThrow(() => ServerNetworkEvents._onPlayerKeyDown({ device: 'key', key: 'w' }, 'nobody'));
});

// ---- second pass: boundary and value cases found by checking each mutant ----

test('duplicate IP refusal shows the login link message', () => {
  const { closed } = joinAsGuest({ number: 1 }, { dupPlayer: { getUnitCount: () => 6 } });
  assert.equal(closed[0], 'Duplicate IP detected. <br/>Please login to play the game <br/><a href="/?login=true" class="btn btn-primary">Login</a>');
});

test('trade accept hands over every offered item of the second player', () => {
  const x1 = makeItem('x1', 6);
  const y1 = makeItem('y1', 6);
  const y2 = makeItem('y2', 7);
  const unitA = tradeUnit([null, null, null, null, null, null, 'x1']);
  const unitB = tradeUnit([null, null, null, null, null, null, 'y1', 'y2']);
  const a = playerWithUnit('A', 'cA', unitA);
  const b = playerWithUnit('B', 'cB', unitB);
  a.tradingWith = 'B';
  b.tradingWith = 'A'; b.acceptTrading = true;
  installIge({ A: a, B: b, x1, y1, y2 });
  ServerNetworkEvents._onTrade({ type: 'accept', acceptedBy: 'A', acceptedFor: 'B' }, 'cA');
  assert.deepEqual(unitA.picked, ['y1', 'y2']);
  assert.deepEqual(unitB.dropped, [6, 7]);
});

test('moving an item to the first backpack slot counts as a backpack move', () => {
  // index 6 is slot 7, the first slot past inventorySize 6
  const a = makeItem('ia', 0, Object.assign({ controls: { permittedInventorySlots: [1], backpackAllowed: true } }, disabledInBackpack()));
  let unit = swapSetup([a], slots({ 0: 'ia' }));
  ServerNetworkEvents._onSwapInventory({ from: 0, to: 6 }, 'cP');
  assert.equal(unit._stats.itemIds[6], 'ia');
  assert.deepEqual(unit.statCalls, [['ia', true]]);
  const b = makeItem('ib', 6);
  unit = swapSetup([a, b], slots({ 0: 'ia', 6: 'ib' }));
  ServerNetworkEvents._onSwapInventory({ from: 0, to: 6 }, 'cP');
  assert.equal(unit._stats.itemIds[6], 'ia');
  assert.deepEqual(unit.statCalls, [['ia', true]]);
});

test('swap: disabled items moving between a front slot and the backpack change stats; inside the inventory they do not', () => {
  let a = makeItem('ia', 0, disabledInBackpack());
  let b = makeItem('ib', 8, disabledInBackpack());
  let unit = swapSetup([a, b], slots({ 0: 'ia', 8: 'ib' }));
  ServerNetworkEvents._onSwapInventory({ from: 0, to: 8 }, 'cP');
  assert.deepEqual(unit.statCalls, [['ia', true], ['ib']]);
  a = makeItem('ia', 0, disabledInBackpack());
  b = makeItem('ib', 3, disabledInBackpack());
  unit = swapSetup([a, b], slots({ 0: 'ia', 3: 'ib' }));
  ServerNetworkEvents._onSwapInventory({ from: 0, to: 3 }, 'cP');
  ServerNetworkEvents._onSwapInventory({ from: 3, to: 0 }, 'cP');
  assert.deepEqual(unit.statCalls, []);
});

test('move to empty slot: disabled item from a front slot changes stats only when entering the backpack', () => {
  const a = makeItem('ia', 0, disabledInBackpack());
  let unit = swapSetup([a], slots({ 0: 'ia' }));
  ServerNetworkEvents._onSwapInventory({ from: 0, to: 8 }, 'cP');
  assert.deepEqual(unit.statCalls, [['ia', true]]);
  unit = swapSetup([a], slots({ 0: 'ia' }));
  ServerNetworkEvents._onSwapInventory({ from: 0, to: 3 }, 'cP');
  assert.deepEqual(unit.statCalls, []);
});

test('swap: only an isDisabledInBackpack value of true changes stats', () => {
  for (const flag of [false, 2]) {
    const a = makeItem('ia', 5, { bonus: { passive: { isDisabledInBackpack: flag } } });
    const b = makeItem('ib', 6, { bonus: { passive: { isDisabledInBackpack: flag } } });
    let unit = swapSetup([a, b], slots({ 5: 'ia', 6: 'ib' }));
    ServerNetworkEvents._onSwapInventory({ from: 5, to: 6 }, 'cP');
    unit = swapSetup([a, b], slots({ 6: 'ia', 5: 'ib' }));
    ServerNetworkEvents._onSwapInventory({ from: 6, to: 5 }, 'cP');
    assert.deepEqual(unit.statCalls, [], `flag ${flag}`);
  }
});

test('swap: items with a bonus but no passive swap without errors or stat changes', () => {
  const a = makeItem('ia', 5, { bonus: {} });
  const b = makeItem('ib', 6, { bonus: {} });
  const unit = swapSetup([a, b], slots({ 5: 'ia', 6: 'ib' }));
  ServerNetworkEvents._onSwapInventory({ from: 5, to: 6 }, 'cP');
  assert.deepEqual(unit.statCalls, []);
  assert.deepEqual([unit._stats.itemIds[5], unit._stats.itemIds[6]], ['ib', 'ia']);
});

test('move to an empty slot beyond the total inventory size is refused', () => {
  const a = makeItem('ia', 0);
  const unit = swapSetup([a], slots({ 0: 'ia' }));
  ServerNetworkEvents._onSwapInventory({ from: 0, to: 13 }, 'cP');
  assert.equal(unit._stats.itemIds[13], undefined);
  assert.equal(unit._stats.itemIds[0], 'ia');
});

test('backpackAllowed of a non-true number does not permit a backpack move', () => {
  const a = makeItem('ia', 0, { controls: { permittedInventorySlots: [1], backpackAllowed: 2 } });
  let unit = swapSetup([a], slots({ 0: 'ia' }));
  ServerNetworkEvents._onSwapInventory({ from: 0, to: 7 }, 'cP');
  assert.equal(unit._stats.itemIds[7], null);
  const b = makeItem('ib', 7);
  unit = swapSetup([a, b], slots({ 0: 'ia', 7: 'ib' }));
  ServerNetworkEvents._onSwapInventory({ from: 0, to: 7 }, 'cP');
  assert.equal(unit._stats.itemIds[7], 'ib');
});

for (const [hName, run] of Object.entries(modHandlers)) {
  test(`${hName} by a plain user is refused even when other invited user ids sort after theirs`, () => {
    const m = makePlayer('M', 'cM', { userId: 'uM' });
    const t = makePlayer('T', 'cT', { userId: 'victim', banChat: false });
    const calls = installIge({ M: m, T: t });
    global.ige.game.data.defaultData.invitedUsers = [{ user: 'zzz' }];
    global.ige.server.clients = { cT: { ip: '1.2.3.4', _id: 'victim' } };
    assert.equal(run(calls, t), false);
    assert.equal(t.updated, undefined);
  });
}

test('mouse moves are ignored when the player has no selected unit', () => {
  const p = makePlayer('P', 'cP');
  p.control = { input: { mouse: { x: 0, y: 0 } } };
  installIge({ P: p });
  ServerNetworkEvents._onPlayerMouseMoved([100, 100], 'cP');
  assert.deepEqual([p.control.input.mouse.x, p.control.input.mouse.y], [0, 0]);
});

test('dialogue submit for a dialogue that sorts after the open one is ignored', () => {
  const { p, calls } = dialoguePlayer({ lastOpenedDialogue: 'd1' });
  global.ige.game.data.dialogues.d2 = { options: { o1: { scriptName: 's2' } } };
  ServerNetworkEvents._onPlayerDialogueSubmit({ status: 'submitted', dialogue: 'd2', option: 'o1' }, 'cP');
  assert.deepEqual(calls.scripts, []);
  assert.equal(p._stats.lastOpenedDialogue, 'd1');
});

// ---- buy item / buy unit / equip skin / kick edge cases / join guards ----

function unitSpy(unit, method) {
  unit[method + 'Calls'] = [];
  unit[method] = (...args) => { unit[method + 'Calls'].push(args); };
  return unit;
}

test('buy item asks the selected unit of the sender to buy that item id', () => {
  const mine = unitSpy(makeUnit([]), 'buyItem');
  const other = unitSpy(makeUnit([]), 'buyItem');
  installIge({ P: playerWithUnit('P', 'cP', mine), O: playerWithUnit('O', 'cO', other) });
  ServerNetworkEvents._onBuyItem('sword-1', 'cP');
  assert.deepEqual(mine.buyItemCalls, [['sword-1']]);
  assert.deepEqual(other.buyItemCalls, []);
});

test('buy item does nothing when the sender has no player or no selected unit', () => {
  const unit = unitSpy(makeUnit([]), 'buyItem');
  const noUnit = makePlayer('N', 'cN');
  installIge({ P: playerWithUnit('P', 'cP', unit), N: noUnit });
  ServerNetworkEvents._onBuyItem('sword-1', 'cUnknown');
  ServerNetworkEvents._onBuyItem('sword-1', 'cN');
  assert.deepEqual(unit.buyItemCalls, []);
});

test('buy unit asks the selected unit of the sender to buy that unit id', () => {
  const mine = unitSpy(makeUnit([]), 'buyUnit');
  const other = unitSpy(makeUnit([]), 'buyUnit');
  installIge({ P: playerWithUnit('P', 'cP', mine), O: playerWithUnit('O', 'cO', other) });
  ServerNetworkEvents._onBuyUnit('tank-7', 'cP');
  assert.deepEqual(mine.buyUnitCalls, [['tank-7']]);
  assert.deepEqual(other.buyUnitCalls, []);
});

test('buy unit does nothing when the sender has no player or no selected unit', () => {
  const unit = unitSpy(makeUnit([]), 'buyUnit');
  installIge({ P: playerWithUnit('P', 'cP', unit), N: makePlayer('N', 'cN') });
  ServerNetworkEvents._onBuyUnit('tank-7', 'cUnknown');
  ServerNetworkEvents._onBuyUnit('tank-7', 'cN');
  assert.deepEqual(unit.buyUnitCalls, []);
});

test('equip skin passes the purchasable to the selected unit of the sender', () => {
  const mine = unitSpy(makeUnit([]), 'equipSkin');
  const other = unitSpy(makeUnit([]), 'equipSkin');
  installIge({ P: playerWithUnit('P', 'cP', mine), O: playerWithUnit('O', 'cO', other) });
  const purchasable = { _id: 'skin-red', target: { entityType: 'unit' } };
  ServerNetworkEvents._onEquipSkin(purchasable, 'cP');
  assert.equal(mine.equipSkinCalls.length, 1);
  assert.equal(mine.equipSkinCalls[0][0], purchasable);
  assert.deepEqual(other.equipSkinCalls, []);
});

test('equip skin does nothing when the sender has no player or no selected unit', () => {
  const unit = unitSpy(makeUnit([]), 'equipSkin');
  installIge({ P: playerWithUnit('P', 'cP', unit), N: makePlayer('N', 'cN') });
  ServerNetworkEvents._onEquipSkin({ _id: 'skin-red' }, 'cUnknown');
  ServerNetworkEvents._onEquipSkin({ _id: 'skin-red' }, 'cN');
  assert.deepEqual(unit.equipSkinCalls, []);
});

test('kick by a moderator only marks the targeted client as not joined', () => {
  const m = makePlayer('M', 'cM', { playerJoined: true });
  const t = makePlayer('T', 'cT', { playerJoined: true });
  const bystander = makePlayer('B', 'cB', { playerJoined: true });
  installIge({ M: m, T: t, B: bystander }, { mod: 'cM' });
  ServerNetworkEvents._onKick('cT', 'cM');
  assert.equal(t._stats.playerJoined, false);
  assert.equal(bystander._stats.playerJoined, true);
  assert.equal(bystander.updated, undefined);
  assert.equal(m._stats.playerJoined, true);
  assert.equal(m.updated, undefined);
});

test('kick by a moderator of a client id that is not in the game changes nobody', () => {
  const m = makePlayer('M', 'cM', { playerJoined: true });
  const t = makePlayer('T', 'cT', { playerJoined: true });
  installIge({ M: m, T: t }, { mod: 'cM' });
  ServerNetworkEvents._onKick('cGhost', 'cM');
  assert.equal(t._stats.playerJoined, true);
  assert.equal(t.updated, undefined);
  assert.equal(m.updated, undefined);
});

test('kick from a client with no player is ignored even when the target exists', () => {
  const t = makePlayer('T', 'cT', { playerJoined: true });
  installIge({ T: t });
  global.ige.game.data.defaultData.owner = 'uT';
  ServerNetworkEvents._onKick('cT', 'cNobody');
  assert.equal(t._stats.playerJoined, true);
  assert.equal(t.updated, undefined);
});

function runJoin(data, setup) {
  const env = installJoin();
  const emitted = [];
  global.ige.clusterClient.emit = (...args) => emitted.push(args);
  global.ige.game.getPlayerByUserId = () => undefined;
  setup(env);
  const savedEnv = process.env.ENV;
  const savedLog = console.log;
  delete process.env.ENV;
  console.log = () => {};
  try {
    ServerNetworkEvents._onJoinGame(data, 'cJ');
  } finally {
    console.log = savedLog;
    if (savedEnv === undefined) delete process.env.ENV; else process.env.ENV = savedEnv;
  }
  return Object.assign(env, { emitted });
}

test('join from a restricted IP is disconnected and no player is created', () => {
  const { calls, closed, created } = runJoin({ number: 1 }, () => {
    global.ige.game.data.defaultData.banIps = [{ ip: '1.1.1.1' }, { ip: '9.9.9.9' }];
  });
  assert.deepEqual(closed, ['Restricted IP detected.']);
  const disc = calls.send.filter(s => s.type === 'clientDisconnect');
  assert.equal(disc.length, 1);
  assert.equal(disc[0].data.reason, 'Restricted IP detected.');
  assert.equal(disc[0].data.clientId, 'cJ');
  assert.equal(created.length, 0);
});

test('join from an IP that is not in the ban list creates the guest player', () => {
  const { closed, created } = runJoin({ number: 1 }, () => {
    global.ige.game.data.defaultData.banIps = [{ ip: '1.1.1.1' }];
  });
  assert.deepEqual(closed, []);
  assert.equal(created.length, 1);
  assert.equal(created[0].joined, true);
});

test('logged-in join whose id differs from the socket token closes the socket', () => {
  const { closed, emitted } = runJoin({ _id: 'user-1' }, () => {
    global.ige.network._socketById.cJ._token = { userId: 'user-2' };
  });
  assert.ok(closed.includes('Unauthenticated user joining the game'));
  assert.ok(emitted.some(e => e[0] === 'request-user-data'));
});

test('logged-in join whose id matches the socket token is not closed and requests user data', () => {
  const { closed, emitted, created } = runJoin({ _id: 'user-1' }, () => {
    global.ige.network._socketById.cJ._token = { userId: 'user-1' };
  });
  assert.deepEqual(closed, []);
  assert.equal(global.ige.server.clients.cJ._id, 'user-1');
  assert.equal(emitted.length, 1);
  assert.equal(emitted[0][0], 'request-user-data');
  assert.equal(emitted[0][1]._id, 'user-1');
  assert.equal(emitted[0][1].ipAddress, '9.9.9.9');
  assert.equal(created.length, 0);
});

// ---- review fixes: trade pairing and hijack protection ----
test('trade accept is refused when the two players are not trading with each other', () => {
  const x = playerWithUnit('X', 'cX', makeUnit(['ix', null, null, null, null, null]));
  const y = playerWithUnit('Y', 'cY', makeUnit(['iy', null, null, null, null, null]));
  const z = makePlayer('Z', 'cZ');
  x.tradingWith = 'Y';
  x.isTrading = true;
  y.tradingWith = 'Z';
  y.isTrading = true;
  y.acceptTrading = true;
  const calls = installIge({ X: x, Y: y, Z: z, ix: makeItem('ix', 0), iy: makeItem('iy', 0) });
  ServerNetworkEvents._onTrade({ type: 'accept', acceptedBy: 'X', acceptedFor: 'Y' }, 'cX');
  assert.equal(calls.send.filter(c => c.data && c.data.type === 'success').length, 0);
  assert.equal(x.acceptTrading, undefined);
  assert.equal(y.getSelectedUnit()._stats.itemIds[0], 'iy');
  assert.equal(x.getSelectedUnit()._stats.itemIds[0], 'ix');
});

test('trade start cannot take over a player who is already trading with someone else', () => {
  const a = makePlayer('A', 'cA');
  const b = makePlayer('B', 'cB');
  const c = makePlayer('C', 'cC');
  a.isTrading = true; a.tradingWith = 'C';
  c.isTrading = true; c.tradingWith = 'A';
  const calls = installIge({ A: a, B: b, C: c });
  ServerNetworkEvents._onTrade({ type: 'start', requestedBy: 'A', acceptedBy: 'B' }, 'cB');
  assert.equal(calls.send.length, 0);
  assert.equal(a.tradingWith, 'C');
  assert.equal(b.isTrading, undefined);
});
