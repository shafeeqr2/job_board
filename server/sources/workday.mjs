// Minimal Workday adapter using public CxS search API.
// Supports explicit searchUrl in companies.json:
//   { "type": "workday", "company": "nvidia", "extra": { "searchUrl": "https://nvidia.wd5.myworkdayjobs.com/wday/cxs/nvidia/NVIDIAExternalCareerSite/jobs" } }
// Falls back to returning [] if no searchUrl provided.

function toArray(x) {
	if (!x) return [];
	return Array.isArray(x) ? x : [x];
}

function normText(x) {
	return (x ?? '').toString().trim();
}

function mapLocations(item) {
	// Workday items often have .locations array with { city, country, countryCode, region, shortName }
	const locs = [];
	for (const l of toArray(item.locations)) {
		const parts = [];
		if (l?.city) parts.push(l.city);
		// Try to derive country code if present
		if (l?.countryCode) {
			parts.push(l.countryCode);
		} else if (l?.country) {
			parts.push(l.country);
		}
		if (parts.length) {
			locs.push(parts.join(', '));
		} else if (l?.shortDescription || l?.shortName) {
			locs.push(l.shortDescription || l.shortName);
		}
	}
	return locs;
}

export async function fetchWorkdayJobs(company, extra = {}) {
	const searchUrl = extra?.searchUrl;
	if (!searchUrl) {
		// No generic discovery here to avoid hammering unknown tenants; require config for now
		return [];
	}
	const pageSize = 50;
	let offset = 0;
	let total = Infinity;
	const results = [];
	while (offset < total) {
		const url = `${searchUrl}?limit=${pageSize}&offset=${offset}&locale=en-US`;
		let res = await fetch(url, { headers: { 'accept': 'application/json', 'user-agent': 'Mozilla/5.0' } });
		let data;
		if (!res.ok) {
			// Some tenants require POST to /search instead of GET /jobs
			const altUrl = searchUrl.replace(/\/jobs$/, '/search');
			const body = JSON.stringify({ limit: pageSize, offset, appliedFacets: {} });
			const alt = await fetch(`${altUrl}`, {
				method: 'POST',
				headers: {
					'accept': 'application/json',
					'content-type': 'application/json',
					'user-agent': 'Mozilla/5.0',
				},
				body,
			});
			if (!alt.ok) {
				throw new Error(`Workday API failed: ${res.status} ${await res.text()}`);
			}
			data = await alt.json();
		} else {
			data = await res.json();
		}
		const postings = toArray(data.jobPostings || data.postings || data.items);
		total = Number.isFinite(data.total) ? data.total : (offset + postings.length);
		for (const p of postings) {
			const title = normText(p.title || p.externalTitle || p.displayJobTitle);
			const posted = p.postedOn || p.postedDate || p.createDateTime || p.postDate;
			const locs = mapLocations(p);
			// Build a usable URL
			let href = p.externalUrl || p.externalPath || p.url || p.commandLink;
			if (href && typeof href === 'string' && href.startsWith('/')) {
				// If baseUrl was provided, prefix it
				if (extra.baseUrl) {
					href = `${extra.baseUrl.replace(/\/+$/, '')}${href}`;
				}
			}
			results.push({
				id: normText(p.id || p.openJobId || p.jobPostingId || `${company}:${normText(p.workdayJobId || p.reqId || title).toLowerCase()}:${offset}`),
				company,
				title,
				location: locs[0] || '',
				locations: locs.length ? Array.from(new Set(locs)) : undefined,
				url: normText(href || ''),
				description: normText(p.jobPostingInfo?.jobDescription || p.description || ''),
				datePosted: posted ? new Date(posted).toISOString() : undefined,
				createdAt: Date.now(),
				source: `workday:${company}`,
				tags: toArray(p.workTags || p.jobFamilies || p.jobCategory || []).map(normText).filter(Boolean),
				remoteType: (normText(p.remoteType || '').toLowerCase().includes('remote') ? 'remote' : 'unspecified'),
				roleCategory: 'unspecified',
				status: 'not_applied',
			});
		}
		if (!postings.length) break;
		offset += postings.length;
	}
	return results;
}



