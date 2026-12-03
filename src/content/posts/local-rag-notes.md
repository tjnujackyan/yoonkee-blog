---
title: 本地笔记问答：我把检索收成一个 SQLite 文件
description: 不想为了问自己的笔记去起一套向量数据库。一个文件，一次查询，够用了。
date: 2026-11-12
category: project
tags:
  - Python
  - RAG
  - Ollama
---

笔记散落在仓库和文件夹里。我想问的通常不是“业界怎么看”，而是“我上个月写到哪了”。为这个去部署一套向量服务，比问题本身重。

## 只留一个文件

段落切完，向量和原文一起放进 SQLite。查询时把问题向量取出来，在进程里算近邻，再把命中的段落交给本机的小模型。没有常驻服务，拷走数据库文件就是拷走全部索引。

```python
def ask(question: str) -> str:
    hits = search(embed(question), k=4)
    context = "\n\n".join(hit.text for hit in hits)
    return complete(f"只根据这些笔记回答：\n{context}\n\n问题：{question}")
```

`k=4` 是拍脑袋的。更多段落会把模型的注意力冲散，更少又经常漏掉我记得写过的那句。四段够我核对出处。

## 不做什么

不接网，不自动改笔记，不在答案里编一个我没写过的结论。检索失败时宁可回答“笔记里没有”，也不要补一句听起来正确的话。这个取舍让它变得无趣，也让我敢把答案当索引用。
