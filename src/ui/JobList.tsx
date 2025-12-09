	import React, { useMemo, useRef, useState, useEffect } from 'react';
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
		setStatus,
		setNotes,
		setFilters,
		saveCurrentAsPreferences,
		refreshFromServer,
		clearJobs,
	} =
		useJobs();
	const [scanning, setScanning] = useState(false);
	const scanRefreshTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
	const [sortKey, setSortKey] = useState<SortKey>('date');
	const { profileTerms } = useJobs();
	// Debounced search: keep a local draft and commit to filters after a short delay to reduce re-renders
	const [searchDraft, setSearchDraft] = useState<string>(filters.search);
	useEffect(() => {
		setSearchDraft(filters.search || '');
	}, [filters.search]);
	useEffect(() => {
		const t = setTimeout(() => {
			setFilters({ search: searchDraft });
		}, 150);
		return () => clearTimeout(t);
	}, [searchDraft, setFilters]);
	// Global condensed mode for notes
	const [condensed, setCondensed] = useState<boolean>(() => {
		try {
			return localStorage.getItem('condensedNotes') === '1';
		} catch {
			return false;
		}
	});
	useEffect(() => {
		try {
			localStorage.setItem('condensedNotes', condensed ? '1' : '0');
		} catch {}
	}, [condensed]);
	// Track which rows have notes expanded when condensed
	const [expandedNotes, setExpandedNotes] = useState<Set<string>>(new Set());
	const toggleRowNotes = React.useCallback((id: string) => {
		setExpandedNotes((prev) => {
			const next = new Set(prev);
			if (next.has(id)) {
				next.delete(id);
			} else {
				next.add(id);
			}
			return next;
		});
	}, []);
	// Column widths (px). If undefined, fall back to default percentages.
	type ColKey =
		| 'title'
		| 'company'
		| 'location'
		| 'remote'
		| 'role'
		| 'match'
		| 'posted'
		| 'status'
		| 'notes'
		| 'actions';
	const [colWidths, setColWidths] = useState<Partial<Record<ColKey, number>>>(() => {
		try {
			const raw = localStorage.getItem('colWidths');
			return raw ? (JSON.parse(raw) as Partial<Record<ColKey, number>>) : {};
		} catch {
			return {};
		}
	});
	// Per-column minimum widths (px) to allow shrinking left comfortably
	const MIN_COL_WIDTH: Record<ColKey, number> = {
		title: 120,
		company: 60,
		location: 80,
		remote: 50,
		role: 60,
		match: 40,
		posted: 60,
		status: 80,
		notes: 80,
		actions: 60,
	};
	useEffect(() => {
		try {
			localStorage.setItem('colWidths', JSON.stringify(colWidths));
		} catch {}
	}, [colWidths]);
	const thRefs = useRef<Record<ColKey, HTMLTableCellElement | null>>({
		title: null,
		company: null,
		location: null,
		remote: null,
		role: null,
		match: null,
		posted: null,
		status: null,
		notes: null,
		actions: null,
	});
	const colRefs = useRef<Record<ColKey, HTMLTableColElement | null>>({
		title: null,
		company: null,
		location: null,
		remote: null,
		role: null,
		match: null,
		posted: null,
		status: null,
		notes: null,
		actions: null,
	});
	const resizingRef = useRef<{ key: ColKey; startX: number; startW: number } | null>(null);
	function startResize(key: ColKey, e: React.MouseEvent) {
		const th = thRefs.current[key];
		const w = th ? th.getBoundingClientRect().width : (colWidths[key] ?? 120);
		resizingRef.current = { key, startX: e.clientX, startW: w };
		let raf: number | null = null;
		let lastNext = w;
		const onMove = (ev: MouseEvent) => {
			if (!resizingRef.current) return;
			const { key: k, startX, startW } = resizingRef.current;
			const dx = ev.clientX - startX;
			const next = Math.max(MIN_COL_WIDTH[k], Math.min(700, startW + dx));
			lastNext = next;
			// Avoid React re-render on every move; update the <col> width directly via rAF
			if (raf != null) cancelAnimationFrame(raf);
			raf = requestAnimationFrame(() => {
				const colEl = colRefs.current[k];
				if (colEl) {
					colEl.style.width = `${lastNext}px`;
				}
			});
		};
		const onUp = () => {
			resizingRef.current = null;
			// Commit the final width once to state for persistence
			setColWidths((cw) => ({ ...cw, [key]: lastNext }));
			window.removeEventListener('mousemove', onMove);
			window.removeEventListener('mouseup', onUp);
		};
		window.addEventListener('mousemove', onMove);
		window.addEventListener('mouseup', onUp);
		e.preventDefault();
		e.stopPropagation();
	}

	function normalizeToken(t: unknown): string {
		// Lowercase and normalize common tech synonyms to a canonical token
		let x = (t ?? '').toString().toLowerCase();
		x = x.normalize('NFKD'); // strip diacritics
		// Canonicalize common variants
		x = x.replace(/\bc\+\+\b/g, 'cpp');
		x = x.replace(/\bc#\b/g, 'csharp');
		x = x.replace(/\bnode\.?js\b/g, 'node');
		x = x.replace(/\breact\.?js\b/g, 'react');
		x = x.replace(/\bjs\b/g, 'javascript');
		x = x.replace(/\bts\b/g, 'typescript');
		// Replace non-alphanum (except + and # which we mapped) with space
		x = x.replace(/[^a-z0-9]+/g, ' ').trim();
		return x;
	}

	function tokenize(text: unknown): string[] {
		const n = normalizeToken(text);
		return n ? n.split(/\s+/).filter(Boolean) : [];
	}

	function normalizeTextBlob(parts: unknown[]): { blob: string; tokens: Set<string> } {
		const joined = parts
			.map((p) => normalizeToken(p))
			.filter(Boolean)
			.join(' ');
		const toks = new Set(joined.split(/\s+/).filter(Boolean));
		return { blob: ` ${joined} `, tokens: toks }; // pad with spaces for simple word-boundary checks
	}

	function escapeRegExp(s: string): string {
		return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
	}

	function computeMatchScore(job: Job, keywords: ProfileKeyword[]): number {
		if (!keywords || !keywords.length) return 0;
		// Build normalized text blob and token set once
		const { blob, tokens } = normalizeTextBlob([
			job.roleCategory || '',
			job.title || '',
			job.description || '',
			...(job.tags || []),
		]);
		let totalWeight = 0;
		let covered = 0;
		for (const k of keywords) {
			const term = String((k as any)?.term ?? '');
			let weight = Number((k as any)?.weight ?? 5);
			if (!Number.isFinite(weight)) weight = 5;
			weight = Math.max(1, Math.min(10, weight));
			if (!term) continue;
			totalWeight += weight;
			const normTerm = normalizeToken(term);
			if (!normTerm) continue;
			// Exact whole-phrase match gives full credit
			const phraseRe = new RegExp(`\\b${escapeRegExp(normTerm)}\\b`, 'i');
			let coverage = 0;
			if (phraseRe.test(blob)) {
				coverage = 1;
			} else {
				// Partial credit: ratio of term tokens present in the job tokens
				const tt = normTerm.split(/\s+/).filter(Boolean);
				if (tt.length) {
					let hit = 0;
					for (const t of tt) {
						if (tokens.has(t)) hit++;
					}
					coverage = hit / tt.length;
				}
			}
			if (coverage > 0) {
				covered += weight * Math.min(1, coverage);
			}
		}
		const denom = Math.max(10, totalWeight); // keep denominator stable even for few terms
		const score = denom > 0 ? covered / denom : 0;
		return Math.max(0, Math.min(1, score));
	}

	// Recompute match scores only when content relevant to matching or profile terms change.
	// Build a stable key that ignores status changes to avoid recomputing on status toggles.
	const matchContentKey = useMemo(
		() =>
			jobs
				.map(
					(j) =>
						`${j.id}|${j.title}|${j.roleCategory}|${(j.description || '').length}|${(j.tags || []).length}`,
				)
				.join('§'),
		[jobs],
	);
	const matchScores = useMemo(() => {
		const raw = new Map<string, number>();
		if (!profileTerms.length) return raw;
		let max = 0;
		for (const j of jobs) {
			const s = computeMatchScore(j, profileTerms);
			raw.set(j.id, s);
			if (s > max) max = s;
		}
		// Calibrate scale so the best job doesn't cap at a low percent.
		// Anchor at at least 0.4 so a 40% best becomes ~100%.
		const anchor = Math.max(max, 0.4) || 1;
		const scaled = new Map<string, number>();
		for (const [id, s] of raw) {
			scaled.set(id, Math.min(1, s / anchor));
		}
		return scaled;
	}, [matchContentKey, profileTerms]);

	function matchColor(score: number): string {
		if (score >= 0.7) return 'var(--accent-2)';
		if (score >= 0.4) return 'var(--accent)';
		return 'var(--muted)';
	}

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
		const hasSearch = !!(filters.search && filters.search.trim());

		// First pass: apply all filters except match threshold
		const withoutMatch = base.filter((j) => {
			if (hasSearch && !matchesSearch(j, filters.search)) return false;
			if (hasCompanies && !companiesSet.has(j.company)) return false;
			if (hasRoles && !rolesSet.has(j.roleCategory)) return false;
			if (hasRemotes && !remotesSet.has(j.remoteType)) return false;
			if (hasStatuses && !statusesSet.has(j.status)) return false;
			if (hasLocations) {
				const list = j.locations && j.locations.length ? j.locations : [canonicalizeLocation(j.location || '')];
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
		});
		// Second pass: apply match threshold strictly if present
		const withMatch =
			profileTerms.length && filters.minMatch > 0
				? withoutMatch.filter((j) => {
						const s = (matchScores.get(j.id) ?? 0) * 100;
						return s >= filters.minMatch;
				  })
				: withoutMatch;
		return withMatch.sort((a, b) => {
			if (sortKey === 'match') {
				const am = matchScores.get(a.id) ?? 0;
				const bm = matchScores.get(b.id) ?? 0;
				return bm - am;
			}
			if (sortKey === 'company') return a.company.localeCompare(b.company);
			if (sortKey === 'title') return a.title.localeCompare(b.title);
			const ad = a.datePosted ? Date.parse(a.datePosted) : 0;
			const bd = b.datePosted ? Date.parse(b.datePosted) : 0;
			return bd - ad;
		});
	}, [jobs, filters, sortKey, profileTerms, matchScores]);

	return (
		<div className="card" style={{ overflow: 'visible' }}>
			<div className="table-toolbar toolbar-wrap">
				<div className="toolbar-left">
					<div style={{ fontSize: 12, color: 'var(--muted)' }}>
						{filtered.length} result{filtered.length === 1 ? '' : 's'}
					</div>
					<input
						placeholder="Search (title, company, location)"
						value={searchDraft}
						onChange={(e) => setSearchDraft(e.target.value)}
						className="input toolbar-search"
					/>
				</div>
				<div className="toolbar-right">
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
							<span style={{ fontSize: 12, color: 'var(--text)' }}>{filters.minMatch}%</span>
						</div>
					) : null}
					<ProfileMenu />
					<button
						type="button"
						onClick={() => setCondensed((v) => !v)}
						className={`btn btn-outline btn-sm btn-icon ${condensed ? 'isolate is-active' : ''}`}
						title={condensed ? 'Show notes rows' : 'Hide notes rows (condensed)'}
					>
						🗒️
					</button>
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
								try {
									await fetch('/api/scan/stop', { method: 'POST' });
								} catch {}
								if (scanRefreshTimer.current) {
									clearTimeout(scanRefreshTimer.current);
									scanRefreshTimer.current = null;
								}
								const resp = await fetch('/api/clear', { method: 'POST' });
								if (!resp.ok) {
									// Server didn't clear; skip refresh to avoid repopulating from stale server
									await clearJobs();
									return;
								}
							} finally {}
							await clearJobs();
							await refreshFromServer();
						}}
						className="btn btn-outline btn-sm"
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
								if (scanRefreshTimer.current) {
									clearTimeout(scanRefreshTimer.current);
								}
								scanRefreshTimer.current = setTimeout(() => {
									refreshFromServer();
								}, 3000);
							} finally {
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
					<col className="col-title" ref={(el) => (colRefs.current.title = el)} style={{ width: colWidths.title ? `${colWidths.title}px` : '24%' }} />
					<col className="col-company" ref={(el) => (colRefs.current.company = el)} style={{ width: colWidths.company ? `${colWidths.company}px` : '12%' }} />
					<col className="col-location" ref={(el) => (colRefs.current.location = el)} style={{ width: colWidths.location ? `${colWidths.location}px` : '16%' }} />
					<col className="col-remote" ref={(el) => (colRefs.current.remote = el)} style={{ width: colWidths.remote ? `${colWidths.remote}px` : '6%' }} />
					<col className="col-role" ref={(el) => (colRefs.current.role = el)} style={{ width: colWidths.role ? `${colWidths.role}px` : '6%' }} />
					<col className="col-match" ref={(el) => (colRefs.current.match = el)} style={{ width: colWidths.match ? `${colWidths.match}px` : '7%' }} />
					<col className="col-posted" ref={(el) => (colRefs.current.posted = el)} style={{ width: colWidths.posted ? `${colWidths.posted}px` : '7%' }} />
					<col className="col-status" ref={(el) => (colRefs.current.status = el)} style={{ width: colWidths.status ? `${colWidths.status}px` : '8%' }} />
					<col className="col-actions" ref={(el) => (colRefs.current.actions = el)} style={{ width: colWidths.actions ? `${colWidths.actions}px` : '7%' }} />
				</colgroup>
				<thead>
					<tr style={{ textAlign: 'left', fontSize: 12, color: 'var(--muted)' }}>
						<th className="col-title" ref={(el) => (thRefs.current.title = el)}>
							<span>Title</span>
							<span className="col-resizer" onMouseDown={(e) => startResize('title', e)} />
						</th>
						<th className="col-company" ref={(el) => (thRefs.current.company = el)}>
							<span>Company</span>
							<HeaderFilter label="Company" options={companyOptions} values={filters.companies} onChange={(vals) => setFilters({ companies: vals })} minWidth={220} />
							<span className="col-resizer" onMouseDown={(e) => startResize('company', e)} />
						</th>
						<th className="col-location" ref={(el) => (thRefs.current.location = el)}>
							<span>Location</span>
							<HeaderFilter label="Location" options={locationOptions} values={filters.locations} onChange={(vals) => setFilters({ locations: vals })} minWidth={260} />
							<span className="col-resizer" onMouseDown={(e) => startResize('location', e)} />
						</th>
						<th className="col-remote" ref={(el) => (thRefs.current.remote = el)}>
							<span>Type</span>
							<HeaderFilter label="Type" options={remoteOptions} values={filters.remotes} onChange={(vals) => setFilters({ remotes: vals as RemoteType[] })} minWidth={180} />
							<span className="col-resizer" onMouseDown={(e) => startResize('remote', e)} />
						</th>
						<th className="col-role" ref={(el) => (thRefs.current.role = el)}>
							<span>Role</span>
							<HeaderFilter label="Role" options={roleOptions} values={filters.roles} onChange={(vals) => setFilters({ roles: vals as RoleCategory[] })} minWidth={220} />
							<span className="col-resizer" onMouseDown={(e) => startResize('role', e)} />
						</th>
						<th className="col-match" ref={(el) => (thRefs.current.match = el)}>
							<span>Match</span>
							<span className="col-resizer" onMouseDown={(e) => startResize('match', e)} />
						</th>
						<th className="col-posted" ref={(el) => (thRefs.current.posted = el)}>
							<span>Posted</span>
							<span className="col-resizer" onMouseDown={(e) => startResize('posted', e)} />
						</th>
						<th className="col-status" ref={(el) => (thRefs.current.status = el)}>
							<span>Status</span>
							<HeaderFilter label="Status" options={statusOptions} values={filters.statuses} onChange={(vals) => setFilters({ statuses: vals as JobStatus[] })} minWidth={200} />
							<span className="col-resizer" onMouseDown={(e) => startResize('status', e)} />
						</th>
						<th className="col-actions" ref={(el) => (thRefs.current.actions = el)}>
							<span></span>
							<span className="col-resizer" onMouseDown={(e) => startResize('actions', e)} />
						</th>
					</tr>
				</thead>
				<tbody>
					{filtered.map((j) => (
						<React.Fragment key={j.id}>
						<tr>
							<td className="col-title" style={{ whiteSpace: 'normal', wordBreak: 'break-word' }}>
								<div style={{ display: 'flex', flexDirection: 'column' }}>
									<a href={j.url} target="_blank" rel="noreferrer" style={{ color: 'var(--text)', textDecoration: 'none' }}>
										{j.title}
									</a>
									<div style={{ fontSize: 12, color: 'var(--muted)' }}>{j.source}</div>
							</div>
						</td>
						<td className="col-company" style={{ whiteSpace: 'normal', wordBreak: 'break-word' }}>{j.company}</td>
						<td className="col-location" style={{ whiteSpace: 'normal', wordBreak: 'break-word' }}>
							{(j.locations && j.locations.length ? j.locations : [canonicalizeLocation(j.location || '')])
								.filter(Boolean)
								.join(', ') || '—'}
						</td>
						<td className="col-remote" style={{ textTransform: 'capitalize' }}>{j.remoteType}</td>
						<td className="col-role" style={{ textTransform: 'capitalize' }}>{j.roleCategory}</td>
						<td className="col-match">
							{profileTerms.length ? (
								<span style={{ color: matchColor((matchScores.get(j.id) ?? 0)), fontWeight: 600 }}>
									{Math.round((matchScores.get(j.id) ?? 0) * 100)}%
								</span>
							) : (
								'—'
							)}
						</td>
						<td className="col-posted">{j.datePosted ? new Date(j.datePosted).toLocaleDateString() : '—'}</td>
						<td className="col-status" onClick={(e) => e.stopPropagation()}>
							<StatusDropdown id={j.id} value={j.status} onChange={setStatus} />
						</td>
						<td className="col-actions" style={{ textAlign: 'right', whiteSpace: 'nowrap' }}>
							{condensed ? (
								<button
									type="button"
									className={`btn btn-ghost btn-icon ${expandedNotes.has(j.id) ? 'is-active' : ''}`}
									onClick={(e) => {
										e.stopPropagation();
										toggleRowNotes(j.id);
									}}
									title={expandedNotes.has(j.id) ? 'Hide notes' : 'Show notes'}
								>
									📝
								</button>
							) : null}
							<a href={j.url} target="_blank" rel="noreferrer" className="btn btn-accent btn-sm btn-icon" style={{ textDecoration: 'none' }} title="Open in new tab">
								↗
							</a>
						</td>
					</tr>
					{(!condensed || expandedNotes.has(j.id)) && (
					<tr className="row-notes">
						<td className="notes-cell" colSpan={9}>
							<textarea
								placeholder="Add note"
								defaultValue={j.notes || ''}
								onInput={(e) => { e.currentTarget.style.height = 'auto'; e.currentTarget.style.height = `${e.currentTarget.scrollHeight}px`; }}
								onBlur={(e) => setNotes(j.id, (e.target as HTMLTextAreaElement).value)}
								className="input notes-input"
								rows={2}
							/>
						</td>
					</tr>
					)}
					</React.Fragment>
				))}
			</tbody>
		</table>
	</div>
);
}


