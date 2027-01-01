# MWP Application & Game Navigation Flow

**Status:** Design/navigation specification. This document records the intended menu hierarchy; it does not claim that these screens or flows are already implemented.

## 1. Application flow

### Exact post-login sequence

The accepted application entry sequence is:

```text
Application Launch
→ Application Login (Player or Developer)
→ Successful authentication
→ Interactive Loading (the existing animated loading journey)
→ Cinematic Transition (the existing success sequence)
→ Floating Menu
→ Initial Setup / Quick Actions
→ Permission Handling
   ├── Mini-Window Mode → Mini Window (separate floating view)
   └── Bubble Mode → Tap Grimoire Bubble → Mini Window
→ Homepage
→ Game
→ Game Login Gate
→ Game Main Menu
```

The interactive loading and cinematic transition are part of the successful Application Login handoff. They happen **before** the Floating Menu; they do not replace or skip it. The Floating Menu and its permission/setup step must be completed before the Homepage is entered. The **Continue to Homepage** action is the normal-app entry route: finish its Floating Menu transition, stop any active floating service/overlay, close the entire permission screen, and reveal the Homepage. Bubble tap and Mini-Window actions keep their separate floating behavior; they are not the Homepage entry button.

### R.U.N.T.U.H. — cinematic login collapse

After Interactive Loading completes, the Login Gate performs the existing R.U.N.T.U.H. handoff:

1. The login card and panel collapse; the camera begins a brief pull-back at the same moment.
2. The camera speed-ramps forward, passing through the Torii toward the Moon.
3. The scene uses the existing multiplane depth, motion blur and radial/zoom streaks to sell the fast camera flight.
4. Blackout begins late in the approach and reaches full black before the camera completes its 4.2-second flight.
5. The Floating Menu is revealed underneath the darkness, then the darkness fades away.

Do not replace this with a simple fade, direct page swap, or a zoom-out that happens only after the panel has disappeared. Keep the collapse and initial pull-back simultaneous.

The Floating Menu is the installed `floating-control.html` experience. Its Device Status, Initial Setup, and Quick Actions sections remain part of that screen. Permission handling is a distinct step in the route, with Mini-Window Mode and Bubble Mode as the supported access modes. The Mini-Window Quick Action opens a separate resizable floating view; tapping the Grimoire bubble reopens that Mini Window. The Continue to Homepage Quick Action is the route that closes the Floating Menu/Mini Window, stops the bubble service, and opens the full Homepage. Do not send the user straight from the login cinematic to Homepage.

### Homepage order

The Homepage tiles appear in this order:

1. Game
2. Daily Login Lounge
3. Profile for Player (titled "Profile for Developer" after a developer login)
4. **Merz Community** (placeholder for now) — full-width for players; for developers it shares one row with **Database** (equal widths, same height). Database is shown **only** after a developer login.
5. Merzkava World banner showcase — a looping, swipeable banner strip below that row; tapping it opens the banner full size

Application Settings is reachable only from the bottom dock (Home · Merzkava RPG · Grimoire · Profile · Settings).

Selecting Game opens the separate Game Login Gate; it does not bypass the Game Main Menu. After a correct passcode the sequence is: Interactive Loading (`window.MWPLoader`, tap to strike; real tasks: credentials, profile, art decode, cinematic prepare) → Dragon Cinematic (`window.MWPDragonCinematic`, haze dragon dives in from the top edge, shockwave, ends on black) → hand-over to the game (`window.MWPLaunchGame`). If the game cannot start, the plain "Coming Soon" view `#mwp-game-soon` is shown instead (see `docs/HANDOFF_GAME_PLACEMENT.md` and `docs/COORDINATION_GAME_APP.md`). While loading or the cinematic runs, Android Back is swallowed (`MWPGameEntering`, `MWPCinematicBusy`).

## 2. Character Customization placement — mandatory rule

- Character Customization is accessible **only through Game Main Menu → New Game**.
- It is not a standalone Game Main Menu entry.
- It is not a general-purpose character editor or an option under Continue.
- The New Game flow opens Character Customization, then proceeds to character confirmation and new-game initialization.
- Continue loads an existing character and enters gameplay without opening Character Customization.
- Any future feature for changing an existing character's appearance must be specified separately; it must not be implemented by exposing the New Game customization screen as a general menu.

## 3. Navigation responsibilities

| Entry | Responsibility |
|---|---|
| Application Login | Select/sign in to the Developer or Player application account |
| Floating Menu | Handle floating access modes and their required permissions before Homepage |
| Homepage | Main application hub |
| Game | Enter the RPG area and show its separate Game Login Gate |
| Game Login Gate | Authenticate with Player ID and local game password; provide password visibility and remember-password controls |
| New Game | Begin a new character/game session; the only entry to Character Customization |
| Continue | Load an existing character and resume gameplay |
| Database / Bestiary | Browse game-world and creature information |
| Market | Access the in-game market |
| Game Settings | Configure game-specific settings |
| Daily Login Lounge | Open the application's daily login area |
| Database for Developer | Developer-facing database area for universe and local developer/player profiles |
| Profile for Player | Open the player profile |
| Application Settings | Configure application-level settings |

## 4. Separation of application and game menus

The application shell remains the outer MWP experience. The RPG is entered through the existing **Game** menu; it does not replace the application shell. The Game Login Gate and Game Main Menu belong inside that Game area.

## 5. Implementation note

This specification is a navigation contract for future implementation. Do not treat the hierarchy above as evidence that the corresponding UI, authentication, permissions, save loading, or gameplay integration already exists.
