import { useJobs } from '../state/JobsContext';
import { JobList } from './JobList';
import { AnalyticsSummary } from './AnalyticsSummary';

export function App() {
	useJobs(); // header no longer needs controls; keep provider usage
	return (
		<div style={{ maxWidth: 1200, margin: '0 auto', padding: 16 }}>
			<header style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 16 }}>
				<h1 style={{ margin: 0, fontSize: 22 }}>Personal Job Board</h1>
			</header>
			<AnalyticsSummary />
			<JobList />
		</div>
	);
}


