# THOR

A wormhole scouting overlay for EVE Online. THOR reads your [Wanderer](https://developers.eveonline.com/docs/community/wanderer/) map, sees which hole your scout is in, and tells you who lives there, what has been happening and what to watch out for.

**THOR is read-only.** It never changes your map, never sends keys or clicks to the game and does not read game memory. `src/guard.js` blocks every request that could change something. The only thing it ever sends out is a d-scan, and only when you click the button.

![Scout tab](docs/img/scout.png)

## What it does

| | |
|---|---|
| **Scout card** | Small in-game overlay: class, statics, residents, risk, PvP potential, fights as they happen |
| **Scout tab** | The full picture of one hole, with PvP and PvE potential |
| **Chain** | Every system of your chain, read every 10 s from your home, with a ping when a fight starts |
| **Hunt** (trial) | Ranks the chain by how good each hole looks for a fight |
| **Gate check** | Route from the k-space exit to your destination, shortest or safest, with gate camps |
| **Rolling** (trial) | Counts mass while you roll a hole with heavy and light rollers, and warns before anybody gets stranded |
| **Pilot check** | Paste a name copied in game for a short threat summary |
| **d-scan and sigs** | One click turns a copied d-scan into a dscan.info link; copied signatures are compared with the last list and the map |

<p>
<img src="docs/img/card.png" alt="Scout card overlay" width="300">
<img src="docs/img/rolling.png" alt="Rolling overlay" width="340">
</p>
<p><img src="docs/img/gate.png" alt="Gate check overlay" width="380"></p>

![Chain tab](docs/img/chain.png)

![Hunt tab](docs/img/hunt.png)

The screenshots use a made-up chain, and the fights in them were generated for testing. They did not happen.

## Install (Windows)

1. Download `THOR-x.y.z-windows.zip` from [Releases](https://github.com/Thorgardo/thor-eve/releases).
2. Check it if you like: `Get-FileHash THOR-x.y.z-windows.zip` in PowerShell should print the SHA-256 listed in [CHANGELOG.md](CHANGELOG.md).
3. Unzip it anywhere and run `THOR.exe`. The package is not signed, so Windows may warn you the first time.
4. In Settings, enter your map address and a map API token. The token is encrypted by Windows and is sent only to your map.
5. In the Chain tab, enter the J-code of your home.

Run EVE in windowed or fixed window mode so the overlays stay on top. `Ctrl+Shift+F9` locks and unlocks them, `Ctrl+Shift+F10` hides them. [README.txt](README.txt) describes every feature.

## Limits

Residents, hours and potential are worked out from killmails. No kills on record does not mean that nobody is there. The Rolling overlay only knows the jumps you click.

## Build from source

Needs Node.js 22 or newer.

```sh
npm install
npm start           # run it
npm test            # unit tests
npm run test:app    # the whole app against a fake map (Linux, needs xvfb and curl)
npm run pack        # Windows package in dist/
```

## Privacy

Notes, visits and scans stay on your computer. THOR talks to zKillboard, ESI and CCP's image server, EVE Apex, EveWho, your own map, and dscan.info when you share a scan. zKillboard sees which systems and pilots you look up.

## Credits

Author: [Thorgard Severasse](https://zkillboard.com/character/97043375/). Data from Wanderer, zKillboard, ESI, EVE Apex, EveWho, dscan.info and anoikis.info. Font: Saira, SIL Open Font License.

## Licence

The code is under the [MIT License](LICENSE). That does not cover EVE Online material:

© 2014 CCP hf. All rights reserved. "EVE", "EVE Online", "CCP", and all related logos and images are trademarks or registered trademarks of CCP hf.

THOR is not affiliated with or endorsed by CCP.
