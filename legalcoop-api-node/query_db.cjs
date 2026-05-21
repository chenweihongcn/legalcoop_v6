const { Client } = require('pg');
const client = new Client({ user: 'legalcoop', host: 'localhost', database: 'legalcoop', password: 'legalcoop', port: 5432 });
client.connect().then(async () => {
    try {
        console.log('--- Checking connection and search path ---');
        const searchPath = await client.query('SHOW search_path');
        console.log('Current search path:', searchPath.rows[0].search_path);

        console.log('\n--- Checking tables in tenant_app ---');
        const tables = await client.query("SELECT table_name FROM information_schema.tables WHERE table_schema = 'tenant_app' AND table_name IN ('cases', 'subjects', 'case_subjects')");
        console.table(tables.rows);

        console.log('\n--- Checking triggers on ALL tables in tenant_app ---');
        const allTriggers = await client.query(`
            SELECT event_object_table, trigger_name 
            FROM information_schema.triggers 
            WHERE event_object_schema = 'tenant_app'
        `);
        console.table(allTriggers.rows);

        console.log('\n--- Checking for "cases" string in any text column of pg_proc ---');
        const grepFuncs = await client.query("SELECT n.nspname, p.proname, substring(p.prosrc from 1 for 100) FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace WHERE p.prosrc ~* 'cases'");
        console.table(grepFuncs.rows);

    } catch (err) {
        console.error(err);
    } finally {
        await client.end();
    }
}).catch(err => console.error('Connection error', err));
