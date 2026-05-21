const { NodeSSH } = require('node-ssh');
const ssh = new NodeSSH();

async function main() {
    try {
        await ssh.connect({
            host: 'legalcoop.cn',
            username: 'root',
            password: 'Ckp800810'
        });

        const commands = [
            "tail -n 800 /var/log/nginx/access.log | grep ' 500 ' | tail -n 120",
            "tail -n 800 /root/.pm2/logs/legalcoop-api-error.log | tail -n 200",
            "tail -n 1200 /root/.pm2/logs/legalcoop-api-out.log | grep -Ei '500|ERROR|error|CONFIG_ERROR|relation|column|undefined|TypeError' | tail -n 200",
            "tail -n 800 /var/log/nginx/error.log | tail -n 120"
        ];

        const results = [];
        for (let i = 0; i < commands.length; i++) {
            const res = await ssh.execCommand(commands[i]);
            results.push({ cmd: commands[i], out: res.stdout, err: res.stderr });
        }

        results.forEach((r, i) => {
            console.log(`--- Result ${i + 1}: ${r.cmd} ---`);
            console.log(r.out || '(No output)');
            if (r.err) console.error(`Error in ${i + 1}: ${r.err}`);
            console.log('\n');
        });

        // Summary logic
        const accessLog = results[0].out;
        const apiErrorLog = results[1].out;
        const apiOutLog = results[2].out;
        
        const pathFreq = {};
        const lines = accessLog.split('\n');
        lines.forEach(line => {
            const match = line.match(/"(?:GET|POST|PUT|DELETE|PATCH) ([^? ]+)/);
            if (match) {
                const path = match[1];
                pathFreq[path] = (pathFreq[path] || 0) + 1;
            }
        });

        const topPaths = Object.entries(pathFreq)
            .sort((a, b) => b[1] - a[1])
            .slice(0, 5);

        console.log('--- Summary: Top 5 Paths with 500 Errors ---');
        topPaths.forEach(([path, count]) => {
            console.log(`${path}: ${count} times`);
        });

    } catch (err) {
        console.error('SSH Connection failed:', err);
    } finally {
        ssh.dispose();
    }
}

main();
