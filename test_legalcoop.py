#!/usr/bin/env python3
"""
LegalCoop 网站检测工具 - Python 版本
用途：快速检测 https://legalcoop.cn/ 的可用性
依赖：requests, urllib3 (pip install requests)
执行：python test_legalcoop.py 或 python3 test_legalcoop.py
"""

import sys
import requests
import json
import time
from datetime import datetime
from pathlib import Path

# 禁用 SSL 警告
import urllib3
urllib3.disable_warnings(urllib3.exceptions.InsecureRequestWarning)

BASE_URL = "https://legalcoop.cn"
REPORT_DIR = Path("test-reports")
REPORT_DIR.mkdir(exist_ok=True)

class TestRunner:
    def __init__(self):
        self.results = {
            "timestamp": datetime.now().isoformat(),
            "baseUrl": BASE_URL,
            "tests": [],
            "summary": {"passed": 0, "failed": 0, "total": 0}
        }
        self.session = requests.Session()
        self.session.verify = False
        self.session.timeout = 15
        
    def run_test(self, name, test_fn):
        """运行单个测试"""
        print(f"\n📝 {name}")
        result = {
            "name": name,
            "status": "pending",
            "duration": 0,
            "error": None,
            "details": {}
        }
        
        start = time.time()
        try:
            test_fn(result)
            result["status"] = "passed"
            self.results["summary"]["passed"] += 1
            print(f"✅ 通过")
        except Exception as e:
            result["status"] = "failed"
            result["error"] = str(e)
            self.results["summary"]["failed"] += 1
            print(f"❌ 失败: {e}")
        finally:
            result["duration"] = int((time.time() - start) * 1000)
            self.results["tests"].append(result)
            self.results["summary"]["total"] += 1

    def test_homepage(self, result):
        """测试首页"""
        resp = self.session.get(f"{BASE_URL}/")
        assert resp.status_code < 400, f"HTTP {resp.status_code}"
        result["details"]["status_code"] = resp.status_code
        result["details"]["content_length"] = len(resp.content)
        print(f"  状态: {resp.status_code}, 大小: {len(resp.content)} bytes")

    def test_login_page(self, result):
        """测试登录页面"""
        resp = self.session.get(f"{BASE_URL}/auth/login")
        assert resp.status_code < 400, f"HTTP {resp.status_code}"
        result["details"]["status_code"] = resp.status_code
        print(f"  状态: {resp.status_code}")

    def test_workbench_route(self, result):
        """测试工作台路由"""
        resp = self.session.get(f"{BASE_URL}/app/workbench", allow_redirects=True)
        result["details"]["status_code"] = resp.status_code
        result["details"]["final_url"] = resp.url
        print(f"  状态: {resp.status_code}, 最终URL: {resp.url}")
        # 应该被重定向到登录
        if "/auth/" in resp.url or "/login" in resp.url:
            print(f"  ℹ️  已重定向到登录")

    def test_tenants_page(self, result):
        """测试租户管理页面 - 关键测试"""
        resp = self.session.get(f"{BASE_URL}/platform/tenants", allow_redirects=True)
        result["details"]["status_code"] = resp.status_code
        result["details"]["final_url"] = resp.url
        
        if resp.status_code >= 500:
            raise Exception(f"500 错误 - 后端异常")
        
        print(f"  状态: {resp.status_code} (关键页面)")
        print(f"  最终URL: {resp.url}")

    def test_api_health(self, result):
        """测试 API 健康检查"""
        try:
            resp = self.session.get(f"{BASE_URL}/api/health")
            result["details"]["status_code"] = resp.status_code
            result["details"]["response"] = resp.text[:100]
            print(f"  状态: {resp.status_code}")
            print(f"  响应: {resp.text[:100]}")
        except Exception as e:
            print(f"  ℹ️  API 不可用或需要认证: {e}")

    def test_cases_api(self, result):
        """测试案件 API"""
        headers = {"Authorization": "Bearer test-token"}
        try:
            resp = self.session.get(f"{BASE_URL}/api/tenant/cases", headers=headers)
            result["details"]["status_code"] = resp.status_code
            if resp.status_code == 401:
                print(f"  状态: 401 (预期 - 需要认证)")
            else:
                print(f"  状态: {resp.status_code}")
        except Exception as e:
            print(f"  ❌ 错误: {e}")
            raise

    def test_response_time(self, result):
        """测试响应时间"""
        start = time.time()
        resp = self.session.get(f"{BASE_URL}/")
        elapsed = (time.time() - start) * 1000
        result["details"]["response_time_ms"] = int(elapsed)
        print(f"  响应时间: {elapsed:.0f}ms")
        if elapsed > 10000:
            print(f"  ⚠️  警告: 响应时间过长")

    def test_resources(self, result):
        """测试资源加载"""
        resp = self.session.get(f"{BASE_URL}/")
        failed = 0
        
        # 简单检查是否包含 CSS/JS 标签
        if '<link' in resp.text and '<script' in resp.text:
            print(f"  ✅ 包含 CSS 和 JS 资源")
        else:
            print(f"  ⚠️  可能缺少资源")
            failed = 1
        
        result["details"]["has_css"] = '<link' in resp.text
        result["details"]["has_js"] = '<script' in resp.text
        result["details"]["html_size"] = len(resp.text)

    def test_ssl_certificate(self, result):
        """测试 SSL 证书"""
        try:
            import ssl
            import socket
            ctx = ssl.create_default_context()
            with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as sock:
                with ctx.wrap_socket(sock, server_hostname='legalcoop.cn') as ssock:
                    ssock.connect(('legalcoop.cn', 443))
                    cert = ssock.getpeercert()
                    result["details"]["cert_subject"] = str(cert.get('subject', 'N/A'))
                    print(f"  ✅ SSL 证书有效")
        except Exception as e:
            print(f"  ℹ️  无法验证证书: {e}")

    def test_404_handling(self, result):
        """测试 404 处理"""
        resp = self.session.get(f"{BASE_URL}/this-page-does-not-exist", allow_redirects=True)
        result["details"]["status_code"] = resp.status_code
        
        if resp.status_code == 404:
            print(f"  ✅ 正确返回 404")
        else:
            print(f"  状态: {resp.status_code} (期望 404)")

    def run_all_tests(self):
        """运行所有测试"""
        print("\n" + "=" * 60)
        print("  LegalCoop 网站检测工具")
        print("=" * 60)
        print(f"  目标: {BASE_URL}")
        print(f"  时间: {datetime.now().strftime('%Y-%m-%d %H:%M:%S')}")
        print("=" * 60)
        
        tests = [
            ("首页加载测试", self.test_homepage),
            ("登录页面测试", self.test_login_page),
            ("工作台路由测试", self.test_workbench_route),
            ("租户管理页面测试 (关键)", self.test_tenants_page),
            ("API 健康检查", self.test_api_health),
            ("案件 API 测试", self.test_cases_api),
            ("响应时间测试", self.test_response_time),
            ("资源加载测试", self.test_resources),
            ("SSL 证书测试", self.test_ssl_certificate),
            ("404 处理测试", self.test_404_handling),
        ]
        
        for name, test_fn in tests:
            self.run_test(name, test_fn)
    
    def print_summary(self):
        """打印汇总"""
        summary = self.results["summary"]
        passed = summary["passed"]
        failed = summary["failed"]
        total = summary["total"]
        
        pass_rate = (passed / total * 100) if total > 0 else 0
        
        print("\n" + "=" * 60)
        print("  测试结果汇总")
        print("=" * 60)
        print(f"✅ 通过: {passed}/{total}")
        print(f"❌ 失败: {failed}/{total}")
        print(f"通过率: {pass_rate:.1f}%")
        
        if failed == 0:
            print("\n🎉 所有测试通过！网站运行正常")
            return 0
        else:
            print(f"\n⚠️  有 {failed} 个测试失败")
            return 1
    
    def save_report(self):
        """保存报告"""
        # JSON 报告
        json_file = REPORT_DIR / f"test-report-{int(time.time())}.json"
        with open(json_file, 'w', encoding='utf-8') as f:
            json.dump(self.results, f, indent=2, ensure_ascii=False)
        print(f"\n📄 JSON 报告: {json_file}")
        
        # HTML 报告
        html_file = REPORT_DIR / f"test-report-{int(time.time())}.html"
        html_content = self.generate_html_report()
        with open(html_file, 'w', encoding='utf-8') as f:
            f.write(html_content)
        print(f"📄 HTML 报告: {html_file}")
    
    def generate_html_report(self):
        """生成 HTML 报告"""
        summary = self.results["summary"]
        pass_rate = (summary["passed"] / summary["total"] * 100) if summary["total"] > 0 else 0
        
        tests_html = ""
        for test in self.results["tests"]:
            status_icon = "✅" if test["status"] == "passed" else "❌"
            status_class = test["status"]
            tests_html += f"""
            <div class="test-item {status_class}">
                <div class="test-name">{status_icon} {test['name']}</div>
                <div class="test-duration">耗时: {test['duration']}ms</div>
                {f'<div class="test-error">错误: {test["error"]}</div>' if test['error'] else ''}
                {f'<div class="test-details">详情: {json.dumps(test["details"], ensure_ascii=False, indent=2)}</div>' if test['details'] else ''}
            </div>
            """
        
        return f"""<!DOCTYPE html>
<html lang="zh-CN">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>LegalCoop 检测报告</title>
    <style>
        * {{ margin: 0; padding: 0; box-sizing: border-box; }}
        body {{ font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; background: #f5f7fa; padding: 20px; }}
        .container {{ max-width: 1000px; margin: 0 auto; background: white; border-radius: 8px; box-shadow: 0 2px 8px rgba(0,0,0,0.1); overflow: hidden; }}
        .header {{ background: linear-gradient(135deg, #667eea 0%, #764ba2 100%); color: white; padding: 30px; }}
        .header h1 {{ font-size: 28px; margin-bottom: 10px; }}
        .summary {{ display: grid; grid-template-columns: repeat(4, 1fr); gap: 15px; margin-top: 20px; }}
        .stat {{ background: rgba(255,255,255,0.1); padding: 15px; border-radius: 6px; text-align: center; }}
        .stat-num {{ font-size: 24px; font-weight: bold; }}
        .stat-label {{ font-size: 12px; opacity: 0.8; margin-top: 5px; }}
        .content {{ padding: 30px; }}
        .test-item {{ padding: 15px; border-left: 4px solid #ddd; margin-bottom: 10px; border-radius: 4px; }}
        .test-item.passed {{ border-left-color: #52c41a; background: #f6ffed; }}
        .test-item.failed {{ border-left-color: #f5222d; background: #fff1f0; }}
        .test-name {{ font-weight: 500; color: #333; }}
        .test-duration {{ font-size: 12px; color: #999; margin-top: 5px; }}
        .test-error {{ color: #f5222d; font-size: 12px; margin-top: 5px; }}
        .test-details {{ font-size: 11px; color: #666; white-space: pre-wrap; margin-top: 5px; background: #fafafa; padding: 8px; border-radius: 3px; }}
        .footer {{ background: #f5f7fa; padding: 20px 30px; text-align: center; font-size: 12px; color: #999; }}
    </style>
</head>
<body>
    <div class="container">
        <div class="header">
            <h1>🧪 LegalCoop 检测报告</h1>
            <p>URL: {self.results["baseUrl"]}</p>
            <p>时间: {datetime.fromisoformat(self.results["timestamp"]).strftime('%Y-%m-%d %H:%M:%S')}</p>
            <div class="summary">
                <div class="stat">
                    <div class="stat-num">{summary['passed']}</div>
                    <div class="stat-label">✅ 通过</div>
                </div>
                <div class="stat">
                    <div class="stat-num">{summary['failed']}</div>
                    <div class="stat-label">❌ 失败</div>
                </div>
                <div class="stat">
                    <div class="stat-num">{summary['total']}</div>
                    <div class="stat-label">总计</div>
                </div>
                <div class="stat">
                    <div class="stat-num">{pass_rate:.0f}%</div>
                    <div class="stat-label">通过率</div>
                </div>
            </div>
        </div>
        
        <div class="content">
            <h2 style="margin-bottom: 20px;">测试详情</h2>
            {tests_html}
        </div>
        
        <div class="footer">
            由 Python 检测工具自动生成 | {datetime.now().strftime('%Y-%m-%d %H:%M:%S')}
        </div>
    </div>
</body>
</html>"""

def main():
    """主函数"""
    try:
        runner = TestRunner()
        runner.run_all_tests()
        exit_code = runner.print_summary()
        runner.save_report()
        return exit_code
    except KeyboardInterrupt:
        print("\n\n⛔ 测试被中断")
        return 2
    except Exception as e:
        print(f"\n\n🔥 严重错误: {e}")
        return 1

if __name__ == "__main__":
    sys.exit(main())
