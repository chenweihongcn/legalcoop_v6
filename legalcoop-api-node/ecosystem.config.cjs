const fs = require('fs');

function loadEnvFile(filePath) {
  if (!fs.existsSync(filePath)) return {};
  const content = fs.readFileSync(filePath, 'utf8');
  return content.split(/\r?\n/).reduce((acc, line) => {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) return acc;
    const idx = trimmed.indexOf('=');
    if (idx <= 0) return acc;
    const key = trimmed.slice(0, idx).trim();
    const value = trimmed.slice(idx + 1).trim();
    acc[key] = value;
    return acc;
  }, {});
}

const fileEnv = loadEnvFile('/etc/legalcoop/legalcoop-node.env');

module.exports = {
  apps: [{
    name: 'legalcoop-api',
    script: 'server.mjs',
    cwd: '/opt/legalcoop/legalcoop-api-node',
    env: {
      DB_HOST: 'localhost',
      DB_PORT: '5432',
      DB_NAME: 'legalcoop',
      DB_USER: 'legalcoop',
      DB_PASSWORD: 'legalcoop',
      JWT_SECRET: 'lc-prod-k8Z4mW9xR3qF7vB2nJ6pT1yH5cA0eD8s',
      PORT: '3000',
      ...fileEnv,
      OPENAI_API_KEY: process.env.OPENAI_API_KEY || fileEnv.OPENAI_API_KEY || '',
      OPENAI_MODEL: process.env.OPENAI_MODEL || fileEnv.OPENAI_MODEL || 'gpt-4.1-mini',
      OPENAI_BASE_URL: process.env.OPENAI_BASE_URL || fileEnv.OPENAI_BASE_URL || 'https://api.openai.com/v1'
    }
  }]
};
