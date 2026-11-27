/*
 * 0.9: CalDAV in the browser, in the user's own Nextcloud session (same origin, request token)
 * -- how the Calendar app does it, so no server code and no second login. Discovery as on the
 * desktop and the phone: current-user-principal → calendar-home-set → PROPFIND Depth 1; events
 * via calendar-query with server-side <expand>, so recurring dates arrive as single instances.
 */
import { generateRemoteUrl } from '@nextcloud/router'
import { getRequestToken } from '@nextcloud/auth'
import { parseEvents, utcStamp, updateEventIcs } from './ical.js'

const D = 'DAV:'
const CAL = 'urn:ietf:params:xml:ns:caldav'

async function dav(method, url, body, depth) {
	const headers = { requesttoken: getRequestToken() || '', 'Content-Type': 'application/xml; charset=utf-8' }
	if (depth !== undefined) {
		headers.Depth = depth
	}
	const r = await fetch(url, { method, headers, body, credentials: 'same-origin' })
	if (!r.ok && r.status !== 207) {
		throw new Error(`${method} ${r.status}`)
	}
	return new DOMParser().parseFromString(await r.text(), 'application/xml')
}

const origin = () => window.location.origin
const abs = href => href.startsWith('http') ? href : origin() + href
const text = (el, ns, name) => el.getElementsByTagNameNS(ns, name)[0]?.textContent || ''

async function homeSet() {
	const root = generateRemoteUrl('dav')
	let doc = await dav('PROPFIND', root, '<d:propfind xmlns:d="DAV:"><d:prop><d:current-user-principal/></d:prop></d:propfind>', '0')
	const principal = doc.getElementsByTagNameNS(D, 'current-user-principal')[0]?.getElementsByTagNameNS(D, 'href')[0]?.textContent
	doc = await dav('PROPFIND', abs(principal), '<d:propfind xmlns:d="DAV:" xmlns:c="urn:ietf:params:xml:ns:caldav"><d:prop><c:calendar-home-set/></d:prop></d:propfind>', '0')
	return doc.getElementsByTagNameNS(CAL, 'calendar-home-set')[0]?.getElementsByTagNameNS(D, 'href')[0]?.textContent
}

export async function calendars() {
	const doc = await dav('PROPFIND', abs(await homeSet()),
		'<d:propfind xmlns:d="DAV:" xmlns:c="urn:ietf:params:xml:ns:caldav" xmlns:a="http://apple.com/ns/ical/"><d:prop><d:displayname/><d:resourcetype/><a:calendar-color/><c:supported-calendar-component-set/></d:prop></d:propfind>', '1')
	return [...doc.getElementsByTagNameNS(D, 'response')].filter(r => {
		if (!r.getElementsByTagNameNS(CAL, 'calendar').length) {
			return false
		}
		const comps = [...r.getElementsByTagNameNS(CAL, 'comp')].map(c => c.getAttribute('name'))
		return !comps.length || comps.includes('VEVENT')
	}).map(r => ({
		href: text(r, D, 'href'),
		name: text(r, D, 'displayname') || text(r, D, 'href').replace(/\/$/, '').split('/').pop(),
		color: text(r, 'http://apple.com/ns/ical/', 'calendar-color'),
	}))
}

export async function events(cal, from, to) {
	const s = utcStamp(from)
	const e = utcStamp(to)
	const doc = await dav('REPORT', abs(cal.href), `<c:calendar-query xmlns:d="DAV:" xmlns:c="urn:ietf:params:xml:ns:caldav"><d:prop><d:getetag/><c:calendar-data><c:expand start="${s}" end="${e}"/></c:calendar-data></d:prop><c:filter><c:comp-filter name="VCALENDAR"><c:comp-filter name="VEVENT"><c:time-range start="${s}" end="${e}"/></c:comp-filter></c:comp-filter></c:filter></c:calendar-query>`, '1')
	return [...doc.getElementsByTagNameNS(D, 'response')].flatMap(r =>
		parseEvents(text(r, CAL, 'calendar-data'), true).map(ev => ({ ...ev, href: text(r, D, 'href'), calendar: cal.name, color: cal.color })))
}

/** The next [days] days from every calendar, sorted. */
export async function upcoming(days = 120) {
	const from = new Date()
	from.setHours(0, 0, 0, 0)
	const to = new Date(from.getTime() + days * 86400000)
	const cals = await calendars()
	const all = (await Promise.all(cals.map(c => events(c, from, to).catch(() => [])))).flat()
	return all.sort((a, b) => a.start.localeCompare(b.start))
}

/** Changes an event's properties (If-Match: a change made meanwhile elsewhere is not overwritten). */
export async function updateEvent(href, changes) {
	const url = abs(href)
	const headers = { requesttoken: getRequestToken() || '' }
	const r = await fetch(url, { headers, credentials: 'same-origin' })
	if (!r.ok) {
		throw new Error(`GET ${r.status}`)
	}
	const etag = r.headers.get('ETag')
	const body = updateEventIcs(await r.text(), changes)
	const put = await fetch(url, {
		method: 'PUT',
		credentials: 'same-origin',
		headers: { ...headers, 'Content-Type': 'text/calendar; charset=utf-8', ...(etag ? { 'If-Match': etag } : {}) },
		body,
	})
	if (!put.ok) {
		throw new Error(put.status === 412 ? 'changed elsewhere in the meantime' : `PUT ${put.status}`)
	}
}
