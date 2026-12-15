import { createClient } from '@supabase/supabase-js';
import { PUBLIC_SUPABASE_PUBLISHABLE_KEY, PUBLIC_SUPABASE_URL } from '$app/env/public';
import type { Member, Pin, PinFields } from './types.ts';

// If a login link has expired, Supabase puts the reason in the web address after the #.
// Read it now, before the client below tidies up the address.
export const loginLinkFailed = new URLSearchParams(location.hash.slice(1)).has('error');

// The client also notices when you arrive from a login link, and remembers you on this device.
export const supabase = createClient(PUBLIC_SUPABASE_URL, PUBLIC_SUPABASE_PUBLISHABLE_KEY);

const PIN_COLUMNS = 'id, title, story, lat, lng, date_visited, photo_urls, photo_url, added_by, added_by_name';

/** Returns the person's entry on the family list, or null if they aren't on it. */
export async function getMember(email: string): Promise<Member | null> {
	const { data, error } = await supabase
		.from('allowed_emails')
		.select('display_name, is_admin')
		.eq('email', email.toLowerCase())
		.maybeSingle();
	if (error) throw error;
	return data;
}

export async function getPins(): Promise<Pin[]> {
	const { data, error } = await supabase.from('pins').select(PIN_COLUMNS).order('date_visited');
	if (error) throw error;
	return data;
}

/** Adds a new pin, or updates an existing one if you give its id. Returns the saved pin. */
export async function savePin(id: string | null, fields: PinFields): Promise<Pin> {
	const table = supabase.from('pins');
	const query = id ? table.update(fields).eq('id', id) : table.insert(fields);
	const { data, error } = await query.select(PIN_COLUMNS).single();
	if (error) throw error;
	return data;
}

export async function deletePin(id: string) {
	// Asking for the deleted row back turns "not allowed" into an error instead of silence.
	const { error } = await supabase.from('pins').delete().eq('id', id).select('id').single();
	if (error) throw error;
}
