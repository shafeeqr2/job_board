import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import url from 'node:url';

const __dirname = path.dirname(url.fileURLToPath(import.meta.url));
const app = express();
const PORT = process.env.PORT || 3001;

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

app.listen(PORT, () => {
	console.log(`API server listening on http://localhost:${PORT}`);
});


