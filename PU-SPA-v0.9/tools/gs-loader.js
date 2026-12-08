/* Lets Node require() Apps Script .gs files (they are plain JavaScript). */
require.extensions['.gs'] = require.extensions['.js'];
