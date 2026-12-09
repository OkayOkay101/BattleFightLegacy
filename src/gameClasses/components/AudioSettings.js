// Pure helpers for the player's sound/music settings. Storage keys match
// SoundComponent.js: 'sound-volume' / 'music-volume' (0-100) and 'sound' / 'music' ('on' | 'off').
var AudioSettings = (function () {
	var VOLUME_KEYS = { sound: 'sound-volume', music: 'music-volume' };
	var ON_OFF_KEYS = ['sound', 'music'];

	function clampPercent(value) {
		return Math.min(100, Math.max(0, value));
	}

	function readPercent(storage, channel) {
		var raw = parseFloat(storage.getItem(VOLUME_KEYS[channel]));
		return isNaN(raw) ? 100 : clampPercent(raw);
	}

	function writePercent(storage, channel, value) {
		var number = parseFloat(value);
		if (isNaN(number)) return readPercent(storage, channel);
		var rounded = Math.round(clampPercent(number));
		storage.setItem(VOLUME_KEYS[channel], String(rounded));
		return rounded;
	}

	function isMuted(storage) {
		return ON_OFF_KEYS.every(function (key) {
			return storage.getItem(key) === 'off';
		});
	}

	function setMuted(storage, muted) {
		ON_OFF_KEYS.forEach(function (key) {
			storage.setItem(key, muted ? 'off' : 'on');
		});
	}

	// Volume for a track that is already playing: its authored volume scaled by the saved music percent,
	// or silent while muted.
	function effectiveMusicVolume(storage, trackVolume) {
		if (isMuted(storage)) return 0;
		return trackVolume * (readPercent(storage, 'music') / 100);
	}

	// Volume for a sound that is already playing (e.g. a looping one): its base volume scaled by the saved
	// sound percent, or silent while sound is off. Capped at 1 like HTMLMediaElement.volume.
	function effectiveSoundVolume(storage, baseVolume) {
		if (storage.getItem('sound') === 'off') return 0;
		return Math.min(1, baseVolume * (readPercent(storage, 'sound') / 100));
	}

	// Music may play only when the music switch is on and the player is not muted.
	function musicShouldPlay(storage) {
		return storage.getItem('music') !== 'off' && !isMuted(storage);
	}

	return {
		musicShouldPlay: musicShouldPlay,
		effectiveSoundVolume: effectiveSoundVolume,
		readPercent: readPercent,
		writePercent: writePercent,
		isMuted: isMuted,
		setMuted: setMuted,
		effectiveMusicVolume: effectiveMusicVolume
	};
})();

if (typeof module !== 'undefined' && typeof module.exports !== 'undefined') {
	module.exports = AudioSettings;
}
