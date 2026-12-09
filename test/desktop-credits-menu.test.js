'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.join(__dirname, '..');
const game = JSON.parse(fs.readFileSync(path.join(root, 'src', 'game.json'), 'utf8'));
const dialogues = game.data.dialogues;
const CREDITS_ENTRY = 't6n4epXCWa';
const CREDITS_LAST = 'bF7IXSFJfA';

function chain(startId) {
	const ids = [];
	let id = startId;
	while (id && dialogues[id] && !ids.includes(id)) {
		ids.push(id);
		const next = (dialogues[id].options || []).find((o) => o.followUpDialogue);
		id = next ? next.followUpDialogue : '';
	}
	return ids;
}

test('Unfinished menu Credits option opens the real credits chain, not the placeholder', () => {
	const option = dialogues['2MTBou7Q3R'].options.find((o) => o.name === 'Credits');
	assert.ok(option, 'Credits option exists');
	assert.equal(option.followUpDialogue, CREDITS_ENTRY);
});

test('credits chain reaches Special Thanks and its sound list', () => {
	const ids = chain(CREDITS_ENTRY);
	assert.ok(ids.includes('u7aAZAycQc'), 'Sounds page is in the chain');
	assert.ok(ids.includes(CREDITS_LAST), 'Special Thanks page is in the chain');
});

test('credits pages wrap bare URLs in clickable anchors', () => {
	for (const id of chain(CREDITS_ENTRY)) {
		const msg = dialogues[id].message || '';
		const bare = msg.replace(/<a\s[^>]*>.*?<\/a>/gs, '').match(/https?:\/\/[^\s<"]+/g) || [];
		assert.deepEqual(bare, [], `${id} has bare URLs: ${bare.slice(0, 3).join(', ')}`);
	}
});

test('main menu has a Credits button wired to the credits dialogue', () => {
	const menu = fs.readFileSync(path.join(root, 'src', 'templates', 'menu.ejs'), 'utf8');
	assert.match(menu, /id="credits-open"/);
	assert.match(menu, new RegExp(`openDialogueModal\\('${CREDITS_ENTRY}'\\)`));
});

test('desktop app opens http(s) links in the system browser', () => {
	const main = fs.readFileSync(path.join(root, 'desktop', 'main.js'), 'utf8');
	assert.match(main, /shell/);
	assert.match(main, /shell\.openExternal/);
});
