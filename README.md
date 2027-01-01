# WhisPURR (Kivi) - The Invisible Translation Layer

Kivi (affectionately known as WhisPURR) is a design for a voice layer that sits between the way you talk and the way each app expects you to write. Hold a key, speak, let go, and the text is typed into the app you have open, in the tone you picked.

This repository contains the **MockOS Prototype**: a React and TypeScript (Vite) web app that acts out how WhisPURR would behave on a desktop. The desktop, mail, editor and chat windows are simulated.

**[Try the live demo](https://xiaocapricorn007-cloud.github.io/Kivi-Styles-Redesign/)** in Chrome on a computer. It is built without a Gemini key, so it uses the local rules.

![Dictated text typed into the open mail window](docs/dictation.jpg)

## The problem
Speech is quick but loose. Work writing is not. People who dictate still go back to fix the tone, and the right tone changes from a chat to an email to a prompt. Most tools solve this with more settings and more toolbars. We wanted one key, one small cat, and a dial you can turn without leaving your app.

## 🌟 Key Features
- **Hold to talk**: Hold `Alt`, speak, release. The text goes into the open app once, after the last words have arrived.
- **Mode dial**: While you hold the key, scroll or use the up and down arrows to switch between Formal, Casual, Developer and Prompts. The left arrow shows a language dial.
- **Cat menu**: Click the small `^-^` tab for a quick note, the mode and script picker, and a microphone button that works without a keyboard.
- **WhisPURR window**: A Voice-to-Text Studio with Quick Edit for the last sentence, a Dictionary, ShortHand, Modes, a ScratchPad and two themes.
- **Welcome slides and tour**: 10 full-screen slides, then an 8-step tour of the window.
- **Web Speech and Gemini**: The browser turns speech into text and `gemini-3.6-flash` rewrites it. Without a key, or when the call fails, a small set of local rules is used, so your words are never lost.

![The mode dial](docs/dial.jpg)

## 🛠 Prerequisites

- [Node.js](https://nodejs.org/) (v18+, or v20+ to run the tests)
- Google Chrome, for speech recognition
- A Google Gemini API Key (optional)

## 🚀 Installation & Setup

1. **Clone the repository:**
   ```bash
   git clone https://github.com/xiaocapricorn007-cloud/Kivi-Styles-Redesign.git
   cd Kivi-Styles-Redesign
   ```

2. **Configure your API Key:**
   Put your own Gemini API key in a new file called `.env.local` in the `kivi-app` directory. Git ignores this file, and it is used instead of `.env`:
   ```env
   VITE_GEMINI_API_KEY=your_gemini_api_key_here
   ```
   Vite puts this value into the JavaScript that every visitor downloads. Use a restricted key on your own machine only. Set it to nothing (`VITE_GEMINI_API_KEY=`) to use the local rules.

3. **Start the App:**
   This script installs dependencies, starts the server, and opens your browser:
   ```bash
   python whispurrstart.py
   ```
   Or run `npm install` and `npm run dev` in `kivi-app`.

4. **Experience the Prototype:**
   Open [http://localhost:5173/](http://localhost:5173/) in Chrome.
   - **Dictate**: Open the mail app from the taskbar, hold `Alt` and speak.
   - **Change mode**: Keep `Alt` down and scroll.
   - **Open WhisPURR**: Click its taskbar icon, or double tap `Ctrl`.
   - **Quick Edit**: Press `Alt + Ctrl` in the Studio to change the last sentence.
   - **Shortcuts**: Click the user name, then Shortcuts, to pick other keys.

## 🧪 Tests

```bash
cd kivi-app
npm ci
npm test
```

The command makes two production builds, one with a test key and one without a key, and runs 102 tests on them in Chrome. All 102 pass. On the version before this round of fixes, 42 passed and 60 failed.

| File | Tests | What it checks |
| --- | --- | --- |
| `dictation.spec.ts` | 30 | Every word is typed once and in order, the microphone goes off, and your words are kept when Gemini fails |
| `desktop.spec.ts` | 17 | Taskbar, shortcuts, dial position, cat menu, and a phone-sized touch screen |
| `app.spec.ts` | 32 | Studio, Quick Edit, saved entries, tour, damaged or blocked storage |
| `access.spec.ts` | 23 | axe-core on every screen, keyboard only, reduced motion, unreadable text |

The microphone and Gemini are stand-ins, and requests to other sites are blocked. The tests do not measure how well real speech is recognised or how good the real Gemini answers are. The axe-core tests fail on serious and critical findings but leave out colour contrast below the AA level, which is still open in parts of the design. Only text that cannot be made out at all (contrast under 2) fails a test.

## What is only a design
- The numbers on Home, History and Profile, the past dictations, the plans and the clock are sample content.
- Dictionary and ShortHand entries are saved, but they are not applied to dictated text yet.
- Whisper Mode, Moods, Adapt, the tone cards, Custom Rules, Add Apps and the language dial change what is on screen, not the text. Speech is always recognised as English (US).
- The slides talk about an `fn` key. A browser cannot see `fn`, so the prototype uses `Alt`.
- The WhisPURR window is laid out for a desktop. On a phone the sidebar covers most of it.

## Who made what
This is a team project by [xiaocapricorn007-cloud](https://github.com/xiaocapricorn007-cloud) and [Ugine27](https://github.com/Ugine27). All commits here are under the first name, because Ugine27's pull requests [#1](https://github.com/xiaocapricorn007-cloud/Kivi-Styles-Redesign/pull/1) and [#2](https://github.com/xiaocapricorn007-cloud/Kivi-Styles-Redesign/pull/2) were merged by hand.
- **Ugine27**: the paw print trail, the Voice-to-Text Studio, the greeting and paw button, the first modes screens, the local text rules and the saved mode settings.
- **xiaocapricorn007-cloud**: the simulated desktop, the cat menu, the two dials, hold to talk, the welcome slides and tour, shortcuts, Quick Edit, the theme, the remaining screens, and the tests.

## 📚 Documentation
- [Plan](docs/Plan.md) - The core philosophy, current architecture, and future roadmap.
- [Runner](docs/Runner.md) - Chronological timelog of the prototype's development and design pivots.
