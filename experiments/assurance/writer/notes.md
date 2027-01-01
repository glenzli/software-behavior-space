# Shadow Catalog writer 的请求、应答与提交

固定三版按 `3e85289c → 9947e605 → cbc18af5` 前进。`source.mjs` 用 Rust 词法和配对分隔符提取公开 handle、`request`、消息类型和对应 dispatch 臂。它核对 `sync_channel(0)` 的送出和取回，以及事务入口、变体守卫、提交助手与 `commit()` 的顺序。九个生产助手的词法体在三版一致，源码位置和有效切片分别记录。事务开启由 Deferred 切到 Immediate，第三版对应切片不变。

## 原件边界

- 真正执行原 `CatalogHandle::request`、原公开入口、正常路径的原 dispatch 臂、原 `Catalog::commit_recipe_for_variant` 和原完整事务助手。CAS 查询、提交 INSERT、父边、ref upsert、变体头更新及 SQLite 事务均执行。成功回执核对照片和提交 ID。独立连接读持久表，并核对工作 ref 与活跃变体头一致。
- Recipe 验证、JSON、摘要编码和 ID 类型用符合本次输入的替身。五个相关表来自生产 DDL。`photos` 用最小属主表。初始化使用局部表，不执行应用迁移和桌面调度。每场景使用新的本地 WAL 数据库，忙等待设为零。
- 关闭收件端触发真实发送失败。写入后真实 drop 事务的 cut 位于 SQL 完成和 SQLite commit 之间。丢答 cut 位于原 Catalog 调用返回后，显式丢弃该次响应 sender。原 `request` 按原样阻塞，探针进程另外有时限。
- 竞争从原 guard 的成功读取之后同步让第二连接尝试写入。Deferred 允许对手提交，目标升级旧 WAL 快照时可得 `SQLITE_BUSY_SNAPSHOT`。Immediate 在读取前保留写入权。受控对手当场 busy，目标提交后对手用原旧头再试时遇到语义冲突。覆盖范围是本实验的等待和重试安排。

## 接口与复现

`adapter.mjs` 的 `extract` 只读固定源码，提取并推演八个预先声明的场景。`run` 只接收指定场景 ID，通过原件独立采集，空列表直接返回。`runtimeIdentity` 绑定 Rust 版本、宿主构建、系统 SQLite、夹具摘要和实际 `.rlib` 内容哈希。原件进程复核自己实际链接的 SQLite 版本。预测独立于合同答案和实测。

原件重放使用 macOS 和现成 Rust 依赖。可以用 `SBS_WRITER_DEPS` 指向同一构建的 `.rlib` 绝对目录。所需包是 `rusqlite`、`libsqlite3_sys`、`bitflags`、两个 fallible iterator、`hashlink`、`hashbrown`、`foldhash` 和 `smallvec`。有兼容 `rustc` 即可单文件编译链接，默认读取本机已有的历史实验缓存。归档仅绑定库名和内容摘要。离线复验无需库、Rust 或 Shadow 工作树。

依赖按原件可达路径绑定。即使发送失败，数据库初始化也会运行生产助手，因此记录它们及 DDL。发送失败在事务入口变更时仍能沿用，前提是有效切片和执行环境相同。真实应用任意时序、进程崩溃后的持久性和故障频率仍未知。

```sh
node --test --test-concurrency=1 experiments/assurance/writer/test.mjs
```

正式原件和冷轮由第十七期共同入口组织。开发时对最新修订做了一次 Rust metadata 类型校准，期间未调用原件。两次尝试与早期读数另见 [独立 overlap 补测](../overlap/notes.md)。
