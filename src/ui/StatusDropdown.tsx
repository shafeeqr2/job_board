import { useJobs } from '../state/JobsContext';
import type { JobStatus } from '../types';

const options: { label: string; value: JobStatus }[] = [
	{ label: 'Not applied', value: 'not_applied' },
	{ label: 'Applied', value: 'applied' },
	{ label: 'In progress', value: 'in_progress' },
	{ label: 'Rejected', value: 'rejected' },
	{ label: 'Offer', value: 'offer' },
	{ label: 'Not interested', value: 'not_interested' },
	{ label: 'Referral', value: 'referral' },
];

export function StatusDropdown({ id, value }: { id: string; value: JobStatus }) {
	const { setStatus } = useJobs();
	return (
		<select
			value={value}
			onChange={(e) => setStatus(id, e.target.value as JobStatus)}
			className="select"
		>
			{options.map((o) => (
				<option key={o.value} value={o.value}>
					{o.label}
				</option>
			))}
		</select>
	);
}


