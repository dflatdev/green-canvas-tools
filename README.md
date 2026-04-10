# GreenCanvasTools

GreenCanvasTools is a lightweight static website for local Green Party canvassing and leafletting coordination.

## Features

- Canvass tracker
  - Uses ward -> zone -> address selectors from the decrypted dataset.
  - Records support level, follow-up needs, notes, and voter count context.
- Leaflet planner
  - Uses ward -> zone selectors from the decrypted dataset.
  - Tracks volunteer, assigned state, and complete yes/no state.
- Tool registry shell
  - Navigation is registry-driven so new tools can be added without redesigning layout.
- Passphrase access layer
  - All non-home tools require a single shared passphrase unlock.
  - Unlock state is cached in browser localStorage for 24 hours.
  - Sign out clears cached unlock state immediately.
  - Dataset encrypt/decrypt reuses this unlocked passphrase (no second prompt).
- Admin-managed dataset editor
  - Zone Planner supports draft edits with explicit Apply/Discard workflow.
  - Register CSV upload replaces ward household data, then derives zone addresses automatically.
  - Zone postcode picker supports register-based multi-select with cancel/replace/append.
  - Admin tool can decrypt an encrypted bundle into draft state, edit it, then re-encrypt for download.
  - Uses PBKDF2 (SHA-256, 250000 iterations) + AES-GCM in browser Web Crypto.
- Local data storage
  - Uses browser `localStorage` (no backend required).
- Quick data export
  - Export canvass or leaflet records as CSV for sharing.

## Passphrase configuration

Current passphrase hash placeholder in `app.js` is for local setup only and must be replaced:

- `change-me-protected`

Generate SHA-256 hashes (PowerShell):

```powershell
$v = 'your-passphrase'
$bytes = [Text.Encoding]::UTF8.GetBytes($v)
$hash = [Security.Cryptography.SHA256]::Create().ComputeHash($bytes)
($hash | ForEach-Object ToString x2) -join ''
```

Then update `PASSWORD_HASHES` in `app.js`.

## Encrypted dataset bundle format (v1)

```json
{
  "version": 1,
  "algorithm": "AES-GCM",
  "kdf": {
    "name": "PBKDF2",
    "hash": "SHA-256",
    "iterations": 250000,
    "salt": "base64..."
  },
  "iv": "base64...",
  "ciphertext": "base64...",
  "meta": {
    "createdAt": "ISO timestamp"
  }
}
```

This establishes the crypto contract and admin edit/decrypt/encrypt workflow; map integration uses this dataset in later steps.

## Run locally

Open `index.html` directly in your browser.

## Publish on GitHub Pages

1. Push this folder to a GitHub repository (recommended name: `GreenCanvasTools`).
2. In GitHub, go to **Settings → Pages** and set source to **GitHub Actions**.
3. The workflow in `.github/workflows/deploy.yml` will deploy automatically on pushes to `main`.

## Notes

- This is intentionally simple and offline-friendly.
- If you need multi-user syncing later, you can add a small API backend.
