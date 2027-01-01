# 阶段 74 · 从旧要求到本次当前源码：明确计划和原域再验

## 不让范围随着实现改变

阶段71已经能登记、只读查漂移和比较两份显式 proof，但调用方还需手工制作新 request、资格、proof。现在从已有原记录和明确原/当前 workspace 通过 maintain reissue --plan 自动构造请求。旧记录必须原 owner 真正复验，当前 source 原件读取后仅替换原 qualificationRequest.source.sha256；在新请求替回原 SHA 后，所有其余 canonical 内容完全等于原请求。原要求列表与顺序、完整 caller domain、clock/observation/authority 不改。只出计划时当前资格和 proof 尚未签发。执行需明确 --execute；任选 --approved-plan 对当前真实 workspace hash/源字节和原记录完整匹配，不把上一份计划自封印作为受信任输入。计划中的 workspace hash 不改变原证语义身份，仅防止悄悄更换明确批准的本地根。

三个实际范围的完整原域对照（实际当前原件只读，变化全在明确可弃源复制本）：

| 原记录 / 可弃当前源 | 原 caller | 当前明确新 proof 的原域结果 | 未知边界 |
|---|---|---|---|
| Paint 原八点 SAT；同 Stage65 将 mask 选择改为 brush | 8→8，增0删0 | UNSAT，2 BAD + 6 PASS | 原要求未改，mask/brush 是条件反例 |
| Paint 同原八点；将 isSelectionTool 的唯一 return 变化为 return Boolean(tool); | 8→8，增0删0 | UNKNOWN，8 OPEN_SOURCE | 不支持此 AST 模式，不执行函数，不虚构真/假或完成步 |
| Shadow 原 Stage68 三项批；同 Stage67 将 mapping 中 0:1 改为 0:2 | 6→6，增0删0 | 精确返回/异常要求 UNSAT（1 BAD），无异常要求 UNSAT（3 BAD），缺正常返回值观测 UNKNOWN（3 UNKNOWN_OBSERVATION） | 三项独立原要求均保留；已资格化异常出口的观测缺口不等于来源 OPEN |

两个同旧 Stage71 变化控制的**当前子 proof 逐字段完全等于此前手工构造并核验的 proof**；本期自动从原 record 构造请求，没有把先前新 proof 值硬编码。全新 unsupported 对照采用独立新 source qualifier 的 OPEN，旧原域 SAT 不被自动运输到新的未资格源。各 bundle 的 comparison 中 original/current carrier 均相同且无新增删除，逻辑 catalogKey 保持；旧源 record 不覆盖，新 record/当前请求/原 qualifier/proof 由调用者明确选择保存，无自动目录更新或外部动作。

## 明确事务、实际原核次数

--plan 只重新核验旧 owner proof 一次并读取明确当前原件、构造请求，不启动新的 source qualification。--execute 重新准备（旧 proof check1），实际 current raw qualification 生成1，原 single/batch owner issue 静态资格独立复验1，新 record 现有维护 intake 全 proof 独立复验1；之后由已经独立检验的记录完成阶段71比较，末尾重绑原/当前源和输入文件/工具/允许根，额外 owner proof check0。聚焦测试包裹真实 raw native_call 验证单项和3项 batch 的执行各为4次（其中新 raw issuance1、原/新 proof recheck3），不误称跨事务只检查一次。各批使用原 Stage68 局部共享规则，没有每项新跑 qualifier。三份 plan → approved execute → explicit --check 实际重做并逐字节匹配，无运行应用或真实探针。

三个 bundle 分别为 239819、101695、151081 bytes，canonical UTF-8 加换行的完整输出限额4MiB，与明确复验 reader 一致。原 req、raw qualification 及 proof 各自原预算依然保留；生成/读取超限拒绝，临时快照不变成隐式持久目录。

## 复现与授权根

真实当前源仅作为原版本读入：Paint tools.ts SHA 414a3f1e5a298022df530d62b6e4bdc1a9f643305f96ff317fa8c1003715afae；Shadow research_dng.py SHA 19cfee436df2a68f8acf497e06f0a4ef5c43dc02ed84ab346c9505a0386d3ed4。原记录、原 requests/qualifications/proofs 对应阶段71 Paint 八点和 Python batch record。

可弃变化版本：
- 从 experiments/typescript-qualification/archive/tools.ts.txt 复制，恰好一次 "tool === 'mask' || isImageSelectionTool(tool)" → "tool === 'brush' || isImageSelectionTool(tool)"，SHA ddf48a74f5555b19d6d927dd6a6bf6566b9769ac59f73fedddab93d9ae57844d。
- 同一原文本的另一个复制版本，恰好一次 "return tool === 'select' || tool === 'lasso' || tool === 'mask' || isImageSelectionTool(tool);" → "return Boolean(tool);"，SHA 0e51fb09c8d8bf0e45d2dd424fbbdfc189c2a44857e4255e91a386cdace82a3b。
- 从 experiments/python-qualification/archive/research_dng.py.txt 复制，唯一 mapping = {0: 1, 3: 3, 5: 8, 6: 6} → mapping = {0: 2, 3: 3, 5: 8, 6: 6}，SHA 8c04deb16977f15dbe6f2b4d1a0f3df4240fc7848dc55e7d51d460632e8f57ea。

将原 bytes 与变化 bytes **分别放在明确允许的 workspace 下原固定相对路径**，旧 record/req/qual/proof 精确选用阶段71的原件。用 maintain reissue --plan 生成与当前允许根相符的新 plan，显式 --execute --approved-plan 后可 --check。由于本计划额外绑定明确的两个 resolved workspace identity，不同本地复制路径会有不同 plan 和 bundle identity，必须使用新的明确计划；对应 source proof/条件比较在其相同字节、scope、环境与原要求下仍可复现，不应拿旧 root 的 plan 当作另一个 root 的授权。此处保存的三份 path-bound plan/bundle 在本次明确原根/可弃根上均实际 --check 成功；复用其数学源证据不赋予路径授权。

## 专项测试

8 项聚焦测试通过；测试真实原核调用数、原完整要求/域保持、同事务批量、未知原件重发、同 bytes 不同允许根/相同根源漂移，以及同一根同一新源 bytes 下重密封篡改 caller 的批准计划均拒绝，且未开始新的 source qualification；旧自封印记录伪造/旧源漂移拒绝；新源/临时资格回执漂移拒绝；重新密封伪造 bundle 结果不能替代独立 replay；多字节输出预算和换行一致。测试中的源变动及资格漂移仅作用可弃复制本或本次明确临时快照，不影响用户原归档/生产代码。实际运行 UNKNOWN；不自动外发、不修改目录、不执行实际探针或扩大观察与运行权限。
