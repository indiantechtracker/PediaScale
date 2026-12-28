# Build PediaScale as a Free Standalone Offline APK

This repository is pre-configured with `capacitor.config.json` and a free GitHub Actions workflow (`.github/workflows/build-apk.yml`) that bundles the entire app (WHO tables, fonts, icons, and offline code) directly inside an installable Android `.apk`.

## Steps (no Android Studio needed)

1. Push this project to a **GitHub** repository (branch `main` or `master`).
2. Open your repository on GitHub and click the **Actions** tab.
3. Wait for **Build Offline Android APK** to finish (green checkmark, usually ~3–5 minutes).
   - You can also trigger it manually anytime via **Run workflow**.
4. Scroll down to **Artifacts** and click **PediaScale-offline-apk** to download the ZIP file.
5. Unzip it to get `PediaScale-offline.apk`, send it to your Android phone, and tap to install (allow *Install unknown apps* once if prompted).

The installed app runs **100% offline** with no internet connection or hosted website required, and stores all records locally on the device.

## Optional: Local build with Android Studio

If you prefer building on your computer:

```bash
npm install --legacy-peer-deps
npm install --no-save --legacy-peer-deps @capacitor/core@7 @capacitor/cli@7 @capacitor/android@7
npm run build
npx cap add android
npx cap sync android
npx cap open android
```

Then in Android Studio: **Build → Build Bundle(s) / APK(s) → Build APK(s)**.
