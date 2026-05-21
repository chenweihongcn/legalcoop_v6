import sys

for f in ['/opt/legalcoop/legalcoop-api-node/vite-config-bundle.mjs', '/opt/legalcoop/legalcoop-api-node/vite-config-patched.mjs']:
    try:
        t = open(f).read()
        old = 'jwtPayload.role_code !== "team_lead"'
        new = '!["team_lead","team_admin","TEAM_LEAD","TEAM_ADMIN"].includes(jwtPayload.role_code || "")'
        if old in t:
            t = t.replace(old, new)
            open(f, 'w').write(t)
            print(f + ': PATCHED')
        else:
            print(f + ': NOT FOUND (may already be patched)')
    except Exception as e:
        print(f + ': ERROR ' + str(e))
