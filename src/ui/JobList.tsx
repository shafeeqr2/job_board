import { useMemo, useState } from 'react';
import { useJobs } from '../state/JobsContext';
import { StatusDropdown } from './StatusDropdown';
import type { Job, JobStatus, RemoteType, RoleCategory } from '../types';
import { canonicalizeLocation, MAJOR_TECH_LOCATIONS } from '../utils/location';
import { HeaderFilter } from './HeaderFilter';

type SortKey = 'date' | 'title' | 'company';

function matchesSearch(job: Job, q: string) {
	if (!q) return true;
	const s = q.toLowerCase();
	return (
		job.title.toLowerCase().includes(s) ||
		job.company.toLowerCase().includes(s) ||
		(job.location || '').toLowerCase().includes(s)
	);
}

export function JobList() {
	const { jobs, filters, setNotes, toggleFavorite, setFilters, saveCurrentAsPreferences, refreshFromServer } =
		useJobs();
	const [scanning, setScanning] = useState(false);
	const [sortKey, setSortKey] = useState<SortKey>('date');

	const roleOptions: { label: string; value: RoleCategory }[] = useMemo(
		() => [
			{ label: 'Frontend', value: 'frontend' },
			{ label: 'Backend', value: 'backend' },
			{ label: 'Full-Stack', value: 'fullstack' },
			{ label: 'Software', value: 'software' },
			{ label: 'AI', value: 'ai' },
			{ label: 'Mobile', value: 'mobile' },
			{ label: 'Platform', value: 'platform' },
			{ label: 'DevOps', value: 'devops' },
			{ label: 'ML', value: 'ml' },
		],
		[],
	);

	const remoteOptions: { label: string; value: RemoteType }[] = useMemo(
		() => [
			{ label: 'Remote', value: 'remote' },
			{ label: 'Hybrid', value: 'hybrid' },
			{ label: 'On-site', value: 'onsite' },
		],
		[],
	);

	const statusOptions: { label: string; value: JobStatus }[] = useMemo(
		() => [
			{ label: 'Not applied', value: 'not_applied' },
			{ label: 'Applied', value: 'applied' },
			{ label: 'In progress', value: 'in_progress' },
			{ label: 'Rejected', value: 'rejected' },
			{ label: 'Offer', value: 'offer' },
			{ label: 'Not interested', value: 'not_interested' },
			{ label: 'Referral', value: 'referral' },
		],
		[],
	);

	const companyOptions = useMemo(
		() => Array.from(new Set(jobs.map((j) => j.company))).sort().map((c) => ({ label: c, value: c })),
		[jobs],
	);
	const locationOptions = useMemo(
		() => MAJOR_TECH_LOCATIONS.slice().sort().map((l) => ({ label: l, value: l })),
		[],
	);

	const filtered = useMemo(() => {
		const base = filters.favoritesOnly ? jobs.filter((j) => !!j.isFavorite) : jobs;
		const companiesSet = new Set(filters.companies);
		const locationsSet = new Set(filters.locations);
		const rolesSet = new Set(filters.roles);
		const remotesSet = new Set(filters.remotes);
		const statusesSet = new Set(filters.statuses);
		const hasCompanies = companiesSet.size > 0;
		const hasLocations = locationsSet.size > 0;
		const hasRoles = rolesSet.size > 0;
		const hasRemotes = remotesSet.size > 0;
		const hasStatuses = statusesSet.size > 0;
		const hasSearch = !!filters.search?.trim();

		return base
			.filter((j) => {
				// AND across groups
				if (hasSearch && !matchesSearch(j, filters.search)) return false;
				if (hasCompanies && !companiesSet.has(j.company)) return false;
				if (hasRoles && !rolesSet.has(j.roleCategory)) return false;
				if (hasRemotes && !remotesSet.has(j.remoteType)) return false;
				if (hasStatuses && !statusesSet.has(j.status)) return false;
				if (hasLocations) {
					const list =
						j.locations && j.locations.length ? j.locations : [canonicalizeLocation(j.location || '')];
					let ok = false;
					for (const loc of list) {
						if (locationsSet.has(loc)) {
							ok = true;
							break;
						}
					}
					if (!ok) return false;
				}
				return true;
			})
			.sort((a, b) => {
				if (sortKey === 'company') return a.company.localeCompare(b.company);
				if (sortKey === 'title') return a.title.localeCompare(b.title);
				const ad = a.datePosted ? Date.parse(a.datePosted) : 0;
				const bd = b.datePosted ? Date.parse(b.datePosted) : 0;
				return bd - ad;
			});
	}, [jobs, filters, sortKey]);

	return (
		<div className="card" style={{ overflow: 'visible' }}>
			<div
				style={{
					display: 'flex',
					justifyContent: 'space-between',
					alignItems: 'center',
					padding: '8px 12px',
					borderBottom: '1px solid var(--border)',
					gap: 12,
				}}
			>
				<div style={{ display: 'flex', alignItems: 'center', gap: 12, flex: 1 }}>
					<div style={{ fontSize: 12, color: 'var(--muted)' }}>
						{filtered.length} result{filtered.length === 1 ? '' : 's'}
					</div>
					<input
						placeholder="Search (title, company, location)"
						value={filters.search}
						onChange={(e) => setFilters({ search: e.target.value })}
						style={{
							flex: 1,
							background: 'transparent',
							color: 'var(--text)',
							border: '1px solid var(--border)',
							borderRadius: 6,
							padding: '6px 8px',
							minWidth: 200,
						}}
					/>
				</div>
				<div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
					<span style={{ fontSize: 12, color: 'var(--muted)' }}>Sort by</span>
					<select
						value={sortKey}
						onChange={(e) => setSortKey(e.target.value as SortKey)}
						style={{
							background: 'transparent',
							color: 'var(--text)',
							border: '1px solid var(--border)',
							borderRadius: 6,
							padding: '6px 8px',
						}}
					>
						<option value="date">Date</option>
						<option value="title">Title</option>
						<option value="company">Company</option>
					</select>
					<button
						onClick={saveCurrentAsPreferences}
						className="btn btn-outline btn-sm"
						title="Save current filters as preferences"
					>
						<span style={{ fontSize: 12 }}>💾</span>
						Save filters
					</button>
					<button
						onClick={async () => {
							try {
								setScanning(true);
								const payload: any = {};
								if (filters.locations && filters.locations.length) payload.locations = filters.locations;
								if (filters.roles && filters.roles.length) payload.roles = filters.roles;
								const body = JSON.stringify(payload);
								await fetch('/api/scan', {
									method: 'POST',
									headers: { 'content-type': 'application/json' },
									body,
								});
								// give it a small delay to start, then try a refresh
								setTimeout(() => {
									refreshFromServer();
								}, 3000);
							} finally {
								setTimeout(() => setScanning(false), 1000);
							}
						}}
						className="btn btn-primary btn-sm"
						title="Scan career pages in background"
						disabled={scanning}
					>
						{scanning ? <span className="spinner" aria-hidden="true" /> : <span style={{ fontSize: 12 }}>⟳</span>}
						{scanning ? 'Scanning…' : 'Scan'}
					</button>
				</div>
			</div>
			<table className="table">
				<thead>
					<tr style={{ textAlign: 'left', fontSize: 12, color: 'var(--muted)' }}>
						<th></th>
						<th>Title</th>
						<th>
							<span>Company</span>
							<HeaderFilter
								label="Company"
								options={companyOptions}
								values={filters.companies}
								onChange={(vals) => setFilters({ companies: vals })}
								minWidth={220}
							/>
						</th>
						<th>
							<span>Location</span>
							<HeaderFilter
								label="Location"
								options={locationOptions}
								values={filters.locations}
								onChange={(vals) => setFilters({ locations: vals })}
								minWidth={260}
							/>
						</th>
						<th>
							<span>Type</span>
							<HeaderFilter
								label="Type"
								options={remoteOptions}
								values={filters.remotes}
								onChange={(vals) => setFilters({ remotes: vals as RemoteType[] })}
								minWidth={180}
							/>
						</th>
						<th>
							<span>Role</span>
							<HeaderFilter
								label="Role"
								options={roleOptions}
								values={filters.roles}
								onChange={(vals) => setFilters({ roles: vals as RoleCategory[] })}
								minWidth={220}
							/>
						</th>
						<th>Posted</th>
						<th>
							<span>Status</span>
							<HeaderFilter
								label="Status"
								options={statusOptions}
								values={filters.statuses}
								onChange={(vals) => setFilters({ statuses: vals as JobStatus[] })}
								minWidth={200}
							/>
						</th>
						<th>Notes</th>
						<th></th>
					</tr>
				</thead>
				<tbody>
					{filtered.map((j) => (
						<tr key={j.id}>
							<td>
								<button
									onClick={() => toggleFavorite(j.id)}
									title={j.isFavorite ? 'Unstar' : 'Star'}
									style={{
										background: 'transparent',
										border: 'none',
										cursor: 'pointer',
										color: j.isFavorite ? 'gold' : 'var(--muted)',
										fontSize: 16,
									}}
								>
									★
								</button>
							</td>
							<td>
								<div style={{ display: 'flex', flexDirection: 'column' }}>
									<a
										href={j.url}
										target="_blank"
										rel="noreferrer"
										style={{ color: 'var(--text)', textDecoration: 'none' }}
									>
										{j.title}
									</a>
									<div style={{ fontSize: 12, color: 'var(--muted)' }}>{j.source}</div>
								</div>
							</td>
							<td>{j.company}</td>
							<td>
								{(j.locations && j.locations.length
									? j.locations
									: [canonicalizeLocation(j.location || '')]
								)
									.filter(Boolean)
									.join(', ') || '—'}
							</td>
							<td style={{ textTransform: 'capitalize' }}>{j.remoteType}</td>
							<td style={{ textTransform: 'capitalize' }}>{j.roleCategory}</td>
							<td>{j.datePosted ? new Date(j.datePosted).toLocaleDateString() : '—'}</td>
							<td>
								<StatusDropdown id={j.id} value={j.status} />
							</td>
							<td>
								<input
									placeholder="Add note"
									defaultValue={j.notes || ''}
									onBlur={(e) => setNotes(j.id, e.target.value)}
									className="input"
									style={{ width: 220 }}
								/>
							</td>
							<td style={{ textAlign: 'right' }}>
								<a
									href={j.url}
									target="_blank"
									rel="noreferrer"
									className="btn btn-accent"
									style={{ textDecoration: 'none' }}
								>
									Open
								</a>
							</td>
						</tr>
					))}
				</tbody>
			</table>
		</div>
	);
}


