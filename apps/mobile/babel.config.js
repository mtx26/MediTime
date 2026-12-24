const { expoRouterBabelPlugin } = require('babel-preset-expo/build/expo-router-plugin');

module.exports = function (api) {
  api.cache(true);
  return {
    presets: ['babel-preset-expo'],
    // expo-router is installed under apps/mobile/node_modules: the hoisted preset cannot find it.
    plugins: [expoRouterBabelPlugin],
  };
};
