# Each seeded generator keeps its own random numbers

The same few lines of seeded random numbers appear in `js/shell-core.js`, in Impressions' `seeded.js` and in some generators. They look like copies, but they disagree on small things (seed 0 gives 1 in one and 0 in the other), and every shared link, daily seed and saved online match depends on the exact numbers. We leave them apart: joining them would save about thirty lines and silently change puzzles people have already sent to each other.
