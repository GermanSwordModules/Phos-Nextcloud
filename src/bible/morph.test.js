import { test } from 'node:test'
import assert from 'node:assert/strict'
import { expandMorph, expandMorphs, morphPos } from './morph.js'

test('Robinson: verb participle, finite verb with person and number', () => {
	assert.equal(expandMorph('robinson:V-PAP-NSM'), 'Verb, Präsens, Aktiv, Partizip, Nominativ Singular maskulin')
	assert.equal(expandMorph('robinson:V-AAI-3S'), 'Verb, Aorist, Aktiv, Indikativ, 3. Person Singular')
	assert.equal(expandMorph('V-AAI-3S', false), 'verb, aorist, active, indicative, 3rd person singular')
})

test('Robinson: noun, whole-code terms', () => {
	assert.match(expandMorph('robinson:N-GSF'), /^Substantiv, Genitiv Singular feminin/)
	assert.notEqual(expandMorph('robinson:CONJ'), '')
})

test('OSHB: compound word, finite verb', () => {
	const s = expandMorph('oshm:HTd/Ncbsa')
	assert.match(s, / \+ Substantiv/)
	assert.match(expandMorph('oshm:HVqp3ms'), /^Verb, Qal, .*3/)
})

test('part of speech only; several codes; unknown schemes', () => {
	assert.equal(morphPos('robinson:V-PAP-NSM'), 'Verb')
	assert.equal(morphPos('oshm:HR/Ncfsa'), 'Substantiv')
	assert.equal(morphPos('oshm:HVqp3ms'), 'Verb')
	assert.equal(expandMorphs('robinson:N-NSM strongMorph:TH8804').length, 1)
	assert.equal(expandMorph(''), '')
})
