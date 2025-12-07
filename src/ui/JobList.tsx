import { useMemo, useRef, useState } from 'react';
import { useJobs } from '../state/JobsContext';
import { StatusDropdown } from './StatusDropdown';
import type { Job, JobStatus, RemoteType, RoleCategory, ProfileKeyword } from '../types';
import { canonicalizeLocation, MAJOR_TECH_LOCATIONS } from '../utils/location';
import { HeaderFilter } from './HeaderFilter';
import { ProfileMenu } from './ProfileMenu';

type SortKey = 'date' | 'title' | 'company' | 'match';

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
	const {
		jobs,
		filters,
		setNotes,
		toggleFavorite,
		setFilters,
		saveCurrentAsPreferences,
		refreshFromServer,
		clearJobs,
		removeJob,
	} =
		useJobs();
	const [scanning, setScanning] = useState(false);
	const scanRefreshTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
	const [sortKey, setSortKey] = useState<SortKey>('date');
	const { profileTerms } = useJobs();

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
				// Match threshold (applies only when profile is present)
				if (profileTerms.length && filters.minMatch > 0) {
					const score = computeMatchScore(j, profileTerms) * 100;
					if (score < filters.minMatch) return false;
				}
				return true;
			})
			.sort((a, b) => {
				if (sortKey === 'match') {
					const am = computeMatchScore(a, profileTerms);
					const bm = computeMatchScore(b, profileTerms);
					return bm - am;
				}
				if (sortKey === 'company') return a.company.localeCompare(b.company);
				if (sortKey === 'title') return a.title.localeCompare(b.title);
				const ad = a.datePosted ? Date.parse(a.datePosted) : 0;
				const bd = b.datePosted ? Date.parse(b.datePosted) : 0;
				return bd - ad;
			});
	}, [jobs, filters, sortKey, profileTerms]);

	function normalizeToken(t: unknown): string {
		const x = (t ?? '').toString().toLowerCase();
		if (x === 'c#') return 'csharp';
		if (x.includes('node.js')) return 'node';
		if (x.includes('react.js')) return 'react';
		return x.replace(/[^a-z0-9+#.]/g, ' ');
	}

	function tokenize(text: unknown): string[] {
		return normalizeToken(text)
			.split(/\s+/)
			.filter(Boolean);
	}

	function computeMatchScore(job: Job, keywords: ProfileKeyword[]): number {
		if (!keywords || !keywords.length) return 0;
		// Build token bag from job fields
		const bag = new Set<string>();
		bag.add((job.roleCategory || '').toString().toLowerCase());
		for (const t of tokenize(job.title || '')) bag.add(t);
		for (const t of tokenize(job.description || '')) bag.add(t);
		for (const t of (job.tags || [])) for (const v of tokenize(t)) bag.add(v);
		// Sum matched weights and count matched terms
		let sum = 0;
		let matchedCount = 0;
		for (const k of keywords) {
			const term = (k as any)?.term ?? (k as unknown as string);
			const weight = Number((k as any)?.weight ?? 5);
			if (term && bag.has(String(term))) {
				const w = Number.isFinite(weight) ? Math.max(1, Math.min(10, weight)) : 5;
				sum += w;
				matchedCount += 1;
			}
		}
		// denom = max(5, number of profile terms that appear in the job)
		const denom = Math.max(5, matchedCount);
		return denom > 0 ? Math.min(1, sum / (10 * denom)) : 0;
	}

	function matchColor(score: number): string {
		// thresholds: >=0.7 strong (accent-2), >=0.4 medium (accent), else muted
		if (score >= 0.7) return 'var(--accent-2)';
		if (score >= 0.4) return 'var(--accent)';
		return 'var(--muted)';
	}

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
						className="input toolbar-search"
					/>
				</div>
				<div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
					<span className="toolbar-icon" title="Sort by">⇅</span>
					<select
						value={sortKey}
						onChange={(e) => setSortKey(e.target.value as SortKey)}
						className="select select-compact"
					>
						<option value="date">Date</option>
						<option value="title">Title</option>
						<option value="company">Company</option>
						<option value="match">Match</option>
					</select>
					{profileTerms.length ? (
						<div style={{ display: 'flex', alignItems: 'center', gap: 6, marginLeft: 8 }}>
							<span className="toolbar-icon" title="Min match">🎯</span>
							<input
								type="range"
								min={0}
								max={100}
								step={10}
								value={filters.minMatch}
								onChange={(e) => setFilters({ minMatch: parseInt(e.target.value, 10) })}
								className="slider-compact"
							/>
							<span className="hide-md" style={{ fontSize: 12, color: 'var(--text)' }}>{filters.minMatch}%</span>
						</div>
					) : null}
					<ProfileMenu />
					<button
						onClick={saveCurrentAsPreferences}
						className="btn btn-outline btn-sm btn-icon"
						title="Save current filters as preferences"
					>
						<span style={{ fontSize: 12 }}>💾</span>
					</button>
					<button
						onClick={async () => {
							const ok = confirm('Clear all jobs? This will remove your local list and clear the server cache until the next Scan.');
							if (!ok) return;
							try {
								// Attempt to stop any running scan, and cancel any pending auto-refresh timer
								try {
									await fetch('/api/scan/stop', { method: 'POST' });
								} catch {}
								if (scanRefreshTimer.current) {
									clearTimeout(scanRefreshTimer.current);
									scanRefreshTimer.current = null;
								}
								// Clear server copy so refresh does not repopulate immediately
								const resp = await fetch('/api/clear', { method: 'POST' });
								if (!resp.ok) {
									// Server didn't clear; skip refresh to avoid repopulating from stale server
									await clearJobs();
									return;
								}
							} catch {}
							await clearJobs();
							// Refresh UI state from server (should be empty now)
							await refreshFromServer();
						}}
						className="btn btn-outline btn-sm btn-icon"
						title="Clear local and server jobs"
					>
						🗑️ Clear jobs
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
								if (scanRefreshTimer.current) {
									clearTimeout(scanRefreshTimer.current);
								}
								scanRefreshTimer.current = setTimeout(() => {
									refreshFromServer();
								}, 3000);
							} finally {
								// keep the banner visible a bit longer; user can continue browsing
								setTimeout(() => setScanning(false), 20000);
							}
						}}
						className="btn btn-primary btn-sm btn-icon"
						title="Scan career pages in background"
						disabled={scanning}
					>
						{scanning ? <span className="spinner" aria-hidden="true" /> : <span style={{ fontSize: 12 }}>⟳</span>}
					</button>
				</div>
			</div>
			{scanning ? (
				<div
					style={{
						padding: '8px 12px',
						borderBottom: '1px solid var(--border)',
						background: 'var(--card)',
						color: 'var(--muted)',
						fontSize: 12,
					}}
				>
					Scanning companies in the background… results will appear shortly.
				</div>
			) : null}
			<table className="table">
				<colgroup>
					<col className="col-title" style={{ width: '24%' }} />
					<col className="col-company" style={{ width: '14%' }} />
					<col className="col-location" style={{ width: '18%' }} />
					<col className="col-remote" style={{ width: '6%' }} />
					<col className="col-role" style={{ width: '6%' }} />
					<col className="col-match" style={{ width: '6%' }} />
					<col className="col-posted" style={{ width: '6%' }} />
					<col className="col-status" style={{ width: '6%' }} />
					<col className="col-notes" style={{ width: '8%' }} />
					<col className="col-actions" style={{ width: '6%' }} />
				</colgroup>
				<thead>
					<tr style={{ textAlign: 'left', fontSize: 12, color: 'var(--muted)' }}>
						<th className="col-title">Title</th>
						<th className="col-company">
							<span>Company</span>
							<HeaderFilter
								label="Company"
								options={companyOptions}
								values={filters.companies}
								onChange={(vals) => setFilters({ companies: vals })}
								minWidth={220}
							/>
						</th>
						<th className="col-location">
							<span>Location</span>
							<HeaderFilter
								label="Location"
								options={locationOptions}
								values={filters.locations}
								onChange={(vals) => setFilters({ locations: vals })}
								minWidth={260}
							/>
						</th>
						<th className="col-remote">
							<span>Type</span>
							<HeaderFilter
								label="Type"
								options={remoteOptions}
								values={filters.remotes}
								onChange={(vals) => setFilters({ remotes: vals as RemoteType[] })}
								minWidth={180}
							/>
						</th>
						<th className="col-role">
							<span>Role</span>
							<HeaderFilter
								label="Role"
								options={roleOptions}
								values={filters.roles}
								onChange={(vals) => setFilters({ roles: vals as RoleCategory[] })}
								minWidth={220}
							/>
						</th>
						<th className="col-match">Match</th>
						<th className="col-posted">Posted</th>
						<th className="col-status">
							<span>Status</span>
							<HeaderFilter
								label="Status"
								options={statusOptions}
								values={filters.statuses}
								onChange={(vals) => setFilters({ statuses: vals as JobStatus[] })}
								minWidth={200}
							/>
						</th>
						<th className="col-notes">Notes</th>
						<th className="col-actions"></th>
					</tr>
				</thead>
				<tbody>
					{filtered.map((j) => (
						<tr key={j.id}>
							<td className="col-title" style={{ whiteSpace: 'normal', wordBreak: 'break-word' }}>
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
							<td className="col-company" style={{ whiteSpace: 'normal', wordBreak: 'break-word' }}>{j.company}</td>
							<td className="col-location" style={{ whiteSpace: 'normal', wordBreak: 'break-word' }}>
								{(j.locations && j.locations.length
									? j.locations
									: [canonicalizeLocation(j.location || '')]
								)
									.filter(Boolean)
									.join(', ') || '—'}
							</td>
							<td className="col-remote" style={{ textTransform: 'capitalize' }}>{j.remoteType}</td>
							<td className="col-role" style={{ textTransform: 'capitalize' }}>{j.roleCategory}</td>
							<td className="col-match">
								{profileTerms.length ? (
									<span
										style={{
											color: matchColor(computeMatchScore(j, profileTerms)),
											fontWeight: 600,
										}}
									>
										{Math.round(computeMatchScore(j, profileTerms) * 100)}%
									</span>
								) : (
									'—'
								)}
							</td>
							<td className="col-posted">{j.datePosted ? new Date(j.datePosted).toLocaleDateString() : '—'}</td>
							<td className="col-status">
								<StatusDropdown id={j.id} value={j.status} />
							</td>
							<td className="col-notes">
								<input
									placeholder="Add note"
									defaultValue={j.notes || ''}
									onBlur={(e) => setNotes(j.id, e.target.value)}
									className="input"
									style={{ width: 220 }}
								/>
							</td>
							<td className="col-actions" style={{ textAlign: 'right', whiteSpace: 'nowrap' }}>
								<button
									onClick={async () => {
										const ok = confirm('Remove this job from your local list? This does not affect the source posting.');
										if (!ok) return;
										await removeJob(j.id);
									}}
									className="btn btn-danger btn-sm"
									style={{ marginRight: 8 }}
									title="Remove from local list"
								>
									Delete
								</button>
								<a
									href={j.url}
									target="_blank"
									rel="noreferrer"
									className="btn btn-accent btn-sm"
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


