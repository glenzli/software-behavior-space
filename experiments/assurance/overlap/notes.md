# Writer 的在途早读与第二次请求

固定 Shadow `cbc18af56eeef1a584e92fabc4081fe6d8af2423`。追加夹具重用 [Writer 的原件切片](../writer/notes.md) 和 Rust 驱动。仅在隔离驱动的事务包装器内、调用实际 commit 之前加入双向 rendezvous。完整渲染代码、Rust 驱动、固定来源、运行环境与三套预测先封存。

第一次调用 A 使用原 `request` 在真实 mpsc 上发送并等候。事务内的执行已写入并停在栅栏。另一个真实 SQLite 连接读取独立快照，确认早期工作头和 A 的提交数，另观测调用线程尚未返回。随后放行 A。两个终点分别是提交后丢答或先因夹具 cut 回滚再丢答。栅栏的时限是测试进程的控制安排，原客户端 `request` 继续阻塞直到收到响应或通道断开。

第二次调用 B 换提交 ID，逻辑意图保持一致，分别保留原预期头和显式改用 A 的头。两个请求各按实际消费的回执和提交 ID 配对，分别观测提交表和活跃变体头。第三个场景是可运行负对照，前提加入了显式改用期待头。

| A 的结局 | A 的回执 | B 的预期 | B 的回执 | 最终 A/B 提交数 |
| --- | --- | --- | --- | --- |
| 提交后丢答 | ActorUnavailable | 旧头 | 头冲突 | 1 / 0 |
| 回滚后丢答 | ActorUnavailable | 旧头 | 确认 B | 0 / 1 |
| 提交后丢答 | ActorUnavailable | A 的头 | 确认 B | 1 / 1 |

三条原件和模型全匹配。读数均取在 A 仍阻塞时，事务内 A 已暂存，独立连接仍看到旧头和 A/B 各零条。单凭早读和事后丢答无法判断 A 的结果。同一预期头的两个场景各有一次发布，显式改头的对照则允许两次。

原件用时按分处计为整理 312.728 ms、编译链接 603.187 ms、执行 329.355 ms，包含进程开销。 [逐案证据](evidence.json)

```sh
node experiments/assurance/overlap/cli.mjs verify --seal 59d0ca6f91fd3987893ea4c9cc5a156c66f1bb438b6968a6db62a4af63905bb9
node --test --test-concurrency=1 experiments/assurance/overlap/test.mjs
```

结论适用于这套受控执行、同一个 WAL 数据库和独立早读。应用实际取消、跨进程崩溃、任意多个请求和同一意图的全局去重仍未知。
