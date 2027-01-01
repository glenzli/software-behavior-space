# 阶段 71 · 软件变化后，原来那份要求还在检查吗？

## 当前入口、原域和源变动

持久 CLI 新增 maintain，原 Stage65/67/68 owner 与原归档目录不变。真实当前 Paint tools.ts SHA 414a3f1e5a298022df530d62b6e4bdc1a9f643305f96ff317fa8c1003715afae、Shadow research_dng.py SHA 19cfee436df2a68f8acf497e06f0a4ef5c43dc02ed84ab346c9505a0386d3ed4，均独立 static owner.check 原证明后收入明确版本记录。所有变更只在可弃源副本，复用 Stage65/67 正向源码变化控制，不修改生产或执行源模块。不自动改目录、原需求、repo、提交或推送。

实际原 Paint 八点 record 的 catalogKey 表达完整原 caller+独立需求与解释合同，而非单个源 bytes。元数据 inspect 在可弃改变后的源上，保留旧 request/qualification/proof 原件，报告 SUPPLIED_SOURCE_REQUEST_STALE 和撤回当前 eligibility、显式重新资格化；它没有调用 owner.check，也不报告当前已证明/已反驳。以下 compare 则每边都实际独立重新核验明确 proof，末尾再验输入身份。

| 对照 | 原/新声明域 | 原状态→新声明状态 | 当前原 caller 状态 |
|---|---|---|---|
| Paint 原始源 → 改 mask 为 brush 的可弃源，同一原要求与完整旧域 | 8→8 | SAT→UNSAT（mask、brush 各 1 BAD） | 新 proof 显式对原域 UNSAT |
| 同一已改副本，原 BAD 两点删掉、新加 erase（正常 PASS） | 8→7 | UNSAT→SAT | NOT_EXPLICITLY_REISSUED |
| Paint 原始源 → 已改副本，混合原范围 select/unknown-tool/null 保持原要求 | 3→3 | UNKNOWN→UNKNOWN | 新 proof 显式对原域 UNKNOWN |
| Shadow 原始源 → 已改 0:1 为 0:2 的可弃源，阶段68三项批要求保持原六点及有序需求列表 | 6→6 | SAT→UNSAT（精确值 1 BAD）；UNSAT→UNSAT；UNKNOWN→UNKNOWN | 三项新 proof 均原域独立重验 |

完整细分：
- Paint source comparison 8 个相同 typed param 的双边可判定证据，独立原域重新证明失败；原结果历史保持 SAT，新版本同 catalogKey 但 source SHA、result、证据身份新绑定。
- Paint carrier comparison 源 bytes **相同**，旧 8 与新 7：交集 6，删去 mask/brush（旧域均 BAD），新加入 erase（PASS）。两条原/新记录 catalogKey 不同，旧域仍保留 UNSAT，本次不能用新 7 点的 SAT 说旧 8 点已修好。
- 混合 TS 交集 3，其中 select 的两边 PASS 对照 1 次，2 个共同输入两端 OPEN_SOURCE 无完整比较资格，加入/移除均为0；不是两个输入被删，也不是两个失败的合格退出。
- Python batch 三项原需求和共同域保持；0 的实际条件退出值1→2，无异常要求对该点仍 PASS→PASS 但 sameOutcomeValue=false 且证据身份不相同；读正常结果的第三项 3 个 RAISE 侧缺少那个观测，3 个共同点 UNKNOWN_OBSERVATION，非来源 OPEN。独立问题之间不合并，也不将内容变化认作环境/解释语义合同变化。

旧/新 pointRef、scopeRef、sourceRef、journalRef 等保留各版本，比较只对齐 typed 参数键，不是共同中间见证，更非 source equivalence 或 proof transport。每个比较输出包含明确当前 record，可由调用者显式保存，旧 record 不覆盖。actualRuntime UNKNOWN、no external action、no probe/permission escalation。

## 可复现源

在两个明确可弃目录（分别具备正确相对路径，不是生产工作区）内复制 Stage54/51 的旧非执行原件文本：
- 先用 experiments/typescript-qualification/archive/tools.ts.txt 的原字节；另一个复制本将恰好一次 "tool === 'mask' || isImageSelectionTool(tool)" 替换为 "tool === 'brush' || isImageSelectionTool(tool)"。新 SHA ddf48a74f5555b19d6d927dd6a6bf6566b9769ac59f73fedddab93d9ae57844d，与 Stage65 已保存 controls 一致。原八点旧 req/qual/proof 在 assessment-active/requests/selection-contract.json 与 receipts/qualification-eight.json、selection-contract-proof.json；新同原域为其 controls/changed-source-request.json、changed-qualification.json、changed-source-proof.json。改域和 mixed 新资格/证明存本期 requests/receipts。
- experiments/python-qualification/archive/research_dng.py.txt 的原字节，另一个复制本将唯一 mapping = {0: 1, 3: 3, 5: 8, 6: 6} 改为 mapping = {0: 2, 3: 3, 5: 8, 6: 6}，SHA 8c04deb16977f15dbe6f2b4d1a0f3df4240fc7848dc55e7d51d460632e8f57ea，与 Stage67 已保存 controls 一致。原批 request/proof 为 assessment-batch/requests/python-three.json 与 receipts/python-three-proof.json，原资格 assessment-current/receipts/qualification-orientation-six.json；新批请求/proof 本期提供，新同原六点 qualification 为 assessment-current/controls/changed-qualification.json。

用 maintain compare 指定旧/新对应 workspace、request、qualification、proof 及本期原 record，--check 可明确复查比较回执。如需保存新的 catalog record，取当前比较的 currentRecord 字段并 canonical JSON 输出，之后再 intake --check 明确重验。源变动不能自动用上一份回执签发新证明。

## 验收与边界

七项聚焦测试通过（2.252 s，非性能基准），包括实际旧/新相同合同的两次 owner replay、same-domain 与 domain-only 对照、OPEN/观测区别、无效重密封旧记录的元数据不能替代 owner（compare 拒绝）、虚构 dependency 路径无读取权、要求替换/时钟/parser 合同不一致拒绝、新证明检查期间旧源发生可弃 drift 被最后 rebind 拒绝。没有重新编译/运行应用、没有扩展一般 source/RAII/多步模型、没有自动重新资格化、也没有把旧 record 当作当前验证。见 [维护规则](../../docs/assessment-maintenance.md)。
