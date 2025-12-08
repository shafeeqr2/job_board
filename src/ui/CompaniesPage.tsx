import React, { useEffect, useMemo, useState } from 'react';

type CompanyType = 'greenhouse' | 'lever' | 'workday' | 'custom';

interface CompanyEntry {
	type: CompanyType;
	company: string;
	extra?: {
		searchUrl?: string;
		baseUrl?: string;
		[key: string]: any;
	};
}

interface Props {
	onBack: () => void;
}

export function CompaniesPage({ onBack }: Props) {
	const [companies, setCompanies] = useState<CompanyEntry[]>([]);
	const [loading, setLoading] = useState(false);
	const [saving, setSaving] = useState(false);
	const [error, setError] = useState<string | null>(null);
	const [form, setForm] = useState<CompanyEntry>({
		type: 'greenhouse',
		company: '',
		extra: {},
	});

	async function load() {
		setLoading(true);
		setError(null);
		try {
			const res = await fetch('/api/companies', { cache: 'no-store' });
			const ct = res.headers.get('content-type') || '';
			if (!res.ok) {
				const text = await res.text();
				throw new Error(text || `HTTP ${res.status}`);
			}
			const payload = ct.includes('application/json') ? await res.json() : JSON.parse(await res.text());
			setCompanies(Array.isArray(payload?.companies) ? payload.companies : []);
		} catch (e: any) {
			setError(e?.message || 'Failed to load companies');
		} finally {
			setLoading(false);
		}
	}

	useEffect(() => {
		load();
	}, []);

	const { scrapable, pending } = useMemo(() => {
		const ok = new Set<CompanyType>(['greenhouse', 'lever', 'workday']);
		const scrapable = companies.filter((c) => ok.has(c.type));
		const pending = companies.filter((c) => c.type === 'custom');
		return { scrapable, pending };
	}, [companies]);

	async function onSubmit(e: React.FormEvent) {
		e.preventDefault();
		if (!form.company || !form.type) return;
		setSaving(true);
		setError(null);
		try {
			const res = await fetch('/api/companies', {
				method: 'POST',
				headers: { 'content-type': 'application/json' },
				body: JSON.stringify(form),
			});
			const ct = res.headers.get('content-type') || '';
			const json = ct.includes('application/json') ? await res.json() : JSON.parse(await res.text());
			if (!res.ok || json?.ok === false) {
				throw new Error(json?.error || 'Failed to save');
			}
			await load();
			setForm({ type: form.type, company: '', extra: {} });
		} catch (e: any) {
			setError(e?.message || 'Failed to save');
		} finally {
			setSaving(false);
		}
	}

	return (
		<div className="card" style={{ padding: 16 }}>
			<div className="table-toolbar" style={{ padding: 0, marginBottom: 12, borderBottom: 'none' }}>
				<div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
					<button className="btn btn-outline btn-sm" onClick={onBack}>← Back</button>
					<h2 style={{ margin: 0, fontSize: 18 }}>Companies</h2>
					<span className="badge">{companies.length} total</span>
				</div>
				{loading ? <span className="spinner" /> : null}
			</div>

			{error ? <div style={{ color: '#ef4444', marginBottom: 12 }}>{error}</div> : null}

			<div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 16 }}>
				<div className="card" style={{ padding: 12 }}>
					<div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 8 }}>
						<h3 style={{ margin: 0, fontSize: 16 }}>Scrapable (ATS)</h3>
						<span className="badge">{scrapable.length}</span>
					</div>
					<div style={{ maxHeight: 360, overflow: 'auto' }}>
						<table className="table">
							<thead>
								<tr>
									<th>Company</th>
									<th>Type</th>
								</tr>
							</thead>
							<tbody>
								{scrapable.map((c) => (
									<tr key={`${c.type}:${c.company}`}>
										<td>{c.company}</td>
										<td style={{ textTransform: 'capitalize' }}>{c.type}</td>
									</tr>
								))}
								{!scrapable.length ? <tr><td colSpan={2} style={{ color: 'var(--muted)' }}>No entries</td></tr> : null}
							</tbody>
						</table>
					</div>
				</div>

				<div className="card" style={{ padding: 12 }}>
					<div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 8 }}>
						<h3 style={{ margin: 0, fontSize: 16 }}>Pending (needs adapter)</h3>
						<span className="badge">{pending.length}</span>
					</div>
					<div style={{ maxHeight: 360, overflow: 'auto' }}>
						<table className="table">
							<thead>
								<tr>
									<th>Company</th>
									<th>Type</th>
								</tr>
							</thead>
							<tbody>
								{pending.map((c) => (
									<tr key={`${c.type}:${c.company}`}>
										<td>{c.company}</td>
										<td style={{ textTransform: 'capitalize' }}>{c.type}</td>
									</tr>
								))}
								{!pending.length ? <tr><td colSpan={2} style={{ color: 'var(--muted)' }}>No entries</td></tr> : null}
							</tbody>
						</table>
					</div>
				</div>
			</div>

			<div className="card" style={{ padding: 12, marginTop: 16 }}>
				<h3 style={{ margin: 0, fontSize: 16, marginBottom: 8 }}>Add or update company</h3>
				<form onSubmit={onSubmit} style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 12 }}>
					<div>
						<label style={{ display: 'block', marginBottom: 6, color: 'var(--muted)', fontSize: 12 }}>Company slug</label>
						<input
							className="input"
							placeholder="e.g. openai"
							value={form.company}
							onChange={(e) => setForm((f) => ({ ...f, company: e.target.value.toLowerCase().trim() }))}
							required
						/>
					</div>
					<div>
						<label style={{ display: 'block', marginBottom: 6, color: 'var(--muted)', fontSize: 12 }}>Type</label>
						<select
							className="select"
							value={form.type}
							onChange={(e) => setForm((f) => ({ ...f, type: e.target.value as CompanyType }))}
						>
							<option value="greenhouse">Greenhouse</option>
							<option value="lever">Lever</option>
							<option value="workday">Workday</option>
							<option value="custom">Custom (pending)</option>
						</select>
					</div>
					<div />
					{form.type === 'workday' ? (
						<>
							<div style={{ gridColumn: '1 / span 2' }}>
								<label style={{ display: 'block', marginBottom: 6, color: 'var(--muted)', fontSize: 12 }}>Workday searchUrl</label>
								<input
									className="input"
									placeholder="https://<tenant>.wdX.myworkdayjobs.com/wday/cxs/<tenant>/<board>/jobs"
									value={form.extra?.searchUrl || ''}
									onChange={(e) => setForm((f) => ({ ...f, extra: { ...(f.extra || {}), searchUrl: e.target.value } }))}
									required
								/>
							</div>
							<div>
								<label style={{ display: 'block', marginBottom: 6, color: 'var(--muted)', fontSize: 12 }}>Workday baseUrl (optional)</label>
								<input
									className="input"
									placeholder="https://<tenant>.wdX.myworkdayjobs.com"
									value={form.extra?.baseUrl || ''}
									onChange={(e) => setForm((f) => ({ ...f, extra: { ...(f.extra || {}), baseUrl: e.target.value } }))}
								/>
							</div>
						</>
					) : null}
					<div style={{ gridColumn: '1 / span 3', display: 'flex', gap: 8, justifyContent: 'flex-end' }}>
						<button type="button" className="btn btn-outline btn-sm" onClick={() => setForm({ type: 'greenhouse', company: '', extra: {} })}>Reset</button>
						<button className="btn btn-primary btn-sm" disabled={saving}>{saving ? 'Saving…' : 'Save company'}</button>
					</div>
				</form>
			</div>
		</div>
	);
}


