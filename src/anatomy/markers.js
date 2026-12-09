import { generateUrl } from '@nextcloud/router'
import { normStrong } from '../wordstudy/wordstudy.js'

/**
 * Places and persons marked in the Bible text, the desktop's unit_geoplaces.pas /
 * unit_persons.pas: which places and persons a verse mentions comes from the data
 * (openbible.info Bible-Geocoding-Data, BibleData; data/anatomy/, dev/build-anatomy-data.py).
 * Persons are found by the Strong's number of a tagged word first (any language), then like
 * places by their names in the text (longest name first, whole words); what is not found in
 * the text gets one marker at the end of the verse, as on the desktop.
 */

export const GEO_CREDIT = 'Bible-Geocoding-Data (openbible.info, CC BY 4.0)'
export const PERSON_CREDIT = 'BibleData (Brady Stephenson, CC BY 4.0)'

const url = name => generateUrl(`/apps/phos/syntax-bundle/data/anatomy/${name}.json.gz`)
const load = name => fetch(url(name), { credentials: 'same-origin' }).then(r => (r.ok ? r.json() : null)).catch(() => null)

let core = null
const names = new Map()

/** the language-independent part (places, persons, which verse has which) */
export function anatomyCore() {
	core = core || load('core').then(d => d || { places: {}, persons: {}, rel: {}, geo: {}, pers: {} })
	return core
}

/** place and person names in a language (de, en, sv, sw; else English) */
export function anatomyNames(lang) {
	const l = ['de', 'en', 'sv', 'sw'].includes(String(lang).slice(0, 2)) ? String(lang).slice(0, 2) : 'en'
	if (!names.has(l)) {
		names.set(l, load('names-' + l).then(d => d || { places: {}, persons: {} }))
	}
	return names.get(l)
}

/** everything marking a chapter needs: core data + the names of the text's language and English */
export async function anatomyFor(lang) {
	const [c, n, en] = await Promise.all([anatomyCore(), anatomyNames(lang), anatomyNames('en')])
	return { core: c, names: n, en }
}

const esc = s => String(s).replace(/[&<>"]/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[ch])
const reEsc = s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

/** a place's / person's name in the text's language (else English, else its id) */
export function labelOf(a, kind, id) {
	return a.names[kind]?.[id]?.[0] || a.en[kind]?.[id]?.[0] || id.replace(/_\d+$/, '')
}

/**
 * The verse html with its places and persons marked:
 *   <span class="phos-mark phos-mark--geo" data-geo="id">Jerusalem</span>
 *   <span class="phos-mark phos-mark--person" data-person="id">Abraham</span>
 * plus one trailing ⊕/● marker for each one not found in the text.
 */
export function markVerse(html, osis, a, { geo = true, person = true, parse }) {
	const placeIds = geo ? (a.core.geo[osis] || []) : []
	const personEntries = person ? (a.core.pers[osis] || []) : []
	if (!placeIds.length && !personEntries.length) {
		return html
	}
	const doc = parse(`<html><body><div>${html}</div></body></html>`)
	const root = doc.body.firstElementChild
	const found = new Set()

	// 1. persons by the Strong's number of a tagged word
	if (personEntries.length) {
		const byStrong = new Map()
		for (const [id, strongs] of personEntries) {
			for (const s of String(strongs).split(/\s+/)) {
				const n = normStrong(s)
				if (n && !byStrong.has(n)) {
					byStrong.set(n, id)
				}
			}
		}
		for (const w of root.querySelectorAll('.phos-w[data-lemma]')) {
			const id = w.dataset.lemma.split(/\s+/).map(normStrong).map(n => byStrong.get(n)).find(Boolean)
			if (id && !w.closest('.phos-mark')) {
				w.classList.add('phos-mark', 'phos-mark--person')
				w.dataset.person = id
				found.add('p:' + id)
			}
		}
	}

	// 2. names in the text, longest first
	const cands = []
	for (const id of placeIds) {
		for (const nm of new Set([...(a.names.places?.[id] || []), ...(a.en.places?.[id] || [])])) {
			if (nm.length > 1) {
				cands.push({ key: 'g:' + id, kind: 'geo', id, nm })
			}
		}
	}
	for (const [id] of personEntries) {
		if (found.has('p:' + id)) {
			continue
		}
		for (const nm of new Set([...(a.names.persons?.[id] || []), ...(a.en.persons?.[id] || [])])) {
			if (nm.length > 1) {
				cands.push({ key: 'p:' + id, kind: 'person', id, nm })
			}
		}
	}
	cands.sort((x, y) => y.nm.length - x.nm.length)
	if (cands.length) {
		const re = new RegExp(`(?<![\\p{L}\\p{N}])(${cands.map(c => reEsc(c.nm)).join('|')})(?![\\p{L}\\p{N}])`, 'u')
		const byName = new Map()
		for (const c of cands) {
			if (!byName.has(c.nm)) {
				byName.set(c.nm, c)
			}
		}
		const walker = []
		const collect = node => {
			for (const n of node.childNodes) {
				if (n.nodeType === 3) {
					walker.push(n)
				} else if (n.nodeType === 1 && !n.matches('a, sup, .phos-note, .phos-heading, .phos-mark')) {
					collect(n)
				}
			}
		}
		collect(root)
		const reAll = new RegExp(re.source, 'gu')
		for (const t of walker) {
			const text = t.textContent
			if (!re.test(text)) {
				continue
			}
			const frag = doc.createDocumentFragment()
			let last = 0
			for (const m of text.matchAll(reAll)) {
				const c = byName.get(m[1])
				frag.appendChild(doc.createTextNode(text.slice(last, m.index)))
				const span = doc.createElement('span')
				span.className = `phos-mark phos-mark--${c.kind}`
				span.setAttribute(c.kind === 'geo' ? 'data-geo' : 'data-person', c.id)
				span.textContent = m[1]
				frag.appendChild(span)
				found.add(c.key)
				last = m.index + m[1].length
			}
			frag.appendChild(doc.createTextNode(text.slice(last)))
			t.parentNode.replaceChild(frag, t)
		}
	}

	// 3. not found in the text: one marker at the end
	let tail = ''
	for (const id of placeIds) {
		if (!found.has('g:' + id)) {
			tail += ` <span class="phos-mark phos-mark--geo phos-mark--trail" data-geo="${esc(id)}" title="${esc(labelOf(a, 'places', id))}">⊕</span>`
		}
	}
	for (const [id] of personEntries) {
		if (!found.has('p:' + id)) {
			tail += ` <span class="phos-mark phos-mark--person phos-mark--trail" data-person="${esc(id)}" title="${esc(labelOf(a, 'persons', id))}">●</span>`
		}
	}
	return root.innerHTML + tail
}

const REL = {
	en: { father: 'father of', mother: 'mother of', son: 'son of', daughter: 'daughter of', husband: 'husband of', wife: 'wife of', brother: 'brother of', sister: 'sister of' },
	sv: { father: 'far till', mother: 'mor till', son: 'son till', daughter: 'dotter till', husband: 'make till', wife: 'hustru till', brother: 'bror till', sister: 'syster till' },
	sw: { father: 'baba wa', mother: 'mama wa', son: 'mwana wa', daughter: 'binti wa', husband: 'mume wa', wife: 'mke wa', brother: 'ndugu wa', sister: 'dada wa' },
	de: { father: 'Vater von', mother: 'Mutter von', son: 'Sohn von', daughter: 'Tochter von', husband: 'Ehemann von', wife: 'Ehefrau von', brother: 'Bruder von', sister: 'Schwester von' },
}

/** the popover of a place: {title, html} */
export function placeInfo(a, id, lang) {
	const [type, modern, lonlat, qid] = a.core.places[id] || []
	const alts = (a.names.places?.[id] || []).slice(1)
	const rows = []
	if (type) {
		rows.push(`<p><i>${esc(type)}</i>${modern && modern !== labelOf(a, 'places', id) ? ' · ' + esc(modern) : ''}</p>`)
	}
	if (alts.length) {
		rows.push(`<p>${esc(alts.join(', '))}</p>`)
	}
	const links = []
	if (lonlat) {
		const [lon, lat] = lonlat.split(',')
		links.push(`<a href="https://www.openstreetmap.org/?mlat=${esc(lat)}&mlon=${esc(lon)}#map=11/${esc(lat)}/${esc(lon)}" target="_blank" rel="noopener">OpenStreetMap</a>`)
	}
	if (qid) {
		links.push(`<a href="https://www.wikidata.org/wiki/${esc(qid)}" target="_blank" rel="noopener">Wikidata</a>`)
	}
	if (links.length) {
		rows.push(`<p>${links.join(' · ')}</p>`)
	}
	rows.push(`<p class="phos-mark__credit">${esc(GEO_CREDIT)}</p>`)
	return { title: labelOf(a, 'places', id), html: rows.join('') }
}

/** the popover of a person: {title, html} */
export function personInfo(a, id, lang) {
	const [sex, tribe, notes, count] = a.core.persons[id] || []
	const rows = []
	const facts = [sex, tribe].filter(Boolean).join(' · ')
	if (facts) {
		rows.push(`<p><i>${esc(facts)}</i></p>`)
	}
	if (notes) {
		rows.push(`<p>${esc(notes)}</p>`)
	}
	const rel = (a.core.rel[id] || []).slice(0, 8)
	if (rel.length) {
		const words = REL[String(lang).slice(0, 2)] || {}
		rows.push('<p>' + rel.map(([r, o]) => `${esc(words[r] || r)} ${esc(labelOf(a, 'persons', o))}`).join('<br>') + '</p>')
	}
	if (count) {
		rows.push(`<p>${esc(String(count))} ×</p>`)
	}
	rows.push(`<p class="phos-mark__credit">${esc(PERSON_CREDIT)}</p>`)
	return { title: labelOf(a, 'persons', id), html: rows.join('') }
}
