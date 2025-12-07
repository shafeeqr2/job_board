function titleCaseSlug(slug) {
	return String(slug || '')
		.replace(/[-_]+/g, ' ')
		.replace(/\b\w/g, (m) => m.toUpperCase());
}

export async function fetchGreenhouseJobs(companySlug) {
	const url = `https://boards-api.greenhouse.io/v1/boards/${companySlug}/jobs?content=true`;
	const res = await fetch(url, { headers: { 'user-agent': 'Mozilla/5.0' } });
	if (!res.ok) {
		throw new Error(`Greenhouse API failed: ${res.status} ${await res.text()}`);
	}
	const data = await res.json();
	const jobs = data?.jobs || [];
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


