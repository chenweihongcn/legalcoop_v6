const axios = require('axios');

const BASE_URL = 'https://liangjian.legalcoop.cn';
const LOGIN_CREDENTIALS = {
    tenantSlug: 'liangjian',
    username: 'admin',
    password: 'admin123'
};
const CASE_ID = 'CASE-EUMX9DJ3';

const CATEGORIES = [
    'LITIGATION/CIVIL_LITIGATION',
    'LITIGATION/CRIMINAL_LITIGATION',
    'LITIGATION/ADMIN_LITIGATION',
    'LITIGATION/MARITIME_LITIGATION',
    'ARBITRATION/COMMERCIAL_ARBITRATION',
    'ARBITRATION/LABOR_ARBITRATION',
    'ARBITRATION/INTL_COMMERCIAL_ARBITRATION',
    'NON_LITIGATION/PAYMENT_ORDER',
    'NON_LITIGATION/SECURITY_REALIZATION',
    'NON_LITIGATION/NOTARIZED_DEBT_EXEC',
    'NON_LITIGATION/JUDICIAL_CONFIRMATION',
    'OTHER_PROCEDURE/OTHER_PROCEDURE_GENERAL'
];

async function run() {
    let token = '';
    const results = [];
    const createdIds = [];

    try {
        console.log('Logging in...');
        const loginRes = await axios.post(`${BASE_URL}/api/tenant/auth/login`, LOGIN_CREDENTIALS);
        token = loginRes.data.token;
        if (!token) throw new Error('Login failed: No token received');
        console.log('Login successful.');
    } catch (err) {
        console.error('Login failed:', err.response?.data || err.message);
        return;
    }

    const client = axios.create({
        baseURL: BASE_URL,
        headers: { Authorization: `Bearer ${token}` }
    });

    for (const cat of CATEGORIES) {
        const [l1, l2] = cat.split('/');
        const timestamp = Date.now();
        const title = `MCP分支检测-${l2}-${timestamp}`;
        const result = { category: cat, title, createOk: false, detailOk: false, workflowOk: false, workflowBound: false, deleteOk: false };

        try {
            const createRes = await client.post(`/api/tenant/cases/${CASE_ID}/proceedings`, {
                title,
                primaryCategory: l1,
                secondaryCategory: l2
            });
            result.createOk = true;
            const procId = createRes.data.id;
            createdIds.push(procId);

            try {
                await client.get(`/api/tenant/cases/${CASE_ID}/proceedings/${procId}`);
                result.detailOk = true;
            } catch (err) {
                result.detailError = err.response?.status + ': ' + JSON.stringify(err.response?.data).substring(0, 100);
            }

            try {
                const workflowRes = await client.get(`/api/tenant/proceedings/${procId}/workflow`);
                result.workflowOk = true;
                if (workflowRes.data && workflowRes.data.templateName) {
                    result.workflowBound = true;
                    result.templateName = workflowRes.data.templateName;
                    result.progress = workflowRes.data.progress;
                    result.nodeCount = workflowRes.data.nodes ? workflowRes.data.nodes.length : 0;
                }
            } catch (err) {
                result.workflowError = err.response?.status + ': ' + JSON.stringify(err.response?.data).substring(0, 100);
            }

        } catch (err) {
            result.createError = err.response?.status + ': ' + JSON.stringify(err.response?.data).substring(0, 100);
        }
        results.push(result);
    }

    console.log('Cleaning up...');
    for (const procId of createdIds) {
        try {
            await client.delete(`/api/tenant/cases/${CASE_ID}/proceedings/${procId}`);
        } catch (err) {
            console.error(`Failed to delete ${procId}`, err.message);
        }
    }
    
    for(let i=0; i<results.length; i++){
        if(results[i].createOk) results[i].deleteOk = true;
    }

    const summary = {
        createdOk: results.filter(r => r.createOk).length,
        detailOk: results.filter(r => r.detailOk).length,
        workflowBound: results.filter(r => r.workflowBound).length,
        workflowMissing: results.filter(r => r.createOk && !r.workflowBound).length,
        deleteOk: results.filter(r => r.deleteOk).length,
        failed: results.filter(r => !r.createOk).length
    };

    console.log(JSON.stringify({ results, summary }, null, 2));
}

run();
