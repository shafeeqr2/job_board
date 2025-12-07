import { useMemo } from 'react';
import { useJobs } from '../state/JobsContext';
import type { JobStatus, RemoteType, RoleCategory } from '../types';
import { canonicalizeLocation, MAJOR_TECH_LOCATIONS } from '../utils/location';

const statuses: { label: string; value: JobStatus }[] = [
	{ label: 'Not applied', value: 'not_applied' },
	{ label: 'Applied', value: 'applied' },
	{ label: 'In progress', value: 'in_progress' },
	{ label: 'Rejected', value: 'rejected' },
	{ label: 'Offer', value: 'offer' },
];

const remoteTypes: { label: string; value: RemoteType }[] = [
	{ label: 'Remote', value: 'remote' },
	{ label: 'Hybrid', value: 'hybrid' },
	{ label: 'On-site', value: 'onsite' },
];

const roles: { label: string; value: RoleCategory }[] = [
	{ label: 'Frontend', value: 'frontend' },
	{ label: 'Backend', value: 'backend' },
	{ label: 'Full-Stack', value: 'fullstack' },
	{ label: 'Software', value: 'software' },
	{ label: 'AI', value: 'ai' },
	{ label: 'Mobile', value: 'mobile' },
	{ label: 'Platform', value: 'platform' },
	{ label: 'DevOps', value: 'devops' },
	{ label: 'ML', value: 'ml' },
];

export function JobFilters() {
	const { jobs, filters, setFilters } = useJobs();

	const companies = useMemo(() => {
		const set = new Set<string>();
		for (const j of jobs) set.add(j.company);
		return Array.from(set).sort();
	}, [jobs]);
	const locations = useMemo(() => {
		const set = new Set<string>();
		for (const loc of MAJOR_TECH_LOCATIONS) set.add(loc);
		for (const j of jobs) {
			const list = j.locations && j.locations.length ? j.locations : [canonicalizeLocation(j.location || '')];
			for (const loc of list) {
				if (loc) set.add(loc);
			}
		}
		return Array.from(set).sort();
	}, [jobs]);

	const baseStyle: React.CSSProperties = {
		background: 'var(--card)',
		color: 'var(--text)',
		border: '1px solid var(--border)',
		borderRadius: 8,
		padding: '8px 10px',
	};

	return (
		<div
			style={{
				display: 'grid',
				gridTemplateColumns: 'repeat(6, minmax(0, 1fr))',
				gap: 8,
				alignItems: 'center',
				marginBottom: 12,
			}}
		>
			<select
				multiple
				value={filters.companies}
				onChange={(e) => setFilters({ companies: Array.from(e.target.selectedOptions).map((o) => o.value) })}
				style={{ ...baseStyle, minHeight: 90 }}
			>
				{companies.map((c) => (
					<option key={c} value={c}>
						{c}
					</option>
				))}
			</select>
			<select
				multiple
				value={filters.locations}
				onChange={(e) => setFilters({ locations: Array.from(e.target.selectedOptions).map((o) => o.value) })}
				style={{ ...baseStyle, minHeight: 90 }}
			>
				{locations.map((l) => (
					<option key={l} value={l}>
						{l}
					</option>
				))}
			</select>
			<select
				multiple
				value={filters.roles}
				onChange={(e) => setFilters({ roles: Array.from(e.target.selectedOptions).map((o) => o.value as RoleCategory) })}
				style={{ ...baseStyle, minHeight: 90 }}
			>
				{roles.map((r) => (
					<option key={r.value} value={r.value}>
						{r.label}
					</option>
				))}
			</select>
			<select
				multiple
				value={filters.remotes}
				onChange={(e) => setFilters({ remotes: Array.from(e.target.selectedOptions).map((o) => o.value as RemoteType) })}
				style={{ ...baseStyle, minHeight: 90 }}
			>
				{remoteTypes.map((r) => (
					<option key={r.value} value={r.value}>
						{r.label}
					</option>
				))}
			</select>
			<select
				multiple
				value={filters.statuses}
				onChange={(e) => setFilters({ statuses: Array.from(e.target.selectedOptions).map((o) => o.value as JobStatus) })}
				style={{ ...baseStyle, minHeight: 90 }}
			>
				{statuses.map((s) => (
					<option key={s.value} value={s.value}>
						{s.label}
					</option>
				))}
			</select>
			<label style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
				<input
					type="checkbox"
					checked={filters.favoritesOnly}
					onChange={(e) => setFilters({ favoritesOnly: e.target.checked })}
				/>
				Favorites only
			</label>
		</div>
	);
}


