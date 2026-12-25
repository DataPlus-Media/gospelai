# Reference appearance (phase 1)

The final `main .phone` cascade in the owner's export is the source of truth:

| Token | Light | Dark |
| --- | --- | --- |
| background | `#edf0eb` | `#0d171b` |
| text | `#213237` | `#f1f5f1` |
| accent | `#276f63` | `#a9e3df` |
| border | `#cbd9d1` | `#2b4147` |
| surface | `#fafcf9` | `#17262b` |
| tint | `#dee8df` | `#24464a` |
| muted | `#4b6464` | `#9db1b5` |

## API for phase 2

Import `useTheme` from `@/utils/theme`. It returns `{ mode, colors, toggleTheme }`.
`colors` contains the seven tokens above. Components calling the hook subscribe
to appearance changes without remounting, so drafts and reader state survive.
Use the returned tokens for new inline styles, including modal surfaces.

`setTheme('light' | 'dark')` changes appearance and persists it in AsyncStorage
under `gospelai.appearance`. Light is the default. `restoreTheme()` is called by
the root layout. `getPalette()` reads the active palette outside React.
The existing `useColorScheme` and `useThemeColor` hooks follow this preference.

`Colors` and `TodayTheme` retain their previous keys as compatibility facades.
`themedStyles({...})` resolves existing style colours on access, including the
legacy neutral ramps in reader screens. Pair it with `useTheme()` in a component
that consumes those styles. `themedPalette({...})` does the same for legacy local
colour objects. Prefer the explicit seven-token API when building new screens.

## Routes and preserved behaviour

- Shared `AppHeader` is installed as the drawer navigator's custom header.
- Bottom tabs remain in `MainScreenLayout`; the right drawer retains account,
  sign-in, registration, Notes, Authors insight, home page, and Settings access.
- `/study` is an intentionally minimal phase-2 placeholder.
- Today uses the extracted daily photo/verse cycle, existing KJV DB with bundled
  text fallback, credits and licence links, manual next/pause, reduced-motion
  handling, reading position, and the existing local reading-plan helpers.
- AI transport, history shape, message rendering and retry flow are unchanged.
  The keyboard-avoiding container now includes the list and composer; the
  composer is no longer absolutely overlaid on native messages. Input growth
  is bounded to 44–120px. List anchoring auto-follows only near the bottom.
- Native IAP purchase logic and web Revolut eligibility/URL checks are unchanged.
  No amount or subscription is simulated by the web UI.

## Verification

`npx tsc --noEmit`, `npm run lint`, and
`node scripts/check-restyle-browser.cjs` cover type checking, lint, and rendered
light/dark screens at 390px and 1440px. The browser script saves screenshots in
`generated-artifacts/reference-restyle/`, verifies draft survival across theme
switches, prevents live chat sends, and checks the unconfirmed-payment gate
when that deployment configuration is active.

Native iOS/Android keyboards and purchases, live AI completion, and signed-in
Settings require device/test-account verification; browser screenshots do not
verify those flows.
