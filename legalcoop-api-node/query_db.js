const { Client } = require('pg');
const client = new Client({ user: 'legalcoop', host: 'localhost', database: 'legalcoop', password: 'legalcoop', port: 5432 });
client.connect().then(async () => {
    try {
        console.log('--- Triggers ---');
        const triggers = await client.query("SELECT event_object_table, trigger_name, action_statement, action_timing, event_manipulation FROM information_schema.triggers WHERE event_object_schema = 'tenant_app' AND event_object_table IN ('cases', 'subjects', 'case_subjects')");
        console.table(triggers.rows);

        console.log('\n--- RLS Policies ---');
        const policies = await client.query("SELECT tablename, policyname, roles, cmd, qual, with_check FROM pg_policies WHERE schemaname = 'tenant_app' AND tablename IN ('cases', 'subjects', 'case_subjects')");
        console.table(policies.rows);

        console.log('\n--- Functions/Triggers check for schema-less cases ---');
        const schemaLess = await client.query("SELECT n.nspname as schema, p.proname as function_name, pg_get_functiondef(p.oid) as definition FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace WHERE n.nspname = 'tenant_app' AND pg_get_functiondef(p.oid) ~* '\\\\ycases\\\\y' AND pg_get_functiondef(p.oid) !~* 'tenant_app\\\\.cases'");
        console.table(schemaLess.rows.map(r => ({
            schema: r.schema,
            function_name: r.function_name,
            definition: r.definition.substring(0, 200).replace(/\n/g, ' ') + '...'
        })));
    } catch (err) {
        console.error(err);
    } finally {
        await client.end();
    }
}).catch(err => console.error('Connection error', err));
