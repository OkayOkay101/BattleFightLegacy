# ADR 2026-12-08: Trade authorization, moderation guards, and audio settings fixes

Status: implemented, uncommitted (taro-engine, branch credits/sound-attribution).

## Context
Bug scan of the legacy server and audio code found:
- Trade handlers trusted client-supplied player ids, so any connected client could start, offer to, accept for, or cancel another player's trade.
- Ban/kick handlers dereferenced a target that might not be in the game.
- Inventory swap dereferenced a unit that might be missing.
- Background music kept running or resumed while audio was muted or the music setting was off.
- Looping sound effects ignored volume and mute.

## Decision
1. **Trade `start`** is accepted only when the sender owns `acceptedBy` (the accepting player), and neither player is already in a trade. The trade starts unaccepted: stale `acceptTrading` flags are cleared.
2. **Trade `offer`** requires the sender to be `from`, the target to be a player, and `from.tradingWith === to.id()`.
3. **Trade `accept`** requires the sender to be `acceptedBy`, and both players must be trading with each other (`acceptedBy.tradingWith === acceptedFor.id()` and the reverse).
4. **Trade `cancel`** requires `playerA.tradingWith === playerB.id()` and the sender to be one of the two players.
5. **Ban user / ban IP / ban chat** return early when the target is not in the game instead of throwing.
6. **Inventory swap** uses a null-safe unit lookup and returns early when there is no unit.
7. **Audio:** `AudioSettings.musicShouldPlay` and `effectiveMusicVolume` decide music playback. `SoundComponent.applyAudioSettings` pauses (not stops) the track when it becomes inaudible, and resumes it when audible again. Looping sounds are re-scaled on every settings change and paused while sound is off or muted.

## Consequences
- An accept can no longer move items between a player and someone they are not trading with.
- Known gap (not fixed, needs a protocol change): the server keeps no pending-request record, so the accepting client can send `start` naming any `requestedBy` who is idle, without that player having asked. Fixing this needs the server to record the `init` request and check it on `start`.
- Known gap: a looping sound that the game stops while muted resumes on unmute.
- Known limit: `ServerNetworkEvents` handlers are tested with mocked `ige`; no end-to-end server test.

## Verification
- The three test files together (196 tests) pass, including two tests added after an adversarial review found the accept and start defects.
- Mutation gate: 58/60 killed (0.9667) before the two review fixes. It must be rerun on the current source.
- Two survivors remain in `ServerNetworkEvents.js` (lines 358 and 562), believed equivalent by reading the code, not proven by a run.
