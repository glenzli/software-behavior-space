# 阶段82 · 正例不是“拒绝变体”，而是从合法变体生成不同语义

冻结 [语法及 primitive SSA 合同](archive/SUBSET.md) SHA9d05a87e…（原 Stage80 proof2b5c4d2e…、tape2bb23451… 保留），再由独立 exploration 提供 [两个合成 normalized typed statement fixtures](archive/FIXTURES.json) SHA30416899…、[算术预期](archive/ORACLE.json) SHAf4278ad6…；都在本 implementation 之前完成。这里只验独立合成 statement/primitive math scope，不是源 AST 转换/真实 C++ typing；未编译或运行任何 code-under-analysis。

本实现按独立完整 normalized tree 先确认 source/role/lexical binder 和有限合法 statement 形状。通用局部 SSA register由 synthetic source/scope/site/type角色生成，不固定 r0/r1，也不根据 old source-row outcome 或目标结果决定 branch。保留顺序的 typed def-use、当前 store/load/empty 和 clear 原语；return 从实际 expression register 取值。前置缓存使 return term 依赖旧 ordered input，而不是当前 Empty term；两者属于独立合成 fixture identity。原 source/type/caller/runtime 权威全部仍 UNKNOWN。当前 Stage81 已有 fixed Wave generated role reader 不能假冒此新 fixture 的实际 source/point scope；这里只生成相同 term-role 形式及独立数学目标公式校准。

## 已核验结果

- 两份合成各504输入模板，共1008个不同 synthetic point refs；各352 complete conditional template、152 OPEN unoffered。生成完整符号路径、roleMap、全部 synthetic points/rows 后才读取 expected oracle。
- 原252×2固定输入校准，独立算术 oracle 与新 generated 352+152逐点控制一致。所有352末投影相同；clear104；原 primitive累计2216、新2216；旧true160、新true88，72 changed。全部104个 zero-order改变，32个即使 return/endpoint 都相同也不能合并 source order。非零 primitive order相同但 local guard/SSA source provenance异。
- 原 G1 admitted 一读且旧 retired 非空 72 PASS +72 outside；变体 72 BAD +72 outside。原全正 count要求72 PASS/192 BAD，变体264 BAD；outside72不变。G2 empty preserve 88 PASS、52 outside；G3 single clear 104 PASS、104 outside不变。G2 repeated after success 新88 OPEN continuation/264 outside-success/152 outside-entered，G3 repeated新32 OPEN/72 outside-success/104 outside-entered；不伪造下一完成钟。J true280/false72，member B true132/false220不变。这些只是**synthetic conditional mathematical formula calibration**，不是修改、迁移或重新签发原 Stage73 monitor/current proof。
- 6项专项 Node static tests PASS，包括 fresh复制旧 cache以及另一次更晚读（不同 SSA register、return仍使用旧值），post-if cached local/无 if 亦依法生成；17种 unsupported/不合法形状（typed zero、use before def、重名/重复 site、wrong receiver/field/order、mutable/ref/volatile、extra branch/return、任意 call等）在重新计算新 synthetic identity 后仍拒绝。wrong scope resource及 stale source identity拒绝。独立 synthetic 取消 clear normal authority 后 true-guard path 仍 OPEN，已缓存 bool 不得充当完成；false guard保留完整条件 path，早期 empty response unknown 时不跳过。重封印改生成结果也无法通过独立 replay。
- 仅执行本 owner 的静态 Node tests、生成和 offline proof check，未执行任何 app、Clang、真实 AST/source qualifier、当前仓库 compiler、旧 broad suite。固定 proof [proof](receipts/proof.json)、[check](receipts/check.json)；checked 表示此数学 statement derivation 及独立模板校准已复验。sourceASTQualification=ABSENT_SYNTHETIC_NORMALIZED_FIXTURE_ONLY，actualRuntime=UNKNOWN，newActualRows=0，actualRminus=[]、actualRplus=OPEN。下一独立真实 typed AST capture/lowering实验需另获来源资格，不可从本 synthetic 状态自动迁移结论。

详见 [使用与边界](../../docs/ssa-statement-effect.md)。
