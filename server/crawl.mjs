import fs from 'node:fs/promises';
import path from 'node:path';
import url from 'node:url';
import { createHash } from 'node:crypto';
import { fetchLeverJobs } from './sources/lever.mjs';
import { fetchGreenhouseJobs } from './sources/greenhouse.mjs';
import { fetchWorkdayJobs } from './sources/workday.mjs';
import { fetchCustomJobs } from './sources/custom.mjs';

const __dirname = path.dirname(url.fileURLToPath(import.meta.url));

const CONFIG_PATH = path.join(__dirname, 'config', 'companies.json');
const OUT_PATH = path.join(__dirname, 'data', 'jobs.json');
const PREFS_PATH = path.join(__dirname, 'config', 'preferences.json');

const ENGINEERING_KEYWORDS = [
	'software engineer',
	'software developer',
	'software development',
	'software engineering',
	'software',
	'backend',
	'front end',
	'frontend',
	'full stack',
	'full-stack',
	'developer',
	'platform engineer',
	'distributed systems',
	'api',
	'typescript',
	'node',
	'go',
	'rust',
	'python',
	'ml engineer',
	'machine learning engineer',
	'ai',
	'artificial intelligence',
	'devops',
	'sre',
];

function hashId(s) {
	return createHash('sha1').update(s).digest('hex').slice(0, 16);
}

function classifyRemote(locationText) {
	const t = (locationText || '').toLowerCase();
	if (t.includes('remote')) return 'remote';
	if (t.includes('hybrid')) return 'hybrid';
	if (!t || t === '—') return 'unspecified';
	return 'onsite';
}

function normalizeKeyLocation(s) {
	return String(s || '')
		.trim()
		.toLowerCase()
		.replace(/\s+/g, ' ')
		.replace(/[,;]/g, ',')
		.replace(/\s*-\s*/g, ' - ');
}

function countryCodeFromText(t) {
	if (/\b(canada|ca)\b/.test(t)) return 'CA';
	if (/\b(united states|usa|us)\b/.test(t)) return 'US';
	if (/\b(saudi arabia|ksa|sa)\b/.test(t)) return 'KSA';
	if (/\b(united kingdom|uk|gb|england|scotland|wales)\b/.test(t)) return 'UK';
	return null;
}

const CITY_COUNTRY_GUESS = {
	'toronto': 'CA',
	'vancouver': 'CA',
	'montreal': 'CA',
	'ottawa': 'CA',
	'calgary': 'CA',
	'riyadh': 'KSA',
	'jeddah': 'KSA',
	'new york': 'US',
	'nyc': 'US',
	'san francisco': 'US',
	'sf': 'US',
	'seattle': 'US',
	'austin': 'US',
	'boston': 'US',
	'los angeles': 'US',
	'la': 'US',
	'chicago': 'US',
	'dallas': 'US',
	'houston': 'US',
	'london': 'UK',
	'manchester': 'UK',
};

function toTitleCaseCity(s) {
	return s
		.split(' ')
		.filter(Boolean)
		.map((w) => (w[0] ? w[0].toUpperCase() + w.slice(1) : w))
		.join(' ');
}

function sCanRolesSplit(s) {
	return String(s).split('|');
}

// Known corrections for mislabelled or legacy slugs/types in companies.json
const TYPE_OVERRIDES = {
	// Many of these vendors actually use Greenhouse
	crowdstrike: 'greenhouse',
	redditinc: 'greenhouse',
	// Known not on Greenhouse despite historical config
	netflix: 'custom',
};

const GREENHOUSE_SLUG_OVERRIDES = {
	// Common Greenhouse board canonical slugs
	mondaydotcom: 'mondaycom',
	redditinc: 'reddit',
	zillow: 'zillowgroup', // Zillow Group board
	netease: 'neteasegames', // NetEase Games board
	// Some vendors rebrand their slug; keep aliases here as we discover them
	// valvesoftware: 'valvesoftware', // reserved placeholder
};

function canonicalizeLocationServer(raw) {
	if (!raw) return '';
	const k = normalizeKeyLocation(raw);
	const isRemote = /\bremote\b/.test(k);
	const ccFromText = countryCodeFromText(k);

	if (isRemote) {
		if (ccFromText) return `Remote, ${ccFromText}`;
		return 'Remote, Any';
	}

	const [first] = k.split(',');
	const cityKey = (first || '').trim();
	const cc = ccFromText || CITY_COUNTRY_GUESS[cityKey] || null;
	const city = toTitleCaseCity(cityKey);
	if (city && cc) return `${city}, ${cc}`;
	return city || raw.trim();
}

function extractLocations(raw) {
	if (!raw) return [];
	const k = normalizeKeyLocation(raw);
	// split on separators that won't break "City, ST"
	const parts = k
		.split(/\s*(?:\/|\||•|·|–|—|;|, and | and | or )\s*/g)
		.map((p) => p.trim())
		.filter(Boolean);
	return parts.length ? parts : [k];
}

function discoverLocationsFromText(rawText) {
	if (!rawText) return [];
	const k = normalizeKeyLocation(rawText);
	const out = new Set();
	// Remote region hints
	if (/\bremote\b/.test(k)) {
		if (/\b(us|usa|united states)\b/.test(k)) out.add('Remote, US');
		if (/\b(ca|canada)\b/.test(k)) out.add('Remote, CA');
		if (/\b(uk|united kingdom|gb|england|scotland|wales)\b/.test(k)) out.add('Remote, UK');
		if (/\b(emea)\b/.test(k)) out.add('Remote, UK'); // heuristic
		if (/\b(apac)\b/.test(k)) out.add('Remote, Any');
		if (out.size === 0) out.add('Remote, Any');
	}
	// City mentions
	for (const key of Object.keys(CITY_COUNTRY_GUESS)) {
		if (k.includes(key)) {
			const cc = CITY_COUNTRY_GUESS[key];
			const city = toTitleCaseCity(key);
			out.add(`${city}, ${cc}`);
		}
	}
	return Array.from(out);
}

function classifyRole(title) {
	const t = title.toLowerCase();
	if (t.includes('frontend') || t.includes('front end')) return 'frontend';
	if (t.includes('backend') || t.includes('back end')) return 'backend';
	if (t.includes('full stack') || t.includes('full-stack')) return 'fullstack';
	if (t.includes('mobile') || t.includes('ios') || t.includes('android')) return 'mobile';
	if (t.includes('platform')) return 'platform';
	if (t.includes('devops') || t.includes('sre')) return 'devops';
	if (t.includes('ai') || t.includes('artificial intelligence')) return 'ai';
	if (t.includes('ml') || t.includes('machine learning')) return 'ml';
	if (t.includes('software engineer') || t.includes('software developer') || t.includes('software')) return 'software';
	return 'unspecified';
}

function isRelevant(job) {
	const blob = `${job.title} ${job.description}`.toLowerCase();
	return ENGINEERING_KEYWORDS.some((k) => blob.includes(k));
}

function toUnified(job) {
	const id = job.id || hashId(`${job.source}|${job.url}`);
	const roleCategory = classifyRole(job.title);
	const remoteType = classifyRemote(job.location);
	const rawLocs = [
		...(Array.isArray(job.locations) && job.locations.length ? job.locations : extractLocations(job.location || '')),
		...discoverLocationsFromText(job?.description || ''),
	];
	const canonicalLocs = Array.from(
		new Set(
			rawLocs
				.map((r) => canonicalizeLocationServer(r))
				.filter(Boolean),
		),
	);
	const primaryLocation = canonicalLocs[0] || canonicalizeLocationServer(job.location || '');
	return {
		id,
		company: job.company,
		title: job.title,
		location: primaryLocation || '',
		locations: canonicalLocs.length ? canonicalLocs : undefined,
		url: job.url,
		description: job.description || '',
		datePosted: job.datePosted || undefined,
		createdAt: Date.now(),
		source: job.source,
		tags: Array.from(new Set([...(job.tags || []), ...canonicalLocs.map((l) => `loc:${l}`)])),
		remoteType,
		roleCategory,
		status: 'not_applied',
	};
}

function parseJsonc(text) {
	// Strip // line comments and /* */ block comments
	const withoutLine = text.replace(/^\s*\/\/.*$/gm, '');
	const withoutBlock = withoutLine.replace(/\/\*[\s\S]*?\*\//g, '');
	return JSON.parse(withoutBlock);
}

async function run() {
	const raw = await fs.readFile(CONFIG_PATH, 'utf8');
	let config = [];
	try {
		config = parseJsonc(raw);
	} catch (e) {
		console.error('Failed to parse companies.json, ensure valid JSON (no trailing commas). Error:', e?.message || e);
		config = [];
	}
	// Optionally restrict companies via preferences.json
	try {
		const pr = JSON.parse(await fs.readFile(PREFS_PATH, 'utf8'));
		if (Array.isArray(pr?.companies) && pr.companies.length) {
			const only = new Set(pr.companies.map(String));
			config = config.filter((e) => only.has(String(e.company)));
		}
	} catch {
		// no preferences file; crawl all configured companies
	}
	// Optional location filter from SCAN_LOCATIONS env (pipe-delimited)
	const scanLocationsEnv = process.env.SCAN_LOCATIONS || '';
	const allowedLocations =
		scanLocationsEnv && scanLocationsEnv.trim()
			? new Set(
					scanLocationsEnv
						.split('|')
						.map((s) => s.trim())
						.filter(Boolean),
			  )
			: null;
	// Optional role filter from SCAN_ROLES env (pipe-delimited), matching roleCategory values
	const scanRolesEnv = process.env.SCAN_ROLES || '';
	const allowedRoles =
		scanRolesEnv && scanRolesEnv.trim()
			? new Set(
					sCanRolesSplit(scanRolesEnv).map((s) => s.trim()).filter(Boolean),
			  )
			: null;
	const all = [];
	const failures = [];
	const skipped = [];
	for (const entry of config) {
		// apply type/slug overrides for known cases
		let effType = entry.type;
		let effCompany = entry.company;
		if (TYPE_OVERRIDES[effCompany]) {
			effType = TYPE_OVERRIDES[effCompany];
		}
		if (effType === 'greenhouse' && GREENHOUSE_SLUG_OVERRIDES[effCompany]) {
			effCompany = GREENHOUSE_SLUG_OVERRIDES[effCompany];
		}
		try {
			console.log(`Scanning ${effType}:${effCompany} (orig ${entry.type}:${entry.company}) ...`);
			if (effType === 'lever') {
				const jobs = await fetchLeverJobs(effCompany);
				console.log(` → ${effCompany}: fetched ${jobs.length} jobs from Lever`);
				all.push(...jobs);
			} else if (effType === 'greenhouse') {
				const jobs = await fetchGreenhouseJobs(effCompany);
				console.log(` → ${effCompany}: fetched ${jobs.length} jobs from Greenhouse`);
				all.push(...jobs);
			} else if (effType === 'workday') {
				const jobs = await fetchWorkdayJobs(effCompany, entry.extra || {});
				console.log(` → ${effCompany}: fetched ${jobs.length} jobs from Workday`);
				all.push(...jobs);
			} else if (effType === 'custom') {
				const jobs = await fetchCustomJobs(effCompany, entry.extra || {});
				console.log(` → ${effCompany}: fetched ${jobs.length} jobs from Custom`);
				all.push(...jobs);
			} else {
				console.log(` → ${effCompany}: skipped (unsupported type: ${effType})`);
				skipped.push({
					company: effCompany,
					type: effType,
					reason: 'unsupported_adapter',
				});
			}
		} catch (e) {
			console.error('Failed to crawl', { type: effType, company: effCompany }, e);
			failures.push({
				company: effCompany,
				type: effType,
				reason: 'fetch_error',
				error: String(e?.message || e),
			});
		}
	}
	let relevant = all.filter(isRelevant).map(toUnified);
	// Apply location filtering if requested
	if (allowedLocations && allowedLocations.size) {
		relevant = relevant.filter((j) => {
			const locs = j.locations && j.locations.length ? j.locations : [j.location].filter(Boolean);
			for (const l of locs) {
				if (allowedLocations.has(l)) return true;
			}
			return false;
		});
	}
	// Apply role filtering if requested
	if (allowedRoles && allowedRoles.size) {
		relevant = relevant.filter((j) => allowedRoles.has(j.roleCategory));
	}
	await fs.mkdir(path.dirname(OUT_PATH), { recursive: true });
	await fs.writeFile(OUT_PATH, JSON.stringify(relevant, null, 2));
	// Write failures report for this scan
	const FAIL_OUT = path.join(__dirname, 'data', 'scan_failures.json');
	const report = {
		timestamp: new Date().toISOString(),
		filters: {
			locations: allowedLocations ? Array.from(allowedLocations) : '(any)',
			roles: allowedRoles ? Array.from(allowedRoles) : '(any)',
		},
		totalCompanies: config.length,
		totalJobsFetched: all.length,
		totalJobsAfterFilters: relevant.length,
		failures,
		skipped,
	};
	await fs.writeFile(FAIL_OUT, JSON.stringify(report, null, 2));
	console.log(
		`Wrote ${relevant.length} jobs to ${OUT_PATH}. Failures: ${failures.length}, skipped: ${skipped.length} → ${FAIL_OUT}`,
	);
}

run();


