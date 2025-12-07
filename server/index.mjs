import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import url from 'node:url';
import { spawn } from 'node:child_process';

const __dirname = path.dirname(url.fileURLToPath(import.meta.url));
const app = express();
const PORT = process.env.PORT || 3001;

app.use(express.json());

app.get('/api/health', (_req, res) => res.json({ ok: true }));

app.get('/api/jobs', (_req, res) => {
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
			});
		} catch {}
		child.unref();
		return res.status(202).json({ started: true, pid: child.pid });
	} catch (e) {
		console.error('Failed to start crawl', e);
		return res.status(500).json({ started: false, error: 'Failed to start crawl' });
	}
});

app.listen(PORT, () => {
	console.log(`API server listening on http://localhost:${PORT}`);
});


