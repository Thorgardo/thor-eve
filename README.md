# THOR

A wormhole scouting overlay for EVE Online. THOR reads your [Wanderer](https://developers.eveonline.com/docs/community/wanderer/) map, sees which hole your scout is in, and tells you who lives there, what has been happening and what to watch out for.

**THOR is read-only.** It never changes your map, never sends keys or clicks to the game and does not read game memory. `src/guard.js` blocks every request that could change something. The only thing it ever sends out is a d-scan, and only when you click the button.

![Scout tab](docs/img/scout.png)

## What it does

| | |
|---|---|
| **Scout card** | Small in-game overlay: class, statics, residents, risk, PvP potential, fights as they happen |
| **Scout tab** | The full picture of one hole, with PvP and PvE potential |
| **Chain** | Every system of your chain, drawn as a small map and read every 10 s from your home, with a ping when a fight starts |
| **Hunt** (trial) | Ranks the chain by how good each hole looks for a fight |
| **Gate check** | Route from the k-space exit to your destination, shortest or safest, with gate camps |
| **Chain map** | A small map of the chain over the game: mass, end of life and size of every connection, pilots and fights |
| **Rolling** (trial) | Shows the order of jumps to roll a hole or leave it critical, counts mass and warns before anybody gets stranded. One window for each hole |
| **Pilot check** | Paste a name copied in game for a short threat summary |
| **d-scan and sigs** | One click turns a copied d-scan into a dscan.info link; copied signatures are compared with the last list and the map |

<p>
<img src="docs/img/card.png" alt="Scout card overlay" width="300">
<img src="docs/img/rolling.png" alt="Rolling overlay" width="340">
<img src="docs/img/chain-map.png" alt="Chain map overlay" width="290">
</p>
<p><img src="docs/img/gate.png" alt="Gate check overlay" width="380"></p>

![Chain tab](docs/img/chain.png)

![Hunt tab](docs/img/hunt.png)

The screenshots use a made-up chain, and the fights in them were generated for testing. They did not happen.

## Install

Download the package for your system from [Releases](https://github.com/Thorgardo/thor-eve/releases) and unzip it.

| System | Package | Start it |
|---|---|---|
| Windows 10 or 11 | `THOR-x.y.z-windows.zip` | `THOR.exe`. Not signed, so Windows may warn you: "More info", "Run anyway" |
| Mac, Apple Silicon | `THOR-x.y.z-mac-arm64.zip` | Move `THOR.app` to Applications and open it. macOS blocks it the first time, because it is not notarized: System Settings, Privacy & Security, "Open Anyway" |
| Mac, Intel | `THOR-x.y.z-mac-x64.zip` | Same as above. Tested through Rosetta, not yet on an Intel Mac |
| Linux x64 | `THOR-x.y.z-linux-x64.tar.gz` | `./thor`. If it says that the sandbox is off, run the command it prints once |

SHA-256 sums are in [CHANGELOG.md](CHANGELOG.md). Then:

1. In Settings, enter your map address and a map API token. The token is encrypted by your system and is sent only to your map.
2. In the Chain tab, enter the J-code of your home.
3. Run EVE in windowed or fixed window mode so the overlays stay on top.

`Ctrl+Shift+F9` locks and unlocks the overlays, `Ctrl+Shift+F10` hides them. [README.txt](README.txt) describes every feature.

**Mac notes.** Allow access to Documents when macOS asks: EVE writes its logs there. Use Cmd instead of Ctrl for copy and paste.

**Linux notes.** THOR finds the logs of EVE installed through Steam (Proton). For Lutris or another place, pick the folder in Settings. It runs through X11, on Wayland desktops through XWayland, because Wayland does not let an app place its own windows. Without a keyring (GNOME Keyring or KWallet) the map token is kept only until you close THOR.

## Limits

Residents, hours and potential are worked out from killmails. No kills on record does not mean that nobody is there. The Rolling overlay only knows the jumps you click.

## Build from source

Needs Node.js 22 or newer. Packing for Mac on another system also needs [rcodesign](https://github.com/indygreg/apple-platform-rs) (set `RCODESIGN` to its path).

```sh
npm install
npm start           # run it
npm test            # unit tests
npm run test:app    # the whole app against a fake map (needs curl, on Linux also xvfb)
npm run pack        # all packages in dist/, or one: npm run pack -- win | linux | mac-arm64 | mac-x64
```

## Privacy

Notes, visits and scans stay on your computer. THOR talks to zKillboard, ESI and CCP's image server, EVE Apex, EveWho, your own map, and dscan.info when you share a scan. zKillboard sees which systems and pilots you look up.

## Credits

Author: [Thorgard Severasse](https://zkillboard.com/character/97043375/). Data from Wanderer, zKillboard, ESI, EVE Apex, EveWho, dscan.info and anoikis.info. Font: Saira, SIL Open Font License.

## Licence

The code is under the [MIT License](LICENSE). That does not cover EVE Online material:

© 2014 CCP hf. All rights reserved. "EVE", "EVE Online", "CCP", and all related logos and images are trademarks or registered trademarks of CCP hf.

THOR is not affiliated with or endorsed by CCP.
