# 固定 Wave 两步联合有序观察（阶段79）

[阶段76需求相对投影](assessment-wave-projection.md)保留，原 BASE_SCALAR 不因本轮变成任意数组、dynamic read 或跨新时间窗口的观察器。本轮在同一个已资格化的 Stage72 retained-owner 串行完整 reset→collect 两步作用域，增加两个明确版本的终端观察原子。它们依赖原 source qualifier 的**完整、有序**状态关系，不能只从空性 bit 求出，也不是独立前后边际的乘积。

## 使用与证据格式

从仓库根目录显式选用本窄版本，不新增 provider、修改旧 scripts/sbs_current.py、旧 wave_pair_projection.py 或原证书依赖：

    python3 -B -m src.assessment.wave_goal_projection.joint assess --workspace /明确允许的/wave --qualification experiments/raii-release/receipts/proof.json --request experiments/assessment-wave-joint/requests/weighted.json --proof > /tmp/wave-joint-proof.json

    python3 -B -m src.assessment.wave_goal_projection.joint verify --workspace /明确允许的/wave --qualification experiments/raii-release/receipts/proof.json --request experiments/assessment-wave-joint/requests/weighted.json --proof /tmp/wave-joint-proof.json

新请求/证明分别为 sbs.assessment-wave-joint-observation-request/1 / sbs.assessment-wave-joint-observation-proof/1，只固定旧 Wave provider、qualificationRequest、FULL/WEIGHTED 及 1–16 个 {id,atom,requirement}；原 requirement 格式、目标、clock/phase、where 和 slot 菜单不变。支持：
- JOINT_ORDERED_RETIRED_EQUAL_V1：精确 eq/ne(read before.retired, read afterPrefix.final.retired)，支持前后操作数互换。
- FINAL_RETIRED_LITERAL_MEMBER_V1：精确 contains(read afterPrefix.final.retired, lit(L))，严格有类型的字面量；固定源载体列表元素只可能是 A/B 字符串，不把外部类型/其它值当成 A/B。
- where 仍仅支持 Stage76 已证明的标量/空性等式语法；不允许利用终端 clear/no-clear guard 跳过已要求的 selector 读取。目标实际进入的完整 pair 上遇到其它读、联合比较路径、一般复合观察、动态 index 或一般泛化语法，明确返回该需求 REFINEMENT_REQUIRED，无 primary verdict。不默认 U、不会偷运行旧逐点 monitor。需原完整 owner 或另建读取资格。
- 对 REPEATED_COLLECT_AFTER_SUCCESS 的未获证最终目标、空 selected 或只有未 offer 等原 owner 根本不会执行 forbidden 的情况，仍不读取最终原子，不制造短前缀上的最终结果。没有将 e=false 的未 offer 变成状态不变的实际成功/失败。

公开 issue/verify 始终真实调用原 Wave 独立固定静态 source qualifier 一次，在同一事务独立重建基本 carrier、额外有序 frame 资格和实现的原子证书；对外文件 proof 不能作为输入资格，verify 只在重签发后做 canonical comparison。当前实际允许 workspace 的 header/test、外部旧资格、scope/owner/epoch/join/clock、工具 pins 在前后重新绑定，不允许跨事务直接信任旧证书。原 source checker 检验完整 ordered projected frame 及固定 A/B 强持有者/串行无干扰条件，不运行 app、不启动 Clang/native 编译。输入/输出预算与 Stage76 相同，旧证明格式和 verifier 不变。

## 联合关系和成员观察相互独立

令 e 为所选槽 engaged，o=[n=1], b=[V 非空]，V 为同一个 qualified before 的**有序** retired 向量。仅在存在已资格化完整两步的点上：

    V_mid = V
    V_final = [] if o=1, otherwise V.

clear *表达式出现*当且仅当 reset 后 count=0；不能把 final empty 等同于发生清空（V 可能本已空）。这个完整关系是旧 relation.mjs exact source lift、target(end)、逐字段完整 frame、实际匹配 sourceRef/owner/epoch 和完整 intermediateStateRef 同接点证明的直接后果。新增 frame 证书绑定该原已验规则字节 SHA、明确作用域、104 clear/248 nonclear 的有序上下文及152 OPEN；不是从 Stage76 b-only 推出完整身份，也不把原全状态资格核对免费化。因此

    J = [V_final=V] = not(o and b)   (e=1).

J 只需所选的相关标量类，不增加任何当前要求的向量身份值比较。它是 source-qualified projected ordered A/B labels，非物理地址、任意 shared_ptr 控制块或 arbitrary runtime identity。

成员读则为 μL=[contains(V,L)]，μ′L=[contains(V_final,L)]=not(o) and μL。若 o 或非 b，终端空；若 L 不是 A/B 的严格字符串，固定 source qualifier 的完整 valid(s) 检验所有 retired 元素字母表只可能是 A/B，故不读取额外实际 identity 即可判 false；否则需要额外具体原子。对当前 where=T/slot menu/e=true 的 n2,btrue 点，读同一个、已资格化完整 before stateRef 的 V 一次并作该字面量的成员比较，凭已证同一 paired context 的 ordered frame 推到 V_final。同一个完整 before stateRef 的两个槽可共享值，但原始 consuming pointRef、slot、jointRelationRef、权重均保留。不跨 stateRef、owner、scope、epoch 或另一个 relation 共享该原子，也不擅自共享跨不同要求/事务的原子读。新 atom/需求/where/slots、完整 frame 证书、typed literal、实际 branch guard、stateRef 读数与 fanout、完整点覆盖都绑定证明。额外状态读取数仅指该数学原子获取多少不同 source value，不是物理探针或实际 app sampling。

## 输出和限制

FULL 用原 Stage76 扩展函数恢复原逐点证据，包含原状态、pointRef、joint/release/collect refs、完整/缺席/OPEN 时钟、有序 journal 摘要、witness/gap 与原顺序。WEIGHTED 用原 Stage76 带权结果规则，保留精确条件结论、点计数和 bad/gap class keys；基本成员目录与 jointAtomCertificate 中指定的所选类分割可恢复全504点，未参与类保留原成员。要查看原详细 witness/gap 用 FULL，WEIGHTED 不直接展开。各阶段仅对已证精确布尔原子签名调用原 native monitor evaluator；不能把逐原状态获取新 atom 的开销藏进类求值。

未选择或 e=false 保持原语义；真实 caller、生产回调、last owner 析构、其它 action/后续 collect、任意新 horizon 无此资格，actualRuntime UNKNOWN、repeatedSeam OPEN。这两个新原子不推出任意联合 observer 或 full vector bisimulation。来自实际 source 的两个非清空同粗类 context，59:[A]→[A] vs61:[B]→[B]；148:[A,B]→[A,B] vs152:[B,A]→[B,A]。将两侧独立边际配对会伪造不相等；甚至后两例集合成员与长度相同，也不能推出有序 equality。这里必须以明确的 paired source frame，而非边际、代表、集合顺序丢失或 hash，支持真正联合观察。

见[实验与控制](../experiments/assessment-wave-joint/REPORT.md)。本轮冻结例使用此前真实核验 Stage76/72 证据按 SHA 和当前 archive bytes 复用，并通过 mock 检查新 public API 一次 qualifier 调用协议；该归档重放本身没有新实跑静态 qualifier。实际公开入口仍独立要求旧 checker。
