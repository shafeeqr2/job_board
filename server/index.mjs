import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import url from 'node:url';
import { spawn } from 'node:child_process';

const __dirname = path.dirname(url.fileURLToPath(import.meta.url));
const app = express();
const PORT = process.env.PORT || 3001;

app.use(express.json());

// Track running scan so we can stop it on demand
let currentScanPid = null;

app.get('/api/health', (_req, res) => res.json({ ok: true }));

app.get('/api/jobs', (_req, res) => {
	res.set('Cache-Control', 'no-store');
	const dataPath = path.join(__dirname, 'data', 'jobs.json');
	if (!fs.existsSync(dataPath)) {
		return res.json({ jobs: [] });
	}
	try {
		const raw = fs.readFileSync(dataPath, 'utf8');
		const parsed = JSON.parse(raw);
		return res.json({ jobs: parsed });
	} catch (e) {
		console.error('Failed reading jobs.json', e);
		return res.json({ jobs: [] });
	}
});

// Kick off a background crawl (fire-and-forget). Accepts optional JSON body:
// { locations: string[] } - canonical locations like "Toronto, CA" to filter results server-side.
app.post('/api/scan', (req, res) => {
	try {
		const locations = Array.isArray(req.body?.locations) ? req.body.locations : undefined;
		const roles = Array.isArray(req.body?.roles) ? req.body.roles : undefined;
		console.log('Starting scan...', {
			locations: locations && locations.length ? locations : '(any)',
			roles: roles && roles.length ? roles : '(any)',
		});
		const script = path.join(__dirname, 'crawl.mjs');
		// Stream logs to file and console so users can see progress
		const logPath = path.join(__dirname, 'data', 'scan.log');
		try {
			fs.mkdirSync(path.dirname(logPath), { recursive: true });
			fs.appendFileSync(logPath, `\n\n=== Scan started at ${new Date().toISOString()} ===\n`);
			fs.appendFileSync(
				logPath,
				`Filters → locations: ${locations && locations.length ? locations.join(', ') : '(any)'}; roles: ${
					roles && roles.length ? roles.join(', ') : '(any)'
				}\n`,
			);
		} catch {}
		const child = spawn(process.execPath, [script], {
			cwd: path.join(__dirname),
			detached: true,
			stdio: ['ignore', 'pipe', 'pipe'],
			env: {
				...process.env,
				SCAN_LOCATIONS: locations && locations.length ? locations.join('|') : '',
				SCAN_ROLES: roles && roles.length ? roles.join('|') : '',
			},
		});
		currentScanPid = child.pid;
		// Pipe child output to file and server console
		try {
			const stream = fs.createWriteStream(logPath, { flags: 'a' });
			child.stdout.on('data', (chunk) => {
				stream.write(chunk);
				process.stdout.write(chunk);
			});
			child.stderr.on('data', (chunk) => {
				stream.write(chunk);
				process.stderr.write(chunk);
			});
			child.on('close', (code) => {
				const msg = `=== Scan finished at ${new Date().toISOString()} with code ${code} ===\n`;
				stream.write(msg);
				stream.end();
				console.log(msg.trim());
				currentScanPid = null;
			});
		} catch {}
		child.unref();
		return res.status(202).json({ started: true, pid: child.pid });
	} catch (e) {
		console.error('Failed to start crawl', e);
		return res.status(500).json({ started: false, error: 'Failed to start crawl' });
	}
});

// Attempt to stop a running scan (best-effort)
app.post('/api/scan/stop', (_req, res) => {
	try {
		if (!currentScanPid) {
			return res.json({ stopped: false, reason: 'no_active_scan' });
		}
		// Kill the entire process group started by spawn(detached: true)
		try {
			process.kill(-currentScanPid, 'SIGTERM');
		} catch {
			// fallback: try direct pid
			try {
				process.kill(currentScanPid, 'SIGTERM');
			} catch {}
		}
		console.log('Requested stop for scan process', currentScanPid);
		currentScanPid = null;
		return res.json({ stopped: true });
	} catch (e) {
		console.error('Failed to stop scan', e);
		return res.status(500).json({ stopped: false, error: String(e?.message || e) });
	}
});

// Clear server-side jobs file so subsequent refresh returns empty list
app.post('/api/clear', (_req, res) => {
	try {
		const dataDir = path.join(__dirname, 'data');
		const dataPath = path.join(dataDir, 'jobs.json');
		if (!fs.existsSync(dataDir)) {
			fs.mkdirSync(dataDir, { recursive: true });
		}
		fs.writeFileSync(dataPath, '[]', 'utf8');
		console.log('Server jobs cleared at', dataPath);
		return res.json({ ok: true });
	} catch (e) {
		console.error('Failed to clear jobs.json', e);
		return res.status(500).json({ ok: false, error: String(e?.message || e) });
	}
});

// Companies config management
function parseJsonc(text) {
	// Strip // line and /* */ block comments
	const noLine = text.replace(/^\s*\/\/.*$/gm, '');
	const noBlock = noLine.replace(/\/\*[\s\S]*?\*\//g, '');
	return JSON.parse(noBlock);
}

function readCompanies() {
	const cfgPath = path.join(__dirname, 'config', 'companies.json');
	if (!fs.existsSync(cfgPath)) return [];
	try {
		const raw = fs.readFileSync(cfgPath, 'utf8');
		return parseJsonc(raw);
	} catch (e) {
		console.error('Failed reading companies.json', e);
		return [];
	}
}

function writeCompanies(arr) {
	const cfgPath = path.join(__dirname, 'config', 'companies.json');
	fs.mkdirSync(path.dirname(cfgPath), { recursive: true });
	fs.writeFileSync(cfgPath, JSON.stringify(arr, null, 2), 'utf8');
}

app.get('/api/companies', (_req, res) => {
	try {
		const companies = readCompanies();
		return res.json({ companies });
	} catch (e) {
		return res.status(500).json({ companies: [], error: String(e?.message || e) });
	}
});

// Upsert company
app.post('/api/companies', (req, res) => {
	try {
		const type = String(req.body?.type || '').toLowerCase();
		const company = String(req.body?.company || '').toLowerCase().trim();
		const extra = req.body?.extra || undefined;
		if (!company || !type) {
			return res.status(400).json({ ok: false, error: 'company and type are required' });
		}
		const allowed = new Set(['greenhouse', 'lever', 'workday', 'custom']);
		if (!allowed.has(type)) {
			return res.status(400).json({ ok: false, error: 'invalid type' });
		}
		const list = readCompanies();
		const idx = list.findIndex((e) => String(e.company).toLowerCase() === company);
		const entry = { type, company, ...(extra ? { extra } : {}) };
		if (idx >= 0) {
			list[idx] = entry;
		} else {
			list.push(entry);
		}
		writeCompanies(list);
		return res.json({ ok: true, company: entry });
	} catch (e) {
		console.error('Failed to upsert company', e);
		return res.status(500).json({ ok: false, error: String(e?.message || e) });
	}
});

app.listen(PORT, () => {
	console.log(`API server listening on http://localhost:${PORT}`);
});


