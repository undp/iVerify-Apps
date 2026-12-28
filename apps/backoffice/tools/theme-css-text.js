// Jest: the theme of the web app as text, which is what webpack's asset/source gives the built app
const { readFileSync } = require('fs');
const { join } = require('path');

module.exports = readFileSync(
  join(__dirname, '../../../libs/theme/src/theme.css'),
  'utf8',
);
