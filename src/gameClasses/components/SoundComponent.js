var SoundComponent = IgeEntity.extend({
	classId: 'SoundComponent',
	componentId: 'sound',

	init: function () {
		var self = this;

		self.musicFiles = [];
		self.preLoadedSounds = {};
		self.preLoadedMusic = {};
		if (ige.isClient) {
			var soundSetting = localStorage.getItem('sound');
			var musicSetting = localStorage.getItem('music');
			if (soundSetting == undefined || soundSetting == 'on') {
				localStorage.setItem('sound', 'on');
				self.toggleButton('sound', 'on');
			} else if (soundSetting == 'off') {
				self.toggleButton('sound', 'off');
			}

			if (musicSetting == undefined || musicSetting == 'on') {
				localStorage.setItem('music', 'on');
				self.toggleButton('music', 'on');
			} else if (musicSetting == 'off') {
				self.toggleButton('music', 'off');
				if (self.musicCurrentlyPlaying) {
					self.stopMusic();
				}
			}

			$('#sound-on').on('click', function () {
				self.toggleButton('sound', 'on');
				localStorage.setItem('sound', 'on');
			});

			$('#sound-off').on('click', function () {
				self.toggleButton('sound', 'off');
				localStorage.setItem('sound', 'off');
			});

			$('#music-on').on('click', function () {
				self.toggleButton('music', 'on');
				localStorage.setItem('music', 'on');
				if (self.musicCurrentlyPlaying) {
					self.startMusic();
				}
			});

			self.mountMuteButton();
			self.mountMenuAudioControls();
			document.addEventListener('audiosettingschange', function () {
				self.applyAudioSettings();
				self.applyLoopingSounds();
			});

			$('#music-off').on('click', function () {
				self.toggleButton('music', 'off');
				localStorage.setItem('music', 'off');
				if (self.musicCurrentlyPlaying) {
					self.stopMusic();
				}
			});
		}
	},
	mountMuteButton: function () {
		if (typeof document === 'undefined' || document.getElementById('audio-mute-toggle')) return;
		var button = document.createElement('button');
		button.id = 'audio-mute-toggle';
		button.type = 'button';
		button.setAttribute('aria-live', 'polite');
		button.style.cssText = 'position:fixed;top:56px;right:14px;z-index:1000;padding:4px 10px;border-radius:8px;border:1px solid rgba(148,163,184,.45);background:rgba(8,15,29,.85);color:#f1f5f9;font-size:14px;cursor:pointer;';
		var render = function () {
			var muted = AudioSettings.isMuted(localStorage);
			button.textContent = muted ? '🔇 Sound off' : '🔊 Sound on';
			button.setAttribute('aria-pressed', String(muted));
		};
		var self = this;
		button.addEventListener('click', function () {
			var muted = !AudioSettings.isMuted(localStorage);
			AudioSettings.setMuted(localStorage, muted);
			button.blur();
			render();
			document.dispatchEvent(new Event('audiosettingschange'));
		});
		render();
		document.addEventListener('audiosettingschange', render);
		document.body.appendChild(button);

		// In-game music slider, so the volume can change during play (the menu is hidden once joined).
		var slider = document.createElement('input');
		slider.type = 'range';
		slider.id = 'audio-ingame-music';
		slider.min = '0';
		slider.max = '100';
		slider.step = '1';
		slider.title = 'Music volume';
		slider.setAttribute('aria-label', 'Music volume');
		slider.style.cssText = 'position:fixed;top:96px;right:14px;z-index:1000;width:120px;';
		slider.value = String(AudioSettings.readPercent(localStorage, 'music'));
		slider.addEventListener('input', function () {
			AudioSettings.writePercent(localStorage, 'music', slider.value);
			document.dispatchEvent(new Event('audiosettingschange'));
		});
		document.addEventListener('audiosettingschange', function () {
			var wanted = String(AudioSettings.readPercent(localStorage, 'music'));
			if (slider.value !== wanted) slider.value = wanted;
		});
		document.body.appendChild(slider);
	},

	// Menu sliders/mute live in menu.ejs. Its inline scripts do not run when the menu is
	// injected, so the bindings are delegated from document and re-synced when the menu appears.
	// Applies the saved music volume and mute/music switch to the track that is playing now.
	applyAudioSettings: function () {
		if (typeof localStorage === 'undefined') return;
		var track = this.musicCurrentlyPlaying;
		if (!track) return;
		if (track.__baseVolume !== undefined) {
			track.volume = AudioSettings.effectiveMusicVolume(localStorage, track.__baseVolume);
		}
		var musicAudible = AudioSettings.musicShouldPlay(localStorage);
		if (!musicAudible && !track.paused) {
			// Pause rather than stop, so unmuting resumes from the same position.
			track.pause();
		} else if (musicAudible && track.paused && track.__baseVolume !== undefined) {
			track.play().catch(function (e) {
				console.log(e);
			});
		}
	},

	trackLoopingSound: function (el, shouldRepeat, baseVolume) {
		if (!shouldRepeat || !el) return;
		el.__baseVolume = baseVolume;
		this.loopingSounds = (this.loopingSounds || []).filter(function (s) {
			return s !== el && !s.ended;
		});
		this.loopingSounds.push(el);
		this.applyLoopingSounds();
	},

	// Looping sounds keep the volume they started with, so re-scale them on every settings change.
	// Silences them while sound is off or muted, and resumes only the ones this paused.
	applyLoopingSounds: function () {
		if (typeof localStorage === 'undefined' || !this.loopingSounds) return;
		this.loopingSounds = this.loopingSounds.filter(function (s) {
			return !s.ended;
		});
		this.loopingSounds.forEach(function (s) {
			var volume = AudioSettings.effectiveSoundVolume(localStorage, s.__baseVolume || 0);
			s.volume = volume;
			if (volume === 0 && !s.paused) {
				s.__pausedBySound = true;
				s.pause();
			} else if (volume > 0 && s.paused && s.__pausedBySound) {
				s.__pausedBySound = false;
				s.play().catch(function (e) {
					console.log(e);
				});
			}
		});
	},

	mountMenuAudioControls: function () {
		if (typeof document === 'undefined') return;
		var storage = localStorage;

		function syncMenu() {
			var soundSlider = document.getElementById('menu-sound-volume');
			if (!soundSlider) return;
			['sound', 'music'].forEach(function (channel) {
				var slider = document.getElementById('menu-' + channel + '-volume');
				var label = document.getElementById('menu-' + channel + '-volume-value');
				var wanted = String(AudioSettings.readPercent(storage, channel));
				if (slider && slider.value !== wanted) slider.value = wanted;
				if (label && label.textContent !== wanted) label.textContent = wanted;
			});
			var mute = document.getElementById('menu-audio-mute');
			if (mute) {
				var muted = AudioSettings.isMuted(storage);
				var text = muted ? '🔇 Sound off' : '🔊 Sound on';
				if (mute.textContent !== text) mute.textContent = text;
				mute.setAttribute('aria-pressed', String(muted));
			}
		}

		document.addEventListener('input', function (event) {
			var id = event.target && event.target.id;
			if (id !== 'menu-sound-volume' && id !== 'menu-music-volume') return;
			var channel = id === 'menu-sound-volume' ? 'sound' : 'music';
			var saved = AudioSettings.writePercent(storage, channel, event.target.value);
			var label = document.getElementById('menu-' + channel + '-volume-value');
			if (label) label.textContent = saved;
			document.dispatchEvent(new Event('audiosettingschange'));
		});

		document.addEventListener('click', function (event) {
			var target = event.target && event.target.closest && event.target.closest('#menu-audio-mute');
			if (!target) return;
			AudioSettings.setMuted(storage, !AudioSettings.isMuted(storage));
			target.blur();
			syncMenu();
			document.dispatchEvent(new Event('audiosettingschange'));
		});

		document.addEventListener('audiosettingschange', syncMenu);

		if (typeof MutationObserver !== 'undefined') {
			new MutationObserver(syncMenu).observe(document.body, { childList: true, subtree: true });
		}
		syncMenu();
	},

	toggleButton: function (type, mode) {
		if (mode == 'on') {
			$(`#${type}-on`)
				.removeClass('btn-light')
				.addClass('btn-success');
			$(`#${type}-off`)
				.removeClass('btn-success')
				.addClass('btn-light');
		} else {
			$(`#${type}-off`)
				.removeClass('btn-light')
				.addClass('btn-success');
			$(`#${type}-on`)
				.removeClass('btn-success')
				.addClass('btn-light');
		}
	},

	preLoadSound: function () {
		var self = this;
		for (var soundKey in ige.game.data.sound) {
			var sound = ige.game.data.sound[soundKey];
			self.preLoadedSounds[soundKey] = document.createElement('audio');
			self.preLoadedSounds[soundKey].src = sound.file;
			if (sound.volume) {
				self.preLoadedSounds[soundKey].volume = sound.volume / 100;
			}
			self.preLoadedSounds[soundKey].load();
		}
	},

	preLoadMusic: function () {
		var self = this;
		for (var musicKey in ige.game.data.music) {
			var music = ige.game.data.music[musicKey];
			self.preLoadedMusic[musicKey] = document.createElement('audio');
			self.preLoadedMusic[musicKey].src = music.file;
			if (music.volume) {
				self.preLoadedMusic[musicKey].volume = music.volume / 100;
			}
			self.preLoadedMusic[musicKey].load();
		}
	},

	getVolume: function (position, volume = 0) {
		var settingsVolume = parseFloat(localStorage.getItem('sound-volume'));
		settingsVolume = isNaN(settingsVolume) ? 1 : settingsVolume / 100;
		return Math.min(this.getSpatialVolume(position, volume) * settingsVolume, 1);
	},

	// Distance falloff only (0..1), before the saved sound percent is applied.
	getSpatialVolume: function (position, volume = 0) {

		var distanceSoundShouldHeard = 500;
		if (ige.game.data.settings && ige.game.data.settings.camera && ige.game.data.settings.camera.zoom && ige.game.data.settings.camera.zoom.default) {
			distanceSoundShouldHeard = ige.game.data.settings.camera.zoom.default * 1.5;
		}
		var vpBound = ige.pixi.viewport.getVisibleBounds();
		var myPosition = { x: vpBound.x + vpBound.width / 2, y: vpBound.y + vpBound.height / 2 };
		var xDistance = position.x - myPosition.x;
		var yDistance = position.y - myPosition.y;
		var distance = Math.sqrt(xDistance * xDistance + yDistance * yDistance);

		if (distance < distanceSoundShouldHeard) {
			if (!volume) volume = 55;
			volume = (Math.max(0, distanceSoundShouldHeard - distance) / distanceSoundShouldHeard) * (volume / 100); // 55% of actual volume
			return volume;
		} else {
			// we don't want to hear sounds that are outside distanceSoundShouldHeard
			return 0;
		}
	},

	playSound: function (sound, position, key, shouldRepeat = false) {
		var self = this;
		if (ige.isClient) {
			var soundSetting = localStorage.getItem('sound');

			if (soundSetting == 'on') {
				// adjust volume based on distance between my unit and sound source
				var baseVolume = position === null ? sound.volume / 100 : this.getSpatialVolume(position, sound.volume);
				var volume = AudioSettings.effectiveSoundVolume(localStorage, baseVolume);

				if (sound && sound.file) {
					if (self.preLoadedSounds[key] && self.preLoadedSounds[key].src == sound.file) {
						// if audio is currently playing then stop it first and replay audio
						if (!self.preLoadedSounds[key].paused) {
							self.preLoadedSounds[key].pause();
							self.preLoadedSounds[key].currentTime = 0;
						}
						self.preLoadedSounds[key].volume = volume;
						self.trackLoopingSound(self.preLoadedSounds[key], shouldRepeat, baseVolume);
						self.preLoadedSounds[key].loop = shouldRepeat;
						self.preLoadedSounds[key].play().catch(function (e) {
							console.log(e);
						});
						if (shouldRepeat) {
							return self.preLoadedSounds[key];
						}
					} else {
						var element = document.createElement('audio');
						element.src = sound.file; // pick random item from array
						element.volume = volume;
						element.loop = shouldRepeat;
						self.trackLoopingSound(element, shouldRepeat, baseVolume);
						element.play().catch(function (e) {
							console.log(e);
						});
						element.addEventListener(
							'ended',
							function () {
								this.remove();
							},
							false
						);
						if (shouldRepeat) {
							return element;
						}
					}
				}
			}
		}
	},

	playMusic: function (music, startAt, shouldRepeat, key) {
		var self = this;
		var playMusic;
		if (ige.isClient) {
			var musicSetting = localStorage.getItem('music');
			var settingsVolume = parseFloat(localStorage.getItem('music-volume'));
			settingsVolume = isNaN(settingsVolume) ? 1 : settingsVolume / 100;

			var volume = music.volume === undefined ? 1 : Math.min(music.volume / 100, 1);
			var originalVolume = volume;
			volume = settingsVolume * volume;

			if (music && music.file) {
				if (self.preLoadedMusic[key] && self.preLoadedMusic[key].src === music.file) {
					if (!self.preLoadedMusic[key].pause) {
						self.preLoadedMusic[key].pause();
						self.preLoadedMusic[key].currentTime = 0;
					}
					self.preLoadedMusic[key].loop = shouldRepeat;
					self.preLoadedMusic[key].volume = volume;
					playMusic = self.preLoadedMusic[key];
				} else {
					var element = document.createElement('audio');
					element.src = music.file; // pick random item from array
					element.volume = volume;
					element.loop = shouldRepeat;
					playMusic = element;
				}
				self.preLoadedMusic[key].originalVolume = originalVolume;
				if (self.musicCurrentlyPlaying) {
					self.stopMusic();
				}
				self.musicCurrentlyPlaying = playMusic;
				playMusic.__baseVolume = originalVolume;

				// start at
				if (playMusic && startAt != undefined) {
					playMusic.currentTime = startAt;
				}

				if (musicSetting == 'on') {
					playMusic.play().catch(function (e) {
						console.log(e);
					});
				}
				if (element) {
					element.addEventListener(
						'ended',
						function () {
							this.remove();
						},
						false
					);
				}
			}
		}
	},
	startMusic: function () {
		if (ige.isClient) {
			if (this.musicCurrentlyPlaying) {
				this.musicCurrentlyPlaying.play().catch(function (e) {
					console.log(e);
				});
				this.musicCurrentlyPlaying.currentTime = 0;
			}
		}
	},

	updateMusicVolume: function (volume) {
		if (ige.isClient) {
			if (this.musicCurrentlyPlaying) {
				var originalVolume = this.musicCurrentlyPlaying.originalVolume;
				this.musicCurrentlyPlaying.volume = Math.min(originalVolume * (volume / 100), 1);
			}
		}
	},

	stopMusic: function () {
		if (ige.isClient) {
			if (this.musicCurrentlyPlaying) {
				this.musicCurrentlyPlaying.pause();
				this.musicCurrentlyPlaying.currentTime = 0;
			}
		}
	},
	stopSound: function (sound, key) {
		if (this.preLoadedSounds[key]) {
			this.preLoadedSounds[key].pause();
			this.preLoadedSounds[key].currentTime = 0;
		}
	}
});

if (typeof module !== 'undefined' && typeof module.exports !== 'undefined') {
	module.exports = SoundComponent;
}
