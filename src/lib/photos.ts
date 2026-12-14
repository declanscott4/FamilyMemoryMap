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

/** The bucket is private, so ask Supabase for a temporary link that works for one hour. */
export async function getPhotoLink(path: string): Promise<string> {
	if (path === SAMPLE_PHOTO) return path;
	const { data, error } = await bucket.createSignedUrl(path, 60 * 60);
	if (error) throw error;
	return data.signedUrl;
}

/** Tidies up a photo that is no longer used. If it fails, the memory itself is still fine. */
export async function removePhoto(path: string | null) {
	if (!path || path === SAMPLE_PHOTO) return;
	const { error } = await bucket.remove([path]);
	if (error) console.error('Could not remove an unused photo', error);
}
