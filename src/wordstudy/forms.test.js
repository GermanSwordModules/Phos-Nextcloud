import { test } from 'node:test'
import assert from 'node:assert/strict'
import { DOMParser } from 'linkedom'
import { wordForms } from './forms.js'
import { render } from '../bible/render.js'

globalThis.DOMParser = DOMParser
const parse = html => new DOMParser().parseFromString(html, 'text/html')
const v = (id, osis) => ({ id, html: render(osis).html })

test('forms of a Strong\'s number with grammar, counts, places; feature counts', () => {
	const hits = [
		v('John.3.16', '<w lemma="strong:G0025" morph="robinson:V-AAI-3S">ἠγάπησεν</w> <w lemma="strong:G2316" morph="robinson:N-NSM">θεὸς</w>'),
		v('John.3.35', '<w lemma="strong:G0025" morph="robinson:V-PAI-3S">ἀγαπᾷ</w>'),
		v('John.11.5', '<w lemma="strong:G0025" morph="robinson:V-IAI-3S">ἠγάπα</w> <w lemma="strong:G0025" morph="robinson:V-AAI-3S">ἠγάπησεν,</w>'),
	]
	const f = wordForms(hits, 'G25', parse)
	assert.equal(f.total, 4)
	assert.equal(f.pos, 'Verb')
	assert.equal(f.forms[0].form, 'ἠγάπησεν')
	assert.equal(f.forms[0].count, 2)
	assert.deepEqual(f.forms[0].refs, ['John.3.16', 'John.11.5'])
	assert.equal(f.forms[0].grammar, 'Verb, Aorist, Aktiv, Indikativ, 3. Person Singular')
	assert.deepEqual(f.features.find(x => x.name === 'Aorist'), { name: 'Aorist', count: 2 })
	assert.deepEqual(f.features.find(x => x.name === 'Indikativ'), { name: 'Indikativ', count: 4 })
})
