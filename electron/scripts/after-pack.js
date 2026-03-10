const path = require("path");
const { execFileSync } = require("child_process");

exports.default = async function afterPack(context) {
  if (context.electronPlatformName !== "darwin") {
    return;
  }

  const appName = context.packager?.appInfo?.productFilename || "Edith";
  const appPath = path.join(context.appOutDir, `${appName}.app`);
  try {
    execFileSync("xattr", ["-cr", appPath], { stdio: "pipe" });
    console.log(`[afterPack] Cleared extended attributes on ${appPath}`);
  } catch (err) {
    console.log(`[afterPack] xattr cleanup skipped: ${String(err)}`);
  }
};
