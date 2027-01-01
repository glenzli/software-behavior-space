# Shadow 任务完成与自动保存续行

固定修订 `cbc18af56eeef1a584e92fabc4081fe6d8af2423`。Clang 解析真实源码和固定 Git 头文件，来源覆盖 45 个文件。选定语法形状经声明绑定进入有序 IR，未封闭路径保留 `unknown`。

## 主实验

真实 Qt 任务槽使用 `QPromise` 和事件循环。4 个场景共 24 条观察全部匹配。返回业务错误时 `watcher_.result()` 正常返回，槽释放，同回调里的续行成功。受控 future 异常保留任务槽所有权。在同为一次 `finished` 且 future 已停的观察下，`running_` 区分下一次启动是否合法。夹具没有调用不满足前置条件的 `start()`。完成但暂未回收有独立轨迹，原仓 `edit_persistence_task_coordinator_test.cpp` 退出 0。

控制器对照使用三个原方法和 `finishStateTask()` 的返回错误前缀，连接隔离的状态对象、信号和后台调度。142 条效果顺序与桩后态全部匹配。其中 128 个 retry 赋值给出两个只观察提交的类别（3 提交、125 未提交），加看停计时器后为三类（120 均无、5 只停、3 停且提交）。画笔不存在时 stroke 被短路，32 个赋值重复了实际分支。其余 14 条覆盖代际、草稿、挂起动作和启动边界。

外层 retry 检查 active、dirty、requested 和空闲槽。内部启动还检查预留位和活跃画笔，先停计时器再检查。源调用先计算 `QtConcurrent::run` 再进入 `startStateTask`。模型负例注入后者抛出，效果日志保留此前的提交调用。真实同步订阅者、重入和跨步 deferred 值在此处仍未知。控制后态来自隔离桩，夹具单独记录计时器、快照、排队版本、关闭意图和失败提示。

## Worker

`edit_task_runner.cpp` 的 AST 定位了 `backend->autosaveWorkingEdit`、`catch (const std::exception&)`、`QString::fromUtf8(error.what())` 和返回对象。追加原文切片配用真实 QString 和隔离后端，四条全匹配。空 `what()` 生成空 `error`，返回体的 state 仍是初值。有消息的 std 异常正常返回业务错误。非 std 异常穿出 catch。真实后端持久化及其他异常原因需要独立证据。

## 回执接缝

隔离进程连用原 worker、真实 QString、完整的原 `applyAutosavedState()` 与 AST 选取的 `finishStateTask()`。保留早期错误处理、回执应用、挂起检查和 Autosave 状态臂，四个遗漏分支的守卫经 AST 核验对 Autosave 为假。其他 switch 臂由显式拒绝代替，观察窗口止于选定的状态消息。设置为同代、同一快照、非空当前身份、无挂起动作和无信号重入。后端、外层控制器对象和状态协作者是受控替身。

| 夹具输入 | 状态消息顺序 | 接受回执 | dirty/requested | 目标桩写入 |
| --- | --- | --- | --- | ---: |
| 空消息 std 异常、错照片、错路径 | 回执不匹配 → 已保存 | 否 | 真 / 真 | 0 |
| 非空消息 std 异常 | 自动保存失败 | 否 | 真 / 真 | 0 |
| 本目标匹配回执 | 已保存 | 是 | 假 / 假 | 1 |

五条隔离轨迹均与 IR 一致，其中三条违反「接受本目标的有效回执后才发布保存成功状态」。空消息失败和匹配回执的 `needsFollowUp` 都为假，是否接受回执是另一个可区分的状态。实验记录状态消息调用与桩计数，发生频率、真实持久事务和后续订阅者仍未知。

## 离线复验

```sh
node experiments/retry/shadow/cli.mjs verify --seal ad5d7e3a28c3409a22c7f66a76e192a1ef7908e34c839ee3bafe9875b6d2ebd6
node experiments/retry/shadow/worker/cli.mjs verify --seal d59bd7b6b4080ea82d26f85df924f339f5b5bc716dc2bfb30f88cda2371c2f13
node experiments/retry/shadow/cross/cli.mjs verify --seal 855c8053ecd2df9d44c726231eabfb62151c9f86eee578881b4f2bd631feb801
node --test --test-concurrency=1 experiments/retry/shadow/test.mjs
```

主入口的 `prepare` 从固定源码重做 AST 和探针语法检查。`run` 针对独立公开的计划摘要执行原件。主实验可用 `--dir runs/retry/shadow/<新目录>` 保留当前封存。离线复验无需原仓或 Clang。

初次静态校准缺少 `<shadow/image/...>` 所需的固定 include 根，补齐后完成正式提取。接缝准备时补充识别 QString 比较的 AST 包装，并把 Clang 的 `BreakStmt` 范围补到源分号，才通过语法校验及封存。计时包含阶段内进程开销。分阶段数字见 [主证据](evidence.json)、[Worker 证据](worker/evidence.json) 和 [接缝证据](cross/evidence.json)。
