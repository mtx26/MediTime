const fs = require('fs');
const path = require('path');
const { withDangerousMod } = require('expo/config-plugins');

// `expo-widgets` leaves Android widgets as they were last drawn. They hold the coming week: drawing
// them again is enough to move on to the next moment. Half an hour is the shortest Android allows.
const every = 30 * 60 * 1000;

// Android rounds the corners of a widget by itself from version 12 only: these shapes, tinted where
// they are used, do it on all of them.
const corners = [9, 15, 24];
const shape = (radius) => `<?xml version="1.0" encoding="utf-8"?>
<shape xmlns:android="http://schemas.android.com/apk/res/android" android:shape="rectangle">
  <solid android:color="#FFFFFF" />
  <corners android:radius="${radius}dp" />
</shape>
`;

/** Listed before `expo-widgets`: what is listed first runs last. */
module.exports = (config, names) => withDangerousMod(config, ['android', (mod) => {
  const res = path.join(mod.modRequest.platformProjectRoot, 'app/src/main/res');
  const write = (folder, file, content) => {
    fs.mkdirSync(path.join(res, folder), { recursive: true });
    fs.writeFileSync(path.join(res, folder, file), content);
  };
  for (const radius of corners) write('drawable', `rounded_${radius}.xml`, shape(radius));

  // What the list of widgets shows before one is added, in the language of the phone.
  const previews = path.join(mod.modRequest.projectRoot, 'assets/widget-previews');
  for (const language of fs.readdirSync(previews)) {
    const folder = { en: 'drawable-xxhdpi', zh: 'drawable-b+zh+Hans-xxhdpi' }[language] ?? `drawable-${language}-xxhdpi`;
    for (const name of names) write(folder, `${name.toLowerCase()}_preview.png`, fs.readFileSync(path.join(previews, language, `${name.toLowerCase()}.png`)));
  }

  for (const name of names) {
    const file = path.join(res, `xml/${name.toLowerCase()}_info.xml`);
    const before = fs.readFileSync(file, 'utf8');
    const after = before.replace('android:updatePeriodMillis="0"', `android:updatePeriodMillis="${every}"\n  android:previewImage="@drawable/${name.toLowerCase()}_preview"`);
    if (after === before) throw new Error(`${file} no longer sets updatePeriodMillis: expo-widgets has changed.`);
    fs.writeFileSync(file, after);
  }
  return mod;
}]);
