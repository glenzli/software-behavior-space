# Storybook 单次观察与原 Promise 完成分离（固定归档实验计划）

仅固定 Stage27 已资格化的历史 source cut、条件数学 response roster 和当时控制夹具观察。不是重新执行实际源码、原 VM fixture、parser、source checker、当前程序、native/Clang/Lean，亦非新 liveness/timeout/probe 控制。没有 actual site reachability、生产 Promise 或全应用保证。当前只有读取既有归档、独立静态 arithmetic oracle，未执行测试。等待审查后才实施。

## 1. 精确来源与独立选定域

- `experiments/closure/receipts/book2.json` SHA `e23c99d0ef6d2e332fc5de0443f7c15b8fb00e0d9632e321ca338e3ea6a83113`, seal `b401cbbe3801a3135d49158ff4faf6bc86d0ca68901cd96039a69e4c17d8a567`, authority `CONDITIONAL_ON_CUT`, actual/source live UNKNOWN。真实历史 Storybook path `app/src/components/studio/useIllustrationQueue.ts`, Git revision9e3353d39418f1577248dfe74d986099ebd4e16f, archived sourceSHA c9d93aa7c5fb32ca10fa59034d977f6964ad77ceee0ac772d58ddc5994fa1e50, source blob9d3ec6cd19b918790cc14124407c6bd29838075d。既有 typed/lexical source qualification 已绑定 outer promote 916–927 (9b604b4c…), key helper271–273 (a0eac630…), add919, await921–923, finally delete925；本次只读该 receipt，**不读取或验证新的真实 source bytes/Git**。现场资格仍 UNKNOWN。
- `ir.callers.sites` direct lexical site1171 column17 SHA 0730772c…，evidence ABSENT, `automatic=true`, 无 optional isCurrent callback。调用者 reachability 明确 UNKNOWN。研究者额外选定**空闲键入口** `busy=false`，并非源码证明真实该 caller 永远 free。固定 `automatic=true,hasCurrent=false,busy=false` 条件，维持所有其它未读轴原始声明：mounted/enabled/invalidated 三 bit、current yes/no/throw（此 site不调用，仍保留原 declared assignments）、translate ok/throw、delivery pending/fulfill/reject，144个赋值，非实际调用次数/概率。
- 选择 `controlled` 原 table（标准 native Set/普通不可变记录/同一 key/无其它写入、翻译可 throw、**一次回调的 controlled stub**、私有 gate三种观测结果、排除 host fault）。该 authority 不替代实际外部实现；site ABSENT 也没有证明实际调用可达或实际 callback 次数。7个原守卫 slot indexes0,11,12,13,14,15,22，权重36,18,3,3,3,9,72。可见类5种，守卫与完整 assignment identity 仍分别保留（不能把3个 veto slots、相同结果参数或同一 input 再观测作为同一细行为/物理 witness）。
- `experiments/closure/evidence.json` SHA `fcaab0b3297a61636449ceb6b98fd550e2db5ca2a2039d0ade07349801ffc672`, seal `92755fd4e4a1222f4e22838164b9211c7e537bf071a6c1d8528ce1bc9811bf30`. 之前 Stage27 `native.mjs` 使用 isolated fresh context、已 pin source slices 和 controlled injected stub，**不是调用实际 public site**。同 entry guard的 archive records11,12,13,14,15,25（五个不同输入，其中15与25同一输入但不同 archive record index；无物理重复 occurrence identity 证明），仅 exact fixture input/observation 与声明 assignment 对照。原 row0/22 的代表记录 `automatic=false`，不可称为 auto site 的实测；其条件数学守卫资格覆盖本 scope，不是历史观察权。其余未匹配皆 source-conditional，不能说实际 observed assignments 144。

## 2. 观察完成和原 Promise 终态是两个目标

既有 `src/closure/project.mjs:project` 接受已 verified rows + guard，`sbs.design/1` 公共 action **observe**，同一程序 option，所有 possible observable response 由环境选。守卫不是 selector 对 future delivery 的控制。`project` 去重为5个可见分支、phase `settled` 或 `suspended`。原 `outcome.kind='return'` 对 pending 标的是**观察命令**返回，该原 Promise 尚未 settle；不得将这个字面 kind 当源码 RETURN/Promise fulfillment。

在新实验 **原 observation contract/clock 保持**：144个 `gap=null` 已分类、同一次边界观察 ordinal1。对原 Promise，settled141点在该观察时已见终态和删除；pending3点在私有 gate suspended、held true、无 delete，故终态目标尚未进入。仅观察钟已完成，`terminalObservationOrdinal=1` 对已见终态，pending null；不提供独立 Promise completion clock 或 actual elapsed time（独立完整调用时钟/未来 seam 资格未获证）。`pending` **不是** unknown observation 或 transport error；请求同一 invocation 的未来 terminal constraint 时是 `OPEN_CONTINUATION`，已知观察 ordinal1、当前 prefix exact，未知目标 ordinal。`SOURCE_OPEN`（如 opaque-invoke）则连完整 observation 也未获资格，两者不能混。

原 native records12(pending),13(fulfill),14(reject) 即使输入除了 delivery 完全相同、后两者事件前缀和 record12 相同并多 delete，也属于分别 reset 的 fixture contexts；真实 job/owner/key/epoch/Promise/gate occurrence 身份未跨记录连续绑定。`native.mjs` pending 分支在返回前做内部 cleanup drain（源码可见 gate.resolve/await/held assert），但该 returned historical record **只有 pending 前缀**，没有 post-drain terminal+ordered journal/clock/同一 world binding 的独立证据。不能把 13/14 附为12 的实际继续运行，也不能从测试夹具内部断言构造新 history。所缺的是复用同一细响应的 continuation qualification；需要另立同 world held owner/key/gate occurrence/target exit/response/合法 later environment 的证据。没有 fairness/deadline，原目标未获证；不以有限观察 cutoff 推原 Promise 永不完成，也不声称已经完成。

## 3. 同一源下三项独立需求（已冻结语法）

全部需求采用已有纯 `src.feedback.monitor.evaluate`，不导入新谓词语言。

1. `observation-hold-protocol`：本次 fixed observation 若 pending，则 phase suspended、held true、gate event 已出现且 delete 尚未出现；若 settled，则非 pending、phase settled、held false、delete event 已出现。这同时核查旧源状态和有序事件发生（不宣称实际写次数或外部效果），比仅“观察时总 free”稳妥。条件144 PASS/SAT。
2. `must-be-settled-at-observation`：forbidden `afterPrefix.phase == suspended`（独立要求第一次观察已 settle，**不是** eventual liveness）。native反例3个 pending assignments、141 PASS，UNSAT。即使 `outcome.kind='return'` 也不能说目标已完成。两项 observation-only 可以复用现有 `src.compatibility.certificate.issue` `sbs.design/1` + 原 `sbs.evaluate/1`, `H=1`, `initial=['free'],actions=['observe'], unit='action'`, **不使用 `--source`**，分别判同样 SAT/UNSAT（源 scope/guard 并未改变）。精确 assignment-level native readout 用于保存细身份/权重，old 5 visible class solver只证条件普遍性，不把 5 当分母144或历史数量。
3. `all-terminal-release-targets`：每个声明输入请求同一原 invocation 完成后的 release；独立 forbidden 为 `not(and(not held, contains(events,delete)))`，**仅在已见原 Promise settled** 的目标相位读取（本次受限数学观测）。141 PASS；3 pending source observations `OPEN_CONTINUATION` target ordinal null，UNKNOWN（不仅是条件安全于已进入141点，也不能把未知目标丢掉以获全域 SAT）。这里不把 `project` 中 suspended state `enabled=[]` 误解释为实际死锁；它仅表示一期 observation horizon。OPAQUE source见下。旧 `compatibility` 本就没有 future terminal ordering authority，因此不能给此 goal 填新的 graph 边或强行让旧 solver 对 pending conclude。使用相位门控 + 已有 native monitor 对已入者；有限全称汇总只是 `known BAD⇒UNSAT, all admitted complete PASS⇒SAT, residual OPEN⇒UNKNOWN`，并不造新 solver/源 interpreter。不能以等待超时未知伪造坏完成。

另保留 source contract 变更控制：`opaque-current` 同 guard的 rows0,6,7,8,9,10,12 在144 assignments 观测相同（没有 current callback），但 mode/contractRef 不同且 receipt scope不自动互换。`opaque-invoke` row0 72 assignment在 reached `invoke` 就停，独立 table gap=`invoke`, events has/add/t.stale/invoke；row1 72 translate-error 有完整 release观察。由现有 `project` 必须拒绝 `OPEN_RESPONSE_SET`，不得从 controlled rows 给这些72 OPEN 添 callback/pending/settled/readout。无需追加该 mode 的 terminal solver；用于上游 authority negative。这里不增加真实 source qualification 或条件外部 response evidence。

## 4. 最小复用协议与独立 oracle

将来只需固定 **repo-relative archive bridge** + 小 phase-readout checker + frozen oracle/report，不修改旧 owner/registry/app。

- 固定 receipt/evidence SHA、seal、IR、sourceReceipt/lexical site/contract pin、旧 `doc.tools` 和 `evidence.tools`（相对路径仅固定 owner、source source-proof bytes；不跟随任意动态路径），先后校验 exact。调用已有 `src/closure/certificate.mjs:check(doc.ir,doc)`（它校验 archived IR/partition/contract、`verify` 独立 1,152 点全覆盖、原工具摘要和 exact response rows，**不调用** `scripts/closure.mjs`、`source.original`/`extract`/`native`/`--live`）。固定 direct `project(ir,contract,rows,{busy:false,automatic:true,hasCurrent:false})`，要求一个 `observe` public action/一程序 option、free initial，得到5 distinct visible branches，所有 environment branch coverage 保留。
- 以 existing verified guarded rows+contract.domains 进行精确7 slots/144 inputs 的 finite roster join，断言每个完整 assignment 恰好匹配一个 guard row、每一 row 输出与 `project` 的 exact visible `phase/held/result/events` 唯一分支一致、native branch.kind 保留原 observation 语义（不生成新的源行为或 parser）。保留 `scopeRef`（source receipt+typed/lexical site1171+independent scope guard+clock/contract）；每 slot `responseSlotRef` 固定 original rowIndex+rowRef；每 assignment `assignmentRef` 固定 full typed input incl unread axes；visibleClassRef 和 conditionalObservationRef 分别绑定 exact projected response 与共同 scope/input/slot。即使相同 visible result 也不丢这层细 provenance。原 outer PROMISE qualification 只从 receipt 限定的 suspension/settlement observation 合同判是否达到 terminal；没有新的 source stage/time/event 或跨世界拼接。和历史记录仅 input/observation/receipt 匹配，不授予 actual source role/terminal authority。
- Native pure `monitor.evaluate` 在 observed/terminal 各自已资格域；完整表达式先按现有 grammar/role 支持验证，非 terminal 不执行 terminal predicate。和旧 projection/native solver 的两项 observation truth 一致，校准 exact assignment counts+response identities。最终保留原 observation kind/phase 与 target phase status、known observation ordinal、terminal observed ordinal(或 null)、first OPEN reason、动态 fixture id separate、实际 runtime UNKNOWN。检测 scope/contract/role漂移时拒绝；不接受 caller 自带 arbitrary AST/source/monitor code或 selfseal evidence。
- **独立 expected already sealed** `EXPECTED.json` SHA `efe74220dbcc95f515e1de71a015d7df74ae405fa537893d3b4a7b6b2aca9f61`, `SUMMARY.json` SHA `d32adc1e71b6bb5696b554b8ca0548bdd9fd15809cad255843aaab7e37c7fbbe`. 由 exact old Stage27 receipt/caller records 和手工独立 restricted guard arithmetic（translate throw -> release error；否则 not mounted or not enabled or invalidated -> veto release；否则三 delivery 观测）静态计算144 assignment IDs、slot guards/weights、visible memberships、actual events+phase 期望、三要求逐点标签、historical six record identities和 mode contrast。未调用 native monitor/solver/project/check、未实际源码，future checker先独立生成/判断，再读 frozen expected canonical equality。独立期望中的 `observation.kind='return'` 保留旧 projection 标签仅供对照，**不推 Promise 终态**。Scope new digest dc3c2a3a254f548a77be660540fea7f84b0daf2dbfe1754e2d4cf5cdacc99483 是声明 archive experiment identity，不是 source qualifier 重新发证。

| 原 row index / visible | weight | observation complete | 原 terminal reached at cut |
|---|---:|---|---|
| 0,11,15 veto |36+18+9=63| yes | yes |
| 12 pending |3| yes | no / OPEN_CONTINUATION |
| 13 success |3| yes | yes |
| 14 delivery-error |3| yes | yes |
| 22 translation-error |72| yes | yes |

## 5. 负控及实际边界

拒绝：pending observation `kind=return` 促成伪 Promise terminal；把 history12 pending 与13或14 separately reset 组成同一-world continuation；以 row0/22 其它 entry 代表为 site1171 auto 历史证据；丢 guard slot/未读坐标赋值后权重漂移或跨 slot witness merge；同 sourceSHA但 site1333/1366/contract mode改变仍复用旧 scope；opaque-invoke 72 source OPEN 借用 controlled 结论/虚造 gate；任意 source/receipt/IR/qualifier/工具 bytes drift。所有 stale 或不合格证据 fail-closed，未知保留。没有真实 runtime/source/actualRows 增量、外部 effect/retry/timeout/fairness 或实际 caller reachability claims，未测性能。

等待 root 和独立审阅者审核后再私有实现，仅后续明确 focused slot 可一次数学 offline check。
