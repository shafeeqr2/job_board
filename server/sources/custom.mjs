// Lightweight custom adapters for sites without a known ATS.
// These return [] if the site blocks access or no simple API is available.

function norm(x) {
	return (x ?? '').toString().trim();
}

function toJob(company, item) {
	return {
		id: norm(item.id || item.href || `${company}:${norm(item.title)}`),
		company,
		title: norm(item.title || item.jobTitle || item.name),
		location: norm(item.location || item.primaryLocation || ''),
		url: norm(item.url || item.href || ''),
		description: norm(item.description || ''),
		datePosted: item.datePosted || item.posted || undefined,
		source: `custom:${company}`,
		tags: [],
	};
}

function uniqueBy(arr, keyFn) {
	const seen = new Set();
	const out = [];
	for (const it of arr) {
		const k = keyFn(it);
		if (!seen.has(k)) {
			seen.add(k);
			out.push(it);
		}
	}
	return out;
}

function extractNextData(html) {
	const m = html.match(/<script id="__NEXT_DATA__" type="application\/json">([\s\S]*?)<\/script>/);
	if (!m) return null;
	try {
		return JSON.parse(m[1]);
	} catch {
		return null;
	}
}

function collectJobLike(node, acc) {
	if (!node) return;
	if (Array.isArray(node)) {
		for (const v of node) collectJobLike(v, acc);
		return;
	}
	if (typeof node === 'object') {
		// Heuristic: object that has a title and an apply url or external url
		const title = node.title || node.jobTitle || node.name;
		const apply = node.applyUrl || node.apply_url || node.applyLink || node.applyLinkText || node.link || node.url;
		if (title && (apply || node.locations || node.location)) {
			acc.push(node);
		}
		for (const k of Object.keys(node)) collectJobLike(node[k], acc);
	}
}

function normalizeGoogleJobItem(item) {
	const title = norm(item.title || item.jobTitle || item.name);
	let url = norm(item.applyUrl || item.apply_url || item.link || item.url || '');
	// Ensure absolute URL
	if (url && url.startsWith('/')) {
		url = `https://careers.google.com${url}`;
	}
	// Try to derive location(s)
	const locs = [];
	if (Array.isArray(item.locations)) {
		for (const l of item.locations) {
			const n = norm(l?.display || l?.name || l?.label || l?.city || l);
			if (n) locs.push(n);
		}
	}
	if (item.location) {
		const n = norm(item.location?.display || item.location?.name || item.location);
		if (n) locs.push(n);
	}
	const description = norm(item.descriptionPlainText || item.description || item.summary || '');
	return {
		title,
		url,
		location: locs[0] || '',
		locations: locs.length ? Array.from(new Set(locs)) : undefined,
		description,
		datePosted: item.datePosted || item.posted || undefined,
	};
}

async function fetchGoogle(extra = {}) {
	// Best-effort HTML scraper using Next.js __NEXT_DATA__
	const query = norm(extra.query || 'software engineer');
	const pages = Math.max(1, Math.min(5, Number(extra.pages || 2)));
	const lang = norm(extra.hl || 'en_US');
	const results = [];
	for (let page = 1; page <= pages; page++) {
		const url = `https://careers.google.com/jobs/results/?hl=${encodeURIComponent(lang)}&q=${encodeURIComponent(query)}&page=${page}`;
		const res = await fetch(url, { headers: { 'user-agent': 'Mozilla/5.0' } });
		if (!res.ok) break;
		const html = await res.text();
		const nd = extractNextData(html);
		if (!nd) break;
		const acc = [];
		collectJobLike(nd, acc);
		const mapped = acc.map(normalizeGoogleJobItem).filter((j) => j.title && j.url);
		results.push(...mapped);
		// If this page produced no jobs, stop early
		if (!mapped.length) break;
	}
	return uniqueBy(results, (j) => `${j.title}|${j.url}`);
}

async function fetchApple() {
	// Apple jobs portal uses dynamic endpoints; placeholder returns [].
	return [];
}

async function fetchMeta() {
	// Meta careers (metacareers) typically uses GraphQL; placeholder returns [].
	return [];
}

async function fetchAmazon() {
	// Amazon.jobs is a bespoke site with dynamic APIs; placeholder returns [].
	return [];
}

async function fetchMicrosoft() {
	// Microsoft careers portal is custom; placeholder returns [].
	return [];
}

const HANDLERS = {
	google: fetchGoogle,
	apple: fetchApple,
	meta: fetchMeta,
	amazon: fetchAmazon,
	microsoft: fetchMicrosoft,
};

export async function fetchCustomJobs(company, extra = {}) {
	const fn = HANDLERS[company];
	if (!fn) return [];
	const items = await fn(extra);
	return items.map((i) => toJob(company, i)).filter((j) => j.title);
}


