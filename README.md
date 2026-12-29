# Token-Diary

把多台电脑上 Codex、Claude Code 等工具的 token 用量汇总到一张年度热力图。点开有记录的日期，就能按工具、设备和模型查看当天的用量。

[安装与演示](docs/guide.md) · [支持的工具](docs/guide.md#支持的日志) · [统计口径与导出](docs/data.md)

<picture>
  <source media="(max-width: 960px)" srcset="docs/showcase-mobile.png">
  <img src="docs/showcase.png" alt="Token-Diary 模拟记录。点击 11 月 5 日查看 7,226 个实测 token 和单独列出的 2,400 个 ChatGPT 可见文本估算 token，以及当天的回顾。">
</picture>

[导入 ChatGPT 聊天](docs/guide.md#导入-chatgpt-聊天)后，可见文本的 token 估算单独显示，不计入实测用量。

默认不保存对话摘录，也不调用模型。开启[会话回顾](docs/guide.md#可选-review)后，摘录会发送给所选模型，用来整理每天的进展和待办。日回顾可汇总成周、月、年回顾。

[MIT License](LICENSE)
