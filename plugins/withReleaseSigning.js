// Signs release builds with the LogFit upload key when CI provides it through environment variables.
// Without them (local builds) Gradle falls back to the debug key, which Google Play rejects, so a
// debug-signed build can never be uploaded by mistake.
const { withAppBuildGradle } = require('expo/config-plugins');

const MARKER = '// logfit-release-signing';

const RELEASE_CONFIG = `
        release { ${MARKER}
            def storePath = System.getenv('LOGFIT_UPLOAD_STORE_FILE')
            if (storePath) {
                storeFile file(storePath)
                storePassword System.getenv('LOGFIT_UPLOAD_STORE_PASSWORD')
                keyAlias System.getenv('LOGFIT_UPLOAD_KEY_ALIAS')
                keyPassword System.getenv('LOGFIT_UPLOAD_KEY_PASSWORD')
            }
        }`;

module.exports = function withReleaseSigning(config) {
  return withAppBuildGradle(config, (cfg) => {
    let src = cfg.modResults.contents;
    if (src.includes(MARKER)) return cfg;

    const signingStart = src.indexOf('signingConfigs {');
    if (signingStart < 0) throw new Error('withReleaseSigning: signingConfigs block not found in app/build.gradle');
    src = src.replace('signingConfigs {', `signingConfigs {${RELEASE_CONFIG}`);

    const releaseType = src.indexOf('release {', src.indexOf('buildTypes {'));
    const debugLine = 'signingConfig signingConfigs.debug';
    const at = src.indexOf(debugLine, releaseType);
    if (releaseType < 0 || at < 0) throw new Error('withReleaseSigning: release build type signing line not found');
    src =
      src.slice(0, at) +
      "signingConfig System.getenv('LOGFIT_UPLOAD_STORE_FILE') ? signingConfigs.release : signingConfigs.debug" +
      src.slice(at + debugLine.length);

    cfg.modResults.contents = src;
    return cfg;
  });
};
