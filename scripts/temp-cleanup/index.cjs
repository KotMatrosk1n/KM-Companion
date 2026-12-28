// temp 0.9.4 calls the old rimraf callback and sync APIs on literal paths.
// Use native removal without treating temporary file names as glob patterns.
const {rm, rmSync} = require("node:fs");

function removalOptions({maxBusyTries = 0} = {}) {
  return {recursive: true, force: true, maxRetries: maxBusyTries};
}

module.exports = (file, options, callback) => rm(file, removalOptions(options), callback);
module.exports.sync = (file, options) => rmSync(file, removalOptions(options));
