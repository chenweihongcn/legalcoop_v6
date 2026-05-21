const { Client } = require('pg');
const fs = require('fs');
const sql = fs.readFileSync('scripts/check-rls-matrix.sql', 'utf8');

const run = async () => {
    // Try legalcoop user first, then postgres
    let client;
    try {
        client = new Client({ connectionString: 'postgres://legalcoop:legalcoop@127.0.0.1:5432/legalcoop' });
        await client.connect();
    } catch(e) {
        try {
            client = new Client({ connectionString: 'postgres://postgres:postgres@127.0.0.1:5432/legalcoop' });
            await client.connect();
        } catch(e2) {
            console.error('DB connect failed:', e.message, e2.message);
            process.exit(1);
        }
    }
    
    const res = await client.query(sql);
    console.table(res.rows);
    process.exit(0);
};
run();
