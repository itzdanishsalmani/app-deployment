# Android APK download site + in-app update check

A static website (hosted on Vercel) where testers download your React Native Android app, plus a
`/version.json` endpoint that the app checks on launch to prompt users to update.

```
.
├── public/                      ← everything Vercel serves
│   ├── index.html               landing page (edit the app name/description here)
│   ├── styles.css, app.js, icon.svg
│   ├── version.json             update-check API (written by the release script)
│   └── downloads/app-latest.apk the current APK (written by the release script)
├── scripts/
│   ├── release.mjs              "admin": publish a new APK + update version.json
│   └── serve.mjs                local preview with the same headers as Vercel
├── vercel.json                  APK MIME type, CORS, no-cache headers
├── site.config.json             your public site URL (used to build apkUrl)
└── react-native/                code to copy into your app
    ├── src/update/              checkForUpdate.ts, UpdatePrompt.tsx, index.ts
    └── android-signing.gradle.md
```

No dependencies are needed for the site. It requires Node 18+ and nothing else.

---

## 1. One-time setup

### a) Customize the page
- `public/index.html`: replace **MyApp** and the description (look for `EDIT` comments).
- `public/icon.svg`: replace it with your icon, or drop in an `icon.png` and update the two references.

### b) Deploy to Vercel (free, HTTPS)
```bash
npx vercel          # first time: log in, accept defaults → creates a preview deployment
npx vercel --prod   # production URL, e.g. https://myapp-download.vercel.app
```
Or push this folder to GitHub and use **Import Project** on vercel.com. Every push then deploys automatically.
`vercel.json` already sets the framework to none and the output directory to `public`.

### c) Set your URL
Put your production URL in `site.config.json`:
```json
{ "siteUrl": "https://myapp-download.vercel.app" }
```
Also put it in `react-native/src/update/checkForUpdate.ts` → `VERSION_URL`.

---

## 2. Publishing a release (your "admin" flow)

1. In your RN project, bump `versionCode` (+1) and `versionName` in `android/app/build.gradle`.
2. Build the signed APK:
   ```bash
   cd android && ./gradlew assembleRelease
   ```
3. Publish it here:
   ```bash
   npm run release -- ../MyApp/android/app/build/outputs/apk/release/app-release.apk \
     --gradle ../MyApp/android/app/build.gradle \
     --notes "Fixed crash on login" --notes "Faster sync"
   ```
   - Use `--code 6 --name 1.0.5` instead of `--gradle` to set the version by hand.
   - `--notes-file CHANGES.txt` reads one changelog item per line.
   - `--force` makes the update mandatory, so the dialog can't be dismissed.
   - `--dry-run` previews the new `version.json`.

   The script refuses a `versionCode` that isn't higher than the current one. It then copies the APK to
   `public/downloads/app-latest.apk` and rewrites `version.json` with the date, size, SHA-256 and release history.
4. Deploy: `npm run deploy` (or `git commit && git push` if Vercel is connected to Git).

You can also edit `public/version.json` by hand. Only these fields matter to the app:

```json
{
  "latestVersionCode": 5,
  "latestVersionName": "1.0.4",
  "apkUrl": "https://myapp-download.vercel.app/downloads/app-latest.apk?v=5",
  "changelog": "Bug fixes and improvements",
  "forceUpdate": false
}
```
`websiteUrl`, `releaseDate`, `apkSizeBytes`, `sha256` and `releases` are extras used by the web page.

> **Size limit:** GitHub rejects files over 100 MB. If your APK is that large, upload it to GitHub Releases
> or Firebase Storage and point `apkUrl` (and the button's `href` in `index.html`) there.

---

## 3. Add the update prompt to your React Native app

```bash
npm install react-native-device-info
cd android && ./gradlew clean   # (rebuild after adding a native module)
```
Copy `react-native/src/update/` into your app's `src/`, then render it once at the root:

```tsx
// App.tsx
import { UpdatePrompt } from './src/update';

export default function App() {
  return (
    <>
      <YourNavigation />
      <UpdatePrompt />          {/* or <UpdatePrompt openWebsite /> to send users to the page instead */}
    </>
  );
}
```

How it works:
- On launch (and when the app returns to the foreground, at most every 15 min) it fetches `version.json`.
- It compares `latestVersionCode` with the installed `versionCode` (`DeviceInfo.getBuildNumber()`).
- If the server's code is higher, it shows an **Update available** dialog with the changelog. **Update** opens `apkUrl`
  in the browser, which downloads the APK.
- If `forceUpdate` is `true`, there's no **Later** button and the back button does nothing.
- Network errors are silent. The app never blocks because the site is down.

**Using Expo?** Replace `react-native-device-info` with `expo-application`: `Application.nativeBuildVersion`
is the versionCode and `Application.nativeApplicationVersion` is the versionName.

---

## 3b. Using your own version-check API instead

If your backend already decides whether an update is needed (e.g. returns `appUpdateRequired: true`), you
don't need `UpdatePrompt` or `version.json` for the check. Use the controlled `UpdateModal`, whose **Update**
button opens this site so the user can tap **Download APK**:

```tsx
import { UpdateModal } from './src/update';

const [needsUpdate, setNeedsUpdate] = useState(false);
useEffect(() => {
  checkVersion().then(res => setNeedsUpdate(res.appUpdateRequired === true)); // your API call
}, []);

<UpdateModal visible={needsUpdate} forced onDismiss={() => setNeedsUpdate(false)} />
```
Set `DOWNLOAD_PAGE_URL` in `UpdateModal.tsx` to your Vercel URL. The site still needs `release.mjs` to put the
new APK online. The version numbers your API compares against must match the `versionCode` you built.

### Testing without a signing key

You can skip the release keystore for a small test group, but updates only install over the old app if **every
build is signed with the same key**. The React Native template signs release builds with
`android/app/debug.keystore`, which is part of the project, so:

- Build every release from the same project, and **commit `android/app/debug.keystore`** (remove it from `.gitignore` if ignored).
- Never regenerate or delete it, and don't build from a fresh template copy or a different checkout without it.
- If a tester gets "App not installed", the key changed. They must uninstall the app and install the new APK.
- Switch to a real key before going beyond testing: see `react-native/android-signing.gradle.md`.

---

## 4. Rules so updates install over the old app

| Rule | Why |
|---|---|
| **Same `applicationId`** every build | A different package name installs as a separate app. |
| **Same signing keystore** every build | A different key gives "App not installed" / "package conflicts". |
| **Increase `versionCode`** every build | Android refuses to downgrade, and the update check relies on it. |
| Build an **APK** (`assembleRelease`), not an AAB | AABs can't be sideloaded. |
| User must tap to install | Android never installs sideloaded apps silently. |

⚠️ The React Native template signs release builds with the **debug** key by default.
See [`react-native/android-signing.gradle.md`](react-native/android-signing.gradle.md) to set up a real release key.
Back it up, because losing it means every tester must uninstall and reinstall.

**"App not installed" troubleshooting:** check the signature (`apksigner verify --print-certs`), make sure
`versionCode` is higher than the installed one, and make sure the APK downloaded fully (compare its SHA-256 with the one shown in the page footer).

---

## 5. Local testing

```bash
npm run dev        # http://localhost:3000, with the same APK/CORS headers as Vercel
```
To test the update flow on a device before deploying, publish a release with a higher `versionCode` and
point `VERSION_URL` at your deployed **preview** URL (`npx vercel` without `--prod`). The app requires an
`https://` apkUrl, so a plain-HTTP local URL won't trigger the dialog.

---

## Alternative: Firebase App Distribution

If you'd rather not host anything, [Firebase App Distribution](https://firebase.google.com/docs/app-distribution)
(free, no Play Console needed) lets you upload APKs, invite testers by email, and notify them about new builds.
Add the App Distribution SDK to get in-app "new build available" alerts. The trade-off is that testers need an
invite and a Google sign-in, while this site works for anyone with the link.
# app-deployment
# app-deployment
# app-deployment
