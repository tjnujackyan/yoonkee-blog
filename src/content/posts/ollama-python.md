---
title: Python 里调用 Ollama 的几种写法
description: 官方客户端、裸 HTTP、还有一种不该再出现的拼接字符串。
date: 2026-10-18
category: notes
tags:
  - Python
  - Ollama
---

本机模型足够回答笔记和改小函数。我试了三种调用方式，最后留前两种。

官方客户端省事，类型也清楚。裸 HTTP 适合你想看见超时和状态码的时候：

```python
response = httpx.post(
    "http://127.0.0.1:11434/api/chat",
    json={"model": "qwen2.5:7b", "messages": messages, "stream": False},
    timeout=60,
)
response.raise_for_status()
```

第三种是把提示词拼进 shell。它能跑，也能在笔记内容里碰上引号时把命令拆开。那种写法我删了，不配出现在可以复制的代码块里。

超时设短一点。模型卡住的时候，你需要的是一个明确的失败，而不是一个永远不返回的函数。
