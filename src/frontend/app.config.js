/* global __dirname */
const { existsSync } = require("fs");
const { join } = require("path");

module.exports = ({ config }) => {
  // Caminho fixo quando o arquivo existe: o CD exige o mesmo fingerprint no CI e no EAS.
  const firebase = existsSync(join(__dirname, "google-services.json"))
    ? "./google-services.json"
    : process.env.GOOGLE_SERVICES_JSON;
  return {
    ...config,
    android: {
      ...config.android,
      ...(firebase && { googleServicesFile: firebase }),
    },
  };
};
