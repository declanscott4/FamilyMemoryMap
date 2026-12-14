-- Made-up sample memories for testing.
-- To remove them later, run:  delete from public.pins where title like 'Sample:%';

insert into public.pins (title, story, lat, lng, date_visited, photo_url, added_by_name)
values
	(
		'Sample: Canyon sunrise',
		'This is a made-up memory. We woke up at 4am, complained the whole drive, and then nobody said a word for ten minutes once the sun came up.',
		36.0544, -112.1401, '2016-06-18', '/sample-photo.svg', 'Sample Parent'
	),
	(
		'Sample: Lost in Paris',
		'This is a made-up memory. We took the wrong train twice and ended up at the best bakery of the trip.',
		48.8584, 2.2945, '2018-04-02', '/sample-photo.svg', 'Sample Sibling'
	),
	(
		'Sample: Rainy day in Kyoto',
		E'This is a made-up memory. Five people, two umbrellas.\n\nThis one has a second paragraph, to check that line breaks show up.',
		35.0116, 135.7681, '2023-11-09', '/sample-photo.svg', 'Sample Grandparent'
	),
	(
		'Sample: Beach cricket',
		'This is a made-up memory with no photo, to check that the panel still looks right.',
		-33.8908, 151.2743, '2020-01-01', null, 'Sample Cousin'
	);
