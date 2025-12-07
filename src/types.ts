export type JobStatus =
	| 'not_applied'
	| 'applied'
	| 'in_progress'
	| 'rejected'
	| 'offer'
	| 'not_interested'
	| 'referral';

export type RemoteType = 'remote' | 'hybrid' | 'onsite' | 'unspecified';
export type RoleCategory =
	| 'frontend'
	| 'backend'
	| 'fullstack'
	| 'software'
	| 'ai'
	| 'mobile'
	| 'platform'
	| 'devops'
	| 'ml'
	| 'unspecified';

export interface Job {
	id: string; // stable id (hash of url or source id)
	company: string;
	title: string;
	location: string; // primary/canonical location for display fallback
	locations?: string[]; // all canonical locations (e.g., ['Seattle, US', 'Toronto, CA'])
	url: string;
	description: string;
	datePosted?: string; // ISO string
	createdAt: number; // ingest timestamp
	source: string; // e.g., 'lever:company', 'greenhouse:company', 'workday:company', 'custom:url'
	tags: string[];
	remoteType: RemoteType;
	roleCategory: RoleCategory;
	// Client-managed fields
	status: JobStatus;
	notes?: string;
	isFavorite?: boolean;
}

export interface JobsApiResponse {
	jobs: Job[];
}

export interface ProfileKeyword {
	term: string; // normalized lower-case token
	weight: number; // 1..10, higher = more desirable
}

export interface UserProfile {
	raw: string;
	keywords: ProfileKeyword[]; // weighted keyword list
}

export interface Preferences {
	id: 'user';
	roles: RoleCategory[];
	remote: RemoteType[];
	locations: string[];
	keywords: string[];
	profile?: UserProfile;
	/** Minimum match percentage (0-100) to filter jobs; optional for backward compatibility */
	minMatch?: number;
}


