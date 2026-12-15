/** One memory on the map. Matches the `pins` table in supabase/01_tables_and_access.sql. */
export type Pin = {
	id: string;
	title: string;
	story: string;
	lat: number;
	lng: number;
	/** A plain date such as "2019-07-14". */
	date_visited: string;
	/** Where the photos are in the private "photos" bucket. Use getPhotoLinks() to show them. */
	photo_urls: string[];
	/** Older single-photo column, kept equal to the first photo so an older version of the site still works. */
	photo_url: string | null;
	/** The account that added it. Null if that account was deleted. */
	added_by: string | null;
	added_by_name: string;
};

/** The parts of a pin that people fill in. The database fills in the rest. */
export type PinFields = Omit<Pin, 'id' | 'added_by' | 'added_by_name'>;

/** A person's entry on the family list. */
export type Member = {
	display_name: string;
	is_admin: boolean;
};

export type Location = {
	lat: number;
	lng: number;
};
