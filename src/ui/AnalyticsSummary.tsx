import { useMemo } from 'react';
import { useJobs } from '../state/JobsContext';

export function AnalyticsSummary() {
	const { jobs } = useJobs();
	const stats = useMemo(() => {
		const s: Record<string, number> = {};
		for (const j of jobs) {
			s[j.status] = (s[j.status] || 0) + 1;
		}
		return s;
	}, [jobs]);
	return (
		<div style={{ display: 'flex', gap: 12, marginBottom: 12, flexWrap: 'wrap' }}>
			{Object.entries(stats).map(([status, count]) => (
				<div
					key={status}
					style={{
						background: 'var(--card)',
						border: '1px solid var(--border)',
						borderRadius: 10,
						padding: '8px 12px',
						fontSize: 13,
					}}
				>
					<strong style={{ textTransform: 'capitalize' }}>{status.replace('_', ' ')}</strong>: {count}
				</div>
			))}
		</div>
	);
}


