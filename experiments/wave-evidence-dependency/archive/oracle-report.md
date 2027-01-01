# 同一源的局部资格撤回：ClearOrdered response/frame 不再获证

私有证据反事实，不是源码突变或产品错误。固定 Stage72 504点、Stage73 six goals、Stage80 ordered tapes。保持 AST/source bytes、typed receiver/owner/epoch/declared entry、独立 offer、reset completion、load/guard、empty/return 的可用证明及其他独立 frame 前提；仅撤掉 ClearOrdered 正常响应与 projected footprint 资格，以及依赖它的全路径结果/整体 frame 证。未运行 source/current checker/native/应用，未修改共享文件。旧完整 clear 行仅作已验证档案对照，不得利用它重新授权撤回的 primitive。

## 1. 精确 proof-support 不等于 data support

固定 declared points x，每个 source occurrence/context 的 primitive i 需要相互独立的证明义务：
- B_i typed source occurrence、稳定 owner/location/epoch、receiver/type/arguments、source order/guard binding；
- E_i 实际进入该 primitive 的条件、live occurrence、输入/状态域和 authority；grammar 不单独证明 offer；
- N_i 条件投影下 response roster（normal / raise / timeout / reject / OPEN）、具体正常响应、边界时钟；只有已资格化正常后继才 fallthrough；
- W_i 完整 projected footprint/may-write、frame、alias/ownership/reentry/外部干扰、下游读的 preserved domain；不是 lexical access 或 physical footprint；
- J_i 有序 source event/decorated value/occurrence provenance；净状态不变仍保留源事件。

完整路径的 proof-support 是实际依赖证书的合取；有独立替代证明可使用 OR-of-AND，不能从已被部分撤回的旧完整结果逆获取 missing primitive authority。相比 Stage80 的整体 serialNoInterference/completeProjectedFrame/standardResponses/lifetimeAliasRetained flags，需要每原子/分支实际 proof IDs，而非让一个局部缺证消灭完全未执行它的路径。具体依赖：

| primitive | 独立 proof-support（本固定 scope） | data/goal support |
|---|---|---|
| caller guard＋optional reset enclosing completion | archived reviewed caller text, engaged live slot/n=occupied>0, same owner lifetime/no wrap, qualified fetch_sub/optional.reset exactly once normal, release complete frame及 slot absent | e,n,i；不读 n_after 仍需 reset proof |
| LoadSC＋GuardEqualZero | same atomic receiver/order, successful read, scoped no interference between reset and load, current SSA r=N−1、guard coverage | r 或 o=[N=1] |
| ClearOrdered，仅 zero | same retired field/qualified ordered vector, normal response + complete projected write/frame, retained A/B/control-block/no reentry/no last-owner/resource；表达式发生本身保留 | G2 initial empty 或 cleared membership 可能不含新值 atom，不能删 N_clear/W_clear/J_clear |
| ReadEmpty | 相应 branch 当前 store / same field、标准 empty normal response/frame | isEmpty(Empty) 或 isEmpty(V)；不能在 predecessor OPEN 后使用旧 V |
| NormalReturn | 实际 normal bool register、source control、method completion clock | bool/常量，不提供外部新继续行为 |

原 global assumption 包含显式 whole collect rule（whole ordered vector clears only if n=0...）。本撤回必须从可用 premises 中排除这一断言及旧 zero branch scalarIR/old pair outcomes/role maps/closed relation 等支撑，不得以 blanket complete frame 的同义断言取回。保留独立外部 no-interference、retained control-block、reset/load scoped frame。若另有真正独立 clear proof，可在新检查后恢复，不属本次简单撤回。信息撤回不表示实际源码有错误或 clear 不正常。

**scope 限制**：旧 Stage72 relationRef/scopeRef 含完整 collect premise，不能无证明直接 reuse 旧 reset/nonclear rows 作为新 lower，也不能改旧 status。新的 partial view 必须验保留 reset/guard/nonclear proof 的独立支撑和 same-world exact seam，旧 refs 仅作 lineage。如果缺少 proof decomposition，这些 prefix/complete 仍须 OPEN，以下数量只是在独立保留证明成立时的验收 oracle。Stage80 尚继承整体 normal/frame flags，不声称已实现细粒度 withdrawal calculus。

## 2. 精确路径与时钟

同一 declared n/e/b/i carrier、前述独立保留前提下：
- e=false：原152点 offer=false，底层 OPEN，Rminus=[]，无 completion/事件；不能新增虚假拒绝。要求 mandatory offer 可由独立缺供给反证，不是 completed source failure。
- e=true,n=2：248 nonclear。reset→load(r=1)→no clear→ReadEmpty(same V)→normal return。qualified guard 排除 clear，complete response/frame 不依赖 ClearOrdered。可重派生同一 full projected transfer+ordered effects/clock2，248 exact conditional pair，不是实际运行。
- e=true,n=1：104 clear。reset→load(r=0)→guard true→首未资格化 primitive 的 call entry。保留独立 reset completed clock1，前缀3 reset events+1 atomic READ、true guard binding（不是新增 journal event）。firstOpen 源 anchor 6e7de2a963e1c38a1d0359e1d912e3e4463b8d165e5fd92b15972ae587dd0de0。不能确认 clear WRITE、其 after-state/footprint/正常返回，不能进入后续 ReadEmpty/Return。target completedClock=null，whole after/outcome/terminal journal null，qualified prefix retained。完整目标 Rminus=[]、Rplus OPEN/unclosed。不能以旧已证 Empty 或“本来就空”填完成，无实际 failure/exception witness。

若独立 N_i 与完整 W_i/typed transfer 获证，则 normal compose（异常若另获证按自己的 terminal transfer/clock）；仅有 N_i/某值而缺 footprint，只能在独立受保护 port 上签约束，known complete may-write upper 才可 upper havoc 受影响项且保留响应/迹覆盖；正常 primitive completion 不等于 whole method clock。仅有 W_i 无 response coverage，不发假 normal completion/lower，可能有独立 response 上界 slice。本例 N_clear 与 W_clear 同时撤回，单凭词法 retired receiver 不建立有界 may-write，whole target 诚实 OPEN。即使 predicate 恒 false，未证 target completion 仍 OPEN。

若固定同一 underlying declared R，仅撤信息且有 trace transport，则 R−_new⊆R−_old⊆R⊆R+_old⊆R+_new；本例是反事实证据视图，不说真实语义改变。若实际放宽作用域中的前提（例如允许 reentry），可能 worlds 也变化，不直接套同 R 链，需独立 trace/关系映射。新的证据视图绑定 usable/withdrawn premises、derivation/schema/version/qualification ref，原 source bytes/declared target/pointRefs/sourceRef/owner/epoch/state labels 仅作 lineage，不把新 scope 伪装旧完整资格。实际 Rminus=[]/Rplus OPEN 不变。

## 3. 六独立需求的精确 oracle

只读 check.py 从原 prestate/offer 与独立 request 的确切语法决定新分类，另对比未撤回原冻结报告逐点分类/clock/prefix。504×6=3024 original label checks，完整目录、旧 guard/bridge 对照。没有调用原 monitor/source/native checker。RESULT.json 保留各新类别 membership hashes、104 clear first-open 的旧 prefix lineage 与时钟预期（旧源 suffix 只作校准、不用于派发新 proof）。

| 需求 | NOT_SELECTED | 保留已完整 | 新 clear OPEN (prefix1,target null) | 原 missing/outside | 条件状态 |
|---|---:|---:|---:|---|---|
| G1 admitted |360|0|72|72 outside|UNKNOWN|
| G1 all-positive |168|192 BAD nonclear|72|72 outside|UNSAT|
| G1 attempt slot0 |432|0|36|36 original missing-attempt OPEN，prefix null|UNKNOWN|
| G1 required slot0 |432|0|36|36 missing required offer，prefix null|UNSAT|
| G2 local b=false |364|56 PASS nonclear|32|52 outside|UNKNOWN|
| G3 repeat after success n1 |296|0|104|104 outside|UNKNOWN|

G1 positive 192 bad仍由 n2,b=true 的已保留 nonclear 完整条件关系支持，不称实际故障。G1 required 缺 offer 反证仍成立，与 clear response OPEN / actual attempted failure 区分。G3 的104在原 parent 成功完成前即 OPEN，不能标 repeat seam OPEN_CONTINUATION（parent clock2 未获证），更不进入额外 collect 最终 predicate；只有 reset prefix1。

G2 的32个 n1,b=false,e=true 原 Empty→Empty、return true、独立目标常假，仍调用 clear，撤回响应/footprint 后不能证明 whole pair completion。另56个 n2,b=false,e=true 不进入 clear，独立 nonclear frame 中 final Empty，仍 PASS。最小实际反例 state1 slot0 V=[] n1 vs state6 slot0 V=[] n2：G2 同 b=false、e=true、相同原 target false/return/emptiness，前者依赖 N_clear/W_clear，后者不依赖；撤回后前者 OPEN、后者 PASS。故固定 G2 的 data support {b,e} 不足以表示该动态 proof-status；需要 o/active-branch dependency 或等价认证标签（不是数据值多读一次的泛化要求）。原 goal residual 恒 false 只在 independently qualified completion 上成立，不能继续旧全称完成声明。source/observation/target admission 先于 monitor；基于 active path dependency 可局部重派生、不逐点重新运行 monitor。

## 4. 最小可实施验证门槛（拟 Stage82/83）

在已有 generated primitive tape 上增添 per-occurrence responseProofRef、projectedFootprintProofRef、availability/framePremiseRefs、entry/seam/clock proof refs。绑定 AST scope/rule refs 与独立证据，不能接收自报布尔值取得 authority。归档 parent 完整证只校准、引用 ancestry；新局部 receipt 明确 admitted premises 与 withdrawn IDs，各 path composition 只由满足仍有效 proof IDs 的 qualified dependencies 取得。未进入分支不被其 missing proof 强制 OPEN，也不能由 terminal data constant 伪发 complete。保留 firstOpen source anchor/合格前缀/membership，而不是先填 after/response/clock。若原 owner 只提供 bundled certificate 无足够独立分解，不假装可切开证明，保留 OPEN 或独立重新资格化 decomposition。旧 owner/proof/requirement 不变，新 view 另版。

必须拒绝：(i) 一刀切 global standardResponses=false 抹掉248非 clear 与 reset prefix（如果独立外部证明已明确保留）；(ii) 从旧完整 clear row、old scalar、finalB=false或 initially empty 重获 target completion；(iii) 用新的 metadata/source group 冒充旧完整 scope/row ref authority。Additional controls：load frame/alias 被撤回→guard不再能由 entry n 确定，可能更早 OPEN；reset completion自身被撤回→不声称 prefix1；原 missing slot点依旧 OPEN。无新增 solver、真实应用评估、实际故障或性能指标。
