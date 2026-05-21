#!/usr/bin/env node
const bcrypt = require('/opt/legalcoop/legalcoop-api-node/node_modules/bcryptjs');
const hash = bcrypt.hashSync('admin123', 10);
console.log(hash);
