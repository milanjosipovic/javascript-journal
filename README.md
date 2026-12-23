# JavaScript Journal

A calm, responsive **Digital Garden** Progressive Web App (PWA) designed for learning JavaScript at [Scrimba](https://scrimba.com/), synced in real time with **Firebase Cloud Firestore** across desktop and mobile.

## Install as a Mobile / Desktop App (PWA)

- **Android (Chrome / Edge):** Tap the **Install** button in the header (or browser menu → *Add to Home screen*).
- **iOS (Safari):** Tap the **Share** button → **Add to Home Screen** — launches full-screen with custom icons and light/dark splash screens.
- Includes offline Service Worker caching (`sw.js`) alongside Firestore's IndexedDB cache.

## Running Locally

Because the app uses ES modules (`<script type="module">`) to load Firebase, serve the folder over a local web server (rather than opening `file://` directly):

```bash
python3 -m http.server 8765
```

Then open `http://localhost:8765/` in your browser (or deploy the folder to Firebase Hosting, Netlify, or GitHub Pages to access it from your phone!).

## Firebase Cloud Firestore

- Configuration lives in [`firebase-db.js`](./firebase-db.js) (`projectId: "javascript-journal"`, collection: `entries`).
- Offline IndexedDB caching is enabled so notes stay readable even with spotty mobile reception and sync automatically when back online.
- **Firestore Rules**: If you created your Firestore database in *Production mode*, update *Firebase Console → Firestore Database → Rules* to allow reads/writes to `/entries/{entryId}` (and later add Firebase Auth rules before sharing the URL publicly):

```
rules_version = '2';
service cloud.firestore {
  match /databases/{database}/documents {
    match /entries/{entryId} {
      allow read, write: if true;
    }
  }
}
```

## What Each Entry Tracks

Choose between two first-class entry types:
- **ƒ Function / Method** — Input Parameters, Return Value & Type, and Mutates / Side Effects
- **✦ Concept / Syntax** — Key Rules & Behavior checklist and When to Use (vs. Alternatives) — ideal for topics like *Arrow Functions*, *Destructuring*, *Scope*, or *Closures*

Shared across both types:
- **Name & Category** — e.g., `Array.prototype.map()`, `Arrow Functions (=>)`
- **Growth Stage (Digital Garden)** — start as a **🌱 Seedling**, grow into **🌿 Budding** as you practice, and mature into **🌳 Evergreen** once it clicks
- **One-Sentence Mental Model** — what it does in your own words
- **Input Parameters** — structured rows for parameter name, type, optional flag, and description
- **Return Value & Side Effects** — return type, description, and whether it is pure or mutates the original value
- **Syntax & Code Example** — syntax signature, monospace code example (with syntax highlighting, desktop `Tab` indentation, and a mobile JS quick-keys toolbar), and expected output
- **Common Gotchas & Edge Cases** — mistakes to watch out for
- **Personal Notes & Reflections** — analogies and when to reach for it
- **Scrimba Source & MDN Link** — track which Scrimba module/lesson introduced it
- **Tags & Related Entries** — cross-link related notes with automatic backlinks

## Keyboard Shortcuts (Desktop)

- `N` — Plant a new entry
- `/` — Focus search
- `Ctrl/Cmd + S` — Save while editing
- `Esc` — Close open drawer
