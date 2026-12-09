import { execFileSync } from 'node:child_process'
import fs from 'node:fs'
import { fileURLToPath } from 'node:url'
import path from 'node:path'

/** A fresh user with the fixture modules, a label and two bookmarks (seed.py). */
export default async function () {
	const dir = path.dirname(fileURLToPath(import.meta.url))
	const out = execFileSync('python3', ['-I', path.join(dir, 'seed.py'),
		process.env.PHOS_URL || 'http://127.0.0.1:8090',
		process.env.PHOS_ADMIN || 'admin', process.env.PHOS_ADMIN_PW || 'phos-dev-pw'], { encoding: 'utf8' })
	const creds = JSON.parse(out.trim().split('\n').pop())
	process.env.PHOS_USER = creds.user
	process.env.PHOS_PW = creds.password
	await ensureSyntaxPack(dir)
}

/** the Macula data pack (not in the app archive) installed, as an admin would download it */
async function ensureSyntaxPack(dir) {
	const file = path.join(dir, '../../build/phos-data-syntax-1.tar')
	const base = (process.env.PHOS_URL || 'http://127.0.0.1:8090') + '/ocs/v2.php/apps/phos/api/v1/data'
	const headers = {
		'OCS-APIRequest': 'true', Accept: 'application/json',
		Authorization: 'Basic ' + Buffer.from(`${process.env.PHOS_ADMIN || 'admin'}:${process.env.PHOS_ADMIN_PW || 'phos-dev-pw'}`).toString('base64'),
	}
	const st = await (await fetch(base, { headers })).json()
	if (st.ocs.data.packs.find(p => p.id === 'syntax')?.state !== 'missing' || !fs.existsSync(file)) {
		return
	}
	const fd = new FormData()
	fd.append('file', new Blob([fs.readFileSync(file)]), 'phos-data-syntax-1.tar')
	const r = await fetch(base + '/syntax/upload', { method: 'POST', headers, body: fd })
	if (!r.ok) {
		throw new Error('installing the syntax data pack: HTTP ' + r.status)
	}
}
