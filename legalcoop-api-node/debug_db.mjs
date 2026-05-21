import { NodeSSH } from 'node-ssh';

async function main() {
    const ssh = new NodeSSH();
    try {
        await ssh.connect({ host: 'legalcoop.cn', username: 'root', password: 'Ckp800810' });
        const result = await ssh.execCommand("docker exec -i legalcoop-postgres psql -U legalcoop -d legalcoop -c '\dt *.*'");
        console.log(result.stdout);
        const result2 = await ssh.execCommand("docker exec -i legalcoop-postgres psql -U legalcoop -d legalcoop -c 'SELECT current_schema();'");
        console.log("Current Schema:", result2.stdout);
    } finally { ssh.dispose(); }
}
main();
