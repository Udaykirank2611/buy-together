// Keep configuration supplied by Lovable, including its app identifiers and signing settings.
// Other build environments may inject the Expo project ID and Firebase Android client file.
const fs = require("node:fs");
const path = require("node:path");

module.exports = ({ config }) => {
  const projectId = config.extra?.eas?.projectId || process.env.EXPO_PUBLIC_EAS_PROJECT_ID || process.env.EAS_PROJECT_ID;
  const googleServices = config.android?.googleServicesFile || process.env.GOOGLE_SERVICES_JSON ||
    (fs.existsSync(path.join(__dirname, "google-services.json")) ? "./google-services.json" : undefined);
  return {
    ...config,
    ...(projectId && { extra: { ...config.extra, eas: { ...config.extra?.eas, projectId } } }),
    ...(googleServices && { android: { ...config.android, googleServicesFile: googleServices } }),
  };
};
