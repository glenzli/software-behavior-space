# 当前 Wave 固定两步关系：显式选用需求相对投影（阶段76）

这是[原 Wave 两步源资格与需求 owner](assessment-wave-pair.md)的独立、可选择的计算路径，不新增 provider，不改变原 `scripts/sbs_current.py assess/verify` 的默认需求、完整状态或证明格式。原证明仍由原 owner 复验。当前路径只消费 CPP_CURRENT_WAVE_SERIAL_PAIR 的固定当前 header/test 字节和已有外部阶段72源资格；不扩大维护、变更源码再发、应用实际执行或任意多步 caller。

## 使用

采用原源资格文件（若需要重新取得，仍用原 `sbs_current.py qualify`）。一次最多 16 个独立需求，共用**一次**原源资格 recheck 和一次基本投影证书：

```sh
python3 -B scripts/wave_pair_projection.py assess \
  --workspace /明确允许的/wave \
  --qualification experiments/raii-release/receipts/proof.json \
  --request experiments/assessment-wave-projection/requests/full.json \
  --proof > /tmp/wave-projection-proof.json

python3 -B scripts/wave_pair_projection.py verify \
  --workspace /明确允许的/wave \
  --qualification experiments/raii-release/receipts/proof.json \
  --request experiments/assessment-wave-projection/requests/full.json \
  --proof /tmp/wave-projection-proof.json
```

另有 `requests/weighted.json`：选择明确的 WEIGHTED 输出格式。省略 assess 的 `--proof` 只输出简明回查摘要；若要保留证书/原点详情或 verify，必须保存完整新 `--proof` JSON。FULL/WEIGHTED 是明确不同的请求，不互换，也不能用旧 `sbs_current.py verify` 验证新格式。反之，原 Stage73 proof 也不进入本 verifier。

请求格式 `sbs.assessment-wave-goal-projection-request/1`。固定 provider、原 qualificationRequest、evidenceMode、1–16 个 `{id, projection, requirement}`，各 requirement 仍是完整、独立的原 Stage73 需求结构（goal/where/forbidden/slots/clock/observation/role/additionalCollects）。ID 和投影+需求身份不得重复。请求上限 262,144 bytes；本新证明上限 16,777,216 bytes，仍用原外部资格限额 8,388,608 bytes。不接受任意程序、外部证书或注册名。读取严格 JSON（整数，不接受重复键、float 或非有限值）。

- `BASE_SCALAR`：下述独立精确标量读取和空性比较。
- `SELECTED_FINAL_RETIRED_LITERAL`：已有 entered、完整两步终端 final.retired 与非空 list 字面量的单一严格 eq/ne（支持反操作数顺序），独立选中后按需要细分原点成员。
- 不支持的读产生该需求 `REFINEMENT_REQUIRED`，包含 phase/read 或限定原因，**无 primary verdict**。同事务中其他需求继续；不是将不支持的读直接判成假、坏、未知或在代表上猜测。可使用原完整状态 owner 另行评估本范围内更复杂的旧谓词。本入口不会自动调用旧逐点 evaluator 来伪造减少后的 monitor 次数。额外新域资格仍需独立建立。

## 资格与精确类

原 owner 检查固定 descriptor / 当前允许 workspace / 源文件向量 / 原外部资格 / 同 owner epoch / 语义、工具与 source-seal；原 checker 静态一次，不执行应用、不启动 C++ 编译器、不合成实际 caller。该事务内自行建立基本投影证书，不直接接收候选证书、用户指定 class 或 wire 中自称 checked 的关系。两端对源字节、资格文件和工具 pin 再绑定；候选 proof 只用于最终确定性 canonical 对照，verify 同样从原独立 checker 重新产生自己的证书。

完整点 504=252×2，已准入完整 pair 352，exact fixture guard false 而动作 OPEN 152。投影用 (b=[retired非空],o=[readers=1],e=[请求槽engaged],i=slot)，从双槽 carrier 独立核对所有原点的 (n=e+[o\ne e])。16 类带请求标签；8类忽略标签时成立，但仍保留槽权重及每点不同身份。已完成域：中/末 readers=n−1、中 retired 非空=b、collect return=\(\neg b\vee o\)、末 retired 非空=b∧¬o、clear expression count=int(o)、clock=2。底层 OPEN 的点不代入完成 formula。N 是 active null，不等于 absent X。全目录的资格及这些投影等式必须重新检验；不是用已有要求输出找类。

在 where 和 forbidden 各自实际允许的读角色上，精确重写为标量后使用已有 monitor evaluator：before.readers、params.slot、完整 middle/final.readers、outcome 的 bool value/kind/type、releaseOutcome 固定 kind/type/null marker、clear expression count 和完整 clock。仅 before/middle/final.retired 的精确 eq/ne 对 [] 可由非空位替代。严格 JSON 类型、ordered AND 的 unknown-stop、eager array 参数仍走原相同 evaluator。不构造伪造 list、对象、身份、日志、下一步、真实读权限。基础版保守拒绝不支持的语法，即使可能短路不读；但若原语义根本没有进入完整目标（重复 collect 最终/未选/未 offer），不额外要求未执行 forbidden 的资格。

每个独立阶段先以实际需要的标量参数元组组块，再在每个组块计算一次监视器，按原真实成员权重确定所选点与分类。先做 where；只在原 owner 确实执行 forbidden 的完整目标上进入下一阶段。REPEATED_COLLECT_AFTER_SUCCESS 的下一 seam 仍 OPEN，不用两步 prefix 偷代最终谓词。三个原关于 admitted、required offer、attempt 的不同量化严格保留。缺必需 offer 是确切反证，不是已完成调用。新观察的狭窄局部细化只读达到的、条件已资格化终端 final list，依同一字面量 equality 致分；可由旧 empty 证书直接判非空字面量不等时不再做额外 list 身份比较。该新原子核对成本单列，不能视为免费或通用未来身份权限。

## 输出、校验与界限

- FULL：旧 owner result 字段（完整原 pointRef、before、offer、真实装饰引用、条件 knownBad witnesses 和原 frontier/gaps、原顺序）按原始点目录恢复；投影类计算阶段不重复逐点 predicate。旧 Stage73 原证书 envelope 不改，新 proof 不是旧格式。原始精确目录与已知/未知边界不丢失。
- WEIGHTED：精确条件 primaryStatus、各分类权重、selection/certified-domain/完整计数、witness/gap 数量、bad/gap class keys；点成员由基本证书及对应局部观察证书回查。局部证书替换指定基本类的成员分割，未选类由原证书保持；可重建同一504点覆盖。**不**展开原逐点 witness/detail，不能用该视图代替原详细 witness，在需要时请求 FULL。每类读取/投影参数与签名、各成员权重及完整/未知时钟同时记入新 readout。没有把精确点身份变成代表。
- 证明绑定原完整请求、来源/资格/independent checker/工具/source/clock/owner/epoch/seam、外部证据 byte hash、源关系 ref、基本证书及每项需新增的局部证书。每次公开 assess/verify 都执行一次已存在的独立静态源资格；不持久信任跨事务旧证书、自封印、字节相同或结果摘要。verify 完整重放，非签名权限。
- 真实 test、production callback、最后 owner 析构、跨后续 collect/其它 action 的 seam、真实运行仍 UNKNOWN/OPEN。此处只证明固定 retained-owner 串行两步声明载体的指定读出，不是整个 C++ 程序、任意 finite/infinite horizon/行为 equivalence 或 runtime benchmark。源资格原范围与任何原 checker/monitor 不变。

示例的 archive-check 是从固定、既有已核验 Stage73 qualifier 回执及精确旧源码记录做轻量重放，并通过 mock 只检查路由调用次数和同一事务接口；它本身不声称又执行了当前静态源检查。真公开入口仍要求实际原 checker。见[验收与工作量](../experiments/assessment-wave-projection/REPORT.md)。
