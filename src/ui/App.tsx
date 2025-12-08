import { useEffect, useState } from 'react';
import { useJobs } from '../state/JobsContext';
import { JobList } from './JobList';
import { AnalyticsSummary } from './AnalyticsSummary';
import { CompaniesPage } from './CompaniesPage';

export function App() {
	useJobs(); // header no longer needs controls; keep provider usage
	function viewFromHash(): 'jobs' | 'companies' {
		const h = (typeof window !== 'undefined' ? window.location.hash : '') || '';
		return h === '#/companies' ? 'companies' : 'jobs';
	}
	const [view, setView] = useState<'jobs' | 'companies'>(viewFromHash());
	useEffect(() => {
		function onHash() {
			setView(viewFromHash());
		}
		window.addEventListener('hashchange', onHash);
		return () => window.removeEventListener('hashchange', onHash);
	}, []);
	function navigate(next: 'jobs' | 'companies') {
		if (next === 'companies') {
			if (window.location.hash !== '#/companies') window.location.hash = '#/companies';
		} else {
			if (window.location.hash !== '#/jobs') window.location.hash = '#/jobs';
		}
		setView(next);
	}
	return (
		<div style={{ maxWidth: 1200, margin: '0 auto', padding: 16 }}>
			<header style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 16, justifyContent: 'space-between' }}>
				<div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
					<h1 style={{ margin: 0, fontSize: 22 }}>Personal Job Board</h1>
					<span className="badge" title="Manage crawl sources">ATS: Greenhouse, Lever, Workday</span>
				</div>
				<div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
					<button
						className={`btn btn-outline btn-sm${view === 'jobs' ? ' is-active' : ''}`}
						onClick={() => navigate('jobs')}
						title="Back to job list"
					>
						🏷️ Jobs
					</button>
					<button
						className={`btn btn-outline btn-sm${view === 'companies' ? ' is-active' : ''}`}
						onClick={() => navigate('companies')}
						title="Manage companies to crawl"
					>
						🏢 Companies
					</button>
				</div>
			</header>
			{view === 'companies' ? (
				<CompaniesPage onBack={() => navigate('jobs')} />
			) : (
				<>
					<AnalyticsSummary />
					<JobList />
				</>
			)}
		</div>
	);
}


