/*
  Starter tags. Edit freely. Users can add their own; new ones stay
  'pending' until an admin approves them.
*/

INSERT INTO tags (name, slug, status)
SELECT n, lower(regexp_replace(n, '[^A-Za-z0-9]+', '-', 'g')), 'approved'
FROM unnest(ARRAY[
  'Guitar', 'Bass guitar', 'Drums', 'Piano', 'Keyboard', 'Violin', 'Cello',
  'Saxophone', 'Trumpet', 'Flute', 'Vocals', 'DJ', 'Composer', 'Music producer',
  'Painting', 'Illustration', 'Sculpture', 'Digital art', 'Mural and street art',
  'Photography', 'Ceramics', 'Textiles', 'Graphic design',
  'Poetry', 'Spoken word', 'Writing',
  'Dance', 'Comedy', 'Magic', 'Circus and variety', 'Acting',
  'Jazz', 'Rock', 'Classical', 'Folk', 'Electronic', 'Hip hop', 'Pop'
]) AS n
ON CONFLICT (slug) DO NOTHING;
