import { normStrong } from './wordstudy.js'
import { expandMorph, morphPos } from '../bible/morph.js'

/**
 * "Grammar & forms" of the desktop's word study (unit_wordstudy.pas, morph via SBLG_th/OSHB):
 * every form a Strong's number takes in an original-language text, with its grammar, how often
 * and where; plus how often each grammatical feature occurs (Aorist 50, Präsens 30 …).
 * `hits`: [{id: 'John.3.16', html}] -- verses rendered by bible/render.js, whose tagged words
 * carry data-lemma and data-morph.
 */
export function wordForms(hits, strong, parse, german = true) {
	const want = normStrong(strong)
	const forms = new Map()
	const features = new Map()
	let pos = ''
	let total = 0
	for (const h of hits) {
		const doc = parse(`<html><body>${h.html}</body></html>`)
		for (const w of doc.querySelectorAll('.phos-w[data-lemma]')) {
			if (!w.dataset.lemma.split(/\s+/).some(l => normStrong(l) === want)) {
				continue
			}
			const form = w.textContent.trim().replace(/[,.;:·!?·׃]+$/u, '')
			const morph = (w.dataset.morph || '').split(/\s+/).find(Boolean) || ''
			const key = form.toLowerCase() + '|' + morph
			let f = forms.get(key)
			if (!f) {
				f = { form, morph: morph.replace(/^[^:]*:/, ''), grammar: morph ? expandMorph(morph, german) : '', count: 0, refs: [] }
				forms.set(key, f)
			}
			for (const part of f.grammar.split(/, | \+ /).slice(1)) {
				features.set(part, (features.get(part) || 0) + 1)
			}
			f.count++
			total++
			if (f.refs.length < 5 && !f.refs.includes(h.id)) {
				f.refs.push(h.id)
			}
			pos = pos || (morph ? morphPos(morph, german) : '')
		}
	}
	return {
		total,
		pos,
		forms: [...forms.values()].sort((a, b) => b.count - a.count || a.form.localeCompare(b.form)),
		features: [...features.entries()].map(([name, count]) => ({ name, count })).sort((a, b) => b.count - a.count),
	}
}
