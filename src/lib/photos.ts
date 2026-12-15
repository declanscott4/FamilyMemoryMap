import imageCompression from 'browser-image-compression';
import { supabase } from './supabase.ts';

const bucket = supabase.storage.from('photos');

// The made-up sample pins use a picture that ships with the website.
const SAMPLE_PHOTO = '/sample-photo.svg';

/** Shrinks a photo to a JPEG of about 0.4 MB. This also removes hidden data such as GPS location. */
export function shrinkPhoto(file: File): Promise<File> {
	return imageCompression(file, {
		maxSizeMB: 0.4,
		maxWidthOrHeight: 1920,
		fileType: 'image/jpeg',
		// The library's background worker would load a script from another website, so don't use it.
		useWebWorker: false
	});
}

/** Uploads a photo into the person's own folder. Returns its path, to store in the pin. */
export async function uploadPhoto(photo: File, userId: string): Promise<string> {
	const path = `${userId}/${crypto.randomUUID()}.jpg`;
	const { error } = await bucket.upload(path, photo, { contentType: 'image/jpeg' });
	if (error) throw error;
	return path;
}

/**
 * The bucket is private, so ask Supabase for temporary links that work for one hour.
 * Returns one link per path, in the same order. A photo that can't be found gets an empty link.
 */
export async function getPhotoLinks(paths: string[]): Promise<string[]> {
	const stored = paths.filter((path) => path !== SAMPLE_PHOTO);
	const links = new Map<string, string>();
	if (stored.length > 0) {
		const { data, error } = await bucket.createSignedUrls(stored, 60 * 60);
		if (error) throw error;
		for (const item of data) if (item.path && item.signedUrl) links.set(item.path, item.signedUrl);
	}
	return paths.map((path) => (path === SAMPLE_PHOTO ? path : (links.get(path) ?? '')));
}

/** Tidies up photos that are no longer used. If it fails, the memory itself is still fine. */
export async function removePhotos(paths: string[]) {
	const stored = paths.filter((path) => path !== SAMPLE_PHOTO);
	if (stored.length === 0) return;
	const { error } = await bucket.remove(stored);
	if (error) console.error('Could not remove unused photos', error);
}
