import { defineEnvVars } from '@sveltejs/kit/env';

// Lists the settings the app needs. The values live in .env, which is never committed.
// `public: true` means the value is sent to the browser, so never add a secret key here.

function required(value: string | undefined) {
	if (!value) throw new Error('Missing value. Add it to the .env file (see .env.example).');
	return value;
}

export const variables = defineEnvVars({
	PUBLIC_SUPABASE_URL: { public: true, schema: required },
	PUBLIC_SUPABASE_PUBLISHABLE_KEY: {
		public: true,
		schema: (value: string | undefined) => {
			const key = required(value);
			if (!key.startsWith('sb_publishable_')) {
				throw new Error('Use the publishable key (it starts with sb_publishable_), never a secret key.');
			}
			return key;
		}
	}
});
