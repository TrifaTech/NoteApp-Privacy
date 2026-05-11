# EAS Android build – important step

Your **package.json** uses `react-native-google-mobile-ads` **14.11.0** (needed for React Native 0.81 / Expo 54).  
The **package-lock.json** can still point at 16.0.1. If it does, EAS will install 16.0.1 and the Android build can fail (e.g. Gradle / NativeAppModuleSpec errors).

**Before running EAS build, do this once:**

1. In the project root, run:
   ```bash
   npm install
   ```
   This installs 14.11.0 and updates **package-lock.json** to match.

2. Commit the updated lockfile (and any other changes):
   ```bash
   git add package-lock.json
   git commit -m "chore: lock react-native-google-mobile-ads to 14.11.0 for EAS build"
   ```

3. Run the Android build:
   ```bash
   eas build -p android --profile preview
   ```

**Note:** The “Failed to upload fingerprint to EAS” message is a network/upload issue (e.g. connection reset). It does not stop the build from running; you can ignore it and wait for the build result. If the build still fails, open the **Run gradlew** step in the build logs on expo.dev and copy the **exact** error line (e.g. `e: file:///...` or `Execution failed for task`) so the cause can be fixed.
