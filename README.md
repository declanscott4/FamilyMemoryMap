# Family Memory Map

A 3D globe with pins for places our family has been. Click a pin to see a photo and a story.

Built with SvelteKit, MapLibre GL JS and OpenFreeMap.

## Run it on Windows

```powershell
npm.cmd install
npm.cmd run dev
```

Then open http://localhost:5173.

Check the code for type errors with `npm.cmd run check`.

## Where things are

- `src/routes/+page.svelte`: the main page
- `src/lib/Globe.svelte`: the globe and its pins
- `src/lib/MemoryPanel.svelte`: the photo and story panel
- `src/lib/MemoryForm.svelte`: the form to add or edit a memory
- `src/lib/LoginForm.svelte`: the email login box
- `src/lib/supabase.ts`: reads and saves memories in the database
- `src/lib/photos.ts`: shrinks, uploads and shows photos
- `src/lib/photoDetails.ts`: reads the date and place hidden in a photo
- `src/lib/types.ts`: the shape of a memory
- `src/env.ts`: the settings the app needs (values go in `.env`, see `.env.example`)
- `supabase/`: SQL files to run in the Supabase SQL Editor, in number order
- `.github/workflows/keep-alive.yml`: stops the free Supabase project from pausing
