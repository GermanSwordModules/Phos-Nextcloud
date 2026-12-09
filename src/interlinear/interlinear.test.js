import { test } from 'node:test'
import assert from 'node:assert/strict'
import { DOMParser } from 'linkedom'
import { alignVerse, wordsFromHtml, wordsFromMacula } from './interlinear.js'
import { render } from '../bible/render.js'

globalThis.DOMParser = DOMParser
const parse = html => new DOMParser().parseFromString(`<html><body>${html}</body></html>`, 'text/html')

const greek = () => render('<w lemma="strong:G3779" morph="robinson:ADV">Οὕτως</w> <w lemma="strong:G0025" morph="robinson:V-AAI-3S">ἠγάπησεν</w> <w lemma="strong:G2316" morph="robinson:N-NSM">θεὸς</w>,').html
const english = () => render('For <w lemma="strong:G2316">God</w> <w lemma="strong:G3779">so</w> <w lemma="strong:G25">loved</w> the world<note n="a">x</note>.').html

test('reads tagged and untagged words, skips notes', () => {
	const w = wordsFromHtml(english(), parse)
	assert.deepEqual(w.map(x => x.text), ['For', 'God', 'so', 'loved', 'the', 'world'])
	assert.deepEqual(w[3].strongs, ['G25'])
})

test('original-led: the translation word of the same number under each original word', () => {
	const cols = alignVerse(wordsFromHtml(greek(), parse), wordsFromHtml(english(), parse))
	assert.deepEqual(cols.map(c => [c.top, c.gloss, c.strong, c.morph]), [
		['Οὕτως', 'so', 'G3779', 'robinson:ADV'],
		['ἠγάπησεν', 'loved', 'G25', 'robinson:V-AAI-3S'],
		['θεὸς', 'God', 'G2316', 'robinson:N-NSM'],
	])
})

test('translation-led: the original word under each translation word', () => {
	const cols = alignVerse(wordsFromHtml(greek(), parse), wordsFromHtml(english(), parse), 'reverse')
	assert.equal(cols.find(c => c.top === 'loved').gloss, 'ἠγάπησεν')
	assert.equal(cols.find(c => c.top === 'the').gloss, '')
})

test('Macula words: own English gloss when the translation has none', () => {
	const ch = { verses: { 16: ['g1'] }, sentences: { g1: { words: [{ t: 'κόσμον', s: 'G2889', m: 'N-ASM', g: 'world', o: 'John.3.16' }] } } }
	const cols = alignVerse(wordsFromMacula(ch, 'John.3.16'), [])
	assert.equal(cols[0].top, 'κόσμον')
	assert.equal(cols[0].gloss, 'world')
	assert.equal(cols[0].glossFromSource, true)
})
