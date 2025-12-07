import { createContext, useContext, useEffect, useMemo, useState } from 'react';
import type { Job, JobStatus, JobsApiResponse, RemoteType, RoleCategory, Preferences } from '../types';
import { getAllJobs, mergeRemoteJobs, toggleFavorite as dbToggleFavorite, updateJobNotes, updateJobStatus, clearAllJobs } from '../db/indexedDb';
import { getPreferences, savePreferences } from '../db/preferences';

export interface JobsFilters {
	search: string;
	companies: string[]; // empty => any
	locations: string[]; // canonical: "City, CC", empty => any
	roles: RoleCategory[]; // empty => any
	remotes: RemoteType[]; // empty => any
	statuses: JobStatus[]; // empty => any
	favoritesOnly: boolean;
}

interface JobsContextValue {
	jobs: Job[];
	filters: JobsFilters;
	setFilters: (f: Partial<JobsFilters>) => void;
	resetFilters: () => void;
	refreshFromServer: () => Promise<void>;
	clearJobs: () => Promise<void>;
	setStatus: (id: string, status: JobStatus) => Promise<void>;
	setNotes: (id: string, notes: string) => Promise<void>;
	toggleFavorite: (id: string) => Promise<void>;
	saveCurrentAsPreferences: () => Promise<void>;
}

const defaultFilters: JobsFilters = {
	search: '',
	companies: [],
	locations: [],
	roles: [],
	remotes: [],
	statuses: [],
	favoritesOnly: false,
};

const Ctx = createContext<JobsContextValue | undefined>(undefined);

export function JobsProvider({ children }: { children: React.ReactNode }) {
	const [jobs, setJobs] = useState<Job[]>([]);
	const [filters, setFiltersState] = useState<JobsFilters>(defaultFilters);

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
					// keep locations optional; user can filter later
					search: prefs.keywords.join(' '),
				}));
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
			const res = await fetch('/api/jobs');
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

	const setStatus = async (id: string, status: JobStatus) => {
		await updateJobStatus(id, status);
		setJobs((cur) => cur.map((j) => (j.id === id ? { ...j, status } : j)));
	};

	const setNotes = async (id: string, notes: string) => {
		await updateJobNotes(id, notes);
		setJobs((cur) => cur.map((j) => (j.id === id ? { ...j, notes } : j)));
	};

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

	const saveCurrentAsPreferences = async () => {
		// Capture current filter choices as defaults
		const prefs: Preferences = {
			id: 'user',
			roles: filters.roles,
			remote: filters.remotes,
			locations: filters.locations,
			keywords: filters.search ? filters.search.split(/\s+/).filter(Boolean) : [],
		};
		await savePreferences(prefs);
	};

	const value = useMemo<JobsContextValue>(
		() => ({
			jobs,
			filters,
			setFilters,
			resetFilters,
			refreshFromServer,
			clearJobs,
			setStatus,
			setNotes,
			toggleFavorite,
			saveCurrentAsPreferences,
		}),
		[jobs, filters],
	);

	return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useJobs() {
	const ctx = useContext(Ctx);
	if (!ctx) throw new Error('useJobs must be used within JobsProvider');
	return ctx;
}


