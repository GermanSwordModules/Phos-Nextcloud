import { test } from 'node:test'
import assert from 'node:assert/strict'
import { DOMParser } from 'linkedom'

globalThis.DOMParser = DOMParser
const parse = html => new DOMParser().parseFromString(html, 'text/html')
const { markVerse } = await import('./markers.js')

const a = {
	core: {
		geo: { 'John.3.23': ['aenon', 'salim', 'nowhere'] },
		pers: { 'John.3.23': [['John_1', 'G2491 H3110']], 'Rev.22.21': [['Jesus_Christ', 'G2424']] },
		places: {}, persons: {}, rel: {},
	},
	names: { places: { aenon: ['Änon', 'Aenon'], salim: ['Salim'], nowhere: ['Nirgendwo'] }, persons: { John_1: ['Johannes'] } },
	en: { places: { aenon: ['Aenon'] }, persons: { John_1: ['John'] } },
}

test('places and persons by name, whole words, not inside links; unfound ones trail', () => {
	const html = 'Johannes taufte in Änon bei Salim und <a class="phos-ref" data-ref="x">Salim</a>; Salimbad.'
	const out = markVerse(html, 'John.3.23', a, { parse })
	assert.match(out, /<span[^>]*data-person="John_1"[^>]*>Johannes<\/span>/)
	assert.match(out, /<span[^>]*data-geo="aenon"[^>]*>Änon<\/span>/)
	assert.match(out, /data-geo="salim"[^>]*>Salim<\/span> und <a/)
	assert.match(out, /Salimbad/)
	assert.match(out, /phos-mark--trail" data-geo="nowhere"/)
	assert.doesNotMatch(out, /data-geo="salim"[^>]*>⊕/)
})

test('a person by the Strong\'s number of a tagged word, in any language', () => {
	const html = 'Die Gnade unseres Herrn <span class="phos-w" data-lemma="G2424">Jesus</span> Christus'
	const out = markVerse(html, 'Rev.22.21', a, { parse, geo: false })
	assert.match(out, /<span[^>]*data-person="Jesus_Christ"[^>]*>Jesus<\/span>/)
	assert.match(out, /class="phos-w phos-mark phos-mark--person"/)
	assert.doesNotMatch(out, /●/)
})

test('switched off or nothing on the verse: the html as it was', () => {
	assert.equal(markVerse('x', 'Gen.1.1', a, { parse }), 'x')
	assert.equal(markVerse('Salim', 'John.3.23', a, { parse, geo: false, person: false }), 'Salim')
})
