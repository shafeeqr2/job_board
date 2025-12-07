import { useEffect, useMemo, useRef, useState } from 'react';

export interface Option<T extends string = string> {
	label: string;
	value: T;
}

interface Props<T extends string = string> {
	label: string;
	options: Option<T>[];
	values: T[];
	onChange: (next: T[]) => void;
	buttonMinWidth?: number;
	maxMenuHeight?: number;
}

export function MultiSelectDropdown<T extends string = string>({
	label,
	options,
	values,
	onChange,
	buttonMinWidth = 180,
	maxMenuHeight = 220,
}: Props<T>) {
	const [open, setOpen] = useState(false);
	const containerRef = useRef<HTMLDivElement | null>(null);

	useEffect(() => {
		function handle(e: MouseEvent) {
			if (!containerRef.current) return;
			if (!containerRef.current.contains(e.target as Node)) {
				setOpen(false);
			}
		}
		function onKey(e: KeyboardEvent) {
			if (e.key === 'Escape') setOpen(false);
		}
		document.addEventListener('mousedown', handle);
		document.addEventListener('keydown', onKey);
		return () => {
			document.removeEventListener('mousedown', handle);
			document.removeEventListener('keydown', onKey);
		};
	}, []);

	const selectedSummary = useMemo(() => {
		if (!values.length) return 'Any';
		if (values.length <= 2) {
			const labels = options
				.filter((o) => values.includes(o.value))
				.map((o) => o.label)
				.join(', ');
			return labels;
		}
		return `${values.length} selected`;
	}, [values, options]);

	const toggleValue = (v: T) => {
		const set = new Set(values);
		if (set.has(v)) set.delete(v);
		else set.add(v);
		onChange(Array.from(set));
	};

	const clearAll = () => onChange([]);

	return (
		<div ref={containerRef} style={{ position: 'relative' }}>
			<button
				type="button"
				onClick={() => setOpen((s) => !s)}
				style={{
					minWidth: buttonMinWidth,
					background: 'var(--card)',
					color: 'var(--text)',
					border: '1px solid var(--border)',
					borderRadius: 8,
					padding: '8px 10px',
					cursor: 'pointer',
					textAlign: 'left',
				}}
				aria-haspopup="listbox"
				aria-expanded={open}
			>
				<span style={{ fontSize: 12, color: 'var(--muted)' }}>{label}</span>
				<div>{selectedSummary}</div>
			</button>
			{open ? (
				<div
					role="listbox"
					style={{
						position: 'absolute',
						top: '100%',
						left: 0,
						marginTop: 6,
						background: 'var(--card)',
						border: '1px solid var(--border)',
						borderRadius: 10,
						padding: 8,
						maxHeight: maxMenuHeight,
						overflow: 'auto',
						minWidth: buttonMinWidth + 40,
						boxShadow: '0 4px 20px rgba(0,0,0,0.35)',
						zIndex: 20,
					}}
				>
					<div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '4px 6px' }}>
						<strong style={{ fontSize: 12 }}>{label}</strong>
						<button
							type="button"
							onClick={clearAll}
							style={{
								background: 'transparent',
								color: 'var(--muted)',
								border: 'none',
								cursor: 'pointer',
								fontSize: 12,
							}}
						>
							Clear
						</button>
					</div>
					{options.map((o) => {
						const checked = values.includes(o.value);
						return (
							<label
								key={o.value}
								style={{
									display: 'flex',
									alignItems: 'center',
									gap: 8,
									padding: '6px 8px',
									cursor: 'pointer',
								}}
							>
								<input
									type="checkbox"
									checked={checked}
									onChange={() => toggleValue(o.value)}
									style={{ cursor: 'pointer' }}
								/>
								<span>{o.label}</span>
							</label>
						);
					})}
				</div>
			) : null}
		</div>
	);
}


