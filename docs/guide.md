# 使用指南

## 快速开始

安装 Node.js 24 或更新版本，在终端运行以下命令。

```sh
git clone https://github.com/ch-z-hc/Token-Diary.git
cd Token-Diary
npm ci
npm install -g .
```

不全局安装时，跳过最后一步，在仓库根目录把下文的 `ai-log` 换成 `node bin/ai-log.cjs`。

### 只看演示

指定一个空目录生成模拟记录，无需配置账号或采集本机日志。

```sh
ai-log demo --data-dir ../demo-data
ai-log serve --data-dir ../demo-data
```

打开[本地页面](http://127.0.0.1:4317/)，点[年度热力图](home-full-year.png)上有记录的日期，查看[当天用量和模拟回顾](daily.png)。按 `Ctrl+C` 停止服务。演示目录与个人数据目录分开使用。

### 采集本机记录

```sh
ai-log init
ai-log collect
ai-log serve
```

已有配置时跳过 `init`。在[首页](http://127.0.0.1:4317/)查看热力图，在 [Usage](http://127.0.0.1:4317/ai/) 切换日、周、月、年或全部记录。采集和浏览都不会调用模型。

需要持续更新时，在另一个终端运行 `ai-log watch`。它立即采集一次，每轮结束后等 5 分钟再采集。修改配置或导入新文件前先停止 `watch`，完成后重新启动，让它读取新配置。用 `ai-log status` 或 [Status](http://127.0.0.1:4317/ai/status/) 检查各来源的采集结果。网页会隐藏未检测到或没有用量记录的工具，命令行可查看完整清单。

## 支持的日志

| 工具 | 读取的记录 |
| --- | --- |
| Codex | `sessions` 和 `archived_sessions` 中的 JSONL 或 Zstandard 压缩日志，兼容逐次用量与旧累计计数 |
| Claude Code | `projects` 下的 JSONL，合并同次响应的流式记录 |
| Pi / Oh My Pi | 会话 JSONL |
| OpenCode | SQLite 中的 `message`，开启摘录后也读 `part` |
| Zcode | SQLite 中的 `model_usage` |
| CC Switch | 代理请求历史，按响应标识与原始会话去重 |
| Qoder Work | 兼容 JSONL 中明确保存的用量 |

统计依据是已有记录。缺失的调用无法还原，token 数也不能直接换算成费用或剩余额度。详见[数据与统计](data.md)。

## 多设备配置

`ai-log init` 创建 `~/.config/ai-log/config.json`，默认数据目录为 `~/.local/share/ai-log/`。`~` 指当前用户的主目录。可用 `--config PATH` 和 `--data-dir PATH` 指定其他位置，对应环境变量为 `AI_LOG_CONFIG` 和 `AI_LOG_DIR`。

按需在配置中列出本机、远端和 WSL 来源。来源的 `id` 必须唯一，离线时保留该来源上次成功采集的快照。

```json
{
  "timezone": "Asia/Shanghai",
  "captureText": false,
  "sources": [
    { "id": "local", "name": "This computer", "type": "local" },
    { "id": "laptop", "name": "Laptop", "type": "ssh", "host": "my-laptop" },
    { "id": "linux", "name": "Laptop WSL", "type": "wsl", "host": "my-laptop", "distro": "Ubuntu" }
  ],
  "review": { "enabled": false }
}
```

- SSH 使用已有主机别名、密钥和 `known_hosts`，需要支持非交互登录并能执行 `node`（Node.js 24+）。采集器从标准输入发送脚本，只读原始日志，在来源机写入扫描缓存，返回压缩快照。远端无需安装 npm 包。
- WSL 通过 `wsl.exe` 启动 Python 脚本，只采集 Codex。需要 Python 3.9+ 和时区数据，压缩日志还需要 `libzstd.so.1`。在本机 Windows 上可省略 `host`，按需指定 `user` 和扫描目录 `home`。参见[配置示例](../examples/config.example.json)。
- 默认按 `Asia/Shanghai` 零点换日，周一开周。可将 `timezone` 设为其他 IANA 时区。修改后重启服务、重新采集所有来源，并更新[导入的快照](data.md#快照导入)。

## 导入 ChatGPT 聊天

将 ChatGPT 官方导出包保存在自己的私密目录，运行以下命令。也可以传入单个 `conversations.json`，或包含 `conversations-000.json` 等分卷的目录。

```sh
ai-log import-chatgpt /path/to/chatgpt-export.zip
```

导入只读取该文件或目录，不连接其他设备。成功后保存来源路径，后续采集会重读该路径。新聊天需重新导出并导入。**新导入会替换原来的 ChatGPT 快照**，多个分卷应放在同一目录一次导入。Status 显示快照覆盖到哪一天。

只统计各会话当前分支中可见的用户消息和助手回复，按消息时间归日。附件不解压、不下载。可见文本的 token 估算在本地计算，单列在 ChatGPT 行，不计入实测用量和热力图。详细规则见 [ChatGPT 导出记录](data.md#chatgpt-导出记录)。

ZIP 文件不得超过 512 MiB，每份会话 JSON 不超过 64 MiB，合计不超过 256 MiB。不支持加密 ZIP 或 ZIP64。若压缩包因附件过大超限，可单独取出会话 JSON 再导入。

## 可选 Review

默认不保存对话摘录，也不调用模型。生成回顾需要同时开启摘录和 Review。在已有配置中合并以下字段，按自己的账号填写可用模型。

```json
{
  "captureText": true,
  "review": {
    "enabled": true,
    "provider": "codex",
    "command": "codex",
    "model": "gpt-6.1-sol",
    "maxInputChars": 24000,
    "maxCallsPerRun": 5,
    "maxCallsPerDay": 20
  }
}
```

先运行 `ai-log collect` 重新采集摘录，再运行 `ai-log review` 处理已结束的日、周、月、年。`ai-log watch` 也会在每次采集后处理这些回顾。Total 只手动生成，运行 `ai-log review --period total`，覆盖到昨天。长周期复用已有回顾，材料不全时等待。

生成回顾会将相关摘录或已有回顾发送给所选模型服务，并消耗账户额度。凭据过滤无法保证去除所有敏感信息。关闭开关不会删除已保存的材料。

Codex 模式使用已登录的 Codex CLI。Windows 可将 `command` 指向 `codex.exe`。若使用 npm 的 `.cmd` 启动器，把 `command` 设为 `node`，在 `args` 中传入 CLI 的 JavaScript 入口。自定义命令、输入上限和调用预算见 [Review 机制](reviews.md)。

## 访问与导出

网页只监听 `127.0.0.1`，没有内置认证。跨设备访问可用 SSH 本地端口转发。反向代理需自行配置认证，并把 Host 设为带端口号的本地地址，如 `127.0.0.1:4317`。不要公开日志、导出文件或配置。

[导出每日用量与日回顾](data.md#导出与备份)支持 JSON 和 Markdown。

## 开发

```sh
npm test
npm pack --dry-run
```

测试使用临时目录、模拟日志和模拟模型，Python 回退测试需要 Python 3 和时区数据。CI 在 Linux、Windows 和 macOS 上使用 Node.js 24。打包用 `npm pack`，安装时指定生成的 `.tgz` 文件。参见[维护约定](../AGENTS.md)。
