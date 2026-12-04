# Twenty CLM Word add-in

Office.js task pane for desktop Word. It talks to Twenty's REST API and the CLM app's routes with a workspace API key,
using the same storage routes as the in-app Versions panel. MIT.

What it does: search contracts, list versions, load a version into the open document with Track Changes on,
compare the open document against a stored version with Word's own Compare (desktop only), and save the open
document back as the next immutable version (SHA-256 recorded by the app).

Known compromise: Office.js cannot open a new window on a file, so "Open in Word" inserts the version into the
document you have open (replacing its body). Headers and footers are not carried. Opening a blank document first
is the clean workflow.

## Run locally

```
cd apps/word-addin
npm install
npm run dev            # https://localhost:3100 with a self-signed certificate
```

Word will not load a task pane over an untrusted certificate. Either trust Vite's certificate once
(open https://localhost:3100 in Safari, then mark it trusted in Keychain Access), or install Microsoft's dev
certificates and point `server.https` in `vite.config.ts` at them:

```
npx office-addin-dev-certs install
```

## Sideload (macOS)

```
cp manifest.xml ~/Library/Containers/com.microsoft.Word/Data/Documents/wef/
```

Restart Word, then Insert → Add-ins → My Add-ins → Developer Add-ins → Twenty CLM. The **Contracts** button appears
on the Home tab. On Windows, share the folder containing `manifest.xml` and add it under
File → Options → Trust Center → Trusted Add-in Catalogs.

## First use

Settings (⚙): Twenty URL (`http://localhost:2020` for the local dev instance) and an API key from
Settings → Developers → API keys. For the local image, `infra/local-api-key.py` prints one.

## Tests

```
npm test
```
