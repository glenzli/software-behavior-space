# 继续资格的有类型依赖证：支撑析取、撤回和局部再核

此为现有 certificate-dag 类型/方向性端口和核心规则的精化设计，针对 source→observation→同一 invocation continuation→terminal 的证据维护。未实现新的 proof cache/solver/owner，不运行源码、测试、当前 qualifier、native/Clang/Lean 或测时。Stage91 已归档 source/observation、Stage92 两个固定旧 cut，仅为例子的来源锚点；下文含明确的**合成**续接前提，绝非真实 Storybook 后续已获证。

## 1. 语义、证据与端口是三个层次

固定 $\sigma$：source/semantic version、初始与独立 carrier/branch roster、owner/epoch/world 和 occurrence、动作/控制/观察合同、phase/clock/target、完整允许的环境响应。记 $\mathcal H_\sigma$ 为声明的具体语义范围；已有 upper/lower、连续性和完整性证另明确，不能用目前枚举的样本当语义全集。

证据 view $I$ 只记录当前经独立核验有效的**正事实票**，例如：

- 某 source/typed operand/owner/epoch/lifetime 事实；
- 同一 entered observation 的值、定义性、确有缺字段 ABSENT；
- 同一细调用 prefix/continuation、ordered event、response/complete projected footprint、target clock；
- 独立 nonempty/initialized/required-offer/完整响应覆盖；
- 具有方向、typed scope 与相位兼容性的 transport/implication 证；
- 或已明确证明的否命题，例如“此守卫下某 branch 不可达”。否命题是另一有资格的正证据事实，不是没有收到某事实的证据。

这些票必须来自各自 source/semantic owner 的独立可核验事实或明确标注的 conditional premise；不接受自报哈希、某个旧结论字符串或未知原语作为新事实。票的 typed identity 包含作用域/相位/行为语义/来源绑定，内容和验收回执与定义本身分开。固定实际语义中相冲突的事实不能同为有效证；遇矛盾先隔离和复核，不能借逻辑爆炸发任意安全/反例。

节点判断写作 $\Gamma\vdash_\sigma P:k$（$k$ 是端口类型，$P$ 的 source/role/clock/量词等固定）。一个已获证数值、界、complete response、policy、lower witness、覆盖、source trace transport、最优性是不同 type。消费者的依赖是**实际消费的有类型投影** $\pi_{vu}$，不是其向上游读过哪些字段的猜测。可另有证明确认一个更强命题蕴含消费者真正需要的固定较弱类型命题（如界的方向）；若跨 $\sigma\ne\sigma'$ 则必须有具体适当 transport 单元，以及 source/phase/identity/clock/权限的兼容证明，不能把相等值、相等 byte hash 或同名引用当兼容性。所有影响本规则正确性的 guard/proof dependencies 均需列入；隐藏相关依赖未被记录时不适用本定理。

## 2. 有限支撑 DAG：析取候选证明，AND 每一事实

在固定语义与固定有限 proof catalogue 中，每节点 v 有零个或多个独立已核验的局部推导规则 $\mathcal A_v=\{A_{v,1},\dots,A_{v,m}\}$。每个规则在其完整 typed scope 下证明：

$$
 \left(\bigwedge_{u\in A_{v,j}}P_{vu}\right)\land K_{v,j}
       \Longrightarrow P_v ,
$$

其中 $P_{vu}$ 为该规则实际使用的 qualified input port（含 source/identity 和 proof kind），$K_{v,j}$ 定义其适用的证明条件，包括 coverage、scope compatibility、frozen source and conclusion schema、必要 clock/offer 等。所有会随 evidence view 改变的 $K$ 也必须是独立证据前提（可以作为 leaf 或较早的 DAG 节点），而不是检测“没有报错”。规则自身的 soundness 已验；父节点不能凭自己的结论反向授权一个被撤回的原语响应。依赖图有限无环，从前到后，不用同一节点或尚未证明的 SCC 互相作为 evidence。SCC 不变量须有独立 init/step/coverage 归纳证，然后作为原子证明票进入 DAG。

令 $V_v(I)\in\{0,1\}$ 表示此固定 catalogue 是否为该节点提供一份当前合格的 proof，**不是 $P_v$ 的真假**。对叶 $\ell$，$V_\ell(I)=[\ell\in I]$（其 exact typed/authority premises 已在入库时独立核验）。把所有适用条件作为前提后，
$$
 V_v(I)=\bigvee_j\;\bigwedge_{u\in A_{v,j}} V_u(I).
$$
这只在各个依赖项代表已通过类型/作用域/方向性要求的确切 port 时成立；若一份上游 proof 的较弱结论不够，必须为所需的投影/蕴含另立已核验证明节点，而非复用一个“真”位。禁止空 AND 假装完备覆盖：只有独立已有无前提的数学证明规则可空支撑，实际非空/coverage 标志仍需作为各自事实。空 OR 表示本目录没有支撑。

**定理1（相对于固定证明目录的完整性及单调性）。** 由拓扑次序归纳，若 $V_v(I)=1$，可以依所选 alternative 的所有合格输入及局部规则推出当前 typed $P_v$。反向，如果存在沿目录规则树的有限合格证明，该公式计算必为1；这是目录枚举的完备性，不是自由数学/程序命题的决策完备性。若同一 $\sigma$ 下 $I\subseteq I'$ 且两 view 的事实现时适用且一致，所有 $V_v(I)\le V_v(I')$；撤回事实的反向包含亦然。证明：叶显然，OR/AND 对正输入单调，归纳即可。$V=0$ 仍是 UNKNOWN/未获证，不能从正证明失效得其否命题或 BAD。

可将 $v$ 的最小叶支撑（在固定允许组合目录内）写为 antichain $S_v$：
- 叶 $S_\ell=\{\{\ell\}\}$；
- 内节点
$$
 S_v=\min_{\subseteq}\left\{
       \bigcup_{u\in A_{v,j}}D_u:
        j,\ D_u\in S_u\ \forall u\in A_{v,j}
                              \right\}.
$$
删除严格包含另一个已证支撑的集合。由分配律和归纳，$V_v(I)=1$ 当且仅当存在 $D\in S_v$ 使 $D\subseteq I$。这不是自动发现真正语义所需的所有事实，也不是现在已知 witness 最优化；它精确描述已有候选证明的可保持条件。完全展开可指数大：n 组每组两可替代事实，要求每组至少一项，共 $2^n$ 个最小支撑，DAG 只需 n 个 OR 和顶层 AND。保留 circuit 即可逐组判定，未必要展开 antichain。最小支撑也不代表采证成本/来源独立性自动充分，采证/动作权限和成本须另核。

### 局部维护中一个经常遗漏的区别

将旧精确 evidence leaf 的有效性撤回，并未改变其数学语义事实上可能成立；仍可保留原档案 $\Gamma\vdash P$ 的历史条件蕴含，不再当本次现时证明。若证据新版本独立证明同一个较弱 typed proposition，需要把它作为新的合格叶/规则重绑，而非因来源不同一概破坏数学事实或继续引用旧收据。如果 **实际声明可行行为集合、环境/权限、source semantics 或需求改变**，则语义索引 $\sigma$ 变了，旧 $I$ 与新 $I'$ 不能直接比较单调性；只有另证相应 universal trace inclusion、观察/钟保持或 lower coherent lift 等 transport 后，才有对应规则。旧语义宇宙下结论本来有效，也不能用历史证明替代新语义资格。

## 3. 局部失效与再核：比较消费端口而不只比 verdict

定义完整节点当前输出的端口元组 $Z_v$。至少区分：
- semantic port：已获证的 typed proposition、方向和 scope；
- 其有效 support/receipt identity（具体被选 alternative、输入证书 refs、authority chain）；
- 某个 exact witness/clock/ordered occurrence/branch membership；
- 独立的 coverage/target phase/nonempty/frontier。

如果只消费「当前有效的命题 $P$」而不依赖具体 witness，两个不同合格 alternative 可给同一个 semantic port；但证书的依赖引用仍须重新绑定到当前有效 receipt。若 consumer 要求具体 witness/prefix/journal/object lineage 或某 immutable proof hash，即使 $V_v$ 仍为1，换 support 或 witness 也可能改变 consumed input。一个 exact-value proof 不一定需要实际见证；一个存在 proof 或 universal proof 也不一定能推出具体 identity。把所有输出压成一个真位会错误保持下游资格。

**定理2（有限 DAG 的受影响锥）。** 固定有完整实际依赖声明的 DAG；各局部规则是对已核验 typed inputs/guard/rule version 的确定 checking 操作，允许在指定证明目录中选择任何有效替代（若输出要求稳定或有最优值另立选择合约）。记录上次每边 actual consumed projection 与当前 receipt binding。新 view 变化叶集合 $\Delta$（包含 source/phase/clock/coverage/transport validity、规则本身/其条件版本变动的明确节点），定义 $D(\Delta)$ 为该集合在反向依赖图中达到的全部消费者。其他节点实际消费的上游 relevant inputs 必相同；由 topo induction 可保持当前有效 semantic proofs。对受影响锥按 topo 重新核对本地输入：

- 若所有被消费的 typed projections、rule scope/condition 与旧完全一致或经已验方向性蕴含保持，保留语义推导；更新其当前 receipts，若关涉 witness 需相应 identity/重新验证。
- 若有 consumed projection 变化，检查 alternative clauses、scope/transport 和现时依赖，必要时重新核验规则；没有有效支撑则撤回该证（UNKNOWN）。
- 将输出变化的**实际消费投影**相应传播；若下游只消费稳定 semantic proposition 而不消费支持身份，规则算术不必重做，但当前证据指针仍需一致重绑。对于消费 exact evidence/witness 的边，只要其实际引用变了就不能因为主结果相同提前停止。

若依赖图本身编辑，另将每个发生依赖声明、规则或节点增删变化的 consumer/rule 节点标为变化种子，并在旧、新反向消费者边的并图上求影响锥（或证明种子和新索引已经完整覆盖所有失效消费者）；不能让刚删掉的边在失效传播中消失。对消失节点及其旧消费者撤回现时引用；新节点按当前拓扑验证。旧、新证明图各自仍须无环；并图只用于可达性标记，不作推导次序。

证明：不在反向可达锥的节点未依赖任何改变的 leaf/规则/条件；若一条祖先边变化未触达，这意味着声明依赖不完整，违反前提。对锥内节点归纳，每个输入仍为当前 valid proof，沿用规则输入完全符合旧已验规则或据当前重新检查，故输出成立；选中替代的证明引用和 witness 必须一致，不能使用失效 alternative 作 backing。每个作用域或内容变化若有隐含消费者，也须将其依赖列为明确边，而非由同值隐式缓存。它保证重新核验语义规则只需该实际影响锥（且上层若 projection 不变可不重新算），不承诺目录扫描/当前 proof qualification 免费或具体时间优势。此为现有 typed DAG 中 reverse-index 的拟用精确规则，不宣称已实现自动 proof cache。

### 完整响应名册是独立 dependent port

全称“所有声明 terminal 响应均好”的证需要独立初始化/nonempty、必要动作、目标 phase/clock、确切现在的 branch roster 与完整上覆盖，以及对 roster 每个被要求 member 的 proof。一个有效 cover token 必须绑定这一**完整**源/载体/角色身份和 proof of coverage，不只是旧成员数/hash。旧所有 per-member 依赖相同，也不保证没有新增 member：新的 branch 若未被覆盖，应撤回旧 all-cover 证、显式添加 uncovered requirement，旧 subset 的条件结果可按固定原 scope 保留。不存在“所有旧事实都没变，因此覆盖仍真”的推理。

分两种情况：
- 如果新 branch 只是同一真实语义内旧 upper 的已覆盖 finer split，必须独立证明完整 membership/partition、source trace 对应和旧 universal proof 限制（新成员不超旧受证域），才可复用旧判断。若旧 upper 本来不闭合，添加 branch 不是自动完成覆盖。若旧声称闭合却新实际 branch 不属于其上界，则旧 source adequacy 或证据有误，停用，不能硬解成普通单调细化。
- 如果 new branch 是新增真实允许行为/扩大的需求 carrier，语义宇宙不同。据此建立新 scope/coverage/proofs；旧 witness 是否还有效由保持其完整细行为/权限/钟的 transport 决定，旧 universal 要新上覆盖或证明新范围被旧好区覆盖。旧 relative positive conclusion 不自动适用于新增成员。

同启用的 owner/clock/view roster key 绑定有效 coverage；哪怕不同 source/phase 的每个返回字节恰相同，不证两份 roster 具有相同 continuation。空集合、未观察到的自发分支、缺现场数据都不能证明 source 已闭合。对实际 source UNKNOWN 的 metadata inspect（例如原现时影响目录）只给下一步核验/撤回计划；不能用内容 seal、工具 hash 或相等 byte identity 推真实 qualification。

## 4. 明确象征性维护例：观察证可保持，终态证可撤回或重发

已知 Stage91 controlled 144 次**条件输入赋值**中141 已见 settled+delete，3 pending（observation1 已完成、target ordinal null），原 observation protocol SAT，但 terminal-release 全称 UNKNOWN。以下仅构造一个两组 synthetic model：S 已见终态、P 精确已进入 gate 且 held true。假设独立研究者**另给**同一 world/invocation 的完整未来终态合同。这里不是 Storybook 已取得此合同。

固定语义 $\sigma$ 下，预置 typed leaves：
- Oobs 为同一完整第一观察的 phase/holder/effect/nonempty/cover 证；S 为已完成 S 组相同终态目标 true 证。
- B 为 P 独立 same invocation/owner/epoch/key/gate/time-origin binding；G 为合格的 p prefix/phase gate；
- E 为全部允许 delivery/resumption/完整终态覆盖及必要推进证，D 为匹配 $\iota$ 的 qualified finally delete/complete footprint，K 为 terminal role/该目标 clock/exit 证。
- A 为**独立核验的另一条完整同 P scope 的 terminal-good 必然性证**（含全部 continuation/complete coverage，非一个成功样例）；不能是旧 bundled source proof 偷偷依赖同一 D 的自封替代。A 的上游全部依赖已按其真实支撑列入 DAG；在这个纯合成例中这些依赖独立。
- F 为完整目标两组 roster 的独立 upper coverage（包括未完成候选）以及声明 nonempty/required-offer；F 本身不是两组皆已获证 terminal good。表中明确假设其资格不依赖 D/A，若真实 F 依赖撤回项则须同步失效。实际有新 branch 时，F 须撤回或重建。W 是一份具体 p terminal witness 的细身份 proof，依赖 G,E,D,K 与模型内 coherent lift，A 不一定提供该具体 witness。

定义 qualified nodes（AND/OR 是 proof availability，不是给程序加控制权）：
$$
 Q_P=B\land ((G\land E\land D\land K)\lor A),
 \qquad Q_{\rm all}=F\land S\land Q_P .
$$
观察协议仅消费 Oobs。另设具体 W 的 proof 合取（与左支撑和独立 witness binding 一致），以及独立 BAD proof 符号但本示例从未给出。对固定原语义各种 view 的**预期数学维护**：

| view/change | obs / S | Q_P / all-terminal | W 的原合成模型具体见证资格 | 理由 |
|---|---|---|---|---|
|全部票已获证（纯假设）|保持|证真 / SAT|有效|两条支撑均有效|
|撤 D，A 独立仍有效|保持|证真 / SAT|撤回|只可走 A，变了 receipt chain；原具体 W 不能随布尔结果保留|
|再撤 A|保持|UNKNOWN / UNKNOWN|撤回|P 无完整 support，不因此成为 BAD|
|出现新的合格独立 A'（仍同作用域）|保持|证真 / SAT|仍无旧 W|显式新增已核验 alternative / 新 receipt；存在/全称证不自动给旧 witness|
|A' 仅为 separately reset 另一 invocation 的同值终态|保持|仍 UNKNOWN|撤回|缺 B 对实际该 suffix 的 scope/role transport|
|允许新第三组 P'，原 F 不覆盖|旧观测仅原 scope|新整体须重核|新 scope 中视各自 transport|新语义或新 uncovered roster，不因旧 S/Q_P 的值不变保持全称|

A' 可以是新的 valid proof leaf 及已验规则（无依赖环），在同 $\sigma$ 下扩大目录备选支持不使其它已证事实失效；若有新语义，须以独立 transport 而非本表处理。“F” 中 nonempty 与 exact upper coverage 独立于 A，不能因为某已完成历史存在便认定 P 全体最终完成。若 W 的细 proof 包含失效的 D，则必须撤回；原 witness 可能真实存在，但现在未获证。以上任何 synthetic SAT 都不代表 Stage91 真续接/终止已证。

与 Stage92 的对应：在两个旧 exact cut records 中，before.offered/requestAfter/returned 等值与 liveProjection 差异是不同角色的陈述。若未来得到真实独立分解证明，entry/request-value proof 仅依保留下来的 retained roles/phase，可在撤 clear-record 的 live role qualification 后保持；旧 live/joint BAD 的资格和 witness 必须撤回到未知，不能凭缓存空 L 继续认定。这是假设有独立可核验分解的证据反事实，不从 Stage92 单份 bundled archive 自动取得该拆分。相同 M 的另一个 source/owner/phase/runtime view 不自动继承旧 entry frame 或 BAD；要独立新 proof 或合法 transport。

## 5. 可重用保存的最薄格式及边界

建议把既有 typed DAG 端口扩展使用在续接证时，独立记录：
1. Scope/claim ref：source/version、world/owner/epoch/occurrence、declared carrier/response roster、clock/phase/target/obs/control、量词和 role/proof type。
2. Typed required input refs/projections：包含 same-identity、directional entailment 或独立 transport 的 proof refs；rule ref/完整条件及各 alternative 支撑（每个支撑含所有必要 response/frame/lifetime/clock/cover）。
3. 当前 evidence state（qualified / withdrawn / unresolved）、独立实际 support certificate refs、semantic output 和具体 witness refs 分列；coverage carrier key、missing/uncovered branches、nonempty 与 known prefix/target clock 分列。
4. Reverse dependency links 与任何 roster/rule/source/authority identity 更新来源；retain/revoke/reassess receipts 分别给出旧/new 具体 scope、受影响消费项、有效替代与 unresolved obligations。撤回记录不是 source BAD，匹配旧 metadata 也不是已重验 source。未知不能通过 cycle 或旧全局 proof 倒推缺失原语。

现有 docs/certificate-dag.md 已有 typed ports、方向性蕴含和局部 DAG proof，以及完整名册贡献索引；本札记只补 alternative-support 的证据 view 演算、消费 port 变更与 coverage roster 的精确 continuation 边界。与 docs/response-evidence-refinement.md 的固定语义上下界单调性、Stage83 明确独立 conditional leaves、Stage91/92 phase/readout 的 scope 限制相容，不声称自动挖掘 proof dependencies 或新 solver/metadata auto-reissue。未执行任何新实验或实际验证。所有 actual runtime/source authority 保持原边界；对未取得额外真实 continuation 证的模型仍 OPEN。
