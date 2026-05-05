const { withAppBuildGradle } = require("expo/config-plugins");

const START_MARKER = "// >>> ANDROID_RELEASE_SIGNING_CONFIG (managed by withAndroidReleaseSigning)";
const END_MARKER = "// <<< ANDROID_RELEASE_SIGNING_CONFIG";

function escapeForRegExp(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function upsertManagedSigningConfig(buildGradle) {
  const managedBlock = `${START_MARKER}
    // Release signing values are read from environment variables at build time.
    // This keeps secrets out of VCS and survives \`expo prebuild --clean\`.
    def releaseStoreFile = System.getenv("ANDROID_SIGNING_STORE_FILE")
    def releaseStorePassword = System.getenv("ANDROID_SIGNING_STORE_PASSWORD")
    def releaseKeyAlias = System.getenv("ANDROID_SIGNING_KEY_ALIAS")
    def releaseKeyPassword = System.getenv("ANDROID_SIGNING_KEY_PASSWORD")
    def hasReleaseSigning = [releaseStoreFile, releaseStorePassword, releaseKeyAlias, releaseKeyPassword].every { it != null && it.trim() }

    // Keep this deterministic even if other plugins touch buildTypes later.
    afterEvaluate {
      android.buildTypes.debug.signingConfig = android.signingConfigs.debug
      android.buildTypes.release.signingConfig = android.signingConfigs.release
    }

    // Fail fast only when a release task is requested and signing secrets are missing.
    gradle.taskGraph.whenReady { taskGraph ->
      def wantsRelease = taskGraph.allTasks.any { task ->
        task.name.toLowerCase().contains("release")
      }
      if (wantsRelease && !hasReleaseSigning) {
        throw new GradleException("Missing Android release signing env vars: ANDROID_SIGNING_STORE_FILE, ANDROID_SIGNING_STORE_PASSWORD, ANDROID_SIGNING_KEY_ALIAS, ANDROID_SIGNING_KEY_PASSWORD")
      }
    }
${END_MARKER}`;

  const markerRegex = new RegExp(`${escapeForRegExp(START_MARKER)}[\\s\\S]*?${escapeForRegExp(END_MARKER)}`, "m");
  let next = buildGradle;
  if (markerRegex.test(next)) {
    next = next.replace(markerRegex, managedBlock);
  } else {
    const androidOpenRegex = /android\s*\{/m;
    if (!androidOpenRegex.test(next)) {
      throw new Error("Could not find `android {` block in android/app/build.gradle");
    }
    next = next.replace(androidOpenRegex, (match) => `${match}\n${managedBlock}\n`);
  }

  if (!next.includes("storeFile file(releaseStoreFile)")) {
    next = next.replace(
      /signingConfigs\s*\{\s*debug\s*\{/m,
      `signingConfigs {
        release {
            if (hasReleaseSigning) {
                storeFile file("$rootDir/../" + releaseStoreFile)
                storePassword releaseStorePassword
                keyAlias releaseKeyAlias
                keyPassword releaseKeyPassword
            }
        }
        debug {`
    );
  }

  // Ensure buildTypes use the correct signing configs.
  next = next.replace(
    /(buildTypes\s*\{[\s\S]*?\bdebug\s*\{[\s\S]*?\bsigningConfig\s+signingConfigs\.)[A-Za-z_][A-Za-z0-9_]*/m,
    "$1debug"
  );
  next = next.replace(
    /(buildTypes\s*\{[\s\S]*?\brelease\s*\{[\s\S]*?\bsigningConfig\s+signingConfigs\.)[A-Za-z_][A-Za-z0-9_]*/m,
    "$1release"
  );

  return next;
}

module.exports = function withAndroidReleaseSigning(config) {
  return withAppBuildGradle(config, (mod) => {
    mod.modResults.contents = upsertManagedSigningConfig(mod.modResults.contents);
    return mod;
  });
};
