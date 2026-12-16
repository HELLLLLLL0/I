# PolyTrack 0.6.3

Official browser build downloaded from https://app-polytrack.kodub.com/0.6.3/ on 2026-12-13, linked by https://www.kodub.com/apps/polytrack. This is compiled browser code, not an open-source development repository.

Hosting conditions: https://www.kodub.com/terms/polytrack (dated 2026-02-26). Keep this reupload entirely noncommercial, retain developer links and automatic in-game notices, retain the attribution/unofficial notice and CrazyGames link, do not optimize it for search discovery, and follow the domain, platform and content restrictions in those terms. Recheck those terms before publication. No deployment is included in this change.

`index.html` starts the same-origin `game.html` immediately inside Game Hub. The card stays in the current tab. The launcher limits its game frame to local URLs, and optional credit links open separately. `game.html` uses the developer-documented `polytrackModConfiguration = { unblocked: true }` setting. Official JavaScript, models, tracks, audio and the in-game notice are unchanged. The game may contact Kodub services for online features.

The launcher's `graphics.js` applies a performance preset on a first visit. Existing players can change Performance mode and choose Apply & restart. Turning it off restores the previous graphics values without replacing unrelated preferences. If graphics are changed inside the game, those settings take priority on the next visit.

`ASSETS.sha256` records downloaded asset hashes (excluding this README, launcher files, modified game HTML and the checksum file itself).
