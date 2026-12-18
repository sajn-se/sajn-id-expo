// Metro loads @sajn/id-expo from the parent folder. Resolve React and React Native from this app only, so the
// parent's dev copies never load as a second React.
const path = require("node:path");
const { getDefaultConfig } = require("expo/metro-config");

const config = getDefaultConfig(__dirname);
const app = path.join(__dirname, "package.json");

config.watchFolders = [path.resolve(__dirname, "..")];
config.resolver.resolveRequest = (context, moduleName, platform) => {
  const shared = /^(react|react-native)(\/|$)/.test(moduleName);
  return context.resolveRequest(
    shared ? { ...context, originModulePath: app } : context,
    moduleName,
    platform,
  );
};

module.exports = config;
