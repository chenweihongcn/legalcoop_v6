import { NodeSSH } from 'node-ssh';
！/assets',
    'latest_index_js=$(ls -1t index-*.js 2>/dev/null | head -n1)',
    'latest_dict_js=$(ls -1t dictionary-*.js 2>/dev/null | head -n1)',
    'latest_dict_manage_js=$(ls -1t DictManageView-*.js 2>/dev/null | head -n1)',
    'latest_dict_manage_css=$(ls -1t DictManageView-*.css 2>/dev/null | head -n1)',
    'latest_case_create_js=$(ls -1t CaseCreateEngineView-*.js 2>/dev/null | head -n1)',
    'copy_compat(){ latest="$1"; pattern="$2"; [ -z "$latest" ] && return 0; for f in $pattern; do [ "$f" = "$pattern" ] && break; if [ "$f" != "$latest" ]; then cp -f "$latest" "$f"; fi; done; }',
    'copy_compat "$latest_index_js" "index-*.js"',
    'copy_compat "$latest_dict_js" "dictionary-*.js"',
    'copy_compat "$latest_dict_manage_js" "DictManageView-*.js"',
    'copy_compat "$latest_dict_manage_css" "DictManageView-*.css"',
    'copy_compat "$latest_case_create_js" "CaseCreateEngineView-*.js"',
    "ls -la | grep -E 'CaseCreateEngineView-|DictManageView-|index-|dictionary-' | head -n 80 || true",
  ].join('; ');

  const r = await ssh.execCommand(script);
  console.log(r.stdout || r.stderr || '(empty)');

  ssh.dispose();
}

run().catch((e) => {
  console.error(e);
  ssh.dispose();
  process.exit(1);
});
