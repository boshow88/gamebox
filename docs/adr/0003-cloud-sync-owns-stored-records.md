# CloudSync alone knows what records look like in storage

Records sit in `localStorage` in four shapes with old spellings of some names, and the homepage used to read them with its own copy of that knowledge. Now `js/cloud-sync.js` is the only reader of all games' records (`CloudSync.records()`), beside being what merges and migrates them, so the homepage's list and an account's records cannot disagree. The homepage therefore needs CloudSync even for guests, who never sync.
