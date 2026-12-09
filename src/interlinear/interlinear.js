import { normStrong } from '../wordstudy/wordstudy.js'

/**
 * Word-for-word alignment over Strong's numbers, the desktop's unit_interlinear.pas:
 *
 *   original-led ("interlinear", the default): one column per Greek/Hebrew word -- the word,
 *     the translation's word with the same Strong's number in that verse (BuildGlossMap; else
 *     the source's own English gloss), the Strong's number, the morphology code;
 *   translation-led ("reverse"): one column per translation word, the original word with its
 *     Strong's number beneath (BuildOrigMap); untagged words stand alone.
 *
 * Words are {text, strongs: ["G26"], morph, gloss}; a verse's words come from a rendered verse
 * (wordsFromHtml: bible/render.js marks tagged words .phos-w[data-lemma][data-morph]) or from
 * the Macula data (wordsFromMacula).
 */

const strongsOf = lemma => String(lemma || '').split(/\s+/).map(normStrong).filter(Boolean)

/** every word of a rendered verse in order; tagged ones carry their Strong's numbers and morph */
export function wordsFromHtml(html, parse) {
	const root = parse(`<div>${html}</div>`).body.firstElementChild
	const out = []
	const walk = node => {
		for (const n of node.childNodes) {
			if (n.nodeType === 3) {
				for (const w of n.textContent.split(/\s+/)) {
					const text = w.replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, '')
					if (text) {
						out.push({ text, strongs: [], morph: '' })
					}
				}
			} else if (n.nodeType === 1) {
				const el = n
				if (el.matches('[data-note], .phos-note, .phos-heading, sup')) {
					continue   // footnotes, headings: not words of the verse
				}
				if (el.matches('.phos-w') && (el.dataset.lemma || el.dataset.morph)) {
					out.push({
						text: el.textContent.trim().replace(/[,.;:·!?]+$/u, ''),
						strongs: strongsOf(el.dataset.lemma),
						morph: (el.dataset.morph || '').split(/\s+/)[0] || '',
					})
				} else {
					walk(el)
				}
			}
		}
	}
	walk(root)
	return out.filter(w => w.text)
}

/** the words of one verse in the Macula data (services/syntax.js chapter file) */
export function wordsFromMacula(chapter, osis) {
	const out = []
	for (const sid of chapter?.verses?.[osis.split('.')[2]] || []) {
		for (const w of chapter.sentences[sid]?.words || []) {
			if (w.o === osis) {
				out.push({ text: w.t, strongs: strongsOf(w.s), morph: w.m || '', gloss: w.g && w.g !== '-' ? w.g : '' })
			}
		}
	}
	return out
}

/** Strong's number → the first word carrying it ("G26" → "loved") */
function firstByStrong(words) {
	const m = new Map()
	for (const w of words) {
		for (const s of w.strongs) {
			if (!m.has(s)) {
				m.set(s, w)
			}
		}
	}
	return m
}

/**
 * The columns of one verse: [{ top, gloss, strong, morph }], top = the leading word.
 * mode 'interlinear' (original-led) or 'reverse' (translation-led).
 */
export function alignVerse(orig, trans, mode = 'interlinear') {
	if (mode === 'reverse') {
		const byStrong = firstByStrong(orig)
		return trans.map(w => {
			const o = w.strongs.map(s => byStrong.get(s)).find(Boolean)
			return {
				top: w.text,
				gloss: o ? o.text : '',
				strong: w.strongs.join(' '),
				morph: o?.morph || '',
				lemma: w.strongs.join(' '),
			}
		})
	}
	const byStrong = firstByStrong(trans)
	return orig.map(w => {
		const tr = w.strongs.map(s => byStrong.get(s)).find(Boolean)
		return {
			top: w.text,
			gloss: tr ? tr.text : (w.gloss || ''),
			glossFromSource: !tr && !!w.gloss,
			strong: w.strongs.join(' '),
			morph: w.morph,
			lemma: w.strongs.join(' '),
		}
	})
}

/** does a translation carry Strong's numbers at all (else the reverse mode has nothing to align) */
export const hasStrongs = words => words.some(w => w.strongs.length)
