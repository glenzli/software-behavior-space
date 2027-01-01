# Storybook 历史动作与失败边界

TypeScript AST 从固定 Git 版本的两个 getter、`undo` 和 `redo` 读取字段、分支和写序。受检历史数组最多四项，游标必须合法。`ProjectContext.tsx` 第 95 行绑定 `value => structuredClone(value)`，第 477 行调用历史，第 485 至 489 行才更新项目和发布。[静态提取与预期](plan.json)

原类先移动游标，再调用复制。230 个隔离场景的 558 个主动作逐步匹配共同 IR 的退出、位置、快照、调用参数和事件。原版纯抛触发 24 次，其中 12 次重试再走一步，12 次触边返回空值。延后游标写的变体保持了 24 条纯抛对照的位置、结果和事件。先记事件再抛的 25 条变体虽然位置和结果相同，事件仍重复。夹具参数允许相邻重复值。实际绑定会用 `sameProjectContent` 去重。[原件与模型记录](evidence.json)

隔离同步 step 中，注入复制异常时底层游标已经到 1，项目仍为 C，dirty 为假且无发布事件。真实 structuredClone 成功后注入一次先记发布再抛出的回调，项目已经到 B、dirty 为真且事件保留。正常入栈已复制的纯值能正常克隆。应用现场的故障可达性、React 和异步转移分支仍在本次观察范围之外。

ABCD 的两个合法初态通过公开 API 建立。从游标 1 或 2 执行 `redo, redo, undo, undo`，均返回 B 并止于 1。记录后续复制时，两路分别调用 4 次和 3 次，单次成功参照只调用 1 次。直接撤销和先重做再撤销各自在至少一个初态偏离目标。[恢复对照](saturation-evidence.json)

固定版本 `history.test.ts` 的三个上游 Vitest 测试也在 SBS 隔离副本中通过。它们覆盖普通撤销与重做、项目切换重置和保存元数据去重。[原测试记录](upstream-tests.json)

```bash
node experiments/retry/storybook/cli.mjs verify --seal ba4ce7c061c98ee72920b6be35847052349fa13d8286cdd2a4cc8e9d6b4c4f92
node experiments/retry/storybook/saturation.mjs verify --seal 4f67b907d273b5829f79818396a05a354ee93c00db3a68d9ab0aeb6d0d58b2b1
node experiments/retry/storybook/test.mjs
```
