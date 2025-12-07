const countryCodeFromText = (t: string): string | null => {
	if (/\b(canada|ca)\b/.test(t)) return 'CA';
	if (/\b(united states|usa|us)\b/.test(t)) return 'US';
	if (/\b(saudi arabia|ksa|sa)\b/.test(t)) return 'KSA';
	if (/\b(united kingdom|uk|gb|england|scotland|wales)\b/.test(t)) return 'UK';
	return null;
};

const cityToCountryGuess: Record<string, string> = {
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

function toTitleCaseCity(s: string): string {
	return s
		.split(' ')
		.filter(Boolean)
		.map((w) => w[0]?.toUpperCase() + w.slice(1))
		.join(' ');
}

function normalizeKey(s: string): string {
	return s.trim().toLowerCase().replace(/\s+/g, ' ').replace(/[,;]/g, ',').replace(/\s*-\s*/g, ' - ');
}

export function canonicalizeLocation(raw: string): string {
	if (!raw) return '';
	const k = normalizeKey(raw);
	const isRemote = /\bremote\b/.test(k);
	const ccFromText = countryCodeFromText(k);

	if (isRemote) {
		if (ccFromText) return `Remote, ${ccFromText}`;
		return 'Remote, Any';
	}

	// Try "City, ..." by taking first segment
	const [first] = k.split(',');
	const cityKey = first?.trim() || '';
	let cc = ccFromText || cityToCountryGuess[cityKey] || null;
	const city = toTitleCaseCity(cityKey || ''); // title case city
	if (city && cc) return `${city}, ${cc}`;
	// Fallback: return raw but trimmed
	return city ? city : raw.trim();
}

// Predefined major tech locations in canonical "City, CC" or "Remote, CC" format
export const MAJOR_TECH_LOCATIONS: string[] = [
	'Remote, US',
	'Remote, CA',
	'Remote, UK',
	'Remote, Any',
	'San Francisco, US',
	'New York, US',
	'Seattle, US',
	'Austin, US',
	'Boston, US',
	'Los Angeles, US',
	'Chicago, US',
	'Dallas, US',
	'Houston, US',
	'Miami, US',
	'Denver, US',
	'Atlanta, US',
	'San Jose, US',
	'San Diego, US',
	'Washington, US',
	'Toronto, CA',
	'Vancouver, CA',
	'Montreal, CA',
	'Ottawa, CA',
	'Waterloo, CA',
	'Kitchener, CA',
	'Calgary, CA',
	'London, UK',
	'Cambridge, UK',
	'Manchester, UK',
	'Dublin, IE',
	'Berlin, DE',
	'Munich, DE',
	'Paris, FR',
	'Amsterdam, NL',
	'Stockholm, SE',
	'Copenhagen, DK',
	'Zurich, CH',
	'Tel Aviv, IL',
	'Riyadh, KSA',
	'Dubai, AE',
	'Bengaluru, IN',
	'Hyderabad, IN',
	'Pune, IN',
	'Gurugram, IN',
	'Singapore, SG',
	'Tokyo, JP',
	'Seoul, KR',
	'Sydney, AU',
	'Melbourne, AU',
	'Auckland, NZ',
];


