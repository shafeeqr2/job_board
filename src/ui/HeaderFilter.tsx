import { useEffect, useRef, useState } from 'react';

export interface HeaderFilterOption<T extends string = string> {
	label: string;
	value: T;
}

interface HeaderFilterProps<T extends string = string> {
	label: string;
	options: HeaderFilterOption<T>[];
	values: T[];
	onChange: (values: T[]) => void;
	minWidth?: number;
}

export function HeaderFilter<T extends string = string>({
	label,
	options,
	values,
	onChange,
	minWidth = 180,
}: HeaderFilterProps<T>) {
	const [open, setOpen] = useState(false);
	const ref = useRef<HTMLDivElement | null>(null);

	useEffect(() => {
		function onDocClick(e: MouseEvent) {
			if (!ref.current) return;
			if (!ref.current.contains(e.target as Node)) setOpen(false);
		}
		function onKey(e: KeyboardEvent) {
			if (e.key === 'Escape') setOpen(false);
		}
		document.addEventListener('mousedown', onDocClick);
		document.addEventListener('keydown', onKey);
		return () => {
			document.removeEventListener('mousedown', onDocClick);
			document.removeEventListener('keydown', onKey);
		};
	}, []);

	const toggle = (v: T) => {
		const next = new Set(values);
		if (next.has(v)) next.delete(v);
		else next.add(v);
		onChange(Array.from(next));
	};

	const clear = () => onChange([]);

	return (
		<span ref={ref} style={{ display: 'inline-block', position: 'relative' }}>
			<button
				type="button"
				onClick={() => setOpen((s) => !s)}
				title={`Filter ${label}`}
				style={{
					marginLeft: 6,
					background: 'transparent',
					color: 'var(--muted)',
					border: '1px solid var(--border)',
					borderRadius: 6,
					padding: '2px 6px',
					cursor: 'pointer',
					fontSize: 12,
				}}
				aria-haspopup="listbox"
				aria-expanded={open}
			>
				▾
			</button>
			{open ? (
				<div
					role="listbox"
					style={{
						position: 'absolute',
						top: '100%',
						right: 0,
						marginTop: 6,
						background: 'var(--card)',
						border: '1px solid var(--border)',
						borderRadius: 10,
						padding: 8,
						minWidth,
						maxHeight: 260,
						overflow: 'auto',
						boxShadow: '0 4px 20px rgba(0,0,0,0.35)',
						zIndex: 25,
					}}
				>
					<div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '4px 6px' }}>
						<strong style={{ fontSize: 12 }}>{label}</strong>
						<button
							type="button"
							onClick={clear}
							style={{ background: 'transparent', border: 'none', color: 'var(--muted)', fontSize: 12, cursor: 'pointer' }}
						>
							Clear
						</button>
					</div>
					{options.map((o) => {
						const checked = values.includes(o.value);
						return (
							<label
								key={o.value}
								style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '6px 8px', cursor: 'pointer' }}
							>
								<input type="checkbox" checked={checked} onChange={() => toggle(o.value)} />
								<span>{o.label}</span>
							</label>
						);
					})}
				</div>
			) : null}
		</span>
	);
}



