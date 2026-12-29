# 数据与统计

采集器只读原始日志。每个来源返回标准化用量记录，中心采集器保存 gzip 快照，再生成每日和周期统计。

## Token 口径

**总量 = 输入 + 输出**。缓存读写包含在输入中，推理包含在输出中，不再重复相加。

| 来源 | 计数与去重 |
| --- | --- |
| Codex | 优先使用逐请求的 `token_usage_record`。旧 `token_count` 按累计差值计数，首次有 `last_token_usage` 时只计这一次。两种格式并存时，按累计签名或相距不到 60 秒的相同单次用量去重。 |
| Claude Code / Qoder Work | 输入含未缓存部分、缓存读取和创建。同一响应的流式记录保留输入与输出之和较大的一条。 |
| Pi / Oh My Pi | 输入加上 `cacheRead` 和 `cacheWrite`，输出已含推理。 |
| OpenCode | 输入加上缓存读写，输出加上推理。 |
| Zcode | `model_usage` 已含缓存和推理，直接用输入输出字段。 |
| CC Switch | 去掉 `request_id` 的 `session:` 前缀，与原会话响应标识及别名比对。 |

Codex 子代理以首条 `session_meta` 确定会话和工作目录。遇到嵌入的父会话头时，跳过 `subagent_history_start_ordinal` 之前的父会话记录。只有一个会话头的旧日志保留原有记录。空行、已截断且不含用量标记的 `task_started` 元数据会跳过，损坏的用量行计入来源状态。

跨设备按响应 ID 或别名去重。重复记录归给汇总时最先读到它的来源，未必是实际发起请求的设备。缺少稳定标识的记录可能无法匹配。

按配置时区的零点换日。周期内按工具和会话 ID 统计会话数，同一会话跨天只计一次。调用数和 token 数按日累加。

## ChatGPT 导出记录

[导入](guide.md#导入-chatgpt-聊天)时，同一会话取更新时间较新的版本，只读当前分支中可见的用户消息和助手回复。按消息 ID 去重，按创建时间归日。无法确定分支或读取消息时记录错误。

- **实测用量**只计助手消息中同时提供非负整数 `input_tokens` 和 `output_tokens` 的记录。缺少用量时事件的 token 字段为 `null`，消息仍计数。用户消息不算模型调用。
- **可见文本估算**在本地用 `o200k_base` 编码。每条消息的完整字符串部分以换行连接，先计数，再按设置脱敏和截取。用户文字算输入，助手回复算输出。图片、音频、工具输出、隐藏消息和推理文本都不参与。
- **页面**用 Token 行显示实测值，ChatGPT 行显示估算值。只有聊天且没有实测值时，仅显示 ChatGPT 行。旧快照缺少估算时显示 `—`，重新导入即可补齐。热力图按实测用量着色，只有聊天的日期仍可点开。

每条消息只估算一次，不包含上下文重发、系统提示或消息封装，也不保证编码与原模型一致。估算不能用于推算账单，不会改变回顾的输入。

事件类型为 `chat-message`，含 `role`、`tokensKnown` 和 `estimateEncoding`。统计中的 `messages`、`userMessages`、`assistantMessages` 记录消息数，`unknownUsage` 只数缺少实测用量的助手回复。`estimatedInput`、`estimatedOutput`、`estimatedTotal` 和 `estimatedMessages` 分别记录估算值与覆盖的消息数。默认保留统计所需的标识、模型和计数，不保存标题和正文。

## 文件布局

```text
<dataDir>/
  <source-id>.json.gz       来源快照
  sources.json              采集状态与上次成功时间
  index.json                每日用量索引
  days/YYYY-MM-DD.json      日统计与可选摘录
  periods/{week,month,year,total}_*.json
  period-index.json         周期索引
  summaries.json            日回顾
  period-summaries.json     周期回顾
  generation-usage.json     回顾生成用量
  review-runs.json          调用尝试、状态和时间，不含输入
  heartbeat.json            上次采集时间与进程号
```

正式采集时原子替换 JSON 和 gzip 文件。在 POSIX 系统上，新建数据目录和数据文件的权限分别为 0700 和 0600。Windows 使用系统 ACL。Node.js 扫描器在来源端的 `~/.cache/ai-log/` 按时区和摘录开关分开缓存。

## 快照导入

在配置的 `sources` 中加入 `{"id":"imported","type":"file","path":"/path/to/snapshot.json.gz"}` 后运行 `ai-log collect`。支持 JSON 和以 `.gz` 结尾的 gzip JSON。以下示例含一次调用，总计 120 个 token，其中 50 个缓存 token 已计入输入。

```json
{
  "version": 1,
  "timezone": "Asia/Shanghai",
  "events": [
    { "id": "response:example", "day": "2026-01-02", "agent": "Example", "session": "session-1", "model": "example-model", "input": 100, "output": 20, "cached": 50, "cacheWrite": 0, "reasoning": 5 }
  ],
  "sessions": [],
  "inventory": [],
  "errors": []
}
```

快照时区必须与配置一致。更改时区时按原始时间重新归日。采集失败会保留上次快照，部分记录无法读取时则保存本次可读的记录并标为 `partial`。

## 导出与备份

在私密目录运行以下命令，导出当前索引里的每日用量与已保存的日回顾。默认格式为 JSON。两种格式均不含会话摘录或周、月、年和 Total 回顾。

```sh
ai-log export --format json > usage.json
ai-log export --format markdown > journal.md
```

完整迁移需保留配置和整个 `dataDir`。移除来源并重新采集后，网页和导出只列出当前索引中的日期和周期。移除来源或关闭回顾不会自动清除历史缓存与已保存的回顾。项目不会修改或提交日记仓库。
