const fs = require('fs');
const path = require('path');
const { withDangerousMod } = require('expo/config-plugins');

// `expo-widgets` leaves Android widgets as they were last drawn. They hold the coming week: drawing
// them again is enough to move on to the next moment. Half an hour is the shortest Android allows.
const every = 30 * 60 * 1000;

/** Listed before `expo-widgets`: what is listed first runs last. */
module.exports = (config, names) => withDangerousMod(config, ['android', (mod) => {
  for (const name of names) {
    const file = path.join(mod.modRequest.platformProjectRoot, `app/src/main/res/xml/${name.toLowerCase()}_info.xml`);
    const before = fs.readFileSync(file, 'utf8');
    const after = before.replace('android:updatePeriodMillis="0"', `android:updatePeriodMillis="${every}"`);
    if (after === before) throw new Error(`${file} no longer sets updatePeriodMillis: expo-widgets has changed.`);
    fs.writeFileSync(file, after);
  }
  return mod;
}]);
