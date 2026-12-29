# Review 机制

统计与浏览不调用模型。只有同时开启 `captureText` 和 `review.enabled` 才能生成回顾。配置和首次采集见[使用指南](guide.md#可选-review)。

## 选择日期与周期

```sh
ai-log review
ai-log review --period day --date 2026-01-02
ai-log review --period week --date 2026-01-02
ai-log review --period total
```

不指定周期时，依次处理已结束的日、周、月、年。指定 `--period day|week|month|year` 时只处理 `--date` 所在的周期，默认日期为今天。补历史回顾时先生成依赖的子回顾。Total 只手动生成，按配置时区统计到昨天。

| 周期 | 发送给模型的材料 |
| --- | --- |
| 日 | 当天各会话的首条请求摘录和末条回复摘录，分别最多 500 和 900 个 UTF-16 码元 |
| 周、月 | 日回顾 |
| 年 | 优先用月回顾，不足的部分用日回顾 |
| Total | 依次选用年、月、日回顾覆盖已结束日期 |

有摘录的日期缺少有效回顾时，上级回顾等待。生成前后都校验材料和模型配置的指纹。材料未变时复用缓存，生成中材料变化则保留旧结果。每个周期在同一自然日最多成功更新一次。

## 调用限制

- 默认每次运行最多尝试 5 次，每天最多 20 次。失败也计入 `review-runs.json`，此次运行停止，日回顾或长周期回顾的相应队列暂停 30 分钟。
- `maxInputChars` 默认 24000，按指令和任务 JSON 的 UTF-16 码元数计算。超过上限不会调用模型，也不会截断任务继续生成。已有结果保留。
- 每个命令的超时为 10 分钟，标准输出上限为 2097152 个 UTF-16 码元。超时或收到退出信号时尝试结束进程组，Windows 使用 `taskkill`。临时文件写在 `dataDir/jobs` 下，调用结束后清理。

## 模型提供器

内置 `codex` 提供器使用已登录的 CLI，以临时会话、只读沙箱和受限工具生成符合指定结构的结果。CLI 参数不兼容时报告错误，不自动切换模型或放开工具。

也可在配置中指定受信任的本地命令。不要在参数里放密钥，凭据由命令自行读取。

```json
{
  "captureText": true,
  "review": {
    "enabled": true,
    "provider": "command",
    "command": "node",
    "args": ["/absolute/path/to/your-review-provider.cjs"],
    "model": "your-configured-model"
  }
}
```

标准输入为一份 JSON。下面是日回顾示例，长周期的 `records` 则由 `key` 和 `summary` 组成。

```json
{
  "key": "day:2026-01-02",
  "kind": "day",
  "instructions": "...journal rules...",
  "records": [{ "agent": "Example", "project": "demo", "intent": "Build a search form" }]
}
```

标准输出只能包含一份 JSON。`text` 必须为非空字符串，最多 6000 个 UTF-16 码元。

```json
{
  "text": "The session discussed a search form.",
  "usage": { "input_tokens": 100, "cached_input_tokens": 20, "output_tokens": 30 }
}
```

`usage` 可省略，账本会标记用量未知。输入包含缓存，输出包含推理。返回的用量写入 `generation-usage.json`，下次采集重建索引时计入总量。即使没有返回用量，调用也可能产生费用。
