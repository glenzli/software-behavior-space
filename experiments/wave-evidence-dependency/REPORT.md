# 阶段83 · 同一行为关系上的局部资格撤回（固定归档数学实验）

这是 Stage80 已归档的 typed Wave primitive tape 上的**条件证明前提分解实验**，不是新增 current source provider 或实际 source qualifier。以原 [Stage72](../raii-release/receipts/proof.json) 和 [Stage80](../wave-primitive-effect/receipts/proof.json) 的精确已验归档为 source/typed role lineage，固定252个声明状态、两个槽、完整504点。源字节不变；撤回某一 primitive 的 response/footprint 前提是数学证据反事实，不是源码 bug 或真实库函数行为指控。actualRuntime UNKNOWN，actual Rminus=[]、Rplus OPEN，没有新实际行、新 source 资格、当前原件检查或现实时钟。

## 前提分开：值支持、响应、完整 footprint

冻结 [catalogue](archive/CATALOGUE.json) 有31个独立 hashed premise IDs。具体义务来自固定 typed occurrence/receiver/arguments、declared carrier/offer/live owner 与 epoch、scoped no-interference、guard coverage、source order、primitive 正常响应 N、独立完整 projected footprint W、complete enclosing boundary clock C。

此处外部库、生命周期及响应事实的可用性由明确的 **conditional premise ledger** 表达，不是新外部证据，更不能以自报 available 为真实执行权。原 Stage80 笼统 standardResponses/completeProjectedFrame 与 old whole collect rule 不能直接当作该撤回视图的前提。具体 N:clear、W:clear ID 被标 WITHDRAWN；所有依赖它们的旧结果/完整 lower/frame 也不再参与新派生。保留独立已声明的 reset/load/nonclear 契约后，以实际进入的 source primitive 路径为支撑。若缺少真正独立、可复核的这些条件的来源，新的 retained complete/prefix 仍不得作为真实 source authority。

[离线派生](replay.mjs) 仅使用现有 Stage80 纯 symbolic operation/interpret/value/instantiate，对每个已进入 primitive 先检查依赖 ID，重新绑定该 admitted fragment 的局部 context/owner/epoch/location，再解释有序 tape。遇缺前提于该 primitive 首 OPEN，不能自动落入正常 suffix。解释器布尔前提是局部已 gate fragment 的条件 admission，不是整个源正常响应证明。由原 carrier/scope metadata 重算 original input pointRef；派生不读取旧 source completed rows 或原 whole collect result 来确立当前 target。新 viewRef、pointRef、prefixProofRef、relationRef 与原 source scope/physical identity 分开，原 refs 仅为 ancestry。

开放状态保留独立已证前缀，完整 target lower为空、upper OPEN；不从已知语法 receiver 推完整 may-write，不伪填 after/outcome/target clock，未到达的下一读取不运行。保持独立 offer 和 target completion 两不同问题；before selector 与 target monitor 亦分开。已有正常完成时才允许原目标观察。

## 实验结果（仅在保留独立条件成立时）

| source view | 点数 | 条件信息 |
|---|---:|---|
| 原 missing offer、底层 response OPEN | 152 | 原未供给、无 completion clock |
| ClearOrdered 首 OPEN | 104 | reset clock1 + load0/true guard；3个 reset events + 1个 READ；target clock null，无假 clear WRITE 或 final |
| 独立 nonclear conditional complete | 248 | 同一声明投影、正常 reset 和 nonclear return，target clock2 |

完整 source 前提基准下为104 clear+248 nonclear+152原 missing。单独撤 N:clear 或 W:clear 也各104首 OPEN；撤 load response 或 footprint →352 earlier OPEN（prefix1，不能推 guard）；撤完整 reset response/clock →352 reset OPEN（prefix null）；撤 return response →352 late OPEN（不能伪造 complete）。另对 blanket flags、以旧 bundled proof ID 替代、缺失 premise 分解和独立 entry offer 撤回作拒绝控制。共11个负对照，与 [冻结控制](archive/CONTROLS.json) 比较。

| 独立需求 | 新条件结果 |
|---|---|
| G1 admitted | UNKNOWN：72 clear opens、72 outside |
| G1 all-positive | UNSAT：192 nonclear BAD、72 clear opens、72 outside |
| G1 attempt slot0 | UNKNOWN：36 clear opens（prefix1）、36原 missing OPEN（prefix null） |
| G1 required slot0 | UNSAT：36 clear opens、36缺 required offer；后者不是实际 completed source failure |
| G2 local | UNKNOWN：56 PASS、32 clear opens、52 outside |
| G3 repeat | UNKNOWN：104 first OPEN 在 parent success 阶段之前、104 outside；不是 parent clock2 后的 continuation gap |

这说明目标 data support 与证明 support 不是同一个东西。原 state1 与state6 的slot0 同为 G2 的 b=0,e=1，原目标值同为false，但一个进入 clear，另一个不进入。撤回 N_clear/W_clear 后前者不能证明完成，哪怕 V 在入口已空；后者仍可在独立 nonclear 条件下证明。原固定目标 data support {b,e} 不足以表示变化后的证据状态，需 active branch 或等价 qualified proof-dependency 区分。不能从一个恒假 forbidden 推导已完成 source call，也不能从旧 empty endpoint 推断 clear 必然正常。

## 固定归档对照与使用

从仓库根目录执行：

    python3 -B experiments/wave-evidence-dependency/check.py

单个固定离线入口：先严格读取27个 [相对 byte pins](READ_PINS.sha256)，18个既有归档/source/tool/requirement 文件和9个本实验冻结材料；拒绝任意参数、不支持 optimized Python，regular file、路径及大小受限。调用固定 pure Node replay 一次，重派生 catalogue/view/controls 并要求 bytes 精确匹配冻结档案，不写回输出。然后以原 pure feedback monitor 的六项固定独立需求在精确 phase 上核对新结果，与独立 oracle 的每类 pointRef membership digest 比较。再次核对全部输入 pins，最终 [GOALS](archive/GOALS.json) 的 canonical bytes 必须一致。私有原型曾两次 deterministic replay：3024 point-goal checks，104 first-OPEN prefix 对照、248 retained nonclear state/outcome/clock 对旧冻结关系校准（旧 relation rows 仅末尾只读校准，不作为 derive 输入）。当前路径不测实际 wall-clock 或源程序性能。

[VIEW](archive/VIEW.json)、[CATALOGUE](archive/CATALOGUE.json)、[CONTROLS](archive/CONTROLS.json)、[GOALS](archive/GOALS.json)、[独立 oracle](archive/oracle-result.json) 保持各自最初封存的 bytes。独立 oracle [数学报告](archive/oracle-report.md)、原型[报告](archive/prototype-report.md)及[原型清单](archive/prototype-manifest.sha256)、[oracle 清单](archive/oracle-manifest.sha256) 也保持原字节。后两清单是原私有实验的完整 provenance（涵盖原脚本及当时独立路径 pins 的 hash），不是当前目录的可直接运行文件清单；原私有封存不变。这里仅将 replay 脚本改为 repo-relative 固定材料读取及 immutable output comparison，绝不重新封印期望答案。同时保留原方案的独立 oracle，而非将新代码的结果用作新 reference truth。

**未获得的 source authority**：真正接入当前 source 需要原 source owner 独立给出逐 primitive typed binding/response/完整 projected footprint、外部库及资源/alias/lifetime/frame 的条件证据分解；明确 B/E/N/W/J 与 clock、同 world 的 prefix/entry seam，并在这些证据撤回或替换时重新检查对应路径。同时必须分离由独立 source proof 证明的响应完整性与仅在数学域中声明的 ideal semantics。旧 whole collect proof 不能反向授权失去的 primitive；本实验不允许把条件前提 ledger 作为外部真实 qualification、实际控制权或新当前 provider。若未来真实环境假设范围改变，需独立 trace/关系 transport，不自动重用旧 source rows。既有 source owners、provider registry、Stage81 归档读出和其他 receipts 均保持原样。
