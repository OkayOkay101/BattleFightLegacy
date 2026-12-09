const test = require('node:test');
const assert = require('node:assert/strict');

// SoundComponent is a browser global-style class: stub only the globals it touches.
global.IgeEntity = { extend(definition) { return definition; } };
global.AudioSettings = require('../src/gameClasses/components/AudioSettings');
const SoundComponent = require('../src/gameClasses/components/SoundComponent');

function memoryStorage(initial = {}) {
  const values = new Map(Object.entries(initial));
  const sets = [];
  return {
    values,
    sets,
    getItem(key) { return values.has(key) ? values.get(key) : null; },
    setItem(key, value) { sets.push([key, String(value)]); values.set(key, String(value)); }
  };
}

function fakeAudio() {
  const el = {
    src: '', volume: 1, loop: false, paused: true, ended: false, currentTime: 0,
    calls: [],
    play() { el.calls.push('play'); el.paused = false; return Promise.resolve(); },
    pause() { el.calls.push('pause'); el.paused = true; },
    load() { el.calls.push('load'); },
    addEventListener() {},
    remove() {}
  };
  return el;
}

function fakeElement(tag) {
  if (tag === 'audio') return fakeAudio();
  const listeners = {};
  const attrs = {};
  return {
    tag, style: {}, value: '', textContent: '', listeners, attrs,
    setAttribute(k, v) { attrs[k] = v; },
    addEventListener(type, fn) { (listeners[type] = listeners[type] || []).push(fn); },
    blur() {}
  };
}

function fakeDocument() {
  const listeners = {};
  const byId = {};
  const created = [];
  const appended = [];
  return {
    listeners, byId, created, appended,
    body: { appendChild(el) { appended.push(el); if (el.id) byId[el.id] = el; } },
    getElementById(id) { return byId[id] || null; },
    createElement(tag) { const el = fakeElement(tag); created.push(el); return el; },
    addEventListener(type, fn) { (listeners[type] = listeners[type] || []).push(fn); },
    dispatchEvent(event) { (listeners[event.type] || []).slice().forEach((fn) => fn(event)); }
  };
}

function fakeJQuery() {
  const handlers = {};
  const classes = {};
  const $ = (selector) => {
    const api = {
      on(type, fn) { handlers[selector + ':' + type] = fn; return api; },
      addClass(c) { (classes[selector] = classes[selector] || new Set()).add(c); return api; },
      removeClass(c) { (classes[selector] = classes[selector] || new Set()).delete(c); return api; }
    };
    return api;
  };
  $.handlers = handlers;
  $.classes = classes;
  return $;
}

function setup({ storage = {}, settings, isClient = true } = {}) {
  global.localStorage = memoryStorage(storage);
  global.document = fakeDocument();
  global.$ = fakeJQuery();
  global.ige = {
    isClient,
    game: { data: { settings } },
    pixi: { viewport: { getVisibleBounds: () => ({ x: 0, y: 0, width: 0, height: 0 }) } }
  };
  const component = Object.create(SoundComponent);
  component.musicFiles = [];
  component.preLoadedSounds = {};
  component.preLoadedMusic = {};
  return component;
}

function init(opts) {
  const c = setup(opts);
  c.init();
  return c;
}

function hasClass(selector, cls) {
  return Boolean(global.$.classes[selector] && global.$.classes[selector].has(cls));
}

// ---- init: saved on/off settings (line 14, 21) ----

test('init with no saved sound setting stores sound=on and marks the on button', () => {
  init();
  assert.equal(localStorage.getItem('sound'), 'on');
  assert.ok(hasClass('#sound-on', 'btn-success'));
  assert.ok(hasClass('#sound-off', 'btn-light'));
});

test('init with saved sound=on keeps it on and marks the on button', () => {
  init({ storage: { sound: 'on', music: 'on' } });
  assert.deepEqual(localStorage.sets.filter(([k]) => k === 'sound'), [['sound', 'on']]);
  assert.ok(hasClass('#sound-on', 'btn-success'));
});

test('init with saved sound=off keeps it off and marks the off button', () => {
  init({ storage: { sound: 'off', music: 'on' } });
  assert.equal(localStorage.getItem('sound'), 'off');
  assert.ok(hasClass('#sound-off', 'btn-success'));
  assert.ok(!hasClass('#sound-on', 'btn-success'));
});

test('init with no saved music setting stores music=on and marks the on button', () => {
  init({ storage: { sound: 'on' } });
  assert.equal(localStorage.getItem('music'), 'on');
  assert.ok(hasClass('#music-on', 'btn-success'));
});

test('init with saved music=on marks the music on button', () => {
  init({ storage: { sound: 'on', music: 'on' } });
  assert.deepEqual(localStorage.sets.filter(([k]) => k === 'music'), [['music', 'on']]);
  assert.ok(hasClass('#music-on', 'btn-success'));
});

test('init with saved music=off keeps it off and marks the off button', () => {
  init({ storage: { sound: 'on', music: 'off' } });
  assert.equal(localStorage.getItem('music'), 'off');
  assert.ok(hasClass('#music-off', 'btn-success'));
  assert.ok(!hasClass('#music-on', 'btn-success'));
});

test('init does nothing on the server', () => {
  const c = setup({ isClient: false });
  c.init();
  assert.equal(localStorage.sets.length, 0);
  assert.equal(document.appended.length, 0);
});

// ---- jQuery button handlers (line 39) ----

test('clicking #sound-off stores sound=off and marks the off button', () => {
  init({ storage: { sound: 'on', music: 'on' } });
  $.handlers['#sound-off:click']();
  assert.equal(localStorage.getItem('sound'), 'off');
  assert.ok(hasClass('#sound-off', 'btn-success'));
});

test('clicking #sound-on stores sound=on', () => {
  init({ storage: { sound: 'off', music: 'on' } });
  $.handlers['#sound-on:click']();
  assert.equal(localStorage.getItem('sound'), 'on');
});

test('clicking #music-off stores music=off and stops current music', () => {
  const c = init({ storage: { sound: 'on', music: 'on' } });
  const track = fakeAudio();
  track.paused = false;
  track.currentTime = 12;
  c.musicCurrentlyPlaying = track;
  $.handlers['#music-off:click']();
  assert.equal(localStorage.getItem('music'), 'off');
  assert.equal(track.paused, true);
  assert.equal(track.currentTime, 0);
});

test('clicking #music-on stores music=on and restarts current music', () => {
  const c = init({ storage: { sound: 'on', music: 'off' } });
  const track = fakeAudio();
  c.musicCurrentlyPlaying = track;
  $.handlers['#music-on:click']();
  assert.equal(localStorage.getItem('music'), 'on');
  assert.ok(track.calls.includes('play'));
});

// ---- toggleButton (line 224) ----

test('toggleButton off marks the off button as success and the on button as light', () => {
  const c = setup();
  c.toggleButton('sound', 'off');
  assert.ok(hasClass('#sound-off', 'btn-success'));
  assert.ok(!hasClass('#sound-off', 'btn-light'));
  assert.ok(hasClass('#sound-on', 'btn-light'));
  assert.ok(!hasClass('#sound-on', 'btn-success'));
});

test('toggleButton on marks the on button as success and the off button as light', () => {
  const c = setup();
  c.toggleButton('music', 'on');
  assert.ok(hasClass('#music-on', 'btn-success'));
  assert.ok(hasClass('#music-off', 'btn-light'));
  assert.ok(!hasClass('#music-off', 'btn-success'));
});

// ---- mountMuteButton (line 66, 79) ----

test('mountMuteButton adds the mute button and the music slider when absent', () => {
  const c = setup({ storage: { sound: 'on', music: 'on', 'music-volume': '40' } });
  c.mountMuteButton();
  const button = document.getElementById('audio-mute-toggle');
  assert.ok(button);
  assert.equal(button.attrs['aria-pressed'], 'false');
  assert.equal(document.getElementById('audio-ingame-music').value, '40');
});

test('mountMuteButton does not mount a second button when one exists', () => {
  const c = setup();
  document.byId['audio-mute-toggle'] = fakeElement('button');
  c.mountMuteButton();
  assert.equal(document.appended.length, 0);
});

test('mountMuteButton is a no-op without a document', () => {
  const c = setup();
  const saved = global.document;
  delete global.document;
  try {
    assert.doesNotThrow(() => c.mountMuteButton());
  } finally {
    global.document = saved;
  }
});

test('clicking the mute button mutes when unmuted, then unmutes', () => {
  const c = setup({ storage: { sound: 'on', music: 'on' } });
  c.mountMuteButton();
  const button = document.getElementById('audio-mute-toggle');
  button.listeners.click[0]();
  assert.equal(localStorage.getItem('sound'), 'off');
  assert.equal(localStorage.getItem('music'), 'off');
  assert.equal(button.attrs['aria-pressed'], 'true');
  button.listeners.click[0]();
  assert.equal(localStorage.getItem('sound'), 'on');
  assert.equal(localStorage.getItem('music'), 'on');
  assert.equal(button.attrs['aria-pressed'], 'false');
});

test('the in-game slider writes the music percent', () => {
  const c = setup({ storage: { sound: 'on', music: 'on' } });
  c.mountMuteButton();
  const slider = document.getElementById('audio-ingame-music');
  slider.value = '25';
  slider.listeners.input[0]();
  assert.equal(localStorage.getItem('music-volume'), '25');
});

// ---- applyAudioSettings ----

test('applyAudioSettings scales the track and pauses it when music is off', () => {
  const c = setup({ storage: { sound: 'on', music: 'off', 'music-volume': '50' } });
  const track = fakeAudio();
  track.paused = false;
  track.__baseVolume = 0.8;
  c.musicCurrentlyPlaying = track;
  c.applyAudioSettings();
  assert.equal(track.volume, 0.4);
  assert.equal(track.paused, true);
});

test('applyAudioSettings resumes a paused track when music is audible', () => {
  const c = setup({ storage: { sound: 'on', music: 'on' } });
  const track = fakeAudio();
  track.__baseVolume = 1;
  c.musicCurrentlyPlaying = track;
  c.applyAudioSettings();
  assert.ok(track.calls.includes('play'));
});

// ---- looping sounds (line 145, 152) ----

test('applyLoopingSounds without tracked sounds does nothing', () => {
  const c = setup({ storage: { sound: 'on' } });
  assert.doesNotThrow(() => c.applyLoopingSounds());
  assert.equal(c.loopingSounds, undefined);
});

test('applyLoopingSounds rescales tracked looping sounds by the sound percent', () => {
  const c = setup({ storage: { sound: 'on', 'sound-volume': '50' } });
  const s = fakeAudio();
  s.paused = false;
  s.__baseVolume = 0.6;
  c.loopingSounds = [s];
  c.applyLoopingSounds();
  assert.equal(s.volume, 0.3);
  assert.equal(s.paused, false);
  assert.equal(s.__pausedBySound, undefined);
});

test('applyLoopingSounds drops ended sounds', () => {
  const c = setup({ storage: { sound: 'on' } });
  const s = fakeAudio();
  s.ended = true;
  c.loopingSounds = [s];
  c.applyLoopingSounds();
  assert.deepEqual(c.loopingSounds, []);
});

test('applyLoopingSounds pauses a playing loop when sound is off', () => {
  const c = setup({ storage: { sound: 'off' } });
  const s = fakeAudio();
  s.paused = false;
  s.__baseVolume = 0.5;
  c.loopingSounds = [s];
  c.applyLoopingSounds();
  assert.equal(s.volume, 0);
  assert.equal(s.paused, true);
  assert.equal(s.__pausedBySound, true);
});

test('applyLoopingSounds leaves an already paused loop alone when sound is off', () => {
  const c = setup({ storage: { sound: 'off' } });
  const s = fakeAudio();
  s.__baseVolume = 0.5;
  c.loopingSounds = [s];
  c.applyLoopingSounds();
  assert.deepEqual(s.calls, []);
  assert.equal(s.__pausedBySound, undefined);
});

test('applyLoopingSounds resumes only loops it paused itself', () => {
  const c = setup({ storage: { sound: 'on' } });
  const mine = fakeAudio();
  mine.__baseVolume = 0.5;
  mine.__pausedBySound = true;
  const other = fakeAudio();
  other.__baseVolume = 0.5;
  c.loopingSounds = [mine, other];
  c.applyLoopingSounds();
  assert.ok(mine.calls.includes('play'));
  assert.equal(mine.__pausedBySound, false);
  assert.deepEqual(other.calls, []);
});

// ---- menu controls (line 188, 198) ----

function menuElements(storage) {
  const c = setup({ storage });
  for (const id of ['menu-sound-volume', 'menu-music-volume', 'menu-sound-volume-value', 'menu-music-volume-value', 'menu-audio-mute']) {
    document.byId[id] = fakeElement('div');
    document.byId[id].id = id;
  }
  c.mountMenuAudioControls();
  return c;
}

test('menu sound slider input writes the sound percent and label', () => {
  menuElements({ sound: 'on', music: 'on' });
  const target = document.byId['menu-sound-volume'];
  target.value = '30';
  document.dispatchEvent({ type: 'input', target });
  assert.equal(localStorage.getItem('sound-volume'), '30');
  assert.equal(document.byId['menu-sound-volume-value'].textContent, '30');
});

test('menu music slider input writes the music percent', () => {
  menuElements({ sound: 'on', music: 'on' });
  const target = document.byId['menu-music-volume'];
  target.value = '70';
  document.dispatchEvent({ type: 'input', target });
  assert.equal(localStorage.getItem('music-volume'), '70');
  assert.equal(localStorage.getItem('sound-volume'), null);
});

test('menu input events from other or missing targets are ignored', () => {
  menuElements({ sound: 'on', music: 'on' });
  assert.doesNotThrow(() => document.dispatchEvent({ type: 'input', target: null }));
  document.dispatchEvent({ type: 'input', target: { id: 'other', value: '5' } });
  assert.equal(localStorage.getItem('sound-volume'), null);
  assert.equal(localStorage.getItem('music-volume'), null);
});

test('clicking inside the menu mute toggles mute and syncs its label', () => {
  menuElements({ sound: 'on', music: 'on' });
  const mute = document.byId['menu-audio-mute'];
  const target = { closest: (sel) => (sel === '#menu-audio-mute' ? mute : null) };
  document.dispatchEvent({ type: 'click', target });
  assert.equal(localStorage.getItem('sound'), 'off');
  assert.equal(localStorage.getItem('music'), 'off');
  assert.equal(mute.attrs['aria-pressed'], 'true');
});

test('menu clicks outside mute, without closest, or without target are ignored', () => {
  menuElements({ sound: 'on', music: 'on' });
  assert.doesNotThrow(() => document.dispatchEvent({ type: 'click', target: null }));
  assert.doesNotThrow(() => document.dispatchEvent({ type: 'click', target: {} }));
  document.dispatchEvent({ type: 'click', target: { closest: () => null } });
  assert.equal(localStorage.getItem('sound'), 'on');
  assert.equal(localStorage.getItem('music'), 'on');
});

test('menu sync fills slider values and labels from storage', () => {
  menuElements({ sound: 'on', music: 'on', 'sound-volume': '20', 'music-volume': '60' });
  assert.equal(document.byId['menu-sound-volume'].value, '20');
  assert.equal(document.byId['menu-music-volume-value'].textContent, '60');
});

// ---- spatial volume (line 268) ----

test('without camera settings sounds are heard within 500 units', () => {
  const c = setup({ settings: undefined });
  assert.equal(c.getSpatialVolume({ x: 400, y: 0 }, 100), (500 - 400) / 500);
  assert.equal(c.getSpatialVolume({ x: 500, y: 0 }, 100), 0);
});

test('camera zoom default sets the hearing distance to zoom * 1.5', () => {
  const c = setup({ settings: { camera: { zoom: { default: 200 } } } });
  assert.equal(c.getSpatialVolume({ x: 400, y: 0 }, 100), 0);
  assert.equal(c.getSpatialVolume({ x: 150, y: 0 }, 100), (300 - 150) / 300);
});

test('partial camera settings fall back to 500', () => {
  for (const settings of [{}, { camera: {} }, { camera: { zoom: {} } }, { camera: { zoom: { default: 0 } } }]) {
    const c = setup({ settings });
    assert.equal(c.getSpatialVolume({ x: 400, y: 0 }, 100), (500 - 400) / 500);
  }
});

test('spatial volume defaults the source volume to 55%', () => {
  const c = setup({ settings: undefined });
  assert.equal(c.getSpatialVolume({ x: 0, y: 0 }), 0.55);
});

test('getVolume applies the saved sound percent', () => {
  const c = setup({ storage: { 'sound-volume': '50' }, settings: undefined });
  assert.equal(c.getVolume({ x: 0, y: 0 }, 100), 0.5);
});

// ---- playSound (line 298) ----

test('playSound does nothing while sound is off', () => {
  const c = setup({ storage: { sound: 'off' } });
  c.playSound({ file: 'a.mp3', volume: 50 }, null, 'k');
  assert.equal(document.created.length, 0);
});

test('playSound reuses the preloaded element when its src matches', () => {
  const c = setup({ storage: { sound: 'on', 'sound-volume': '50' } });
  const pre = fakeAudio();
  pre.src = 'a.mp3';
  c.preLoadedSounds.k = pre;
  c.playSound({ file: 'a.mp3', volume: 80 }, null, 'k');
  assert.equal(document.created.length, 0);
  assert.ok(pre.calls.includes('play'));
  assert.equal(pre.volume, 0.4);
  assert.equal(pre.loop, false);
});

test('playSound restarts a preloaded element that is already playing', () => {
  const c = setup({ storage: { sound: 'on' } });
  const pre = fakeAudio();
  pre.src = 'a.mp3';
  pre.paused = false;
  pre.currentTime = 3;
  c.preLoadedSounds.k = pre;
  c.playSound({ file: 'a.mp3', volume: 80 }, null, 'k');
  assert.deepEqual(pre.calls, ['pause', 'play']);
  assert.equal(pre.currentTime, 0);
});

test('playSound creates a new element when the preloaded src differs', () => {
  const c = setup({ storage: { sound: 'on' } });
  const pre = fakeAudio();
  pre.src = 'other.mp3';
  c.preLoadedSounds.k = pre;
  c.playSound({ file: 'a.mp3', volume: 80 }, null, 'k');
  assert.deepEqual(pre.calls, []);
  assert.equal(document.created.length, 1);
  assert.equal(document.created[0].src, 'a.mp3');
  assert.ok(document.created[0].calls.includes('play'));
});

test('playSound creates a new element when nothing is preloaded', () => {
  const c = setup({ storage: { sound: 'on' } });
  c.playSound({ file: 'a.mp3', volume: 80 }, null, 'k');
  assert.equal(document.created.length, 1);
});

test('playSound with repeat returns and tracks the looping element', () => {
  const c = setup({ storage: { sound: 'on' } });
  const el = c.playSound({ file: 'a.mp3', volume: 80 }, null, 'k', true);
  assert.equal(el, document.created[0]);
  assert.equal(el.loop, true);
  assert.deepEqual(c.loopingSounds, [el]);
  assert.equal(el.__baseVolume, 0.8);
});

test('playSound with repeat returns the preloaded element', () => {
  const c = setup({ storage: { sound: 'on' } });
  const pre = fakeAudio();
  pre.src = 'a.mp3';
  c.preLoadedSounds.k = pre;
  assert.equal(c.playSound({ file: 'a.mp3', volume: 80 }, null, 'k', true), pre);
  assert.equal(pre.loop, true);
});

// ---- playMusic (line 344, 367) ----

function preloadMusic(c, key, src) {
  const pre = fakeAudio();
  pre.src = src;
  c.preLoadedMusic[key] = pre;
  return pre;
}

test('playMusic scales the track volume by the saved music percent', () => {
  const c = setup({ storage: { music: 'on', 'music-volume': '50' } });
  const pre = preloadMusic(c, 'm', 'song.mp3');
  c.playMusic({ file: 'song.mp3', volume: 80 }, undefined, true, 'm');
  assert.equal(pre.volume, 0.4);
  assert.equal(pre.loop, true);
  assert.equal(pre.__baseVolume, 0.8);
  assert.equal(c.musicCurrentlyPlaying, pre);
  assert.ok(pre.calls.includes('play'));
});

test('playMusic uses full music percent when none is saved', () => {
  const c = setup({ storage: { music: 'on' } });
  const pre = preloadMusic(c, 'm', 'song.mp3');
  c.playMusic({ file: 'song.mp3', volume: 80 }, undefined, false, 'm');
  assert.equal(pre.volume, 0.8);
});

test('playMusic stops the music that was already playing', () => {
  const c = setup({ storage: { music: 'on' } });
  const previous = fakeAudio();
  previous.paused = false;
  previous.currentTime = 9;
  c.musicCurrentlyPlaying = previous;
  preloadMusic(c, 'm', 'song.mp3');
  c.playMusic({ file: 'song.mp3', volume: 80 }, undefined, false, 'm');
  assert.equal(previous.paused, true);
  assert.equal(previous.currentTime, 0);
});

test('playMusic with no previous track does not stop anything', () => {
  const c = setup({ storage: { music: 'on' } });
  const pre = preloadMusic(c, 'm', 'song.mp3');
  c.playMusic({ file: 'song.mp3', volume: 80 }, 5, false, 'm');
  assert.deepEqual(pre.calls, ['play']);
  assert.equal(pre.currentTime, 5);
});

test('playMusic does not play while music is off', () => {
  const c = setup({ storage: { music: 'off' } });
  const pre = preloadMusic(c, 'm', 'song.mp3');
  c.playMusic({ file: 'song.mp3', volume: 80 }, undefined, false, 'm');
  assert.equal(c.musicCurrentlyPlaying, pre);
  assert.deepEqual(pre.calls, []);
});

test('playMusic creates a new element when the preloaded src differs', () => {
  const c = setup({ storage: { music: 'on', 'music-volume': '50' } });
  preloadMusic(c, 'm', 'other.mp3');
  c.playMusic({ file: 'song.mp3', volume: 60 }, undefined, true, 'm');
  const el = document.created[0];
  assert.equal(c.musicCurrentlyPlaying, el);
  assert.equal(el.volume, 0.3);
  assert.equal(el.loop, true);
});

// ---- updateMusicVolume (line 410) ----

test('updateMusicVolume scales the original volume by the percent', () => {
  const c = setup();
  const track = fakeAudio();
  track.originalVolume = 0.8;
  c.musicCurrentlyPlaying = track;
  c.updateMusicVolume(50);
  assert.equal(track.volume, 0.4);
});

test('updateMusicVolume caps the volume at 1', () => {
  const c = setup();
  const track = fakeAudio();
  track.originalVolume = 1;
  c.musicCurrentlyPlaying = track;
  c.updateMusicVolume(150);
  assert.equal(track.volume, 1);
});

// ---- stop helpers ----

test('stopSound pauses and rewinds the preloaded sound', () => {
  const c = setup();
  const pre = fakeAudio();
  pre.paused = false;
  pre.currentTime = 2;
  c.preLoadedSounds.k = pre;
  c.stopSound({}, 'k');
  assert.equal(pre.paused, true);
  assert.equal(pre.currentTime, 0);
});

// ---- mutation gate: line 224 else-branch starts from the "on" state ----

function assertOffState(type) {
  assert.ok(hasClass(`#${type}-off`, 'btn-success'), `#${type}-off should be btn-success`);
  assert.ok(!hasClass(`#${type}-off`, 'btn-light'), `#${type}-off should drop btn-light`);
  assert.ok(hasClass(`#${type}-on`, 'btn-light'), `#${type}-on should be btn-light`);
  assert.ok(!hasClass(`#${type}-on`, 'btn-success'), `#${type}-on should drop btn-success`);
}

test('toggleButton off after on swaps both buttons for sound and music', () => {
  const c = setup();
  for (const type of ['sound', 'music']) {
    c.toggleButton(type, 'on');
    assert.ok(hasClass(`#${type}-off`, 'btn-light'));
    assert.ok(hasClass(`#${type}-on`, 'btn-success'));
    c.toggleButton(type, 'off');
    assert.deepEqual([...global.$.classes[`#${type}-off`]], ['btn-success']);
    assert.deepEqual([...global.$.classes[`#${type}-on`]], ['btn-light']);
    assertOffState(type);
  }
});

test('setting sound=off from the on state leaves the off button success, not light', () => {
  init({ storage: { sound: 'on', music: 'on' } });
  $.handlers['#sound-off:click']();
  assert.equal(localStorage.getItem('sound'), 'off');
  assertOffState('sound');
});

test('setting music=off from the on state leaves the off button success, not light', () => {
  init({ storage: { sound: 'on', music: 'on' } });
  $.handlers['#music-off:click']();
  assert.equal(localStorage.getItem('music'), 'off');
  assertOffState('music');
});

// ---- mutation gate: line 145 guard with localStorage undefined ----

test('applyLoopingSounds without localStorage leaves tracked loops untouched', () => {
  const c = setup({ storage: { sound: 'off' } });
  const playing = fakeAudio();
  playing.paused = false;
  playing.volume = 0.7;
  playing.__baseVolume = 0.5;
  const ended = fakeAudio();
  ended.ended = true;
  const list = [playing, ended];
  c.loopingSounds = list;
  const saved = global.localStorage;
  delete global.localStorage;
  try {
    assert.equal(typeof localStorage, 'undefined');
    assert.doesNotThrow(() => c.applyLoopingSounds());
  } finally {
    global.localStorage = saved;
  }
  assert.equal(c.loopingSounds, list);
  assert.deepEqual(c.loopingSounds, [playing, ended]);
  assert.equal(playing.paused, false);
  assert.equal(playing.volume, 0.7);
  assert.deepEqual(playing.calls, []);
  assert.equal(playing.__pausedBySound, undefined);
});
