function titleCaseSlug(slug) {
	return String(slug || '')
		.replace(/[-_]+/g, ' ')
		.replace(/\b\w/g, (m) => m.toUpperCase());
}

export async function fetchGreenhouseJobs(companySlug) {
	// Try contentful endpoint first; if not available, fall back to bare jobs and then hydrate content per job
	const base = `https://boards-api.greenhouse.io/v1/boards/${companySlug}`;
	let jobs = [];
	let res = await fetch(`${base}/jobs?content=true`, { headers: { 'user-agent': 'Mozilla/5.0' } });
	if (!res.ok) {
		// Fallback to non-content listing (some boards disable ?content=true)
		const text1 = await res.text().catch(() => '');
		res = await fetch(`${base}/jobs`, { headers: { 'user-agent': 'Mozilla/5.0' } });
		if (!res.ok) {
			throw new Error(`Greenhouse API failed: ${res.status} ${text1 || (await res.text())}`);
		}
		const data2 = await res.json();
		jobs = data2?.jobs || [];
		// Attempt to fetch content for each job individually (best effort)
		for (let i = 0; i < jobs.length; i++) {
			const j = jobs[i];
			try {
				const jr = await fetch(`${base}/jobs/${j.id}`, { headers: { 'user-agent': 'Mozilla/5.0' } });
				if (jr.ok) {
					const jd = await jr.json();
					j.content = jd?.content || '';
					j.locations = jd?.locations || j.locations;
					j.location = jd?.location?.name || j?.location;
					j.updated_at = jd?.updated_at || j?.updated_at;
					j.created_at = jd?.created_at || j?.created_at;
					j.metadata = jd?.metadata || j?.metadata;
					j.absolute_url = jd?.absolute_url || j?.absolute_url;
				}
			} catch {}
		}
	} else {
		const data = await res.json();
		jobs = data?.jobs || [];
	}
	return jobs.map((j) => ({
		id: String(j.id),
		company: titleCaseSlug(companySlug),
		title: j.title,
		location: j?.locations?.[0]?.name || j?.location?.name || '',
		locations: Array.isArray(j?.locations) && j.locations.length ? j.locations.map((l) => l?.name || '').filter(Boolean) : undefined,
		url: j.absolute_url,
		description: (j.content || '').replace(/<[^>]*>/g, '').slice(0, 12000),
		datePosted: j?.updated_at || j?.created_at,
		source: `greenhouse:${companySlug}`,
		tags: (j?.metadata || [])
			.map((m) => [m.name, m.value])
			.flat()
			.filter(Boolean)
			.slice(0, 10),
	}));
}


