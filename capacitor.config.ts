import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.snaketheschool.game',
  appName: 'Snake: The School',
  webDir: 'dist',
  backgroundColor: '#07090b',
  android: {
    allowMixedContent: true,
    backgroundColor: '#07090b',
    captureInput: true,
    webContentsDebuggingEnabled: false,
  },
  server: {
    androidScheme: 'https',
  },
};

export default config;
