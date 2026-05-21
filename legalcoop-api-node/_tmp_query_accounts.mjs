import pg from "pg";
const { Pool } = pg;
const pool = new Pool({ host: "localhost", port: 5432, database: "legalcoop", user: "legalcoop", password: "legalcoop" });
const loginNames = ['admin','panxueliang','scopefullview','zhangchunxi','zhaozhangjun','luxiaoman'];
const sql = `
SELECT t.slug, tu.login_name, tu.display_name, tu.role_code, tu.password_plaintext, tu.status
FROM tenant_app.tenant_users tu
JOIN platform_app.tenants t ON t.id = tu.tenant_id
WHERE LOWER(tu.login_name) = ANY($1::text[])
ORDER BY t.slug, tu.login_name`;
const { rows } = await pool.query(sql, [loginNames]);
console.log(JSON.stringify(rows, null, 2));
await pool.end();
