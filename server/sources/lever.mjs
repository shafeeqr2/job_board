function titleCaseSlug(slug) {
	return String(slug || '')
		.replace(/[-_]+/g, ' ')
		.replace(/\b\w/g, (m) => m.toUpperCase());
}

export async function fetchLeverJobs(companySlug) {
	const url = `https://api.lever.co/v0/postings/${companySlug}?mode=json`;
	const res = await fetch(url, { headers: { 'user-agent': 'Mozilla/5.0' } });
	if (res.status === 404) {
		console.warn(`Lever board not found for ${companySlug} (${url}); skipping.`);
		return [];
	}
	if (!res.ok) {
		throw new Error(`Lever API failed: ${res.status} ${await res.text()}`);
	}
	const data = await res.json();
	return (data || []).map((p) => ({
		id: p.id,
		company: titleCaseSlug(companySlug),
		title: p.text,
		location: p?.categories?.location || '',
		url: p.hostedUrl,
		description: (p.descriptionPlain || '').slice(0, 12000),
		datePosted: p.createdAt ? new Date(p.createdAt).toISOString() : undefined,
		source: `lever:${companySlug}`,
		tags: (p?.tags || []).slice(0, 10),
	}));
}


