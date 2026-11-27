import { test } from 'node:test'
import assert from 'node:assert/strict'
import { parseEvents, dateText, utcStamp } from './ical.js'

test('a Phos event with its X-PHOS fields', () => {
	const ics = 'BEGIN:VCALENDAR\r\nBEGIN:VEVENT\r\nUID:a\r\nSUMMARY:Gottesdienst\\, Advent\r\n'
		+ 'DTSTART;TZID=Europe/Berlin:20261129T100000\r\nX-PHOS-THEME:Erwartung\r\n'
		+ 'X-PHOS-PASSAGES:["Jes 40\\,1-11"\\,"Lk 1"]\r\nX-PHOS-ROLES:[{"role":"Predigt"\\,"person":"Anna"}]\r\n'
		+ 'BEGIN:VALARM\r\nDESCRIPTION:x\r\nEND:VALARM\r\nDESCRIPTION:generated\r\nEND:VEVENT\r\nEND:VCALENDAR\r\n'
	const [e] = parseEvents(ics)
	assert.equal(e.summary, 'Gottesdienst, Advent')
	assert.equal(e.start, '2026-11-29T10:00')
	assert.deepEqual(e.passages, ['Jes 40,1-11', 'Lk 1'])
	assert.equal(e.roles[0].person, 'Anna')
	assert.equal(e.description, '')
	assert.ok(e.phos)
})

test('folding, all-day, recurrence instances', () => {
	assert.equal(parseEvents('BEGIN:VEVENT\nUID:1\nSUMMARY:Lang\n er\nDTSTART;VALUE=DATE:20261224\nEND:VEVENT\n')[0].summary, 'Langer')
	assert.equal(dateText('20261224'), '2026-12-24')
	const inst = 'BEGIN:VEVENT\nUID:1\nRECURRENCE-ID:20270101\nDTSTART;VALUE=DATE:20270101\nSUMMARY:B\nEND:VEVENT\n'
	assert.equal(parseEvents(inst).length, 0)
	assert.equal(parseEvents(inst, true).length, 1)
	assert.equal(utcStamp(new Date(Date.UTC(2026, 10, 29, 9, 5, 7))), '20261129T090507Z')
})

test('editing keeps alarms and the desktop hash', async () => {
	const { updateEventIcs, phosList } = await import('./ical.js')
	const ics = 'BEGIN:VCALENDAR\r\nBEGIN:VEVENT\r\nUID:a\r\nSUMMARY:Alt\r\nX-PHOS-THEME:Alt\r\nBEGIN:VALARM\r\nSUMMARY:Alarm\r\nEND:VALARM\r\nX-PHOS-DESCHASH:9\r\nEND:VEVENT\r\nEND:VCALENDAR\r\n'
	const out = updateEventIcs(ics, { SUMMARY: 'Neu', 'X-PHOS-THEME': null, 'X-PHOS-SONGS': phosList(['EG 1', 'EG 13']) })
	const [e] = parseEvents(out)
	assert.equal(e.summary, 'Neu')
	assert.equal(e.theme, '')
	assert.deepEqual(e.songs, ['EG 1', 'EG 13'])
	assert.ok(out.includes('SUMMARY:Alarm'))
	assert.ok(out.includes('X-PHOS-DESCHASH:9'))
})
