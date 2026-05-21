#!/usr/bin/env python3
"""
执行远程Nginx配置修复
"""
import paramiko
import sys
import time

def execute_remote_nginx_fix():
    """通过SSH执行Nginx修复"""
    
    host = "legalcoop.cn"
    user = "root"
    password = "Ckp800810"
    
    # Nginx修复命令
    commands = [
        "sed -i '/^[[:space:]]*index index.html;/a\\    client_max_body_size 50m;' /etc/nginx/sites-available/legalcoop",
        "nginx -t",
        "systemctl reload nginx",
        "sleep 1",
        "grep 'client_max_body_size' /etc/nginx/sites-available/legalcoop",
        "echo 'NGINX FIX COMPLETED SUCCESSFULLY'"
    ]
    
    try:
        print(f"[*] 正在连接到 {user}@{host}...")
        client = paramiko.SSHClient()
        client.set_missing_host_key_policy(paramiko.AutoAddPolicy())
        
        # 建立SSH连接
        client.connect(host, username=user, password=password, timeout=30)
        print("[✓] 已连接到服务器")
        
        # 执行命令
        command_str = " && ".join(commands)
        print("[*] 正在执行Nginx修复命令...")
        
        stdin, stdout, stderr = client.exec_command(command_str)
        
        # 读取输出
        output = stdout.read().decode('utf-8', errors='replace')
        error = stderr.read().decode('utf-8', errors='replace')
        
        print("\n=== 执行结果 ===")
        if output:
            print(output)
        if error:
            print("错误输出:", error)
            
        # 检查命令是否成功
        exit_status = stdout.channel.recv_exit_status()
        if exit_status == 0:
            print("\n[✓] Nginx 配置修复成功！")
        else:
            print(f"\n[✗] 命令执行失败，退出码: {exit_status}")
            return False
            
        client.close()
        return True
        
    except Exception as e:
        print(f"[✗] 错误: {e}")
        return False

if __name__ == "__main__":
    success = execute_remote_nginx_fix()
    sys.exit(0 if success else 1)
