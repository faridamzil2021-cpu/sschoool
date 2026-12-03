import { execSync } from 'child_process';
import fs from 'fs';
import path from 'path';

const root = process.cwd();
const androidDir = path.join(root, 'android');

function run(cmd) {
  console.log(`> ${cmd}`);
  execSync(cmd, { stdio: 'inherit' });
}

if (!fs.existsSync(androidDir)) {
  run('npx cap add android');
}

run('npx cap sync android');

// 1. Patch AndroidManifest.xml for sensorLandscape + hardware acceleration
const manifestPath = path.join(androidDir, 'app/src/main/AndroidManifest.xml');
if (fs.existsSync(manifestPath)) {
  let manifest = fs.readFileSync(manifestPath, 'utf8');
  if (!manifest.includes('android:screenOrientation')) {
    manifest = manifest.replace(
      'android:name=".MainActivity"',
      'android:name=".MainActivity"\n            android:screenOrientation="sensorLandscape"'
    );
  }
  if (!manifest.includes('android:hardwareAccelerated')) {
    manifest = manifest.replace(
      '<application',
      '<application\n        android:hardwareAccelerated="true"'
    );
  }
  fs.writeFileSync(manifestPath, manifest, 'utf8');
}

// 2. Patch MainActivity.java for sticky immersive fullscreen & screen wake lock
const mainActivityPath = path.join(
  androidDir,
  'app/src/main/java/com/snaketheschool/game/MainActivity.java'
);
if (fs.existsSync(mainActivityPath)) {
  const javaCode = `package com.snaketheschool.game;

import android.os.Build;
import android.os.Bundle;
import android.view.WindowManager;
import androidx.core.view.WindowCompat;
import androidx.core.view.WindowInsetsCompat;
import androidx.core.view.WindowInsetsControllerCompat;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        WindowCompat.setDecorFitsSystemWindows(getWindow(), false);
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
            WindowManager.LayoutParams lp = getWindow().getAttributes();
            lp.layoutInDisplayCutoutMode =
                    WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_SHORT_EDGES;
            getWindow().setAttributes(lp);
        }
        if (getBridge() != null && getBridge().getWebView() != null) {
            getBridge().getWebView().getSettings().setMediaPlaybackRequiresUserGesture(false);
        }
        hideSystemBars();
    }

    @Override
    public void onWindowFocusChanged(boolean hasFocus) {
        super.onWindowFocusChanged(hasFocus);
        if (hasFocus) {
            hideSystemBars();
        }
    }

    private void hideSystemBars() {
        WindowInsetsControllerCompat controller =
                WindowCompat.getInsetsController(getWindow(), getWindow().getDecorView());
        if (controller != null) {
            controller.setSystemBarsBehavior(
                    WindowInsetsControllerCompat.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE
            );
            controller.hide(WindowInsetsCompat.Type.systemBars());
        }
    }
}
`;
  fs.writeFileSync(mainActivityPath, javaCode, 'utf8');
}

// 3. Install custom generated launcher icons & dark background across mipmap densities
const resDir = path.join(androidDir, 'app/src/main/res');
const iconsSrcDir = path.join(root, 'build/android-icons');
if (fs.existsSync(iconsSrcDir)) {
  const densities = ['mdpi', 'hdpi', 'xhdpi', 'xxhdpi', 'xxxhdpi'];
  for (const d of densities) {
    const src = path.join(iconsSrcDir, `${d}.png`);
    const fgSrc = path.join(iconsSrcDir, 'foreground.png');
    const mipmapDir = path.join(resDir, `mipmap-${d}`);
    if (fs.existsSync(src) && fs.existsSync(mipmapDir)) {
      fs.copyFileSync(src, path.join(mipmapDir, 'ic_launcher.png'));
      fs.copyFileSync(src, path.join(mipmapDir, 'ic_launcher_round.png'));
      if (fs.existsSync(fgSrc)) {
        fs.copyFileSync(fgSrc, path.join(mipmapDir, 'ic_launcher_foreground.png'));
      }
    }
  }
  const bgXml = path.join(resDir, 'values/ic_launcher_background.xml');
  if (fs.existsSync(bgXml)) {
    fs.writeFileSync(
      bgXml,
      `<?xml version="1.0" encoding="utf-8"?>\n<resources>\n  <color name="ic_launcher_background">#07090b</color>\n</resources>\n`,
      'utf8'
    );
  }
}

// 4. Optional Release Signing via environment variables (GitHub Secrets)
const appGradlePath = path.join(androidDir, 'app/build.gradle');
if (fs.existsSync(appGradlePath)) {
  let gradle = fs.readFileSync(appGradlePath, 'utf8');
  if (!gradle.includes('ANDROID_KEYSTORE_PATH')) {
    const buildTypesPattern = /buildTypes\s*\{\s*release\s*\{/;
    const replacement = `signingConfigs {
        release {
            def ksPath = System.getenv("ANDROID_KEYSTORE_PATH")
            if (ksPath != null && !ksPath.isEmpty() && file(ksPath).exists()) {
                storeFile file(ksPath)
                storePassword System.getenv("ANDROID_KEYSTORE_PASSWORD")
                keyAlias System.getenv("ANDROID_KEY_ALIAS")
                keyPassword System.getenv("ANDROID_KEY_PASSWORD")
            }
        }
    }
    buildTypes {
        release {
            if (System.getenv("ANDROID_KEYSTORE_PATH")) {
                signingConfig signingConfigs.release
            }`;
    gradle = gradle.replace(buildTypesPattern, replacement);
    fs.writeFileSync(appGradlePath, gradle, 'utf8');
  }
}

console.log('Android Capacitor project configured successfully.');
