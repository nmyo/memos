# memos

一个面向个人的中文 Markdown 笔记应用，使用 Vue 3、Hono 和 Cloudflare Workers。独立实现，不是上游 Memos 的官方版本。

[![Deploy to Cloudflare](https://deploy.workers.cloudflare.com/button)](https://deploy.workers.cloudflare.com/?url=https://github.com/nmyo/memos)

## 部署到自己的 Cloudflare

1. 点击上方按钮，登录 Cloudflare，授权复制仓库。需启用 Workers、D1 和 R2。
2. 确认绑定 D1 数据库 DB 和非公开 R2 存储桶 FILES，使用专属的空资源。默认用户名和密码均为 `admin`，仅适合本地试用。**公网部署前务必设置 Worker 密钥 `MEMOS_PASSWORD`，否则任何人都可使用默认账号访问和修改笔记。** 可选设置 `MEMOS_USERNAME` 自定义用户名。
3. 打开部署得到的 HTTPS 地址，输入用户名和密码。首次登录会提示修改密码（至少 12 位），也可稍后处理。保存后所有网页登录会话失效，需要用新密码重新登录。新密码只在 D1 保存加盐摘要，设置后初始密码和 MEMOS_PASSWORD 不再用于登录。首次访问会自动初始化表结构，无需另外执行 SQL。自定义域名可在 Worker 设置中添加。

## 功能与隐私

- 时间线、标签、日历热力图、搜索、随机回顾、置顶、归档、回收站、编辑历史和版本冲突提示。
- Markdown 预览、代码高亮、图片与文件上传（单个上限 20 MiB）、深浅主题、移动端布局。
- 新笔记默认私密。公开笔记出现在 /explore；链接分享不列出，持链接者可读。共享笔记引用的附件也可通过附件地址访问。若同一附件被多篇笔记引用，须关闭全部相关分享才能撤销匿名访问。
- GitHub 只保存代码和部署模板。笔记、历史、会话及令牌摘要保存在 D1；附件在 R2；草稿在当前浏览器会话。不要提交 .dev.vars、导出文件或真实部署配置。
- 设置中可以导出 JSON 或 Markdown；导出不包含附件文件和历史记录。导入请使用本应用的 JSON。令牌可通过 Authorization: Bearer 请求 /api/notes，具有笔记和附件读写权限，用完请吊销。

## 开发

使用 Node.js 22.13+ 或 24，执行 npm ci、npm run build 和 npm test。本地将 .dev.vars.example 复制为 .dev.vars 并填写密码，运行 npx wrangler dev。测试使用内存 SQLite 和模拟存储，不访问线上数据。
