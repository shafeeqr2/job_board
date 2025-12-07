import { useEffect, useMemo, useState } from 'react';
import { useJobs } from '../state/JobsContext';
import type { Preferences, RemoteType, RoleCategory, JobStatus } from '../types';
import { getPreferences, savePreferences } from '../db/preferences';
import { canonicalizeLocation, MAJOR_TECH_LOCATIONS } from '../utils/location';
import { MultiSelectDropdown } from './MultiSelectDropdown';

const roleOptions: { label: string; value: RoleCategory }[] = [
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

const remoteOptions: { label: string; value: RemoteType }[] = [
	{ label: 'Remote', value: 'remote' },
	{ label: 'Hybrid', value: 'hybrid' },
	{ label: 'On-site', value: 'onsite' },
];

const statusOptions: { label: string; value: JobStatus }[] = [
	{ label: 'Not applied', value: 'not_applied' },
	{ label: 'Applied', value: 'applied' },
	{ label: 'In progress', value: 'in_progress' },
	{ label: 'Rejected', value: 'rejected' },
	{ label: 'Offer', value: 'offer' },
	{ label: 'Not interested', value: 'not_interested' },
	{ label: 'Referral', value: 'referral' },
];

export function Preferences() {
	const { jobs, setFilters } = useJobs();
	const [loading, setLoading] = useState(true);
	const [roles, setRoles] = useState<RoleCategory[]>([]);
	const [remote, setRemote] = useState<RemoteType[]>([]);
	const [locations, setLocations] = useState<string[]>([]);
	const [statuses, setStatuses] = useState<JobStatus[]>([]);
	const [keywords, setKeywords] = useState<string>('');
	const [saved, setSaved] = useState<'idle' | 'ok' | 'err'>('idle');

	const availableLocations = useMemo(() => {
		const s = new Set<string>();
		// add predefined major locations
		for (const loc of MAJOR_TECH_LOCATIONS) s.add(loc);
		// add from jobs
		for (const j of jobs) {
			const list = j.locations && j.locations.length ? j.locations : [canonicalizeLocation(j.location || '')];
			for (const l of list) if (l) s.add(l);
		}
		return Array.from(s).sort();
	}, [jobs]);

	useEffect(() => {
		(async () => {
			try {
				const prefs = await getPreferences();
				if (prefs) {
					setRoles(prefs.roles || []);
					setRemote(prefs.remote || []);
					setLocations((prefs.locations || []).map((l) => canonicalizeLocation(l)));
					setKeywords((prefs.keywords || []).join(' '));
				}
			} finally {
				setLoading(false);
			}
		})();
	}, []);

	// Drive active filters directly from selections here
	useEffect(() => {
		setFilters({
			roles,
			remotes: remote,
			locations: locations.map((l) => canonicalizeLocation(l)),
			statuses,
			search: keywords,
		});
		// eslint-disable-next-line react-hooks/exhaustive-deps
	}, [roles, remote, locations, statuses, keywords]);

	const baseSelectStyle: React.CSSProperties = {
		background: 'var(--card)',
		color: 'var(--text)',
		border: '1px solid var(--border)',
		borderRadius: 8,
		padding: '8px 10px',
		minHeight: 40,
	};

	const onSave = async () => {
		const prefs: Preferences = {
			id: 'user',
			roles,
			remote,
			locations: locations.map((l) => canonicalizeLocation(l)),
			keywords: keywords.trim() ? keywords.trim().split(/\s+/) : [],
		};
		try {
			await savePreferences(prefs);
			setSaved('ok');
			setTimeout(() => setSaved('idle'), 1500);
		} catch {
			setSaved('err');
			setTimeout(() => setSaved('idle'), 2000);
		}
	};

	if (loading) return null;

	return (
		<div
			style={{
				background: 'transparent',
				borderRadius: 10,
				padding: '8px 0',
				marginBottom: 8,
			}}
		>
			<div style={{ display: 'flex', gap: 8, alignItems: 'stretch', flexWrap: 'wrap' }}>
				<MultiSelectDropdown
					label="Roles"
					options={roleOptions}
					values={roles}
					onChange={(vals) => setRoles(vals as RoleCategory[])}
					buttonMinWidth={200}
				/>
				<MultiSelectDropdown
					label="Remote type"
					options={remoteOptions}
					values={remote}
					onChange={(vals) => setRemote(vals as RemoteType[])}
					buttonMinWidth={180}
				/>
				<MultiSelectDropdown
					label="Locations"
					options={availableLocations.map((l) => ({ label: l, value: l }))}
					values={locations.map((l) => canonicalizeLocation(l))}
					onChange={(vals) => setLocations(vals)}
					buttonMinWidth={240}
				/>
				<MultiSelectDropdown
					label="Status"
					options={statusOptions}
					values={statuses}
					onChange={(vals) => setStatuses(vals as JobStatus[])}
					buttonMinWidth={160}
				/>
			</div>
			<div style={{ display: 'flex', gap: 8, marginTop: 8 }}>
				<input
					placeholder="Keywords (space-separated)"
					value={keywords}
					onChange={(e) => setKeywords(e.target.value)}
					style={{
						flex: 1,
						background: 'var(--card)',
						color: 'var(--text)',
						border: '1px solid var(--border)',
						borderRadius: 8,
						padding: '8px 10px',
					}}
				/>
				<button
					onClick={onSave}
					style={{
						background: 'var(--accent)',
						color: 'white',
						border: 'none',
						borderRadius: 8,
						padding: '10px 12px',
						cursor: 'pointer',
						minWidth: 120,
					}}
				>
					Save preferences
				</button>
				{saved === 'ok' ? (
					<span style={{ fontSize: 12, color: 'var(--accent-2)', alignSelf: 'center' }}>Saved</span>
				) : saved === 'err' ? (
					<span style={{ fontSize: 12, color: 'var(--danger)', alignSelf: 'center' }}>Failed</span>
				) : null}
			</div>
		</div>
	);
}


