import { generateUrl } from '@nextcloud/router'
import { engine, getChapter, modules, defaultBible } from './phos.js'
import { render } from '../bible/render.js'
import { normStrong } from '../wordstudy/wordstudy.js'
import { onPackInstalled } from './datapacks.js'

/**
 * Sentence structure of a verse (Macula Greek/Hebrew) for the shared syntax bundle: the same
 * payload as the desktop's unit_syntaxdb.SyntaxVerseJson, built from the app's per-chapter
 * files (data/syntax/<Book>.<chapter>.json.gz, dev/build-syntax-data.py), served by the
 * syntax-bundle route. And
 * with glosses from a Strong's-tagged translation like the desktop's SyntaxDataWithGloss:
 * each original word gets the translation's word of the same Strong's number in that verse
 * (`tg`), the bundle falls back to Macula's English gloss (`g`).
 */

const cache = new Map()

/** {osis, lang, sentences, prev, next, glossMod?} or null when the verse has no syntax data */
export async function syntaxOf(osis, glossModule = defaultBible()) {
	const key = osis + '|' + (glossModule || '')
	if (!cache.has(key)) {
		cache.set(key, load(osis, glossModule).catch(e => {
			cache.delete(key)
			throw e
		}))
	}
	return cache.get(key)
}

const chapters = new Map()

// a chapter without data may just have been "no data pack yet"
onPackInstalled(() => {
	cache.clear()
	chapters.clear()
})

/** one chapter's file, or null when there is none (not in the corpus) */
export function chapterData(book, c) {
	const key = `${book}.${c}`
	if (!chapters.has(key)) {
		chapters.set(key, fetch(generateUrl(`/apps/phos/syntax-bundle/data/syntax/${key}.json.gz`), { credentials: 'same-origin' })
			.then(r => r.ok ? r.json() : null)
			.catch(() => {
				chapters.delete(key)
				return null
			}))
	}
	return chapters.get(key)
}

/** the verse before/after with data, also across a chapter boundary */
async function neighbour(book, c, v, dir) {
	for (let cc = c, n = 0; cc > 0 && n < 2; cc += dir, n++) {
		const ch = await chapterData(book, cc)
		if (!ch) {
			continue
		}
		const vs = Object.keys(ch.verses).map(Number).sort((a, b) => a - b)
		const hit = dir > 0 ? vs.find(x => cc !== c || x > v) : vs.reverse().find(x => cc !== c || x < v)
		if (hit) {
			return `${book}.${cc}.${hit}`
		}
	}
	return null
}

async function load(osis, glossModule) {
	const m = /^([1-4]?[A-Za-z]+)\.(\d+)\.(\d+)$/.exec(osis)
	if (!m) {
		return null
	}
	const [, book, c, v] = m
	const ch = await chapterData(book, Number(c))
	const sids = ch?.verses?.[v]
	if (!sids?.length) {
		return null
	}
	const data = {
		osis,
		lang: ch.lang,
		sentences: sids.map(sid => ch.sentences[sid] && { sid, ...structuredClone(ch.sentences[sid]) }).filter(Boolean),
		prev: await neighbour(book, Number(c), Number(v), -1),
		next: await neighbour(book, Number(c), Number(v), 1),
	}
	if (glossModule) {
		await addGlosses(data, glossModule)
	}
	return data
}

/** the words of a verse in a translation by Strong's number: "G26" → "loved" */
async function strongWords(module, osis) {
	const [book, c, v] = osis.split('.')
	const ch = await getChapter(module, book, Number(c))
	const raw = ch?.verses?.[v]
	const map = new Map()
	if (!raw) {
		return map
	}
	const st = modules.value.find(m => m.name === module)?.sourceType
	const doc = new DOMParser().parseFromString(`<div>${render(raw, { sourceType: st }).html}</div>`, 'text/html')
	for (const w of doc.querySelectorAll('.phos-w[data-lemma]')) {
		for (const l of w.dataset.lemma.split(/\s+/)) {
			const n = normStrong(l)
			if (n && !map.has(n)) {
				map.set(n, w.textContent.trim())
			}
		}
	}
	return map
}

async function addGlosses(data, module) {
	const maps = new Map()
	let any = false
	for (const s of data.sentences) {
		for (const w of s.words || []) {
			const n = normStrong(w.s)
			if (!n || !w.o) {
				continue
			}
			if (!maps.has(w.o)) {
				maps.set(w.o, await strongWords(module, w.o).catch(() => new Map()))
			}
			const g = maps.get(w.o).get(n)
			if (g) {
				w.tg = g
				any = true
			}
		}
	}
	if (any) {
		data.glossMod = module
	}
}

/** a free diagram drawn on the web: the same record the desktop's syntax tool syncs */
export function saveSyntaxDiagram(osis, diagram) {
	engine.write('syntaxDiagram', 'syntaxDiagram:' + osis, diagram)
}
