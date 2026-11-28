/*
 * "Unterwegs" phase 5: the desktop's results for a study project, one
 * projectSnapshot:<project uuid> record (BVC unit_projectsnapshot.pas):
 *   {project, title, at, deviceName, corpus, keyness:[{s,o,l,h,t,k,p}],
 *    syntaxLabels, pericopes:[{uuid, title, ref, bible, verses, keyness,
 *    people:[{id,n,c}], places, syntax:{osis,lang,sentences}, syntaxOmitted}]}
 * Same rules as Phos Mobile's shared travel/DesktopBridge.kt.
 */
import { KJV_ORDER } from '../bible/books.js'

/** The range of a pericope record as the desktop writes it into the snapshot (bookStart 0-based). */
export function pericopeRangeRef(p) {
	const bi = p?.bookStart
	const book = Number.isInteger(bi) && bi >= 0 ? KJV_ORDER[bi] : null
	const c1 = p?.chapStart | 0
	if (!book || c1 <= 0) {
		return ''
	}
	const v1 = p.verseStart | 0
	let c2, v2
	if (p.bookEnd === bi) {
		c2 = p.chapEnd | 0
		v2 = p.verseEnd | 0
	} else {
		c2 = c1
		v2 = 0
	}
	if (c2 <= 0) {
		c2 = c1
		v2 = v1
	}
	let r = `${book}.${c1}.${Math.max(1, v1)}`
	if (c2 !== c1 || v2 !== v1) {
		r += `-${book}.${c2}` + (v2 > 0 ? `.${v2}` : '')
	}
	return r
}

/** The project's pericopes no longer match what the snapshot was computed for. */
export function snapshotStale(snap, pericopes) {
	const sp = Array.isArray(snap?.pericopes) ? snap.pericopes : []
	if (sp.length !== pericopes.length) {
		return true
	}
	const byId = new Map(sp.map(x => [x.uuid, x]))
	return pericopes.some(p => {
		const s = byId.get(p.uuid)
		if (!s || s.ref !== pericopeRangeRef(p)) {
			return true
		}
		return !!p.bibleModule && String(p.bibleModule).toLowerCase() !== String(s.bible || '').toLowerCase()
	})
}

/** The syntax bundle's payload (web/syntax PhosSyntax.load) for one pericope, or null. */
export function syntaxPayload(snap, p) {
	if (!p?.syntax || !Array.isArray(p.syntax.sentences) || !p.syntax.sentences.length) {
		return null
	}
	return { data: p.syntax, labels: snap?.syntaxLabels || {}, mode: 'tree', saved: null, opts: { readOnly: true } }
}
