# 阶段89 · 固定资格视图上的有序合取前缀证及增量接续

依据 `docs/qualified-role-readout.md` 的有序三值前像与增量推论，以及独立冻结的 [计划](archive/PLAN.md)、[精确逐点 oracle](archive/EXPECTED.json)、[预期汇总](archive/SUMMARY.json)。唯一固定 checker 私有一次数学验证通过。这里不新增术语求值器、source checker、当前源码资格或自动 proof cache。条件研究：复用同一 exact source scope/view 上原 predicate P 的证明，追加独立 Q 到原 T 点；禁止用旧 F/U/OPEN/已退出相位或另一视图冒充新资格。不得从该研究推真实 runtime、source 或性能。

固定 checker 先核对相对 pin list（86个已有文件、4个 oracle 文件）和两份旧 sealed basis，分别用 Stage86 现有 archive pure mathematical `replay/basis`、Stage84 synthetic `replay/basis`，各一次。源作用域/clock/observation 不变；旧 Stage87 ledger仅验证细响应/身份/完成钟，并非当前新的 goal oracle。先用已有 native roster/synthetic owner 对 P 作完整条件判断，并用原 native monitor forwarding spy 实际逻辑读 trace 对照。生成独立 prefix certificate，精确绑定 basisRef、scope/view/authority、tool/receipt pins、全部 member+response+role identity、完整 P requirement/expression+原 owner resultRef、T member roster、各点 T/F/U/未进入、诊断/reads、源 prefix/target clock/first OPEN。内部 freshly verified prefix 句柄不可接受任意 caller JSON 或自封印替代；任何改 scope/view/response/role/工件 pin/P expr/名册均拒绝继承。

追加只接受 `[and,P,Q]` exact 原 P 前缀，先由已有 owner 要求的完整 grammar/observation 检查（Wave 保留其已有的保守 read role 准入），不会由于 T_P 空而放宽语法。仅 P 真且已完成终态的 members 调用原 native Q；原 P 假/未知及未进入点保持，并明确 `PREFIX_FALSE` / `PREFIX_UNKNOWN` / `PHASE_NOT_ENTERED`，不把 skipped read 当成缺读。既有 prefix 的 first diagnostic 和 trace 原样保留，P真仅将 Q实际 trace顺序附加。独立完整 `[and,P,Q]` native owner+直接原 monitor trace 逐点核对组合标签/诊断/顺序和源 clock/identity；没有新谓词解释器。此次以正确性对照为目的，不测时间、不声称实际读取/计算加速，actualRuntime UNKNOWN。

| 语境 | 独立 P→Q 的约束 | 最终条件分类 |
|---|---|---|
| Python orientation8 | remap != input, remap pair不在独立许可清单 | 1BAD,3PASS,4U (原 RAISE clock1) |
| Python matrix | 同一语法但源未资格 | 1OPEN，无读 |
| TS selection19 | selection true，超出此次允许的普通选择类 | 2BAD,17PASS |
| TS mixed3 | 同上 | 1PASS,2OPEN，UNKNOWN |
| TS DOM | 源未资格 | 1OPEN |
| 合成 Wave inline | false return 且 clear-expression count 非零 | 352PASS,152outside |
| 合成 Wave cached | 同上 | 72BAD,280PASS,152outside |
| 合成 Wave withdrawn | 同上 | 248PASS,104first OPEN prefix1,152outside |

另对原 Python P 的真域追加异常消息缺读作为独立小 control，得到2个新的 U、4个旧 U、2个旧 F，完整 native U6/PASS2；旧首次缺 `outcome.value`、新增缺 `outcome.exception.message` 区别开。细身份 illustration TT/FF vs TF/FT 两边缘 T 计数一样、联合结果1 vs0，不以边缘或输入 identity 粗合取。负控明确同 sourceRef/scopeRef cached→withdrawn 新 view 仍拒绝、P 重排行为、改 authority/scope/row/journal refs、成员丢失、旧 prefix 自封印篡改、即便为空 T 也拒绝非法完整 grammar。未执行任何实际 source/controller action；所有固定 source 条件/合成数学对象 authority 独立。

## 固定离线验收（同一精确作用域内）

    python3 -B experiments/incremental-conjunction/check.py

- 实际一次固定 checker [check.json](check.json) `checked:true`，外层 receipt SHA`7ec5745af2485e8faeff4757b779c5b56665918c623c0e1301f0e4d0f5a6f372`（796637 bytes），seal `aaed8199644459e0265ed92df1f33844d3d149699ede9e72d8da4f68c16bc9c0`。内含8份真实重新核验的 prefix cert（逐点 T/F/U、diag、read trace、T member list、完整 source/role ledger digest）及对应8份 extension cert；另含基于同一 Python prefix 的 U_Q control extension。全1544个点完整 ledger 与独立先冻结 oracle exact 相同，包括全部 source phase/response identity、P/Q/combined logical read/skip、首次缺读路径及原 owner per-point result。额外 U_Q control 8个点 exact。
- 所有 scope 共有980个合格终态，P真656、P假320、P未知4；非目标相位564（108 source OPEN，456 outside）。追加 Q 只在656个原P真完整终态求值，其中75真、581假（其它 888 个点没有进入 Q）。完整 `and(P,Q)` native owner 对照得到75 BAD、901 PASS、4U、108OPEN、456outside；不是把各作用域合并为一个全称结论。PY U_Q control 原4个 U 缺 value，两个新 U 缺 exception.message，2个旧 P假没有读取 Q；2PASS6U。原合成 cached→withdrawn 即使同 sourceRef/scopeRef，view/response资格不同，不能使用旧 prefix；现104个 first OPEN 不获得 clear count、Q或 target clock。
- 原要求 grammar 必须保持，包括 T 空时的非法 read 拒绝。拒绝8个具体变异（改变 view、重排 P、改变 authority、改变 scopeRef、替换 response ref、覆盖成员丢失、重封篡改已验 prefix、T 空时非法完整 grammar），均未调用 tail。同输入两响应的边缘 T 数相同 illustration 仍得到不同联合 T 数1/0，须保留共同细身份。
- 实际仅两次现有纯数学 replay（Stage86/84），无 source qualifier（archive/current均0），未执行被分析源码、app/native/Clang/Lean 或 benchmark，所有前提仍原归档或合成条件语义；`actualRuntime=UNKNOWN`、`newSourceQualificationIssued=false`、`newActualRows=0`、`actualRminus=[]`、`actualRplus=OPEN`。源读取/trace 为逻辑订序验证，不宣称实际应用访问或性能。
