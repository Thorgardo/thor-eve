# Changelog

Only versions with a package that was handed out are listed.

## 1.19.0

- Rolling shows the whole order of jumps, with the current one marked. It follows the Rolling Battleship quick reference chart by Algar Thiesant for unused holes of 1000, 2000, 3000 and 3300k t, tells you when to check the hole and what to do for each answer.
- Rolling has two goals: roll closes the hole, crit leaves it critical with everyone home.
- On holes, ships and orders the chart does not cover, the order is worked out from the mass range. If a jump from the chart may close the hole behind the ship, THOR says so.
- Drag any edge or corner of the Rolling window: text and buttons grow with it.
- Up to six Rolling windows at once (the + button), each with its own hole and jumps.

## 1.18.1

Published in the v1.18.0 release: its files were replaced and keep their 1.18.0 names. THOR itself shows 1.18.1.

- Fixed: clicks on the Chain map overlay were often lost while kills or the map were refreshing. The same fix covers the other overlays and the Chain and Scout tabs.
- Fixed: an "Object has been destroyed" error when closing THOR.
- The Chain map no longer opens on top of the Scout card.

SHA-256:

```
e1c81f0ababccf0b56cc3a83078308310dd8d916397878b85f7c720b60bdabd3  THOR-1.18.0-windows.zip
cd1b2001a91037b1243585031d2c75aa6cf853c2e124bf13e4b88f1537ca0018  THOR-1.18.0-linux-x64.tar.gz
25e099e6f7dc411b4017287b056cdf8c263603f995f0c7d56649a0442dab4730  THOR-1.18.0-mac-arm64.zip
b06568f2cd2d1091c387eb68ac50ca09749711b6520496e9dd72d769e8f85d54  THOR-1.18.0-mac-x64.zip
```

## 1.18.0

The release that sums up 1.17.0 to 1.17.2, for Windows, Linux and Mac.

- Chain map: a small drawing of your chain in the Chain tab and as an overlay for the game (Chain map in the Windows bar). Click a system for its card or a short summary.
- Lines show mass, end of life and size (S, M, L, XL) in the Wanderer colors.
- The system you are in is framed, other pilots and live fights are marked, and tags and labels from the Wanderer map are shown.
- Very large chains stay readable: the overlay shows the part around you and folds the rest into +N.
- The Mac packages of this version were checked but not started on a Mac. Version 1.16.0 passed the full test on macOS (Intel through Rosetta). If something does not work, please open an issue.

The first files of this release were replaced by build 1.18.1, see above.

## 1.17.2

- Very large chains stay readable. The overlay shows the part of the chain around you, the way home and live fights; the rest folds into +N, and a click unfolds it. The Chain tab scrolls the map to you.
- Long names from the map no longer stretch the list.

SHA-256:

```
ae9af65e16e5d83651ae922dd40d1b0ee9aed5f763ae0325b023dfe52daa8bb4  THOR-1.17.2-windows.zip
96061beed62c01d8c48d033af35a84356bd6df3da2b42705af0307911b242b7b  THOR-1.17.2-linux-x64.tar.gz
```

## 1.17.1

- The chain map frames the system you are in and names it in the overlay's title.
- Tags and labels from the Wanderer map (A, B, C, 1, 2, 3 or your own) show on the chain map, in the Chain tab and on the Scout card.

SHA-256:

```
3249a723ed29c36313f0c8560db113c1de3b3a7b54772e186571962318e7b280  THOR-1.17.1-windows.zip
bd464ec5f0064d3fc590d056c8835f200bf5aa26134b2c68adde1a32202565ec  THOR-1.17.1-linux-x64.tar.gz
```

## 1.17.0

- The Chain tab has a small map of the chain: systems by class, how they connect, pilots and fights. Click a system to open its card.
- The same map is an overlay for the game: Chain map in the Windows bar. Click a system for a short summary. Unlock the padlock to move it or make it bigger.
- Lines use the Wanderer colors: yellow for half mass, red for critical, a purple outline for end of life (under 4 h), a pink one for under 1 h. A letter shows the size: S, M, L or XL.
- Connections that close a loop are drawn too.

SHA-256:

```
4d9163ea245da53323a40de27fcda57b792fb8da432965cd6404612bfc42afcb  THOR-1.17.0-windows.zip
dd844fbdaf5fcf3d5b92b5429813fea1f49cc8187ea0ed18ad7d304b43edf9f7  THOR-1.17.0-linux-x64.tar.gz
```

## 1.16.0

- THOR now runs on Mac and Linux too. On Linux it finds the logs of EVE installed through Steam (Proton).
- Fixed on Windows: the Scout card could show up although it was hidden or there was no scout.
- The Intel Mac package was tested through Rosetta on an Apple Silicon Mac, not on an Intel Mac.

SHA-256:

```
45235dedd551923b239d675ec5747ed938a692814f7b95006355543a2858eb16  THOR-1.16.0-windows.zip
6d5e48081bb82423e041224fb57d4adc63b07b307a7964aeffb9472db5b631db  THOR-1.16.0-linux-x64.tar.gz
e4c64bd96e3ec1c7d7550a0c3e54e77a3257bc43499d9ceb23b964c888800b9f  THOR-1.16.0-mac-arm64.zip
0089b922f4f35ca4769c31f7c404a4749975bff9e3d764a9cae5ef4e4ee38130  THOR-1.16.0-mac-x64.zip
```

## 1.15.1

- PvE potential is a tile in the Scout tab, next to PvP potential. The Chain tab only marks the holes worth farming.
- Farmed classes and the on/off switch are in Settings.
- THOR is now under the MIT License.

SHA-256 of `THOR-1.15.1-windows.zip`:

```
3b296b66ba6ce048f4013283487f85aa0bf63432650c313ab674a032d11a472e
```

## 1.15.0

- Rolling: only two rollers, Heavy and Light, each jumping hot or cold. The four masses can be changed in one place.
- PvE potential: how quiet a hole is, and how many combat sites your last scanner list shows.
- CCP copyright notice as their developer licence asks for it.

## 1.14.1

- Overlays keep their size and do not shake while you drag them at 125, 150 or 175% display scaling.
- The "paste" button on the Scout card is now "d-scan".

## 1.14.0

- Hunt tab and Rolling overlay, both on trial.

## 1.13

- Pilot check overlay. A name copied in game can be pasted straight into the Scout card.

## 1.12.0

- The Chain tab shows the system card next to the list, with keys to step through it.
- Padlock on the Gate check window.

## 1.11

- Gate check overlay with shortest and safest routes and systems to avoid. New icon.

## 1.10.0

- Signatures, chat report, way home warning, watched corps, hole types, own visits.
