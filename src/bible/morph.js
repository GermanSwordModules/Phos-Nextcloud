import { OSHB_CSV as oshbCsv, ROBINSON_CSV as robinsonCsv } from './morph-tables.js'

/**
 * Morphology codes in words, the desktop's unit_morph.pas: "robinson:V-PAP-NSM" →
 * "Verb, Präsens, Aktiv, Partizip, Nominativ Singular maskulin", "oshm:HTd/Ncmpa" →
 * "Artikel + Substantiv, …". The terms come from the desktop's tables (data/morph_*_de.csv,
 * made by dev/sync-morph-assets.js); which letter means what at which position is here.
 */

function table(csv) {
	const m = new Map()
	for (const raw of csv.split('\n')) {
		const line = raw.trim()
		if (!line || line[0] === '#') {
			continue
		}
		const [key, de = '', en = ''] = line.split(';')
		if (key && !m.has(key)) {
			m.set(key, [de.trim(), en.trim()])
		}
	}
	return m
}
const GREEK = table(robinsonCsv)
const HEBREW = table(oshbCsv)

function term(map, key, german) {
	const v = map.get(key)
	if (!v) {
		return ''
	}
	return german ? (v[0] || v[1]) : (v[1] || v[0])
}
const join = (parts, sep = ', ') => parts.filter(Boolean).join(sep)

// ---- Robinson (Greek) ----

function cng(seg, german) {
	if (!seg) {
		return ''
	}
	const out = []
	let rem = seg
	if (/^[123][SP]$/.test(seg)) {   // a finite verb: person and number ("3S")
		return join([term(GREEK, 'PERS:' + seg[0], german), term(GREEK, 'NUM:' + seg[1], german)], ' ')
	}
	if (/^[123]/.test(seg)) {
		out.push(term(GREEK, 'PERS:' + seg[0], german))
		rem = seg.slice(1)
	}
	if (rem[0]) {
		out.push(term(GREEK, 'CASE:' + rem[0], german))
	}
	if (rem[1]) {
		out.push(term(GREEK, 'NUM:' + rem[1], german))
	}
	if (rem[2]) {
		out.push(term(GREEK, 'GEN:' + rem[2], german))
	}
	return join(out, ' ')
}

function robinson(code, german) {
	const full = term(GREEK, 'FULL:' + code, german)
	if (full) {
		return full
	}
	const parts = code.split('-')
	const pos = parts[0]
	const out = [term(GREEK, 'POS:' + pos, german) || pos]
	if (parts.length >= 2) {
		if (pos === 'V') {
			const tvm = parts[1]
			if (tvm[0]) {
				out.push(term(GREEK, 'TENSE:' + tvm[0], german))
			}
			if (tvm[1]) {
				out.push(term(GREEK, 'VOICE:' + tvm[1], german))
			}
			if (tvm[2]) {
				out.push(term(GREEK, 'MOOD:' + tvm[2], german))
			}
			if (parts.length >= 3) {
				out.push(cng(parts[2], german))
			}
			for (const s of parts.slice(3)) {
				out.push(term(GREEK, 'SUF:' + s, german))
			}
		} else {
			out.push(cng(parts[1], german))
			for (const s of parts.slice(2)) {
				out.push(term(GREEK, 'SUF:' + s, german))
			}
		}
	}
	return join(out)
}

// ---- OSHB (Hebrew) ----

function gns(seg, german) {
	return join([
		seg[0] && term(HEBREW, 'GEN:' + seg[0], german),
		seg[1] && term(HEBREW, 'NUM:' + seg[1], german),
		seg[2] && term(HEBREW, 'STATE:' + seg[2], german),
	], ' ')
}
function pgn(seg, german) {
	return join([
		seg[0] && term(HEBREW, 'PERS:' + seg[0], german),
		seg[1] && term(HEBREW, 'GEN:' + seg[1], german),
		seg[2] && term(HEBREW, 'NUM:' + seg[2], german),
	], ' ')
}

function hebrew(code, german) {
	if (code.length < 2) {
		return code
	}
	const out = []
	if (code[0] === 'A') {
		out.push(term(HEBREW, 'LANG:A', german))
	}
	const pos = code[1]
	out.push(term(HEBREW, 'POS:' + pos, german))
	const rest = code.slice(2)
	switch (pos) {
	case 'V':
		if (rest[0]) {
			out.push(term(HEBREW, 'VSTEM:' + rest[0], german))
		}
		if (rest[1]) {
			out.push(term(HEBREW, 'VCONJ:' + rest[1], german))
			if ('rs'.includes(rest[1])) {
				out.push(gns(rest.slice(2), german))        // participle
			} else if (!'ac'.includes(rest[1])) {
				out.push(pgn(rest.slice(2), german))        // finite verb
			}
		}
		break
	case 'N':
	case 'A':
		if (rest[0]) {
			out.push(term(HEBREW, (pos === 'N' ? 'NTYPE:' : 'ATYPE:') + rest[0], german))
		}
		out.push(gns(rest.slice(1), german))
		break
	case 'P':
	case 'S':
		if (rest[0]) {
			out.push(term(HEBREW, (pos === 'P' ? 'PTYPE:' : 'STYPE:') + rest[0], german))
		}
		out.push(pgn(rest.slice(1), german))
		break
	case 'T':
		if (rest[0]) {
			out.push(term(HEBREW, 'TTYPE:' + rest[0], german))
		}
		break
	}
	return join(out)
}

/** "HTd/Ncbsa": morphemes of one written word sharing the language letter, joined with " + " */
function hebrewCompound(code, german) {
	if (!code.includes('/')) {
		return hebrew(code, german)
	}
	const lang = code[0]
	const out = code.slice(1).split('/').filter(Boolean).map(seg => hebrew(lang + seg, german)).filter(Boolean)
	return out.length ? out.join(' + ') : hebrew(code, german)
}

function split(raw) {
	const s = String(raw || '').trim()
	const c = s.indexOf(':')
	return c > 0 ? [s.slice(0, c).toLowerCase(), s.slice(c + 1).trim()] : ['', s]
}
const looksHebrew = code => /^[HA][ACDNPRSTV]/.test(code) && !code.includes('-')
const isHebrewScheme = (scheme, code) => scheme === 'oshm' || scheme === 'oshb' || (!scheme && looksHebrew(code))

/** One morph code (with or without "robinson:"/"oshm:" prefix) in words; '' when unknown. */
export function expandMorph(raw, german = true) {
	const [scheme, code] = split(raw)
	if (!code || scheme === 'strongmorph') {
		return ''   // strongMorph: the TVM numbers of some modules, no table for them
	}
	return (isHebrewScheme(scheme, code) ? hebrewCompound(code, german) : robinson(code, german)).trim()
}

/** Just the part of speech ("Verb", "Substantiv" …) of a code; of a Hebrew compound its last morpheme. */
export function morphPos(raw, german = true) {
	const [scheme, full] = split(raw)
	const segs = full.split('/')
	let code = segs[segs.length - 1]
	if (!code) {
		return ''
	}
	if (isHebrewScheme(scheme, full)) {
		if (segs.length === 1) {
			code = code.slice(1)   // the language letter H/A
		}
		return term(HEBREW, 'POS:' + code[0], german)
	}
	return term(GREEK, 'POS:' + code[0], german)
}

/** A word's morph attribute can hold several codes ("robinson:N-NSM oshm:…"): each one expanded. */
export function expandMorphs(attr, german = true) {
	return String(attr || '').split(/\s+/).filter(Boolean).map(c => ({ code: c.replace(/^[^:]*:/, ''), text: expandMorph(c, german) }))
		.filter(x => x.text)
}
