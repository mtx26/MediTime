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

// What the system shows when it asks for the camera or for the pictures, in the language of the phone.
const languages = ['de', 'en', 'es', 'fr', 'it', 'ja', 'pt', 'ru', 'zh'];
const { 'Localizable.strings': _titles, ...asks } = require('./permissions/en.json').ios;

// The titles below are also the keys of their translations, in the files of `permissions`.
const calendar = { title: 'Calendar', parameters: { calendar: { title: 'Calendar', type: 'enum', dynamic: true, values: [{ name: 'MediTime', value: 'first' }], default: 'first' } } };
const widget = (name, displayName, description, supportedFamilies) => ({
  name, displayName, description,
  ios: { supportedFamilies, configuration: calendar, initialLayout: './src/widgets/layouts.ios.tsx' },
  android: { minWidth: 110, minHeight: 110, targetCellWidth: 2, targetCellHeight: 2, resizeMode: 'both', initialLayout: './src/widgets/layouts.android.tsx' },
});
const widgets = [
  widget('Intakes', 'Intakes', 'The next medicines to take.', ['systemSmall', 'systemMedium', 'accessoryRectangular', 'accessoryInline']),
  widget('Stock', 'To buy', 'Medicines running low.', ['systemSmall', 'accessoryCircular']),
  widget('Pillbox', 'Pillbox', "This week's pillbox: to fill or ready.", ['systemSmall', 'accessoryCircular']),
];

const config = {
  ...appJson.expo,
  locales: Object.fromEntries(languages.map((language) => [language === 'zh' ? 'zh-Hans' : language, `./permissions/${language}.json`])),
  // One number for the site, the server and the application.
  version: require('../../package.json').version,
  // Where the links people copy lead.
  extra: { ...appJson.expo.extra, webUrl: `https://${webHosts[0]}` },
  plugins: [
    ...(appJson.expo.plugins ?? []),
    'expo-localization',
    'expo-background-task',
    ['./plugins/android-widgets', widgets.map(({ name }) => name)],
    ['expo-widgets', { widgets, enableAndroid: true, enablePushNotifications: true, bundleIdentifier: `${appJson.expo.ios.bundleIdentifier}.widgets` }],
    '@react-native-community/datetimepicker',
    ['expo-notifications', {
      icon: './assets/adaptive-icon-dark.png',
      color: '#0A84FF',
      defaultChannel: 'default',
    }],
    ['expo-camera', {
      cameraPermission: asks.NSCameraUsageDescription,
      microphonePermission: false,
      recordAudioAndroid: false,
    }],
    ['expo-image-picker', {
      photosPermission: asks.NSPhotoLibraryUsageDescription,
      cameraPermission: asks.NSCameraUsageDescription,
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
      CFBundleLocalizations: languages,
      CFBundleDevelopmentRegion: 'en',
      ...asks,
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
      'android.permission.RECEIVE_BOOT_COMPLETED',
      'android.permission.VIBRATE',
    ],
    // Added by libraries. A picture is chosen in the system's own picker, which needs none of them,
    // and Google Play asks to justify the first one.
    blockedPermissions: [
      'android.permission.READ_MEDIA_IMAGES',
      'android.permission.READ_MEDIA_VIDEO',
      'android.permission.READ_EXTERNAL_STORAGE',
      'android.permission.WRITE_EXTERNAL_STORAGE',
      'android.permission.RECORD_AUDIO',
      'android.permission.SYSTEM_ALERT_WINDOW',
    ],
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
