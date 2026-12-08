// Builds the HỲ.MA debug APK: writes www/, syncs the Android project (server address from capacitor.config.js), then
// runs Gradle and copies the APK to mobile/dist/. Run from mobile/:   npm run build:apk
//
// Tools, first found wins:
//   Java 21      JAVA_HOME, else <tools>/jdk-21
//   Android SDK  ANDROID_HOME, else <tools>/android-sdk, else %LOCALAPPDATA%/Android/Sdk
// <tools> is HYMA_TOOLS or the folder .mobile-tools next to the repository. Gradle's cache and temporary files also go
// under <tools>, so a nearly full C: drive is not touched (06/12/2026: C: had 154 MB free).
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');

const mobile = path.resolve(__dirname, '..');
const tools = process.env.HYMA_TOOLS || path.resolve(mobile, '..', '..', '.mobile-tools');
const first = (...dirs) => dirs.find(d => d && fs.existsSync(d));
const renderDemo = process.argv.includes('--render-demo');
const apkName = renderDemo ? 'HYMA-Render-debug.apk' : (process.env.HYMA_APK_NAME || 'HYMA-debug.apk');
if (!/^[a-z0-9][a-z0-9_-]*\.apk$/i.test(apkName)) throw new Error('HYMA_APK_NAME phải là tên tệp .apk.');

const javaHome = first(process.env.JAVA_HOME, path.join(tools, 'jdk-21'));
const sdk = first(process.env.ANDROID_HOME, path.join(tools, 'android-sdk'), process.env.LOCALAPPDATA && path.join(process.env.LOCALAPPDATA, 'Android', 'Sdk'));
if (!javaHome) throw new Error(`Không thấy Java 21: đặt JAVA_HOME hoặc giải nén JDK 21 vào ${path.join(tools, 'jdk-21')}`);
if (!sdk) throw new Error('Không thấy Android SDK: đặt ANDROID_HOME');
const tmp = path.join(tools, 'tmp');
fs.mkdirSync(tmp, { recursive: true });

const env = {
  ...process.env,
  ...(renderDemo ? { HYMA_SERVER_URL: 'https://hyma-demo.onrender.com' } : {}),
  JAVA_HOME: javaHome,
  ANDROID_HOME: sdk,
  GRADLE_USER_HOME: process.env.GRADLE_USER_HOME || path.join(tools, 'gradle'),
  TMP: tmp,
  TEMP: tmp,
  JAVA_TOOL_OPTIONS: `-Djava.io.tmpdir=${tmp}`,
  PATH: `${path.join(javaHome, 'bin')}${path.delimiter}${process.env.PATH}`,
};
console.log(`[HỲ.MA] Java: ${javaHome}\n[HỲ.MA] Android SDK: ${sdk}`);

// Gradle finds the SDK through local.properties (machine-specific, not committed).
const android = path.join(mobile, 'android');
fs.writeFileSync(path.join(android, 'local.properties'), `sdk.dir=${sdk.replace(/\\/g, '/')}\n`);

const run = (cmd, args, cwd) => execFileSync(cmd, args, { cwd, env, stdio: 'inherit', shell: process.platform === 'win32' });
run('npm', ['run', 'sync'], mobile);
run(path.join(android, process.platform === 'win32' ? 'gradlew.bat' : 'gradlew'), ['assembleDebug', '--no-daemon', '--console=plain'], android);

const built = path.join(android, 'app', 'build', 'outputs', 'apk', 'debug', 'app-debug.apk');
const dist = path.join(mobile, 'dist');
fs.mkdirSync(dist, { recursive: true });
const out = path.join(dist, apkName);
fs.copyFileSync(built, out);
console.log(`[HỲ.MA] Xong: ${out} (${(fs.statSync(out).size / 1048576).toFixed(1)} MB)`);
