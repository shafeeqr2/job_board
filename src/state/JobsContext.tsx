import { createContext, useContext, useEffect, useMemo, useState, useCallback, startTransition } from 'react';
import type {
	Job,
	JobStatus,
	JobsApiResponse,
	RemoteType,
	RoleCategory,
	Preferences,
	UserProfile,
	ProfileKeyword,
} from '../types';
import { getAllJobs, mergeRemoteJobs, toggleFavorite as dbToggleFavorite, updateJobNotes, updateJobStatus, clearAllJobs, deleteJob } from '../db/indexedDb';
import { getPreferences, savePreferences } from '../db/preferences';

export interface JobsFilters {
	search: string;
	companies: string[]; // empty => any
	locations: string[]; // canonical: "City, CC", empty => any
	roles: RoleCategory[]; // empty => any
	remotes: RemoteType[]; // empty => any
	statuses: JobStatus[]; // empty => any
	favoritesOnly: boolean;
	minMatch: number; // 0-100, minimum profile match percent
}

interface JobsContextValue {
	jobs: Job[];
	filters: JobsFilters;
	setFilters: (f: Partial<JobsFilters>) => void;
	resetFilters: () => void;
	refreshFromServer: () => Promise<void>;
	clearJobs: () => Promise<void>;
	profileKeywords: string[]; // terms only (for quick checks)
	profileTerms: ProfileKeyword[]; // weighted terms
	profileRaw?: string;
	saveProfile: (profile: UserProfile) => Promise<void>;
	setStatus: (id: string, status: JobStatus) => Promise<void>;
	setNotes: (id: string, notes: string) => Promise<void>;
	toggleFavorite: (id: string) => Promise<void>;
	saveCurrentAsPreferences: () => Promise<void>;
	removeJob: (id: string) => Promise<void>;
}

const defaultFilters: JobsFilters = {
	search: '',
	companies: [],
	locations: [],
	roles: [],
	remotes: [],
	statuses: [],
	favoritesOnly: false,
	minMatch: 0,
};

const Ctx = createContext<JobsContextValue | undefined>(undefined);

export function JobsProvider({ children }: { children: React.ReactNode }) {
	const [jobs, setJobs] = useState<Job[]>([]);
	const [filters, setFiltersState] = useState<JobsFilters>(defaultFilters);
	const [profileKeywords, setProfileKeywords] = useState<string[]>([]);
	const [profileTerms, setProfileTerms] = useState<ProfileKeyword[]>([]);
	const [profileRaw, setProfileRaw] = useState<string | undefined>(undefined);

	useEffect(() => {
		async function bootstrap() {
			const local = await getAllJobs();
			setJobs(local);
			// Load and apply saved preferences (as default filters/search)
			const prefs = await getPreferences();
			if (prefs) {
				setFiltersState((cur) => ({
					...cur,
					roles: prefs.roles || [],
					remotes: prefs.remote || [],
					// restore saved location filters (canonical "City, CC" values)
					locations: Array.isArray(prefs.locations) ? prefs.locations : [],
					search: prefs.keywords.join(' '),
					minMatch: typeof prefs.minMatch === 'number' ? prefs.minMatch : cur.minMatch,
				}));
				if (prefs.profile) {
					const terms: ProfileKeyword[] = Array.isArray(prefs.profile.keywords)
						? (prefs.profile.keywords as any[]).map((k: any) =>
								typeof k === 'string' ? { term: k, weight: 5 } : { term: String(k.term || ''), weight: Number(k.weight || 5) },
						  )
						: [];
					setProfileTerms(terms);
					setProfileKeywords(terms.map((t) => t.term));
					setProfileRaw(prefs.profile.raw || '');
				}
			}
			await refreshFromServer();
		}
		bootstrap();
	}, []);

	const setFilters = (f: Partial<JobsFilters>) => {
		setFiltersState((cur) => ({ ...cur, ...f }));
	};

	const refreshFromServer = async () => {
		try {
			const res = await fetch(`/api/jobs?t=${Date.now()}`, { cache: 'no-store' });
			if (!res.ok) return;
			const data = (await res.json()) as JobsApiResponse;
			const merged = await mergeRemoteJobs(
				data.jobs.map((j) => ({
					...j,
					status: j.status ?? 'not_applied',
					isFavorite: j.isFavorite ?? false,
				})),
			);
			setJobs(merged);
		} catch {
			// ignore network errors for offline
		}
	};

	const setStatus = useCallback(async (id: string, status: JobStatus) => {
		// Optimistic UI: update immediately for snappy dropdown, persist in background
		startTransition(() => {
			setJobs((cur) => cur.map((j) => (j.id === id ? { ...j, status } : j)));
		});
		try {
			await updateJobStatus(id, status);
		} catch {
			// ignore; if needed we could revert on failure
		}
	}, []);

	const setNotes = useCallback(async (id: string, notes: string) => {
		await updateJobNotes(id, notes);
		setJobs((cur) => cur.map((j) => (j.id === id ? { ...j, notes } : j)));
	}, []);

	const toggleFavorite = async (id: string) => {
		await dbToggleFavorite(id);
		setJobs((cur) => cur.map((j) => (j.id === id ? { ...j, isFavorite: !j.isFavorite } : j)));
	};

	const resetFilters = () => {
		setFiltersState(defaultFilters);
	};

	const clearJobs = async () => {
		await clearAllJobs();
		setJobs([]);
	};

	const saveProfile = async (profile: UserProfile) => {
		const existing = (await getPreferences()) || {
			id: 'user',
			roles: [],
			remote: [],
			locations: [],
			keywords: [],
		};
		const next: Preferences = { ...existing, profile };
		await savePreferences(next);
		const terms = (profile.keywords || []).map((k) =>
			typeof (k as any) === 'string' ? { term: k as any, weight: 5 } : (k as ProfileKeyword),
		);
		setProfileTerms(terms);
		setProfileKeywords(terms.map((t) => t.term));
		setProfileRaw(profile.raw || '');
	};

	const saveCurrentAsPreferences = async () => {
		// Capture current filter choices as defaults
		const prefs: Preferences = {
			id: 'user',
			roles: filters.roles,
			remote: filters.remotes,
			locations: filters.locations,
			keywords: filters.search ? filters.search.split(/\s+/).filter(Boolean) : [],
			// preserve weighted profile terms (do NOT downgrade to plain strings)
			profile: profileRaw ? { raw: profileRaw, keywords: profileTerms || [] } : undefined,
			minMatch: filters.minMatch,
		};
		await savePreferences(prefs);
	};

	const removeJob = async (id: string) => {
		await deleteJob(id);
		setJobs((cur) => cur.filter((j) => j.id !== id));
	};

	const value = useMemo<JobsContextValue>(
		() => ({
			jobs,
			filters,
			setFilters,
			resetFilters,
			refreshFromServer,
			clearJobs,
			profileKeywords,
			profileTerms,
			profileRaw,
			saveProfile,
			setStatus,
			setNotes,
			toggleFavorite,
			saveCurrentAsPreferences,
			removeJob,
		}),
		[jobs, filters, profileKeywords, profileTerms, profileRaw],
	);

	return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useJobs() {
	const ctx = useContext(Ctx);
	if (!ctx) throw new Error('useJobs must be used within JobsProvider');
	return ctx;
}


