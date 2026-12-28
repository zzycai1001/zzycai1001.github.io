# CNCshaft 询盘数据库

网站只公开写入接口。客户资料存入 D1 后即返回编号。工作人员通过 Cloudflare 登录后的 D1 控制台查阅，前端没有读取接口、管理口令或数据库密钥。使用有权限的个人账号并启用两步验证。不要把数据库导出文件放入公开仓库。

## 本地验证

在本目录用 Node 24 运行 `node check.mjs`。测试使用临时 SQLite 和模拟发信。使用 Wrangler 4 本地开发时将 wrangler.example.toml 复制为 wrangler.toml，填入本地占位 UUID，删除 triggers 段。用 `wrangler d1 execute cncshaft-inquiries --local --file schema.sql` 初始化本地库。仅使用虚构资料。本地数据不会自动上传。

## 在已授权的 Cloudflare 账户部署

1. 通过 Wrangler 登录并确认目标账户。执行 `wrangler d1 create cncshaft-inquiries`。已创建的库直接复用。
2. **重新从 wrangler.example.toml 生成 wrangler.toml**，填写实际 database_id，并保留每分钟定时任务。检查当前账户及额度。不要提交本地配置。
3. 执行 `wrangler d1 execute cncshaft-inquiries --remote --file schema.sql`，再执行 `wrangler deploy`。使用生成的 workers.dev 地址，无需迁移域名。
4. 经授权后用虚构数据从网站来源发起一次 POST。核对远端 inbox、定时任务、FormSubmit 激活情况和 Gmail 实际收件。确认隐私告知、服务商及数据保留期限。失败时保留旧入口。
5. 将根目录 script.js 的 inquiryEndpoint 设为完整的 https://实际子域.workers.dev/inquiries 地址。更新所有 HTML 的 script.js?v=inquiry3 版本号并发布。检查桌面及移动表单、重复请求和数据库记录。回退时清空入口并再次更新版本号，保留已入库数据。

## 每日查看

进入 D1 中的 cncshaft-inquiries，打开 Console。时间为 UTC。

~~~sql
SELECT * FROM inbox ORDER BY received_at DESC LIMIT 100;
SELECT * FROM inbox WHERE status='new' OR notification='failed' ORDER BY received_at DESC;
~~~

在 inquiries 表中按 reference 核实后，将 status 改为 contacted、closed 或 spam。不要依赖邮件筛选客户。pending 等待通知，sending 正在处理，accepted 只说明 FormSubmit 确认接收，failed 需要人工处理。连续失败后分别等待 5、15、60、180、360、720 分钟，最多正常尝试 7 次。服务商超时后有可能重复发信，按编号核对。恢复服务后可按编号手动重新排队。

~~~sql
UPDATE inquiries SET notification='pending', attempts=0, due=unixepoch(), last_error=NULL
 WHERE reference='替换为询盘编号' AND notification='failed' AND status!='spam';
~~~

每分钟最多处理 5 条。监控 Worker 错误、待发送积压、D1 使用量并定期做受控备份。限流与隐藏字段不能完全阻挡垃圾信息。若出现滥用，应加服务器验证的验证码。数据库不可用时网页保持草稿并提供备用邮件入口。未进入数据库的旧询盘需单独查 FormSubmit 归档。
