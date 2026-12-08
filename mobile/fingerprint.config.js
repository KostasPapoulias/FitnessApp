/**
 * What counts toward the runtime fingerprint (app.config.js: runtimeVersion
 * policy "fingerprint"). By default the "scripts" in package.json are included,
 * so editing an npm script (which never touches native code) changed the
 * fingerprint and cut installed apps off from EAS Updates. Skip them.
 *
 * @type {import('expo/fingerprint').Config}
 */
const config = {
  sourceSkips: ['PackageJsonScriptsAll'],
};

module.exports = config;
