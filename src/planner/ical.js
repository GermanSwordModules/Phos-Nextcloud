/*
 * 0.9: the planner in the web app -- the parts of the desktop's unit_planner_ical.pas the page
 * needs to read: events with Phos' own X-PHOS-* fields. Same rules as Phos Mobile's Dav.kt.
 * Pure functions (tested with node --test).
 */

export function unfold(text) {
	const out = []
	for (const raw of text.replace(/\r\n?/g, '\n').split('\n')) {
		if ((raw.startsWith(' ') || raw.startsWith('\t')) && out.length) {
			out[out.length - 1] += raw.slice(1)
		} else if (raw) {
			out.push(raw)
		}
	}
	return out
}

export function parseLine(line) {
	let quoted = false
	let colon = -1
	for (let i = 0; i < line.length; i++) {
		const c = line[i]
		if (c === '"') {
			quoted = !quoted
		} else if (c === ':' && !quoted) {
			colon = i
			break
		}
	}
	if (colon <= 0) {
		return null
	}
	const head = line.slice(0, colon).split(';')
	const params = {}
	for (const p of head.slice(1)) {
		const eq = p.indexOf('=')
		if (eq > 0) {
			params[p.slice(0, eq).toUpperCase()] = p.slice(eq + 1).replace(/^"|"$/g, '')
		}
	}
	return { name: head[0].toUpperCase(), params, value: line.slice(colon + 1) }
}

export function unescapeText(s) {
	return s.replace(/\\([nN,;\\])/g, (_, c) => (c === 'n' || c === 'N') ? '\n' : c)
}

/** DTSTART/DTEND value as "yyyy-MM-ddTHH:mm" (wall clock as written) or "yyyy-MM-dd". */
export function dateText(v) {
	const d = (v || '').trim().replace(/Z$/, '')
	const m = /^(\d{4})(\d{2})(\d{2})(?:T(\d{2})(\d{2}))?/.exec(d)
	if (!m) {
		return v || ''
	}
	return m[4] ? `${m[1]}-${m[2]}-${m[3]}T${m[4]}:${m[5]}` : `${m[1]}-${m[2]}-${m[3]}`
}

const jsonList = s => {
	try {
		const a = JSON.parse(s)
		return Array.isArray(a) ? a : []
	} catch {
		return []
	}
}

/** VEVENTs of one calendar object; with instances (server-expanded) every occurrence. */
export function parseEvents(ics, instances = false) {
	const out = []
	let cur = null
	let depth = 0
	for (const l of unfold(ics)) {
		const line = parseLine(l)
		if (!line) {
			continue
		}
		if (line.name === 'BEGIN' && /^VEVENT$/i.test(line.value)) {
			cur = {}
			depth = 0
		} else if (line.name === 'BEGIN' && cur) {
			depth++
		} else if (line.name === 'END' && /^VEVENT$/i.test(line.value) && cur) {
			const v = k => cur[k] ? unescapeText(cur[k].value) : ''
			if (instances || !cur['RECURRENCE-ID']) {
				const phos = Object.keys(cur).some(k => k.startsWith('X-PHOS-'))
				out.push({
					uid: v('UID'),
					summary: v('SUMMARY'),
					start: dateText(cur.DTSTART?.value),
					end: dateText(cur.DTEND?.value),
					location: v('LOCATION'),
					description: phos ? v('X-PHOS-FOREIGNDESC') : v('DESCRIPTION'),
					theme: v('X-PHOS-THEME'),
					status: v('X-PHOS-STATUS'),
					room: v('X-PHOS-ROOM'),
					passages: jsonList(v('X-PHOS-PASSAGES')).filter(x => typeof x === 'string'),
					roles: jsonList(v('X-PHOS-ROLES')).filter(x => x && typeof x === 'object'),
					songs: jsonList(v('X-PHOS-SONGS')).filter(x => typeof x === 'string'),
					notes: v('X-PHOS-NOTES'),
					phos,
				})
			}
			cur = null
		} else if (line.name === 'END' && cur && depth > 0) {
			depth--
		} else if (cur && depth === 0 && !(line.name in cur)) {
			cur[line.name] = line
		}
	}
	return out
}

/** "20261129T100000Z" for a Date, as CalDAV time-range wants it. */
export function utcStamp(d) {
	return d.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '')
}

export const icalEscape = s => s.replace(/\\/g, '\\\\').replace(/;/g, '\;').replace(/,/g, '\\,').replace(/\n/g, '\\n')

function fold(line) {
	if (line.length <= 74) {
		return line
	}
	let out = line.slice(0, 74)
	for (let i = 74; i < line.length; i += 73) {
		out += '\r\n ' + line.slice(i, i + 73)
	}
	return out
}

/**
 * Sets (null: removes) properties of the first master VEVENT, keeping everything else -- other
 * X-PHOS fields, alarms, attendees. Desktop's DESCRIPTION/X-PHOS-DESCHASH stay, so Phos
 * Desktop takes the X-PHOS fields as the plan (same rule as Phos Mobile's updateEventIcs).
 * Values are raw (escape them with icalEscape where needed).
 */
export function updateEventIcs(ics, changes) {
	const want = Object.fromEntries(Object.entries(changes).map(([k, v]) => [k.toUpperCase(), v]))
	const pending = { ...want }
	const out = []
	let inEvent = false
	let depth = 0
	let done = false
	for (const l of unfold(ics)) {
		const p = parseLine(l)
		if (!done && p && p.name === 'BEGIN' && /^VEVENT$/i.test(p.value)) {
			inEvent = true
			depth = 0
			out.push(l)
			continue
		}
		if (inEvent && p) {
			if (p.name === 'BEGIN') {
				depth++
			}
			if (p.name === 'END' && /^VEVENT$/i.test(p.value) && depth === 0) {
				for (const [k, v] of Object.entries(pending)) {
					if (v !== null && v !== undefined) {
						out.push(`${k}:${v}`)
					}
				}
				inEvent = false
				done = true
				out.push(l)
				continue
			}
			if (p.name === 'END') {
				depth--
				out.push(l)
				continue
			}
			if (depth === 0 && p.name in want) {
				if (p.name in pending) {
					const v = pending[p.name]
					delete pending[p.name]
					if (v !== null && v !== undefined) {
						out.push(`${p.name}:${v}`)
					}
				}
				continue
			}
		}
		out.push(l)
	}
	return out.map(fold).join('\r\n') + '\r\n'
}

export const phosList = items => icalEscape(JSON.stringify(items))
