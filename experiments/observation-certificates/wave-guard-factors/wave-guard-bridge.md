# SBS × Wave：真实 Rust guard 的因素节省与公平计时方案

2027-01-01。只读真实源码、Phase15 封存 IR 与原件输出的独立重算、精确区间因素公式、可直接用于 QF_BV 求解器的查询 corpus。未修改 Wave/SBS 仓库，未编译原件、Lean 或 Codex。Mac 未找到 z3/cvc5 命令或 Python 的 z3/cvc5/pysmt；本轮不宣称运行 SMT、重新采集原件或实测端到端耗时优势。

## 1. 实际入口、域与源证据

Phase15 的 Wave 样本是 crates/echo-domain/src/assembly/mix.rs:195–202 的 private helper valid_dynamics_times(threshold:i16, attack:u16, release:u16) -> bool。body 仅三个标准 primitive 整数闭区间 contains，短路合取，无状态、读写、外调用或算术溢出。limits alias 是 mix.rs:12；调整模块声明是 lib.rs:25，六个常量在 adjustment.rs:35–42：
T=[−6000,0]，A=[1,200]，R=[20,2000]。
类型域分别是闭区间 [−32768,32767]、[0,65535]、[0,65535]。独立需求 contracts/dynamics.json 指定相同全域与结果等价谓词。

固定版 7470c95013554eaf202593146d7ecd137afd751f、dc8ce2d21b9d07ee9fd3201e2408cf1530971442、cf34e65de3b8ca73e1b163ba144320520d5403f5 同一判定；1d6b02d29d1cfff947f31f27033982409da79c60 无 helper。当前 HEAD 为 cf34e65de3b8ca73e1b163ba144320520d5403f5，三个相关 live 文件与其固定源逐字节相同。三个支持版本原档 sourceBindings 的 SHA、Git blob、另一模块路径 adjustment/mod.rs 缺席均独立重核。受限文本检查严格识别完整函数 body、唯一标准 alias/module、实际入参和同类型常量、恰好三轴独立 range 原子，再同封存 IR 及独立合同区间核对。不是全面 Rust AST 到语义的形式化证明；若宏、重载、特性配置、外调、作用或任意其它不支持形状进入，应回到完整编译或 unknown。

三版本主轮和冷轮的 324 条存档 native 输出全部独立重算一致（2×3×54）。没有重新采集原件，不能靠点样本单独证明整域覆盖；整域来自源形状/类型和下节数学证明。128 个预定 seed 的缩小区间积用独立点解释器穷举 8,825 个赋值，与新公式一致，包括受控变化；非 native 运行。来源、摘要、生成的 SMT 文件哈希与限制见 evidence.json。

## 2. 27 格仍可简化：真实共享接口是 paired mask

当前 S(t,a,r)=s_t(t)∧s_a(a)∧s_r(r)，需求 C(t,a,r)=c_t(t)∧c_a(a)∧c_r(r)。每个二元谓词对 s_i,c_i 只读同一个同类型参数，独立域是实际类型域的笛卡尔积。独立限制 Q=Q_t×Q_a×Q_r 可各轴任意闭区间（或区间并）。Phase15 三轴切3段得到27格，比将全部切点广播至各轴产生的972格少，但如果只问合取等价或差异数，就无需形成轴乘积。

**乘积 guard 定理。** 设 k 个独立轴的精确计数
N_i=|Q_i|, S_i=|Q_i∩source_valid_i|, C_i=|Q_i∩contract_valid_i|, J_i=|Q_i∩source_valid_i∩contract_valid_i|。
同一个 x_i 的真假对局部计数为 w_i(11)=J_i、w_i(10)=S_i−J_i、w_i(01)=C_i−J_i、w_i(00)=N_i−S_i−C_i+J_i。
全局 source/ref 的真假对计数恰为：
#11=∏J_i，#10=∏S_i−∏J_i，#01=∏C_i−∏J_i，#00=∏N_i−∏S_i−∏C_i+∏J_i。
证明：三个真集合（source、contract、共同真）各自是各轴真子集的笛卡尔积，乘法计数加容斥。单区间交长度为 max(0,min upper−max lower+1)，用数学大整数；每轴常数次区间运算，聚合 k 个乘积，比显式逐格的3^k 更直接。复杂度 O(k) 是算术步骤数；大整数位长、因素生成及工具开销另计。对于一维区间并，先排序或合并端点，不能假装其成本恒定。

**实际 witness 与最小接口。** 每轴按两套实际切点并集，将每种出现的 paired mask 保存一份真实 x_i；前缀只需 carry pair (p_s,p_c)，按各自 AND 更新。最多四个累积态，每次把新的真实值接入具体见证。同轴的 source/ref 必须来自同一 x_i，不得独立拼两个边际；不同轴私有参数不互相影响，所以回溯得到真正一致坏赋值。此为 separator theorem 在这个实际 source 上的具体链结构。当前 source=contract 时只有两个对角 mask，若只要有效性一 bit 即够；若要展示低/高方向需每轴至少三类，逐轴真假向量有8类。若开放任意后续 source/ref paired guard 因素并要求预测 mismatch，则四个累积态一般必要：不同 XOR 状态本就区别，00 与11 接10 可区分，10 与01 接01 可区分。当前相等的特定合同不必留四类；不能宣称同一抽象对未来编辑和所有观察都最小。

结果：声明域 2^48=281,474,976,710,656；#11=6001×200×1981=2,377,596,200，#00=281,472,599,114,456，#10=#01=0。判定一致。27个交叉格可改为9个局部区间（3+3+3；单纯计数甚至直接每轴常数次区间运算），无物化 grid。若输出要求本身是27格完整表，则必须输出它们，不得把省略输出称等价优化。

重要拒绝条件：若需求加入 attack≤release，(200,20) vs (1,2000) 同落两轴各自合法格却真假不同，故原27格及简单乘积公式不再精确。此时须增加关系因素/分隔符或使用 SMT。AST 局部比较本身允许纯区间压缩，但共享的其他变量关系仍必须证明。

## 3. 条件查询与残余：局部 guard 改变只牵动哪个接口？

仅把 attack 允许域 A 变为 A'，其余两轴和规范不变。设 O=T(t)∧R(r)。旧约定 O∧A、新结果 O∧A'。在独立框 Q 中源与规范的对称差是
(Q_t∩T) × [Q_a∩(A' Δ A)] × (Q_r∩R)。
若 O 在 Q 上不可能为真，不管 attack 局部如何改都不影响当下结果；若 O 可真，保住旧承诺恰要求 Q_a 上两个 attack 域相同。故只判最终结果时，与 attack 局部编辑共享的其它轴边界最少可用 O 一个 bool：O=true 时编辑可能造成差异，O=false 时不会。若要求计数或具体坏 witness，分别保存其计数/实际见证。条件查询不允许将新的 O 不成立误称为原全域通过。

局部依赖保持：固定参数类型、source 纯性和常量绑定、未动两轴的数学关系时，仅需更新 attack mask 因素；用四个数量乘积维护 aggregate，不以除法处理可能为0的因素。k 大时平衡乘积树改单轴需 O(log k) 次聚合，当前 k=3 很可能维护本身不划算。跨模块路径解析、alternate 文件出现、类型/关系变化均需重新核对来源，对未经证明覆盖的编辑不允许复用。

**控制变更（不是历史 Wave 修改）。** 由固定 source 的 guard 关系虚拟将 MAX_COMPRESSOR_ATTACK_MILLIS 200→201，规范保持旧边界。私人 interval oracle 计算 source_only=6001×1×1981=11,887,981，ref_only=0，witness(-6000,201,20)；#11仍为2,377,596,200，#00=281,472,587,226,475。全域切点并产生3×4×3=36格，因素只需3+4+3=10局部段且只改 attack。Q 将阈值限[1,32767] 或释放限[0,19]，mismatch 空；attack=[201,201]、另两轴合法时全部都是 source_only。这些条件查询已在 corpus。没有修改源码或执行新的原件，不能宣称真实产品 bug。

## 4. 真实历史 guard 编辑：不是变造一个缺失函数

真实 Git 差异 1d6b02d29d1cfff947f31f27033982409da79c60 → 7470c95013554eaf202593146d7ecd137afd751f，旧版 AssemblyInsert::valid 的 Self::Compressor match arm 直接检查五条范围；新版将 threshold、attack、release 抽出 valid_dynamics_times helper，并移动 ratio 条件，同时另加其它 variant。旧、新共同 Compressor arm：
- threshold_centibels i16 [-6000,0]
- ratio_tenths u16 [10,200]
- attack_millis u16 [1,200]
- release_millis u16 [20,2000]
- makeup_centibels i16 [0,2400]
- enabled bool 均被 .. 忽略。
脚本分别从固定 Git 原始字节严格读取完整旧/新 arm，检查字段/type，解析直接比较及新版 helper 展开。五项区间相同，primitive RangeInclusive.contains 全定义、无可见作用，所以短路重排不改变 bool。若有失败、可见作用或部分定义，不能推广重排结论。证书只覆盖公共 Compressor arm，不是 AssemblyInsert 整体，也没有覆盖新增 DynamicEq、SidechainCompressor 或 valid_chain 借用/迭代。

2^80=1,208,925,819,614,629,174,706,176 个相关输入，含忽略的 enabled 为2^81；diff=0。接受数6001×191×200×1981×2401=1,090,344,218,954,200（含 enabled 再乘2）。因此真 guard 源编辑（抽 helper/改纯评估顺序）对公共域安全，可复用规范化关系；来源变化（helper 由无到有）须重新验 AST/绑定与纯作用对应，不能把“语义相同”误说“源对象没变”。这是实际可测的编辑维护场景；另由前节 virtual 常量变更检验 changed-answer 的正反例能力。历史六界限数值没变，不能假造历史阈值 bug。

## 5. 为什么此前没有测到耗时收益？

Phase15 report 213–232 如实说明：每轮均实际采集完整原件计划，按版本复用少算86格（6.9%）、表达式访问少17.4%，省掉的预定 native 调用 **0**。数据混杂多个语言的取源、提取、编译、进程与缓存顺序，不是同域同证明目标的 solver 竞赛。以下重新读取封存的 Wave 历史内部钟（毫秒）：

| revision | 复用轮 source | 复用轮 model | 冷重做 source | 冷重做 model | 主轮 native准备+运行 | 冷轮 native准备+运行 |
|---|---:|---:|---:|---:|---:|---:|
|7470c95|313.428|4.064|301.494|1.314|4340.768|488.393|
|dc8ce2d|91.645|0.203|289.159|1.078|701.609|488.265|
|cf34e65|91.083|0.153|289.345|1.181|709.906|636.473|

最早缺入口也付出 parser 初始化费用（主轮 source约4565.5ms，冷轮3830.6ms），不是有效模型求解。主轮与冷轮顺序、解析器/原件构建缓存不同，尤其初次原件成本可达秒级；直接相除不公允。毫秒级数学计算可被百毫秒至秒级准备吞没。这个具体三轴 guard 对成熟 SMT 也很便宜，不能先声称比它快。新的公式提供 O(k) 局部因素运算的确切结构节省；实测时间与总体收益另问。

## 6. 已生成可直接比较的同域 corpus

query-corpus.json 含118条去语义重复的独立参数框查询（45 SAT、73 UNSAT），覆盖 base（真实 helper及独立规范）、attack_mutation（受控非历史假想 edit）、compressor_refactor（真实共同 arm）。类型为 diff、source_only、ref_only、source_accept、source_reject、same_accept。保存精确 joint count、一致 witness、typed query domain 及版本配置；普通 SMT 的同目标比较是存在性 SAT/UNSAT 和一个真实 witness，精确计数是额外能力，不能强迫 SAT 对手也计数。每个实际查询都来自固定 i16/u16 真域；不对对手缩放域再夸优势。

smtlib/ 为每个 query 生成一份完整 QF_BV 冷文件，每 variant 有同基础公式的增量 push/pop 文件；attack_edit_incremental.smt2 令实际 attack 上限为 symbolic bitvector，200/201 由当前输入限定，给予 direct SMT 真正的公式/学习复用机会，不强迫全重启。i16 用 signed bvsge/bvsle，u16 用 unsigned bvuge/bvule，负常量按16-bit补码。actual/reference 相同的公式可能直接化简 UNSAT，这是真实对手优势，不能人为禁掉。文件批输出 check-sat；未来运行器在 observed SAT 后取 get-value 并逐条核对 witness，不能根据预期状态跳过求解。主体 corpus 的独立框非空；空域 UNSAT 应另作控制/前提检查，不自动算产品通过。当前环境无可调用 SMT，所以这些输入未真正求解。若后续换已授权且有求解器的环境，报告版本、选项、进程、实际比对结果；不自动安装，不宣称运行。

## 7. 公平实验协议（应实际执行后再定论）

三个比较对象：
1) 同一已核对 source/IR/合同，Phase15 通用区间与新 paired factors，可各自记录 source extraction 开销与求解；
2) direct QF_BV SMT 用同类型、同变量和值域、同 precondition 和 diff；允许成熟求解器正常预处理、冲突学习、incremental API、缓存公共子式；
3) 可控小域的原件枚举。将来有独立编译授权时，用冻结源实际 Rust probe（共同 Compressor arm；非历史 guard 改动只用私人隔离变体并标注），编译一次、同进程批量调用。限制域如每轴6个边界附近值或小闭区间积，三方法在同一子域比较；SAT 问题得到 witness 可立即停，UNSAT 必须穷尽该域。Phase15 原件54点是翻译检查而非全域穷举；2^48/2^80 的 native 枚举保持未运行，不能从理论数换算时钟。若比较精确 count，另立同目标 #SMT/完整计数基线，不给普通 SAT 更重任务。

四类计时分开：
- **Cold source-to-verdict**：每种方法从固定源码、解析/提取、来源验证、IR 编译/降级、求解至 witness 核验，不复用旧解析器/实例/答案。共同前端成本可以单列同一次，也可每方付一次，必须定义相同边界。记录冷 build/启动、source I/O、前端、因素/SMT编码、solve、witness检查分阶段及用户总耗时。每组方法先后预固随机、至少多次新进程批次（例如20轮），报中位数/IQR/p95与噪声，不从单次钟比倍数。
- **Cold query-only**：两方预先拿到同一经证 typed IR 与规范，fresh solver/session。IR→因素/SMT 及 solve 分列；相同证明/见证核对费用单列比较。直接 SMT 化简相同谓词的优化不禁止。
- **Warm distinct-query**：每 variant 只建立一次 base，按固定118个独立查询按组计算，cross-run 次序随机化；SBS 可重用已有轴因素，SMT 可用 push/pop/assumptions 与公共公式。记录 base 构建、每个新增限制、solve、violation witness 核验，批量总成本。双方都不得只让一侧预缓存各查询答案。完全重复相同 query（双方可 result memo）另测，不混同非重复问题。
- **真实编辑和 changed-result**：old 1d6b→new 7470 公共 Compressor guard，必须从真实二版本源重建/验证映射和 helper 新绑定。两方都允许发现语义归一化不变而复用已证合同；报告需要重查的来源与数学关系。然后独立 virtual attack 200→201 改动（模型控制），双方只更新一个 bound，direct SMT 用 symbolic limit 参数、SBS 更新 attack factor，测 diff/conditional 再撤回200。若未来实际修改隔离源/重编译，另测该 E2E 费用；当前 virtual 关系变化并非实际源编辑耗时。

判定价值用成本分解：共同/各自准备 P_f,P_s，非重复查询各自 q_f,q_s，编辑维护/验证 E_f,E_s。K次有效 query 总计 P_f+Σq_f+E_f vs P_s+Σq_s+E_s，同时列 proof/来源/witness成本。若 q_f<q_s 才可估固定前端成本差的 break-even；若单次不胜、共享证明及维护仍有价值，应单列该价值而不称时间收益。对于小纯 guard，direct SMT 很可能本来就够快；必须让实际结果决定。

**结论。** 这里第一次把第三轮 separator/残余定理准确落在真实 typed guard：O(k) 轴因素、2-bit paired carry、局部 edit 的另一轴1-bit边界，条件无损和失效情景都可证。真实历史 refactor提供源验证后数学复用样本，virtual常量改变提供准确坏 witness。下一步就是在有实际求解器的环境运行同域118个查询及分阶段协议；在此之前不能说已证明 elapsed-time 优势。
