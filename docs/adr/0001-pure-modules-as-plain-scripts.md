# Rules without a page live in plain scripts that Node can load too

The site has no build step and must open from `file://`, where the browser refuses ES modules, yet the rules of a game are worth testing without a browser. So a game's rules, generators and simulations are files with no DOM that end in `module.exports` in Node and one global in a page; the page lists them before the script that uses them. We accept hand-kept script order (and the same list in `tools/helpers/room-fixtures.js`) in return for checks that run the very file players get.
