const test = require('node:test');
const assert = require('node:assert/strict');
const AudioSettings = require('../src/gameClasses/components/AudioSettings');

function memoryStorage(initial = {}) {
  const values = new Map(Object.entries(initial));
  return {
    values,
    getItem(key) { return values.has(key) ? values.get(key) : null; },
    setItem(key, value) { values.set(key, String(value)); }
  };
}

test('volume defaults to 100 when nothing is saved', () => {
  const storage = memoryStorage();
  assert.equal(AudioSettings.readPercent(storage, 'sound'), 100);
  assert.equal(AudioSettings.readPercent(storage, 'music'), 100);
});

test('writePercent stores a rounded, clamped value under the existing keys', () => {
  const storage = memoryStorage();
  assert.equal(AudioSettings.writePercent(storage, 'sound', 42.6), 43);
  assert.equal(storage.getItem('sound-volume'), '43');
  assert.equal(AudioSettings.writePercent(storage, 'music', 250), 100);
  assert.equal(AudioSettings.writePercent(storage, 'music', -5), 0);
  assert.equal(AudioSettings.readPercent(storage, 'music'), 0);
});

test('writePercent ignores non-numeric input and keeps the previous value', () => {
  const storage = memoryStorage({ 'sound-volume': '30' });
  assert.equal(AudioSettings.writePercent(storage, 'sound', 'abc'), 30);
  assert.equal(storage.getItem('sound-volume'), '30');
});

test('mute writes the existing sound and music on/off keys and unmute restores them', () => {
  const storage = memoryStorage({ sound: 'on', music: 'on' });
  assert.equal(AudioSettings.isMuted(storage), false);
  AudioSettings.setMuted(storage, true);
  assert.equal(storage.getItem('sound'), 'off');
  assert.equal(storage.getItem('music'), 'off');
  assert.equal(AudioSettings.isMuted(storage), true);
  AudioSettings.setMuted(storage, false);
  assert.equal(storage.getItem('sound'), 'on');
  assert.equal(storage.getItem('music'), 'on');
  assert.equal(AudioSettings.isMuted(storage), false);
});

test('a missing mute key counts as not muted', () => {
  assert.equal(AudioSettings.isMuted(memoryStorage()), false);
});

test('effective music volume scales the track volume by the saved music percent', () => {
  const storage = memoryStorage({ 'music-volume': '50', music: 'on' });
  assert.equal(AudioSettings.effectiveMusicVolume(storage, 0.8), 0.4);
});

test('effective music volume is zero while music is muted', () => {
  const storage = memoryStorage({ 'music-volume': '100', music: 'off', sound: 'off' });
  assert.equal(AudioSettings.effectiveMusicVolume(storage, 0.8), 0);
});

test('effective music volume defaults to the track volume when nothing is saved', () => {
  assert.equal(AudioSettings.effectiveMusicVolume(memoryStorage(), 0.6), 0.6);
});

test('effective sound volume scales a looping sound by the saved sound percent', () => {
  const storage = memoryStorage({ 'sound-volume': '50', sound: 'on' });
  assert.equal(AudioSettings.effectiveSoundVolume(storage, 0.8), 0.4);
});

test('effective sound volume is zero while sound is off or muted', () => {
  assert.equal(AudioSettings.effectiveSoundVolume(memoryStorage({ sound: 'off' }), 0.8), 0);
  assert.equal(AudioSettings.effectiveSoundVolume(memoryStorage({ sound: 'on', music: 'off' }), 0.8), 0.8);
  assert.equal(AudioSettings.effectiveSoundVolume(memoryStorage({ sound: 'off', music: 'off' }), 0.8), 0);
});

test('effective sound volume defaults to the base volume and is capped at 1', () => {
  assert.equal(AudioSettings.effectiveSoundVolume(memoryStorage(), 0.6), 0.6);
  assert.equal(AudioSettings.effectiveSoundVolume(memoryStorage({ 'sound-volume': '100' }), 1.5), 1);
});

test('music may play only when music is on and not muted', () => {
  assert.equal(AudioSettings.musicShouldPlay(memoryStorage({ music: 'on', sound: 'on' })), true);
  assert.equal(AudioSettings.musicShouldPlay(memoryStorage({ music: 'off', sound: 'on' })), false);
  assert.equal(AudioSettings.musicShouldPlay(memoryStorage({ music: 'off', sound: 'off' })), false);
  assert.equal(AudioSettings.musicShouldPlay(memoryStorage({})), true);
});
