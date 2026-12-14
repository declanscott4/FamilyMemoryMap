// The small "lite" version of exifr has no types of its own, so borrow the main ones.
declare module 'exifr/dist/lite.esm.mjs' {
	import * as exifr from 'exifr';
	export default exifr;
}
