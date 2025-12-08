import type { Preferences } from '../types';
import { openDb, STORES } from './openDb';

export async function getPreferences(): Promise<Preferences | undefined> {
	const db = await openDb();
	return new Promise((resolve, reject) => {
		const tx = db.transaction(STORES.PREFS, 'readonly');
		const req = tx.objectStore(STORES.PREFS).get('user');
		req.onsuccess = () => resolve(req.result as Preferences | undefined);
		req.onerror = () => reject(req.error);
	});
}

export async function savePreferences(prefs: Preferences): Promise<void> {
	const db = await openDb();
	await new Promise<void>((resolve, reject) => {
		const tx = db.transaction(STORES.PREFS, 'readwrite');
		const req = tx.objectStore(STORES.PREFS).put(prefs);
		req.onsuccess = () => resolve();
		req.onerror = () => reject(req.error);
	});
}



