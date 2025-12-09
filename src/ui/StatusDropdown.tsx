import React, { useCallback } from 'react';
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

export const StatusDropdown = React.memo(function StatusDropdown({
	id,
	value,
	onChange,
}: {
	id: string;
	value: JobStatus;
	onChange: (id: string, value: JobStatus) => void;
}) {
	const handleChange = useCallback(
		(e: React.ChangeEvent<HTMLSelectElement>) => {
			onChange(id, e.target.value as JobStatus);
		},
		[onChange, id],
	);
	return (
		<select value={value} onChange={handleChange} className="select">
			{options.map((o) => (
				<option key={o.value} value={o.value}>
					{o.label}
				</option>
			))}
		</select>
	);
});


