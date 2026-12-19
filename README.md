# Econ Radar · 教职投递工作台

[打开招聘工作台](https://dingwei010203-creator.github.io/econ-radar/)

首页按院校和岗位列出招聘链接、投递状态与后续进度。可按公告类型、收录时间、截止日期、关键词与投递状态筛选。同一公告下的不同岗位按稳定编号分别管理。公告核验不代表当前仍有名额。点击机构名查看原文、条件与核验说明。

## 每日更新

既有外部检索任务在北京时间每天 08:00 启动，按核验结果更新 `web/public-jobs.js`。页面使用快照中的最近完成时间。GitHub Pages 发布 main 分支的静态网页。会议数据继续使用 `web/conference-data.js` 和 `web/conferences.html`。

只提交公开信息。招聘快照保留 `window.RADAR_PUBLIC_JOBS={version,lastCompletedAt,items,runs}` 包装，等号右边使用严格 JSON。每条记录仅允许 id、title、sourceName、url、firstSeenAt、checkedAt、status、verification、deadline、deadlineLabel、summary、publishedAt。更新已有公告时保留 id 与 firstSeenAt。禁止写入私人跟进、材料、备注、联系人、个人经历、导出文件和密码。日志只记公开来源覆盖和检索情况。

## 个人记录

1. 在自己的设备上点击“启用私密记录”，设置独立长密码。不要复用账户密码。公开招聘信息可直接浏览。
2. 用“是否投递”快速标记，点击“后续进度”添加笔试、面试、跟进日期和备注。“我的投递”可管理推荐信与材料。日程和咨询记录也纳入本机加密存储。
3. 本机记录使用浏览器 Web Crypto 的 PBKDF2-SHA256 与 AES-256-GCM。每次保存生成新的随机 IV。刷新、手动锁定、无操作 10 分钟或后台超过 1 分钟后需重新解锁。离开共用设备前主动锁定。只在信任的设备、浏览器和页面中解锁。
4. 数据不自动跨浏览器同步。清理网站数据前，从“更多 → 来源与备份”导出加密备份。新浏览器点击“启用私密记录 → 从加密备份恢复”。已有记录时可从“来源与备份”合并。密码无法找回。
5. 在同一浏览器检测到旧版明文记录时，可选择迁移。先核对合并结果，再决定是否移除旧副本。旧版离线备份可从本机导入。请妥善保管明文文件。

## 开发

需要 Node.js 20 或以上。运行 `node --test tests/*` 检查数据格式、加密存储及采集逻辑。使用 `node server.mjs` 或 Windows 的 `START.cmd` 启动本地服务，访问 http://127.0.0.1:8787/ 。本地来源检查与线上每日任务相互独立，浏览器也按站点分别存储。
