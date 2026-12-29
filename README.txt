THOR - wormhole scouting overlay for EVE Online

THOR is the new name of Overheat. Your Overheat settings are copied on the first start.
This version is about scouting only. The combat panels and the fleet log are switched off.

1. Unzip the whole folder and start THOR:
   Windows: run THOR.exe. The file is not signed, so Windows may warn about an unknown
   publisher: "More info" -> "Run anyway".
   Mac: move THOR.app to Applications and open it. macOS blocks it at first, because it is not
   notarized by Apple: go to System Settings > Privacy & Security and click "Open Anyway". Allow
   access to Documents when asked, that is where EVE writes its logs.
   Linux: run ./thor in the unpacked folder. If it says that the sandbox is off, run the
   command it prints once. It works through X11 (XWayland on Wayland desktops).
2. Set EVE to "Fixed Window" mode, otherwise the game covers the overlay.
3. Open Settings > Scout, paste your Wanderer map address and the map API token (from the
   map settings), click Connect, then type your home system in the Chain tab.

Scout card: a small overlay on the game. It switches by itself when your scout jumps or when
   a new wormhole is added to your chain on the map. The green dot means the live kill feed is
   running. Click its padlock to move it or change its width, click again to lock it.
   Hide it with the x next to the open padlock, bring it back with "Scout card" at the top of
   the main window. Full details are in the Scout tab, the whole chain in the Chain tab.
Home system: paste your J-code in the Chain tab. If you leave it empty and THOR can tell (home
   named on the map, or your corp active there), it suggests one and you confirm it.
Click a system in the Chain tab and its card opens next to the list. Click the next one, or use
   the up and down arrows; Esc, "All systems" or the Chain tab bring back the full list.
Fights in the chain: the map is read every 10 seconds and every system connected to your home is
   watched for kills (high-sec is skipped). A gank or a fight gives one ping: a sound and lines
   on the Scout card with the place, both sides, pilots, ships and ISK. It pings again only when
   the fight grows. Click it for details in the Chain tab. A fight shows up only after its first
   kill reaches zKillboard, and pilot counts come from killmails, so more people may be there.
PvP potential rates the chance of a target or a fight right now, with the reason next to it.
   It is not the risk: a big gang raises the risk but lowers the potential.
D-scan: click the d-scan window in game, Ctrl+A, Ctrl+C. Copy again to see what changed.
   Share it: click "d-scan" on the Scout card (or "Paste d-scan" in the Scout tab). THOR takes
   the scan from the clipboard, uploads it to dscan.info and puts the link in the clipboard,
   ready for chat. Anyone with the link can see the scan. Nothing is uploaded until you click.
Signatures: in the scanner window Ctrl+A, Ctrl+C, then click "sigs" on the card. THOR compares the
   list with your last one from this system and with the map: new, gone, not on the map. Copy the
   whole list, otherwise the rest counts as gone. THOR never writes signatures to the map.
Report: "report" copies one line about the system for chat. It includes a d-scan link only if
   you already uploaded that scan.
Way home: a warning when a hole on your way home is marked on the map as closing or critical, or
   when the way disappears from the map. It is only as good as the map: nobody marks it, no warning.
Gate check: a separate overlay that opens when your scout leaves the chain into known space and
   closes on the way back. The destination can also be set in Settings.
   Its padlock works as on the Scout card: unlock to move it or change its width, lock to let
   clicks between the fields through to the game. Click "to", type the first 3 letters of the
   destination and pick it.
   EVE does not let apps read your in-game waypoint, so THOR asks for it once and remembers it.
   Shortest or Safest: safest prefers high-sec and goes around systems with a camp on the way.
   "avoid..." adds a system to skip. Each square is one system in its security colour; a red frame
   is a camp, a yellow one a single recent kill. Camps are worked out from gate kills in the last
   hour on zKillboard: a camp that has not caught anybody yet is invisible. "Gatecheck" opens the
   same route on eve-gatecheck.space. THOR does not set anything in your autopilot.
Pilot check: copy a pilot name in game (Show Info, Copy Name, or a pilot link) and paste it
   (Ctrl+V) into the field on the Scout card, or type it and press Enter. With the name copied,
   "pilot" next to the field does it in one click. The Scout tab has the same field. The
   keyboard goes back to the game right after. A small overlay shows corp and age, a one-line
   threat verdict, ships, gang size, active hours, last kill and loss, signs of a cyno, dictor
   or cloak, and any tie to your chain or watched corps. It is all worked out from killmails: a
   cyno shows only if one was fitted on a ship that pilot lost.
Hunt (trial): systems of your chain ranked by how good they look for a fight, seen from where
   your scout is. "Go now" needs a fresh trace: a kill in the last 45 minutes or somebody on
   your own d-scan in the last 10. The rest is judged by hours, site and hauler losses, gang
   size and the holes on the way, and does not mean that anybody is there.
Rolling (trial): an overlay that counts mass while you roll a hole. Open it with "roll" on the
   Scout card or "Rolling" at the top of the main window and pick the hole type. There are two
   rollers, Heavy (200k t cold, 300k t hot) and Light (20k t cold, 100k t hot); "masses" changes
   the four numbers. After every jump click cold (prop off) or hot (prop on) under "Going out" or
   "Coming back", then the state the game shows. The game varies the total mass by 10% either
   way, so THOR shows a range. The advice never sends a ship out when the hole could close behind
   it by more than about 1%, but it only knows the jumps you clicked: turn "fresh" off if
   somebody else may have used the hole.
PvE potential: a tile in the Scout tab, next to PvP potential, says how good a hole looks for
   running sites. In the Chain tab a small "PvE" mark shows the holes worth farming. Quiet comes
   from kills, residents and their hours, the number of holes and the way home. Sites are counted
   only from the scanner list you copy in that system (with anomalies shown) and read with
   "sigs". Without a list the sites are unknown, and High needs one from the last 12 hours.
   Settings has the classes you farm and a switch to hide it.
Watched corps: add corps or alliances in the Chain tab. You get a ping when one lives in a system
   of your chain or shows up there on a kill from the last hour.
Hole types: type a code such as O477 in the Scout tab for mass, lifetime and what fits through.
Been here before: THOR remembers your own visits and d-scans on this computer.
Residents are guessed from kills. No kills on record does not mean nobody is there.
Your notes and scan history stay on this computer.

Shortcuts: Ctrl+Shift+F9 lock/unlock the overlays, Ctrl+Shift+F10 show/hide them. On a Mac use
Cmd instead of Ctrl for copy and paste, and fn with the F keys if yours need it.

Log folder: THOR looks in Documents/EVE/logs, on Linux first in the Steam (Proton) folder of
EVE. If you play through Lutris or keep the logs elsewhere, pick the folder in Settings.

It reads the Gamelogs and Local chat log text files the game writes itself, and the clipboard
text to recognise a d-scan (can be turned off in Settings).
It does not read game memory, take screenshots, or send keys or clicks to the game.
THOR is read-only: the code blocks every request that could change something. The only thing
it ever sends out is the d-scan you share.
Network: zKillboard (kill history and live kills), CCP's official public API (ESI: names,
systems, corporations), CCP's image server (ship icons, corp logos), EVE Apex (evictions),
EveWho (corp size and changes), dscan.info only when you click "d-scan", and your own
Wanderer map. zKillboard sees which systems and pilots you look up.
The map token is sent only to your map and is stored encrypted by your system. On
Linux that needs a keyring (GNOME Keyring or KWallet); without one, THOR forgets it on exit.

Credits
Author: Thorgard Severasse, https://zkillboard.com/character/97043375/
Data and links: Wanderer (chain map), zKillboard (kills), CCP ESI and image server (names, corps,
images), EVE Apex (evictions), EveWho (corp changes), dscan.info (d-scan links), anoikis.info
(system pages). Font: Saira, SIL Open Font License.

(c) 2014 CCP hf. All rights reserved. "EVE", "EVE Online", "CCP", and all related logos and
images are trademarks or registered trademarks of CCP hf.
THOR is not affiliated with or endorsed by CCP.

THOR is free software under the MIT License, see LICENSE. EVE data and images belong to CCP.
