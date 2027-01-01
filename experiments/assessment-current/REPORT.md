# 阶段 67 · 注册扩展会让旧不相关证明失效吗？

## 一次入口过渡，旧证保持原样

Stage65 的入口本身被其原证书固定 byte pin，直接继续修改会损害旧证复验。现在保持其原件，增加一次性持久 route-only CLI scripts/sbs_current.py；以后在明确审查的静态 provider 映射中扩展供给，而不是每期再造一个入口。选中唯一规范 descriptor，固定 owner 分支，而不是把目录里的任意文件、module 或 executable 变成可执行注册。新证只固定目标 provider 自有 descriptor 与原核、实际输入及原监视器等依赖；全目录和其他 provider 不属于这份语义证书。providers 是独立元数据审计，不声称已复验证明。

在可弃当前仓库副本做实际 CLI 对照（舞台本地，不修改任何生产源）：
- 只放 TS descriptor：TS Stage65 原 proof 真实原核 verify。
- 加入 Python descriptor：同 TS proof 另一次原核 verify。
- 将 Python descriptor 故意变成空对象：全目录 INVALID，选择 Python 被拒绝 CURRENT_DESCRIPTOR_DRIFT，但 TS 独立原证再次 verify。
- 恢复 descriptor，Stage65 原路径 CLI 本身仍然 verify。以上四个完整 TS 报告逐字节相同，SHA 4d95e0d9cc1047d18d7ba18baecd140ac6d59060f39a96e4c45d6df00d8f5e58，SAT8，实际运行 UNKNOWN。详见 receipts/registry-growth-control.json。
- 可弃目录的 TS descriptor 漂移时，当前 Python 目标仍复验真正 Python proof。异常文件别名或重复 id 的候选描述不能注册，全目录 INVALID；所选文件漂移直接拒绝。目录审计没有运行原核，目标复验没有认证目录其他成员。只有不改变目标完整原核/输入/独立要求/选中资格的注册扩展才有上述独立性，不能推广到共享语义工具或真实源漂移。

## 新的真实 Python 原件流程

实际当前 /Users/g4i/lab/shadow/tools/raw-highlight-oracle/research_dng.py 原始字节 SHA 19cfee436df2a68f8acf497e06f0a4ef5c43dc02ed84ab346c9505a0386d3ed4。仅通过固定 Stage51 raw single/checkSingle 重新生成独立 caller 及有序 source journal，不执行代码、导入源模块或原应用。恰与旧档案 bytes 相同但独立 scope/receipt/monitor 新建，历史证据不导入。新 Python owner 固定自有 provider descriptor 与原 qualifier 及消费核字节，未把 TypeScript 或整个注册表包入证书。

| 当前独立请求 | 结果 |
|---|---|
| orientation-six：-2,0,4,5,6,9，要求精确值/ValueError 类型与完整消息 | 条件 SAT，6 PASS（3 RETURN，3 RAISE） |
| return-one：[0]，正常退出 | 条件 SAT，1 PASS，异常源分支仅对此域无点 |
| raise-one：[7]，独立要求不抛异常 | 条件 UNSAT，1 BAD（条件 RAISE，未发生任何新实际调用），正常源分支仅对此域无点 |
| matrix-open：[0]，未支持的 _camera_matrix，即使要求恒真 | UNKNOWN，1 OPEN_SOURCE，无完成钟 |

新 raw 严格保持整数 JSON 类型、safe int 范围以及独立 caller domain；旧无点分支状态与未达到语义覆盖状态不同。发现原归档消费入口要求每个分支有点，无法直接接受新独立单类 caller 域。这次保留完整独立 AST/控制名册和原始空点 marker，经核对后仅把占据的点分组交给该原消费者，原语义核不改；这并不宣称空点分支全局不可达。

可弃源正向变化控制：将源 mapping 中 0: 1 精确一次替换为 0: 2，其他字节不变。新 source SHA 8c04deb16977f15dbe6f2b4d1a0f3df4240fc7848dc55e7d51d460632e8f57ea；旧请求/证明拒绝 CURRENT_PY_SOURCE_DRIFT，新 source SHA 但使用旧资格回执拒绝 CURRENT_PY_RECEIPT_SCOPE。真实新 static qualification 后，同一独立六点要求条件 UNSAT，5 PASS + 1 BAD (0 的返回值)，新 proof 明确复验通过。恢复可弃源字节，真实 Shadow 未修改。详见 receipts/source-change-control.json 和 controls/changed-*；这些只是反事实可弃 source 证据，不报告当前 Shadow 错误。

## 验收

七项聚焦测试通过（约 1.226 s，不是性能基准），覆盖真实同字节源与新请求、两种合法空点源分支、OPEN、注册前后原证、双向 sibling 漂移、别名/重复字段、未知 provider、选中 descriptor 漂移、交叉 provider/receipt、整数类型及域检查、源漂移和重新密封伪造分支。四个原归档 provider 的代表报告通过新持久 CLI 复验，逐字节保持旧报告（Storybook 58ecc70…；Python 0fc353c…；TS 80c4bfd…；C++ f33bae46…）；Stage62 只读 impact 基线独立 check 输出 77bd0f5… 完全一致，不执行各原核。所有 current raw 请求保留实际运行 UNKNOWN、无实际探针或生产应用执行、无 live promotion 或多次调用保证。

当前只是有限 Python 与 TS 两条已审查源码路线汇聚、独立注册及固定调用者/出口约束。符号域、stateful/closure 组合、任意语言或入口不会被旧同名自动接受。新增 provider 必须单独具有自己 scope、原核及证据；旧档案 owner、当前 source owner 与路由、目录审计分别管理。
