import type { Job, JobStatus } from '../types';
import { openDb, STORES } from './openDb';
const STORE_JOBS = STORES.JOBS;

async function withStore<T>(
	mode: IDBTransactionMode,
	fn: (store: IDBObjectStore) => Promise<T> | T,
): Promise<T> {
	const db = await openDb();
	return new Promise<T>((resolve, reject) => {
		const tx = db.transaction(STORE_JOBS, mode);
		const store = tx.objectStore(STORE_JOBS);
		Promise.resolve(fn(store))
			.then((res) => {
				tx.oncomplete = () => resolve(res);
				tx.onerror = () => reject(tx.error);
				tx.onabort = () => reject(tx.error);
			})
			.catch(reject);
	});
}

export async function getAllJobs(): Promise<Job[]> {
	return withStore('readonly', (store) => {
		return new Promise((resolve, reject) => {
			const req = store.getAll();
			req.onsuccess = () => resolve(req.result as Job[]);
			req.onerror = () => reject(req.error);
		});
	});
}

export async function upsertJobs(jobs: Job[]): Promise<void> {
	await withStore('readwrite', async (store) => {
		await Promise.all(
			jobs.map(
				(job) =>
					new Promise<void>((resolve, reject) => {
						const req = store.put(job);
						req.onsuccess = () => resolve();
						req.onerror = () => reject(req.error);
					}),
			),
		);
	});
}

export async function getJobById(id: string): Promise<Job | undefined> {
	return withStore('readonly', (store) => {
		return new Promise((resolve, reject) => {
			const req = store.get(id);
			req.onsuccess = () => resolve(req.result as Job | undefined);
			req.onerror = () => reject(req.error);
		});
	});
}

export async function updateJobStatus(id: string, status: JobStatus): Promise<void> {
	await withStore('readwrite', async (store) => {
		const job = await new Promise<Job | undefined>((resolve, reject) => {
			const req = store.get(id);
			req.onsuccess = () => resolve(req.result as Job | undefined);
			req.onerror = () => reject(req.error);
		});
		if (!job) return;
		job.status = status;
		await new Promise<void>((resolve, reject) => {
			const req = store.put(job);
			req.onsuccess = () => resolve();
			req.onerror = () => reject(req.error);
		});
	});
}

export async function updateJobNotes(id: string, notes: string): Promise<void> {
	await withStore('readwrite', async (store) => {
		const job = await new Promise<Job | undefined>((resolve, reject) => {
			const req = store.get(id);
			req.onsuccess = () => resolve(req.result as Job | undefined);
			req.onerror = () => reject(req.error);
		});
		if (!job) return;
		job.notes = notes;
		await new Promise<void>((resolve, reject) => {
			const req = store.put(job);
			req.onsuccess = () => resolve();
			req.onerror = () => reject(req.error);
		});
	});
}

export async function toggleFavorite(id: string): Promise<void> {
	await withStore('readwrite', async (store) => {
		const job = await new Promise<Job | undefined>((resolve, reject) => {
			const req = store.get(id);
			req.onsuccess = () => resolve(req.result as Job | undefined);
			req.onerror = () => reject(req.error);
		});
		if (!job) return;
		job.isFavorite = !job.isFavorite;
		await new Promise<void>((resolve, reject) => {
			const req = store.put(job);
			req.onsuccess = () => resolve();
			req.onerror = () => reject(req.error);
		});
	});
}

export async function mergeRemoteJobs(remote: Job[]): Promise<Job[]> {
	const local = await getAllJobs();
	const localById = new Map(local.map((j) => [j.id, j]));
	const merged: Job[] = [];
	for (const r of remote) {
		const existing = localById.get(r.id);
		if (existing) {
			merged.push({
				...r,
				status: existing.status,
				notes: existing.notes,
				isFavorite: existing.isFavorite,
			});
		} else {
			merged.push(r);
		}
	}
	// Keep local-only records (e.g., jobs removed from remote) as-is
	for (const l of local) {
		if (!localById.has(l.id) || !merged.find((m) => m.id === l.id)) {
			merged.push(l);
		}
	}
	await upsertJobs(merged);
	return merged;
}

export async function clearAllJobs(): Promise<void> {
	await withStore('readwrite', async (store) => {
		await new Promise<void>((resolve, reject) => {
			const req = store.clear();
			req.onsuccess = () => resolve();
			req.onerror = () => reject(req.error);
		});
	});
}

export async function deleteJob(id: string): Promise<void> {
	await withStore('readwrite', async (store) => {
		await new Promise<void>((resolve, reject) => {
			const req = store.delete(id);
			if ('oncomplete' in (store.transaction as any)) {
				// some browsers only fire transaction complete
			}
			req.onsuccess = () => resolve();
			req.onerror = () => reject(req.error);
		});
	});
}


