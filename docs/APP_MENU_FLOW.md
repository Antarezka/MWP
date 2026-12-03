# MWP Application & Game Navigation Flow

**Status:** Design/navigation specification. This document records the intended menu hierarchy; it does not claim that these screens or flows are already implemented.

## 1. Application flow

```text
MWP Application
└── Application Login
    ├── Developer Account
    └── Player Account
        └── Floating Menu
            └── Permission Handling
                ├── Mini-Window Mode
                └── Bubble Mode
                    └── Homepage
                        ├── Game
                        │   └── Game Login Gate
                        │       ├── Player ID
                        │       ├── Local Game Password
                        │       ├── Show / Hide Password
                        │       └── Remember My Password
                        │           └── Game Main Menu
                        │               ├── New Game
                        │               │   └── Character Customization
                        │               │       ├── Appearance
                        │               │       ├── Character Parts
                        │               │       ├── Body Variants
                        │               │       ├── Animation Preview
                        │               │       └── Confirm Character
                        │               │           └── Start New Game
                        │               ├── Continue
                        │               │   └── Load Existing Character
                        │               │       └── Enter Game
                        │               ├── Database / Bestiary
                        │               ├── Market
                        │               └── Game Settings
                        ├── Daily Login Lounge
                        ├── Database for Developer
                        ├── Profile for Player
                        └── Application Settings
```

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
