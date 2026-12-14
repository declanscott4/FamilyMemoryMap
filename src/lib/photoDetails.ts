import exifr from 'exifr/dist/lite.esm.mjs';
import type { Location } from './types.ts';

export type PhotoDetails = {
	location: Location | null;
	/** The day it was taken, such as "2019-07-14". */
	date: string | null;
};

/** Today's date on this device, as YYYY-MM-DD. */
export function getToday(): string {
	const now = new Date();
	return new Date(now.getTime() - now.getTimezoneOffset() * 60_000).toISOString().slice(0, 10);
}

/**
 * Reads where and when a photo was taken from the hidden data cameras add ("EXIF").
 * This happens on the person's own device, and must be done before shrinkPhoto() removes it.
 * Many photos don't have it: phones often leave out the location, and screenshots have neither.
 */
export async function readPhotoDetails(file: File): Promise<PhotoDetails> {
	const [location, date] = await Promise.all([readLocation(file), readDate(file)]);
	return { location, date };
}

async function readLocation(file: File): Promise<Location | null> {
	try {
		const gps = await exifr.gps(file);
		if (!gps) return null;
		const { latitude: lat, longitude: lng } = gps;
		const isValid = Math.abs(lat) <= 90 && Math.abs(lng) <= 180;
		// Some cameras write 0, 0 when they don't know where they are.
		const isUnknown = lat === 0 && lng === 0;
		return isValid && !isUnknown ? { lat, lng } : null;
	} catch (error) {
		console.warn('No location read from photo', error); // Normal for some files, such as WebP.
		return null;
	}
}

async function readDate(file: File): Promise<string | null> {
	try {
		// reviveValues: false keeps the date as plain text ("2019:07:14 16:20:05"),
		// so time zones can't shift it to the day before or after.
		const data = await exifr.parse(file, { reviveValues: false });
		const match = /^(\d{4}):(\d{2}):(\d{2})/.exec(data?.DateTimeOriginal ?? '');
		if (!match) return null;
		const date = `${match[1]}-${match[2]}-${match[3]}`;
		const isRealDate = !Number.isNaN(Date.parse(date));
		return isRealDate && date >= '1900-01-01' && date <= getToday() ? date : null;
	} catch (error) {
		console.warn('No date read from photo', error);
		return null;
	}
}
