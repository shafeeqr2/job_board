import { useMemo, useState, useEffect } from 'react';
import { useJobs } from '../state/JobsContext';
import type { ProfileKeyword } from '../types';

const DEFAULT_PROMPT = `Professional Summary

Senior Backend Engineer with 8+ years scaling distributed systems at Microsoft and startups. Expert in Python, C#, React, Flask, Docker, and AWS with a track record of owning complex, large-scale projects from inception or mid-flight and delivering reliably. Keen interest in AI technologies with experience in machine learning, neural networks, LLMs, building AI agents, and tuning models to solve complex engineering challenges.

Technical Skills
Languages: Python, C#, JavaScript, Node.js, React.js, Rust, Java, SQL, Bash
Cloud & Infrastructure: AWS (EC2, ECS, S3, Lambda, DynamoDB, CloudWatch, SNS), Azure, Docker, Linux
Data & APIs: PostgreSQL, Redis, NoSQL (Firestore), REST API, GraphQL, OAuth 2.0
DevOps & Monitoring: Git, GitLab, GitHub Actions, CI/CD, Terraform, YAML, CloudWatch, Metabase
AI & Automation: LLMs, RAG, LangChain, Pinecone, n8n, Claude Code, Cursor
`;

function extractKeywords(raw: string): string[] {
	const dict = [
		'python','c#','csharp','javascript','node','node.js','react','react.js','rust','java','sql','bash',
		'aws','azure','docker','linux','ec2','ecs','s3','lambda','dynamodb','cloudwatch','sns',
		'postgresql','redis','firestore','rest','graphql','oauth',
		'git','gitlab','github actions','ci','ci/cd','terraform','yaml','metabase',
		'llm','llms','rag','langchain','pinecone','n8n','claude','cursor','agents','ai','ml','machine learning',
		'flask',
	];
	const text = raw.toLowerCase();
	const found = new Set<string>();
	for (const k of dict) {
		if (text.includes(k)) {
			// normalize a few aliases
			if (k === 'c#') found.add('csharp');
			else if (k === 'node.js') found.add('node');
			else if (k === 'react.js') found.add('react');
			else if (k === 'llms') found.add('llm');
			else found.add(k);
		}
	}
	return Array.from(found);
}

export function ProfileMenu() {
	const { saveProfile, profileRaw, profileTerms } = useJobs();
	const [open, setOpen] = useState(false);
	const [text, setText] = useState<string>(profileRaw ?? DEFAULT_PROMPT.trim());
	const preview = useMemo(() => extractKeywords(text), [text]);
	const [weights, setWeights] = useState<Record<string, string>>(() => {
		const m: Record<string, string> = {};
		for (const k of profileTerms || []) m[k.term] = String(k.weight);
		return m;
	});
	// Keep local state in sync with saved profile when it changes (e.g., on initial load).
	// Avoid clobbering user edits by only syncing when the panel is closed.
	// Also, if there are no local weights yet but we have saved terms, seed them.
	const hasLocalWeights = Object.keys(weights).length > 0;
	useEffect(() => {
		if (!open) {
			if (profileRaw != null) {
				setText(profileRaw || DEFAULT_PROMPT.trim());
			}
			if (profileTerms && profileTerms.length) {
				const next: Record<string, string> = {};
				for (const k of profileTerms) next[k.term] = String(k.weight);
				setWeights(next);
			}
		} else if (!hasLocalWeights && profileTerms && profileTerms.length) {
			const next: Record<string, string> = {};
			for (const k of profileTerms) next[k.term] = String(k.weight);
			setWeights(next);
		}
		// eslint-disable-next-line react-hooks/exhaustive-deps
	}, [profileRaw, profileTerms]);
	// Ensure new terms get a default weight
	useMemo(() => {
		const next = { ...weights };
		let changed = false;
		for (const t of preview) {
			if (next[t] == null) {
				next[t] = '5';
				changed = true;
			}
		}
		if (changed) setWeights(next);
		// eslint-disable-next-line react-hooks/exhaustive-deps
	}, [preview.join('|')]);
	const saved = useMemo(() => {
		if (!profileTerms?.length) return false;
		const a = new Map(profileTerms.map((p) => [p.term, p.weight]));
		for (const t of preview) {
			if (!a.has(t)) return false;
			if ((a.get(t) as number) !== (weights[t] ?? 5)) return false;
		}
		return a.size === preview.length;
	}, [preview, profileTerms, weights]);
	return (
		<span style={{ position: 'relative', display: 'inline-block' }}>
			<button
				className="btn btn-outline btn-sm btn-icon"
				onClick={() => setOpen((s) => !s)}
				title="Edit profile for matching"
			>
				👤
			</button>
			{open ? (
				<div
					style={{
						position: 'absolute',
						right: 0,
						top: '100%',
						marginTop: 8,
						background: 'var(--card)',
						border: '1px solid var(--border)',
						borderRadius: 12,
						padding: 12,
						zIndex: 30,
						width: 520,
					}}
				>
					<div style={{ fontSize: 12, color: 'var(--muted)', marginBottom: 6 }}>Paste or edit your experience</div>
					<textarea
						value={text}
						onChange={(e) => setText(e.target.value)}
						style={{
							width: '100%',
							height: 140,
							background: 'var(--card)',
							color: 'var(--text)',
							border: '1px solid var(--border)',
							borderRadius: 8,
							padding: 8,
							resize: 'vertical',
						}}
					/>
					<div style={{ marginTop: 8, fontSize: 12, color: 'var(--muted)' }}>Weighted keywords (1–10):</div>
					<div
						style={{
							marginTop: 6,
							maxHeight: 220,
							overflow: 'auto',
							border: '1px solid var(--border)',
							borderRadius: 8,
						}}
					>
						{preview.map((t, idx) => (
							<div
								key={t}
								style={{
									display: 'flex',
									alignItems: 'center',
									justifyContent: 'space-between',
									padding: '6px 8px',
									borderBottom: '1px solid var(--border-2)',
									background: idx % 2 ? '#141518' : 'transparent',
								}}
							>
								<div style={{ color: 'var(--text)' }}>{t}</div>
								<input
									type="number"
									min={1}
									max={10}
									value={weights[t] ?? '5'}
									onChange={(e) => {
										// Don't clamp on change to avoid jumpy UX; store raw string
										setWeights((w) => ({ ...w, [t]: e.target.value }));
									}}
									onBlur={(e) => {
										const n = Number(e.target.value);
										const v = Number.isFinite(n) ? Math.max(1, Math.min(10, n)) : 5;
										setWeights((w) => ({ ...w, [t]: String(v) }));
									}}
									className="input"
									style={{ width: 64, textAlign: 'center', padding: '4px 6px' }}
								/>
							</div>
						))}
					</div>
					<div style={{ display: 'flex', justifyContent: 'space-between', marginTop: 10 }}>
						<button className="btn btn-ghost btn-sm" onClick={() => setOpen(false)}>
							Close
						</button>
						<button
							className="btn btn-primary btn-sm"
							onClick={async () => {
								const items: ProfileKeyword[] = preview.map((t) => {
									const n = Number(weights[t]);
									const v = Number.isFinite(n) ? Math.max(1, Math.min(10, n)) : 5;
									return { term: t, weight: v };
								});
								await saveProfile({ raw: text, keywords: items });
								setOpen(false);
							}}
							disabled={!preview.length || saved}
							title={!preview.length ? 'No keywords extracted' : saved ? 'Already saved' : 'Save your profile'}
						>
							Save profile
						</button>
					</div>
				</div>
			) : null}
		</span>
	);
}


