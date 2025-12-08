const DB_NAME = 'job-board-db';
const DB_VERSION = 2;
const STORE_JOBS = 'jobs';
const STORE_PREFS = 'prefs';

export function openDb(): Promise<IDBDatabase> {
	return new Promise((resolve, reject) => {
		const req = indexedDB.open(DB_NAME, DB_VERSION);
		req.onupgradeneeded = () => {
			const db = req.result;
			// jobs store
			if (!db.objectStoreNames.contains(STORE_JOBS)) {
				const store = db.createObjectStore(STORE_JOBS, { keyPath: 'id' });
				store.createIndex('company', 'company', { unique: false });
				store.createIndex('status', 'status', { unique: false });
				store.createIndex('title', 'title', { unique: false });
			}
			// preferences store
			if (!db.objectStoreNames.contains(STORE_PREFS)) {
				db.createObjectStore(STORE_PREFS, { keyPath: 'id' });
			}
		};
		req.onsuccess = () => resolve(req.result);
		req.onerror = () => reject(req.error);
	});
}

export const STORES = {
	JOBS: STORE_JOBS,
	PREFS: STORE_PREFS,
} as const;



