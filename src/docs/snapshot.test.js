import { test } from 'node:test'
import assert from 'node:assert/strict'
import { pericopeRangeRef, snapshotStale, syntaxPayload } from './snapshot.js'

// pericope records as Phos Desktop syncs them: bookStart is 0-based (0 = Gen, 44 = Rom)
const gen = { uuid: 'a', bookStart: 0, chapStart: 10, verseStart: 5, bookEnd: 0, chapEnd: 10, verseEnd: 18, bibleModule: 'GerNeUe' }
const rom = { uuid: 'b', bookStart: 44, chapStart: 11, verseStart: 6, bookEnd: 44, chapEnd: 11, verseEnd: 6, bibleModule: 'ELB-CSV' }
const snap = {
	project: 'p1', syntaxLabels: { 'mode.tree': 'Baum' },
	pericopes: [
		{ uuid: 'a', ref: 'Gen.10.5-Gen.10.18', bible: 'GerNeUe', syntax: { osis: 'Gen.10.5', sentences: [{ sid: 1 }] } },
		{ uuid: 'b', ref: 'Rom.11.6', bible: 'ELB-CSV', syntaxOmitted: true },
	],
}

test('snapshot: range refs match the desktop', () => {
	assert.equal(pericopeRangeRef(gen), 'Gen.10.5-Gen.10.18')
	assert.equal(pericopeRangeRef(rom), 'Rom.11.6')
	assert.equal(pericopeRangeRef({ bookStart: 18, chapStart: 23, verseStart: 0, bookEnd: 18, chapEnd: 0, verseEnd: 0 }), 'Ps.23.1')
	assert.equal(pericopeRangeRef({ bookStart: -1, chapStart: 1 }), '')
})

test('snapshot: stale when the pericopes change', () => {
	assert.equal(snapshotStale(snap, [gen, rom]), false)
	assert.equal(snapshotStale(snap, [{ ...gen, verseEnd: 20 }, rom]), true)
	assert.equal(snapshotStale(snap, [gen]), true)
	assert.equal(snapshotStale(snap, [gen, { ...rom, bibleModule: 'Luther1912' }]), true)
})

test('snapshot: syntax payload for the bundle', () => {
	assert.equal(syntaxPayload(snap, snap.pericopes[0]).mode, 'tree')
	assert.equal(syntaxPayload(snap, snap.pericopes[1]), null)
})
