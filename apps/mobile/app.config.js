const path = require('path');

try {
  require('dotenv').config({ path: path.resolve(__dirname, '.env'), quiet: true });
} catch {
  // Expo can still boot with environment variables provided by the shell or CI.
}

const appJson = require('./app.json');

const appleTeamId = (process.env.EXPO_PUBLIC_APPLE_TEAM_ID || '').trim();
// Pages of the web client that exist here. Same list as scripts/generate-apple-app-site-association.cjs.
const webHosts = (process.env.WEB_HOSTS || 'meditime-app.com').split(',').map((host) => host.trim()).filter(Boolean);
const webPaths = ['calendars', 'calendar/.*', 'shared-user-calendar/.*', 'notifications', 'settings.*', 'accept-invite'];

// Notifications go through Expo's service. On Android it delivers them with Firebase, which
// needs this file; an iPhone needs none. Without the file the application builds and simply
// receives no notification on Android.
const googleServicesJsonPath = path.resolve(__dirname, process.env.GOOGLE_SERVICES_JSON || './google-services.json');
const hasGoogleServices = require('fs').existsSync(googleServicesJsonPath);

// EAS expose le profil de build courant. Les .env ne sont pas versionnés, donc
// une variable manquante dans EAS passait inaperçue jusqu'au test sur device.
const easBuildProfile = process.env.EAS_BUILD_PROFILE || '';
const isReleaseBuild = easBuildProfile === 'production' || easBuildProfile === 'preview';

if (isReleaseBuild && !appleTeamId) {
  // Sans Team ID, associatedDomains est omis et les universal links iOS sont
  // silencieusement inertes dans le build livré. Mieux vaut casser le build.
  throw new Error(
    `EXPO_PUBLIC_APPLE_TEAM_ID est requis pour le profil "${easBuildProfile}" : ` +
    'sans lui, les universal links iOS sont désactivés sans erreur. ' +
    'Définissez-le dans les variables d\'environnement EAS.'
  );
}

// Les builds de développement doivent utiliser l'environnement APNs sandbox :
// forcer 'production' invalide les jetons de push sur les builds dev.
const apsEnvironment = easBuildProfile === 'development' ? 'development' : 'production';

const config = {
  ...appJson.expo,
  // One number for the site, the server and the application.
  version: require('../../package.json').version,
  // Where the links people copy lead.
  extra: { ...appJson.expo.extra, webUrl: `https://${webHosts[0]}` },
  plugins: [
    ...(appJson.expo.plugins ?? []),
    'expo-localization',
    '@react-native-community/datetimepicker',
    ['expo-notifications', {
      icon: './assets/adaptive-icon-dark.png',
      color: '#0A84FF',
      defaultChannel: 'default',
    }],
    ['expo-camera', {
      cameraPermission: 'MediTime uses the camera to scan medicine boxes and photograph prescriptions.',
      microphonePermission: false,
      recordAudioAndroid: false,
    }],
    ['expo-image-picker', {
      photosPermission: 'MediTime accesses your photo library to let you choose images for your calendars.',
      cameraPermission: 'MediTime uses the camera to photograph prescriptions.',
      microphonePermission: false,
    }],
  ],
  ios: {
    ...appJson.expo.ios,
    entitlements: {
      ...appJson.expo.ios.entitlements,
      'aps-environment': apsEnvironment,
    },
    infoPlist: {
      ...appJson.expo.ios.infoPlist,
      UIBackgroundModes: ['remote-notification'],
      CFBundleLocalizations: ['de', 'en', 'es', 'fr', 'it', 'ja', 'pt', 'ru', 'zh'],
      CFBundleDevelopmentRegion: 'en',
      NSCameraUsageDescription: 'MediTime uses the camera to scan medicine boxes and photograph prescriptions.',
      NSPhotoLibraryUsageDescription: 'MediTime accesses your photo library to let you choose images for your calendars.',
      NSPhotoLibraryAddUsageDescription: 'MediTime may save images to your photo library.',
      NSMicrophoneUsageDescription: 'MediTime requires microphone access as part of camera usage.',
    },
    privacyManifests: {
      NSPrivacyAccessedAPITypes: [
        {
          NSPrivacyAccessedAPIType: 'NSPrivacyAccessedAPICategoryUserDefaults',
          NSPrivacyAccessedAPITypeReasons: ['CA92.1'],
        },
        {
          NSPrivacyAccessedAPIType: 'NSPrivacyAccessedAPICategoryFileTimestamp',
          NSPrivacyAccessedAPITypeReasons: ['C617.1'],
        },
        {
          NSPrivacyAccessedAPIType: 'NSPrivacyAccessedAPICategorySystemBootTime',
          NSPrivacyAccessedAPITypeReasons: ['35F9.1'],
        },
        {
          NSPrivacyAccessedAPIType: 'NSPrivacyAccessedAPICategoryDiskSpace',
          NSPrivacyAccessedAPITypeReasons: ['E174.1'],
        },
      ],
    },
    icon: {
      light: './assets/icon.png',
      dark: './assets/icon-dark.png',
      tinted: './assets/icon-tinted.png',
    },
  },
  android: {
    ...appJson.expo.android,
    ...(hasGoogleServices && { googleServicesFile: googleServicesJsonPath }),
    permissions: [
      'android.permission.CAMERA',
      'android.permission.READ_MEDIA_IMAGES',
      'android.permission.READ_EXTERNAL_STORAGE',
      'android.permission.WRITE_EXTERNAL_STORAGE',
      'android.permission.RECEIVE_BOOT_COMPLETED',
      'android.permission.VIBRATE',
    ],
    notification: {
      color: '#0A84FF',
      icon: './assets/adaptive-icon-dark.png',
    },
    adaptiveIcon: {
      foregroundImage: './assets/adaptive-icon.png',
      monochromeImage: './assets/adaptive-icon-dark.png',
    },
    intentFilters: [
      {
        action: 'VIEW',
        autoVerify: true,
        // Every page starts with a language of two letters.
        data: webHosts.flatMap((host) => webPaths.map((path) => ({ scheme: 'https', host, pathPattern: `/../${path}` }))),
        category: ['BROWSABLE', 'DEFAULT'],
      },
    ],
  },
};

if (appleTeamId) {
  config.ios.associatedDomains = webHosts.map((host) => `applinks:${host}`);
}

module.exports = {
  expo: config,
};
