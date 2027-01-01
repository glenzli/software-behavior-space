# 观测选择与组合验证：独立研究实验

2027-01-01，基于 [第十六期实验](../retry/report.md) 和 [原有数学定义](../../docs/retry.md) 的两路 Dot 研究，使用 GPT-6.2 Sol Max。保留独立验证的数学备忘及可运行有限模型，不改变现有业务代码、IR 或 CLI。

- [数学基础（中文）](theory.md)：观测索引的逐步商、共同中间见证、最低成本观测集、知识状态博弈、异步因果身份、精化证书；给出假设、证明、反例及实际源码对应。
- [行为 IR 与验证架构](architecture.md)：源语言转换义务、异步身份、约束硬编译、证书检查、直接符号求解对照。
- [可执行实验报告](report.md)：有限状态模型、独立枚举和证书负对照。数据为 [results.json](results.json)。

## 复算

```sh
cd experiments/observation-certificates
PYTHONHASHSEED=0 python3 -B kernel.py | cmp - results.json
```

在本地原始隔离目录和当前归档目录均复算一致。无额外依赖。10 个故意错误的证书均被拒绝。4 个状态、4 项候选观测中得到两个不同的等成本最优方案；在有限异步模型中，普通重试无全保证的安全且有限步完成策略，而原子隔离和原子去重分别给出 3 步、2 步的保证（各为明确的不同能力设计）。

边界：这些结论针对声明的有限模型和相应数学假设。数学备忘尚非 Lean 机核证明；实际源代码到 IR 的覆盖证书、产品级可达性、相同任务强度的直接 SMT 与 SBS 性能对比仍需后续独立验证。不能由此推出 Shadow 整体正确性或运行速度优势。

## 真实源代码的窄范围验证

[Shadow 返回值与需求的充分性](shadow-return/report.md)：以 Phase16 固定源码与实际隔离探针为依据，检查真实方法的返回、控制分支和效果顺序。5 条历史隔离实验全部一致，其中 3 条拒绝回执后仍显示保存成功。仅观察布尔返回值时，声明的三类处置无法无损编码为两类；它对实际后续控制流的抽象可以完全准确，却仍不满足更高层需求。注意：真实生产调度的可达性没有完成证明，私有变异反例也不是原件运行结果。

```sh
cd experiments/observation-certificates/shadow-return
PYTHONHASHSEED=0 python3 -B check.py | cmp - results.json
```

本检查依赖指定的 Shadow 和 SBS 本地源码及历史归档，不会修改或运行应用。

## 模块的安全编辑空间与增量复验

[组合残余与共同接口合同](residual/theory.md)：以已验证的前缀、后缀与整体目标计算最大允许的局部关系，给出对任意安全编辑均不损失许可能力的唯一最粗独立接口划分。共同接口 envelope 使满足同一局部合同的多个修改可组合；分别基于旧邻居验证并不意味着能合并。进展、启用及源覆盖仍需另证。

```sh
cd experiments/observation-certificates/residual
PYTHONHASHSEED=0 python3 -B check_residual.py | cmp - check.log
```

独立有限检查覆盖 65,536 个残余等价、64 个端口划分、196,608 个代数恒等式及 4 组反例。此为数学有限样例复核，非产品证明或 Lean 机核验收。

## 跨语言共享的有序效果验证

[Storybook TypeScript 与 Shadow Rust 的共同效果内核](crosslang-prefix/report.md)：同一类型化行为验证器复核 230 条 TS 场景的 558 个执行帧和 11 条 Rust 场景的 23 个数据库观察帧，结果全部一致；7 个错误凭证全部拒绝。有限程序失败只截断后续，不能撤销已发布效果；重新排序仅能保证某种指定失败不再触发后面的效果，不能直接推出操作原子性或成功轨迹等价。真实源代码、隔离实验和显式环境条件分别绑定；这不是通用语言前端或生产全域证明。

```sh
cd experiments/observation-certificates/crosslang-prefix
PYTHONHASHSEED=0 python3 -B check.py | cmp - results.json
```

## 自动 AST → 行为 IR：受限 Python 语言前端

[自动转换与独立证书检查](python-auto-lower/report.md)：真实 Phase15 的合成 Python fixture（不是 Shadow 产品代码），自动遍历 AST 和 symbol table，保留源码字节范围、类型、顺序写入、分支与新建局部列表；独立检查器不调用转换器。8 条已归档场景、5 种支持的变异共 40 条新场景均与受限 CPython 实跑一致，9 类未支持语法、2 个非法输入和 6 个错误证书全部拒绝。完全有限域内，不观测返回日志时 8→2 类，观测日志时 8→4 类。动态调用、别名、外部效果与通用 Python 不能由此外推；纯 JS 与 C 仍需要独立证据。

```sh
cd experiments/observation-certificates/python-auto-lower
PYTHONHASHSEED=0 python3 -B check.py | cmp - results.json
```

## 求解规模的可证明节省条件

[因素、分隔符与增量验证](factor-verification/theory.md)：经验证的因素图树分解宽度 $w$、变量域大小 $d$ 时，显式表方法可在 $O((N+m)d^{w+1})$ 内精确判定有限存在查询，无需枚举全态积。共享同一隐变量的见证保证拼接保真；双向校准支持同一基础约束的多个局部需求。独立测试的等值链 16 个布尔量对应 65,536 个全赋值与 62 个局部表赋值检查；另核验随机因素、共享选择、奇偶边际和非同量词顺序。此为操作量的结构性对照，不是速度倍数或击败 SMT 的声明；真实代码、语义覆盖、约束图和分解要建立独立证据。

```sh
cd experiments/observation-certificates/factor-verification
PYTHONHASHSEED=0 python3 -B check_factors.py | cmp - check.log
```

## 普通 JavaScript 与 C17 的独立前端

[普通 JS 与 C 的自动转换可行性](js-c-auto-lower/report.md)：采用新写的同语义小型合成 fixture，不复用 TypeScript 或 C++ 的语言模式。实际 JS ScriptKind.JS 与 Clang C17 语法树转换为共同 IR。5 种对应变异的 40 条 Node.js 原生执行、40 条独立 C AST 语义计算全部与中间层吻合；原始 8 输入还与 Python 已验收 IR 一致。C 仅进行语法分析、容量证明和独立语义 oracle，未进行 C 二进制执行；不能声称原生运行通过或通用语言覆盖。被拒绝的动态语义、越界等必须明确保留未知。

```sh
cd experiments/observation-certificates/js-c-auto-lower
node js.mjs | cmp - js-results.json
PYTHONHASHSEED=0 python3 -B check.py | cmp - results.json
```

## 自动转换、独立约束编译与验证证书的端到端联通

[三语言验证流程](integrated-obligation/REPORT.md)：核心直接读取已验收 Python、JS、C 有限 IR，独立编译声明式需求，再生成完整关系、观测商、证明/反例/未知证书。17 份证书独立复核（11 成立、4 反例、2 未知），8 份伪造证书拒绝。相同程序在不同需求下得到 2、4、8 类；错误守卫满足粗需求却违反精细日志约束。验证监视器也必须保真，不能只保留程序观测。当前完整枚举 8 个初态，未证明节省初次求解成本；下一步是查询特定支撑与符号覆盖。

```sh
cd experiments/observation-certificates/integrated-obligation
PYTHONHASHSEED=0 python3 -B check.py | cmp - results.json
```

## Wave 真实 Rust guard：独立因素与公平耗时实验

[真实源码及数学因素推导](wave-guard-factors/wave-guard-bridge.md)：三轴独立 typed guard 在完整 2^48 域的真假联合计数可由各轴交集数量直接得出，O(k) 算术操作，无需 27 格。真实旧 inline→新 helper 的共同 Compressor 五轴域 2^80 判定完全相同；受控虚拟 attack 上限 +1 找到 11,887,981 个差异输入及真见证。324 条历史原件输出复算、128 个缩域验证与 118 条同域查询已锁定。未新运行原件或 SMT；现实全链路的成本必须与直接 SMT 公平比较。脚本会生成 122 个 SMT-LIB 文件（哈希清单在 evidence.json），为避免覆盖原证据，请在临时目录重放。

```sh
tmp=$(mktemp -d)
cp experiments/observation-certificates/wave-guard-factors/audit_wave.py "$tmp/"
(cd "$tmp" && python3 -B audit_wave.py > audit.log)
cmp "$tmp/evidence.json" experiments/observation-certificates/wave-guard-factors/evidence.json
```

## 初始行为空间的非枚举证明：静态支撑证书

[符号 SSA DAG 和查询支撑闭包](static-support/REPORT.md)：对已验收的有限纯 IR，独立 checker 核对符号节点、分支控制依赖、所有约束真假及投影后态的闭包，证明每个保留状态代表整个布尔纤维；不需要先枚举全域。此前 15 项原始/变异查询判定一致；合成 15 bit 域 32,768 个状态与仅 4 个代表的结论一致，23 bit 的 8,388,608 个状态为符号覆盖（未全枚举）。4 个错误证书拒绝，后继闭包和 guard-only 两例说明依赖不能凭变量读写猜测。实验额外状态是合成 IR，不是生产源码，单轮耗时另存，非通用性能优势证明。

```sh
cd experiments/observation-certificates/static-support
PYTHONHASHSEED=0 python3 -B check.py | cmp - results.json
```

## Storybook 真实异步状态更新：延迟事件与因果关联

[有状态 CAS 与延迟事件的稀疏关系](storybook-causal/stateful-deferred-calculus.md)：固定源码版本下的有效时间戳延迟回调是右偏最大值，给定共同上下文后的独立候选位置可精确线性计算所有可能 winner，无需枚举历史组合。CAS 结果和真正原生事件必须保留关联；独立边际拼接会制造伪路径。时间戳、对象引用、持久写入身份分别建模。实际冻结 TS 切片 128 个流/1124 事件、48 个积模型的 340 个源切片流、12 个首轮 CAS 分支复核；依赖受控模拟，Rust 原生未执行，部分当前 live 文件与固定版不同。不将条件结论说成生产全域证明。复验在临时目录运行，避免覆盖证据。

```sh
tmp=$(mktemp -d)
cp experiments/observation-certificates/storybook-causal/audit_native_sync.mjs "$tmp/"
node "$tmp/audit_native_sync.mjs" > "$tmp/audit.log"
cmp "$tmp/evidence.json" experiments/observation-certificates/storybook-causal/evidence.json
```

## Paint 真实源码：状态覆写、属性保持与需求支撑

[实际 geometry.ts 自动 AST 转换与独立验证](paint-support/REPORT.md)：真实图层缩放函数及两个读值 helper，限定普通数据记录、有限标记数值和精确作用域。20,736 个旧状态×动作组合的独立原生 Node 与 IR 全结果哈希相同。符号支撑证书仅需 9 个动作代表（旧状态零坐标），同时证明九个未改属性保持及有效缩放；增加 x/y/turn 观测则为 144 个代表。故意错误的等比需求反例成立，隐藏 turn 证书被拒。全枚举用于独立 corroboration，不是符号证明步骤。不包含整个 Paint、任意 JS 对象或几何正确性。

```sh
cd experiments/observation-certificates/paint-support
node source.mjs | cmp - source-results.json
PYTHONHASHSEED=0 python3 -B check.py | cmp - results.json
```

## 可执行入口：声明式验证任务与证据失效

[最小自动 query driver](query-driver/REPORT.md)：基于已经独立验收的 Python/JS/C 和 Paint adapter，按明确能力和预算选择静态支撑或直接有限关系。九个声明式查询得到 3 PROVED、2 REFUTED、4 UNKNOWN；无缩减时不用抽象，未注册语义或求解器明确未知。观测/需求变化触发 2→4、9→144 代表重算，旧证书即使重新计算哈希也被独立 checker 拒绝。源、IR、需求、域、adapter 和 checker 证据绑定。现在是可运行入口，不是任意陌生源码自动转换；待补 effectful/Wave adapter 与前端验证。

```sh
cd experiments/observation-certificates/query-driver
PYTHONHASHSEED=0 python3 -B driver.py --self-test | cmp - results.json
python3 -B driver.py --manifest manifest.json --summary
```

## 降维规则的适用性与证明极性

[共同逻辑接口、上下界与证书条件](rule-selection/rule-selection.md)：作用域内 L⊆R⊆U，区分覆盖、真见证、观测 fiber 的 may/must 坏集合；对关系组成、投影、补、残余和 ∀∃ 义务分别推导正确极性。只在上界无可能坏时证明安全，只在实际坏见证可 lift 或下界必坏时反证，否则未知/细化。具体规则按前提选择上、下或精确，禁止独立拼接不同共享身份。结合 Paint、Wave、Storybook、Shadow 固定证据与独立有限 sanity checks；不声称新通用验证器或产品证明。

```sh
cd experiments/observation-certificates/rule-selection
PYTHONHASHSEED=0 python3 -B check_rules.py | cmp - results.json
```

## Wave 真实 guard 接入声明式查询驱动

[同一入口的第四种真实能力](wave-driver/REPORT.md)：沿用已验收的 Rust 语义切片与独立合同，显式型域下以局部成对真值 interval factors 证明全域等价，生产端乘积计数、独立检查端局部切段与 AND-pair DP。2^48 点全域仅处理9局部区间；独立需求的 attack 上限控制变为199，精确反例11,887,981点；受限区间仍能证明。两份27点直接 IR 比较一致，源/需求变化自动拒绝旧证书。合计17查询中6证明、4反例、7未知；请求未注册 SMT、跨轴约束、预算不足均未知。非重跑原生 Rust/SMT或全产品证明。

```sh
cd experiments/observation-certificates/wave-driver
PYTHONHASHSEED=0 python3 -B driver.py --self-test | cmp - results.json
python3 -B driver.py --manifest manifest.json --summary
```

## Storybook 可机检的因果效果约束证书

[固定源码的关系与差分负环证书](storybook-effect-contract/effect-contract.md)：同一工作区/代、实际尝试及效果/投递 identity、受约束的时序与 prefix/terminal cut。给定真实同代单调环境，成功 CAS 与中间版本 deferred 的两支顺序均被两边负环证明排除；生产端的实际效果 identity 未证，未知。受控 TS 切片请求已发后仍产生工作区异常，真实反驳限定 scope 内的错误⇒未发请求，绝非原生 durable 反例。12条归档切片、672整数序验证，13个证书/边界负控；checker 仅 narrow dialect，不是通用生产验证器。

```sh
cd experiments/observation-certificates/storybook-effect-contract
PYTHONHASHSEED=0 python3 -B check.py | cmp - results.json
```

## 同一查询入口：实际 Storybook 异步效果与证据层级

[带作用域和极性的第四阶段驱动](effect-driver/REPORT.md)：在前述入口中注册窄版 effect checker，固定历史源与当前 live source 分开，同一因果身份和约束负环复核，明确假定P1–P5未证明。26查询总体 6 PROVED、4 REFUTED、13 UNKNOWN、1 PROVED_CONDITIONAL、2 REFUTED_FIXTURE；后两种不计入无条件证明/反证。四个 live 绑定漂移拒绝，历史范围仍可验证。伪造负环、重新密封异 cut 证书以及固定证据冒充 live 均拒绝。真实原生持久写入与生产全域未知。

```sh
cd experiments/observation-certificates/effect-driver
PYTHONHASHSEED=0 python3 -B driver.py --self-test | cmp - results.json
python3 -B driver.py --manifest manifest.json --summary
```

## 异步证明的条件闭合与依赖失效

[真实 Storybook AST 证明守卫](obligation-closure/obligation-closure.md)：局部 write-set 不触及被保护引用并不充分；还必须保持可重复使用局部 frame 的 guard。冻结源 AST 核对 deferral 只写自身 slot 且 return null，provider 直接截断；清除 publishing 的内存变体在真实受控 TS 两次调用中破坏第二步引用保持。另有更薄的正常回收条件：实际 nativeState 引用 N 等于 E 或 S 时直接返回 S，无需猜测整个 await 历史。三受控执行核验。局部源码、调用契约、动态 guard 与未证干预覆盖为明确的 proof graph，未知 call/循环自证拒绝；生产全域仍未知。

```sh
cd experiments/observation-certificates/obligation-closure
node check.mjs | cmp - results.json
```


## 真实 C++ 自动降级与完整有限语义核验

[Shadow RAW 预热策略](cpp-fresh/REPORT.md)：固定源和当前 live 文件分别绑定；Clang 21 AST 自动降级为类型化纯布尔 IR，以独立声明式约束核对全部 8 个输入。四种源版本共 32 个编译期语义断言，等价改写成立，受控删除条件反证，9 项负控拒绝。只覆盖实际隔离声明，不覆盖整个翻译单元或产品运行时。

```sh
cd experiments/observation-certificates/cpp-fresh
PYTHONHASHSEED=0 python3 -B check.py | cmp - results.json
```

## Paint 局部行为组合与提交边界

[树重排余式及跨提交契约](paint-composition/paint-composition.md)：真实 prepare → destination → reorder → edit；在合法唯一所有者、真实捕获等条件下，D(T')=max(D(T₀),h+H_M)，节点计数守恒。4,234 组合实际源码核对独立 oracle，78 对高度类别区分。受控 store 重入显示前置 root identity 检查和最终结构合法仍不能保证保留 intervening update，需闭合 freshness/no-reentry 和效果前缀。非法输入/受控回调反例不称生产可达。

```sh
cd experiments/observation-certificates/paint-composition
node check.mjs | cmp - results.json
```


## 统一入口中的真实 C++ 源码能力

[第五阶段查询驱动](cpp-driver/REPORT.md)：在既有适配器上注册 C++ AST 自动降级与独立约束编译，每次查询重新取源、生成 IR，并以全 8 点编译期等价核验。固定/live/等价变体证明，受控变体及独立更换约束反证，不支持语义 UNKNOWN。32 查询总计 9 PROVED、6 REFUTED、14 UNKNOWN、1 PROVED_CONDITIONAL、2 REFUTED_FIXTURE，历史/live 不互相冒充。未证整个 C++ 产品。

```sh
cd experiments/observation-certificates/cpp-driver
PYTHONHASHSEED=0 python3 -B driver.py --self-test | cmp - results.json
```


## 跨效果的陈旧捕获与双余式

[跨效果余式和观测纤维定理](stale-prefix-calculus/stale-prefix-calculus.md)：把状态、捕获、身份和效果前缀置于同一 cut，安全分支的全称前像决定旧守卫何时可传播。观测纤维上共同安全动作为空时，区分信息不足和真实单点无动作可选；后者不可能靠继续细化解决。Paint、Storybook 已验收证据绑定，9,280 项有限代数检查和 8 项负控；生产 owner、native durability 未证。

```sh
cd experiments/observation-certificates/stale-prefix-calculus
python3 -B check.py | cmp - results.json
```


## 真实 Rust 拥有型记录状态转移

[Shadow 源级 Rust MIR 降级](rust-fresh/REPORT.md)：本机 syn 解析实际类型声明，rustc MIR 解析真实方法的无环 CFG，降级为记录读取、字段写入、分支及返回；独立约束全记录比较。4096 结构点由帧保持缩成 16 代表，精确计数与全 IR 枚举一致，五查询各64编译期断言，9负控。固定/live/等价改写证明，受控删写及更换约束反证。非整个 Rust crate/生产可达性/时间优势结论。

```sh
cd experiments/observation-certificates/rust-fresh
PYTHONHASHSEED=0 python3 -B check.py | cmp - results.json
```


## 统一入口 Rust 帧保持求解及分段耗时

[第六阶段查询驱动](rust-driver/REPORT.md)：38 查询 12 PROVED、8 REFUTED、15 UNKNOWN、1 CONDITIONAL、2 FIXTURE，既有适配器回归通过。真实 Rust MIR 16 代表×256，独立完整4096 IR 比较与64个编译期断言，拒绝陈旧/伪造/不足预算。实际同一暖态计数目标 15 对样本中位数全枚举14.335ms、帧缩减0.05875ms；另测源码提取85.133ms、完整验证56.683ms（各5次）。验证仍全枚举，不能声称端到端或应用速度提升。

```sh
cd experiments/observation-certificates/rust-driver
PYTHONHASHSEED=0 python3 -B driver.py --self-test | cmp - results.json
python3 -B bench.py
```


## 帧证书省去重复全域枚举

[真实 Rust 独立结构证书](rust-frame-proof/REPORT.md)：两条 action 特化符号路径证明剩余字段恒等帧及比较支持；独立生产与检查各16代表，全4096仅作离线交叉验证。12项负控包括真实受控隐藏字段读写、源码漂移与旧证明。真实热态12个独立契约同域计数中位数 frame+check 0.3185ms、全IR13.5922ms、含pin核验热查询24.2547ms vs37.7695ms，初始329.682ms；严格工具哈希187.1699ms，默认可信本机 stat lease，非对抗宿主保证。不是整个应用速度。

```sh
cd experiments/observation-certificates/rust-frame-proof
PYTHONHASHSEED=0 python3 -B check.py | cmp - results.json
python3 -B bench.py
```

## 反例核驱动最低成本观测

[最小观测计算管线](refinement-pipeline/refinement-pipeline.md)：从有限类型化 suffix relation 编译允许动作，再以交空核导出所有充分投影必须命中的特征，求最低成本并复核。Paint 336 模型 rows→11/15 策略观察类，Storybook 40→2/3，强原子拒绝要求出现单点无动作。7 查询、2496 suffix 检查、832 source lowering 校验、15负控。只证声明模型与有限候选字段最低成本，未证生产覆盖或实际加速。

```sh
cd experiments/observation-certificates/refinement-pipeline
python3 -B check.py | cmp - results.json
```


## 统一流程：源码资格验证、进程内证书、独立约束和重复查询

[会话驱动 API/CLI](session-driver/REPORT.md)：保留38项既有查询及精确回归，注册 qualify/query/retire，显式 frame/strict-full，两者同域多个约束精确结果相同；过期、漂移、跨handle或伪造证书拒绝/退役，无隐式重试，可信本机 lease 边界。六组不同约束实际中位数 cold338.17ms、热frame28.57ms、重新完整验证240.87ms（包含源/编译开销，非纯算法比较）。原子查询限定具体 Rust 隔离方法，不泛化应用。

```sh
cd experiments/observation-certificates/session-driver
PYTHONHASHSEED=0 python3 -B driver.py --session-self-test | cmp - session-results.json
PYTHONHASHSEED=0 python3 -B driver.py --self-test | cmp - legacy-replay.json
```


## 通用有限关系查询核

[冻结的通用查询入口](generic-query/CHECKPOINT.md)：typed relation、独立要求、允许动作、交空核、分支定界下界证书；已验收 Paint/Storybook 7 个查询确切重放，第三实际 Rust 4096 行，24字段13行的显式合成测试最小成本12，不枚举2^24。18负控；partial/source缺失 UNKNOWN，声明有限模型不等于生产覆盖。模型供应与查询求解区分。

```sh
cd experiments/observation-certificates/generic-query
python3 -B query_entry.py --manifest manifest.json --regression-tests --verify results.json
```


## 跨语言真实边界的规范化与观测下沉

[Shadow C++ ↔ FFI ↔ Rust 规范化](ffi-retraction/REPORT.md)：partial N 的幂等、q跨纤维不变的等价条件、最强 may/must 答案、动作闭包及任意有限词插入边界的归纳。真实524288类型原始输入中808成功、505规范态、303改变；C++ 守卫101个原始输入变动但未证UI可达。规范态零强度下两政策存在合法差异，不报产品bug。132310编辑边核对，setter顺序负控表明仅幂等不足。原文切片编译运行，非整个App。

```sh
cd experiments/observation-certificates/ffi-retraction
shasum -a 256 -c MANIFEST.sha256
python3 -B check.py | cmp - results.json
```

## 同一观测切面下自适应字段选择

[最优条件决策树](adaptive-observation/REPORT.md)：固定字段集合不必最优；同一声明 cut 下 Storybook return+clear 固定成本3、自适应最坏2（1不可能），Paint等权行均值7/3、Rust等权均值2。13查询、448独立有限oracle、19负控；读字段之间切换快照的反例拒绝未经验证外推。自适应字段成本非实测应用性能。

```sh
cd experiments/observation-certificates/adaptive-observation
shasum -a 256 -c SHA256SUMS
python3 -B run.py --generic ../generic-query --verify .
```

## SBS overall direction

[Six-stage mathematical continuous verification design](DESIGN-DIRECTION.md). Experiments are evaluated against this direction; not claims of full implementation.


## 部分规范化边界组合与效果

[Wave Rust ↔ C++ 边界复合](boundary-compose/REPORT.md)：两个转换各自幂等且共享规范终态，不保证复合域、失败原因、执行顺序和效果一致。15024个列表、1688个物件原文双编译器复验；501个顺序变化成功/失败，514失败来源变化；121个模型观测类内原始合法性不可精确恢复。终止标签/局部效果与成功值分离；声明域数学计数不冒充原生全域或UI可达性，非产品错误结论。

```sh
cd experiments/observation-certificates/boundary-compose
shasum -a 256 -c MANIFEST.sha256
python3 -B check.py | cmp - results.json
```


## 部分证据、双极性预算和数学引导探针

[符号覆盖块与具体见证的两侧证书](interval-policy/REPORT.md)：约束的安全动作下界与排除动作上界独立推进；上下预算夹紧才可证最优。真实 Rust 64 步 admitted MIR 的声明域 2^75，归纳 last/and 与 frame，6块上覆盖+4具体历史夹证最坏成本3。改变 enabled 保留约束后精确安全域 2^74+1024，余域 2^74−1024，结构模型非生产可达。Paint/Storybook 的定向7/3个模型点建立下界，完整安全上覆盖另行核验；probe 不等于证明。8个范围实验、118独立oracle、512极性配置、19负控。

```sh
cd experiments/observation-certificates/interval-policy
shasum -a 256 -c SHA256SUMS
python3 -B run.py --verify .
```

## 由数学区分条件生成最小原件探针

[最小区分对与原件复演](probe-manifest/REPORT.md)：6个相同观测而目标相反的最小输入对（12个主输入、6个setter控制），根据独立约束和来源封存先选择再运行。局部原件复演确认 Shadow 活动/解锁且已存在的节点在0/1滑杆输入的回调入口可构造有效性差异；Wave 不同拒绝前缀局部写入不同，但早返回及警告相同。该结论不覆盖后续实际回调、持久化、全程序状态可达性或完整产品保证。来源/守卫变化拒绝旧证书。

```sh
cd experiments/observation-certificates/probe-manifest
shasum -a 256 -c MANIFEST.sha256
python3 -B plan.py | cmp - manifest.json
python3 -B replay.py | cmp - results.json
```

## 自适应取证预算与局部重验

[有资格的探针计划与维护策略](evidence-planner/REPORT.md)：9家族、80小型独立集合对照、12探针控制和9维护控制。Wave三个整数轴原声明域2^48，端点移动±1的明确13个候选形成294个代表格、34种回复结构，独立组合下界与策略树均为最坏8次；不代表任意错误覆盖或实测速度。证据撤回、观察变价、局部块更新分别更新安全上保证、必要下界和待证义务，保留未受影响的路径结构。

```sh
cd experiments/observation-certificates/evidence-planner
shasum -a 256 -c SHA256SUMS
python3 -B run.py --verify .
```

## 来源探针适配与证据生命周期

[窄原件探针回执](native-lifecycle/REPORT.md)：四个来源资格适配器含 Shadow、Wave、Paint TS 与真实 generic-query Rust 反例。原件回执依赖限定 source cut；单方来源漂移使对应证据退役而不误废另一方，恢复字节不复活旧回执，变更合同重新资格化，执行后发现漂移则不签发新回执。数学答案与实际原件观察分离；全产品运行仍 UNKNOWN。两次独立复演一致。

```sh
cd experiments/observation-certificates/native-lifecycle
shasum -a 256 -c MANIFEST.sha256
python3 -B run.py | cmp - results.json
```

## 组合行为的 may/must 证书与定向精化

[组合安全与进展的双向证据](may-must-refinement/REPORT.md)：Storybook 声明孤立历史驱动76状态，进度精化4块，归纳最多3个返回宏步达到实体游标顶；到顶并非成功终止。Paint 1680节点粗5块有伪坏路径，精化相关守卫至7块得安全证书。删除边可保安全但制造死锁，May独有环不报真实非终止，缺 availability/宏步返回证据保留UNKNOWN。15组合案例、180部分证据独立对照及180精确对照，16负控、7转移测试。

```sh
cd experiments/observation-certificates/may-must-refinement
shasum -a 256 -c SHA256SUMS
python3 -B run.py --verify .
```

## AST 状态候选与窄 BIL 自动转换

[Rhythm TypeScript 状态库存](ts-state-inventory/REPORT.md)：从真实 MidiCapture 类自动提取7个状态候选、8个可调用节点、6条调用边，识别局部闭包、捕获、容器变更和未知效果；仅将可资格化的 position 自动降为3条 typed BIL。240个有限结构点的原生、独立解释器及独立公式一致。源引导探针显示私有 isolated 快照调用可能改变后续时间值、浅拷贝引用可逃逸，真实 UI 可达及外部状态仍 UNKNOWN，不报产品 bug。不支持的 AST 形态拒绝降层。

```sh
cd experiments/observation-certificates/ts-state-inventory
shasum -a 256 -c MANIFEST.sha256
node inventory.mjs | cmp - inventory-results.json
python3 -B check.py | cmp - results.json
```

## 聚合效应 BIL 与别名边界

[Rhythm 真实 sustain AST 局部聚合转换](aggregate-bil/REPORT.md)：自动转换并绑定 position 精确 IR，区分 owner 字段写入、临时记录构造、数组 referent append 与返回；1440有限结构点原生/独立解释/公式与对象身份分区一致。保留原数组/元素引用及浅拷贝观察，动态覆盖方法则退出资格，外部调用和真实运行时约束未证。数学判定使用有资格的局部关系，而不把普通数组语义外推给任意对象。

```sh
cd experiments/observation-certificates/aggregate-bil
shasum -a 256 -c MANIFEST.sha256
python3 -B run_extract.py | cmp - source-results.json
python3 -B check.py | cmp - results.json
```

## 局部约束组合与可评估性账本

[假设-保证的自闭合义务](local-contracts/REPORT.md)：声明24个独立 owned Rust记录的结构域2^264，仅48项非frame局部义务。识别别名/未知共享写和被破坏的依赖前提；K⋆ 最大已证自闭合因素集保留不受影响保障，非原子共享门失效不必撤销其他独立性质。11范围模型、13完整积独立对照、100随机对照、14负控、7维护实验。此为声明域结构计数，不是生产保障率或速度。

[真实行为区域×独立需求的可评估账本](evaluability-ledger/REPORT.md)：Rhythm 两个已资格化动作形成互斥守卫区域，需求 A/B 是示例而非用户产品确认：相同代码面对不同独立需求得不同保障空间。记录条件保证、整区域违反、真实点反例及未知原因；私有变体源漂移使旧证据不能自动转移，定向探针区分相同返回但不同状态/append的解释。保留未lower方法、React及持久化等不可评估范围，不用用例数量替代保障。

```sh
cd experiments/observation-certificates/local-contracts
shasum -a 256 -c SHA256SUMS
python3 -B run.py --verify .
cd ../evaluability-ledger
shasum -a 256 -c MANIFEST.sha256
python3 -B extract.py | cmp - variant-results.json
python3 -B ledger.py | cmp - results.json
```

## 共同可评估契约与设计先行

[跨 TS/Rust 的最小账本验证接口](common-evaluability/REPORT.md)：业务数学公式留在各来源适配器；共同核检查有资格的区域、独立粗设计与细化映射、完整义务矩阵、证据绑定及显式 UNKNOWN。Rhythm 10细区域→4粗设计行，Shadow 16布尔纤维→8粗设计行；要求新增 amount 零/非零观测时原区域映射未决，按需求只增一位即可得到32个结构区域。8完整manifest、22故障请求及重复回放，期限只达单步已资格化条件保证，拒绝虚假100步/不变量申请。真实可达域不等同声明域。

```sh
cd experiments/observation-certificates/common-evaluability
shasum -a 256 -c MANIFEST.sha256
python3 -B run.py | cmp - results.json
```

## 部分可评估画像、粗设计桥接与安全期限

[需求驱动画像及有界普遍安全](eval-profile/REPORT.md)：真实上界和下界的最短坏路夹住实际坏路长度，已证安全期限由上界最早可能坏路前一宏步给出。Storybook 固定初态和 owner/guard/frame 的声明前20/100步只允许两类已资格回调，证明所有允许词至20/100步安全；下一步外部writer 未资格所以未知，并不等于生产系统变坏。始终维持前提的受限闭合动作族可归纳至任意有限步。粗设计的安全桥接不自动保证活性，缺返回、可用性或静默步势时进展未知。Wave 按命名端点目标评价，候选减少不必等于义务获保障；最坏未知义务反链展示多个不可比探针策略。10画像族、12设计桥接、10期限案例及72策略/90设计/120期限独立对照通过。

```sh
cd experiments/observation-certificates/eval-profile
shasum -a 256 -c SHA256SUMS
python3 -B run.py --verify .
```

## 原件闭合关系上的精确多步安全期限

[Shadow Rust 受限动作组合的可评估期限](bounded-evaluability/REPORT.md)：实际 owned setter 的声明结构域808记录×7动作=5656条精确转移，实验宏 increment-one 明示而非产品UI行为。粗设计正常成功下原版全词≤100步成立，最短失败101；私有单行变体404条结构边改变，最短坏路2。两版102个深度的所有**安全存活终点集合**完全相同，但普遍轨迹保障不同。允许明确 typed terminal 的独立粗设计下，505状态固定点给任意有限词的闭合证明；部分资格化控制只能报告保证下界0、最早未知1和已知坏路长度102。真实全程序环境/可达性未证。

```sh
cd experiments/observation-certificates/bounded-evaluability
shasum -a 256 -c MANIFEST.sha256
python3 -B run.py | cmp - results.json
```

## 需求引导的最小充分区域与时限投影

[反例引导约束区域最小横截集](sufficient-region/REPORT.md)：上界坏拼接给出切断路径的候选观测或假设超边；完备命中集合和独立May检查给出全部包含极小组合。Paint声明1680状态，四个不可比最小支撑，10次坏路径检查；Storybook 支撑随时限增长；Rust 双记录 A-preserve 仅需约束A，B自由，别名或未知writer使原条件失效。保持至少一个记录active时 keep-A/keep-B 两个静态条件不可比，候选协调守卫更宽但需真实来源桥接。39案例、33完整独立子集、288随机子集、1152路径语言等对照通过。最小性仅针对声明候选空间与代价，并非任意程序唯一最小。

[Shadow 有界需求的最小状态投影](requirement-projection/REPORT.md)：原版≤h正常安全精确最粗类只需 amount，私有变体还需enabled；完整粗行为逐步观察另需present。原版从指定初态、期限100动态分区每层1类，700类-动作访问（不含源码资格/首次分区构建），与原始精确关系得到同一100/101保证。实际原件私有探针对 enable→remove→disable，最终完整状态相同但第二步不同约束结论；未资格状态、动作及产品环境仍未知。

```sh
cd experiments/observation-certificates/sufficient-region
shasum -a 256 -c SHA256SUMS
python3 -B run.py --verify .
cd ../requirement-projection
shasum -a 256 -c MANIFEST.sha256
python3 -B run.py | cmp - results.json
```

## 跨语言源边界的组合支撑

[Wave C++ / Rust 组合支撑](composed-support/REPORT.md)：4400 个声明域输入组合中 110 个实际 Rust 解码后继；空或已合法的旧 owner 域内，一个 nonempty 观测位足以决定指定状态需求，而完整内容保障还需精确 owner。任意旧目的地及未认证输入保持未知。私有 fresh 守卫改变330条结构边，类型化像包含时复用已认证 Rust 行，无需新增 Rust 行；仅为声明域和合成调用模型，实际 caller 桥接另行验证。

```sh
cd experiments/observation-certificates/composed-support
shasum -a 256 -c MANIFEST.sha256
python3 -B run.py | cmp - results.json
```

[独立模块最小支撑与跨模块合成](composed-regions/REPORT.md)：独立异步积的 quotient 精确因子化，局部极小支撑带标签并集；一般合成需要初态、守卫、动作路径、坏域反射、预算和切面 frame。Paint×Storybook 声明域完整积53,760状态/153,216边，局部因子1,712状态/1,080边；显式每模块≤2动作的9态调度实验，恰100步146,258,751,072条模型路径。并非产品实际流量或普遍安全。局部最优不推出组合最优，跨模块 stale check/apply 最短4步坏路，需额外耦合条件。96个独立积与44个桥接穷举检查。

```sh
cd experiments/observation-certificates/composed-regions
shasum -a 256 -c SHA256SUMS
python3 -B run.py --verify .
```

[实际 Wave 调用者资格化](caller-qualification/REPORT.md)：以锁定 CXX 1.0.198 生成与默认构造链、实际调用者 Clang AST、微型 RustVec 原件验证强化 fresh 容器前提；400 个声明域请求中390局部拒绝、10条件性解码成功，局部状态只需 accepted，完整局部轨迹还需 journal。preseed 和删除拒绝 return 均使旧资格失效；后者8个旧接受前缀、382请求引入7种未资格 wire，未知不当拒绝。真实部署 ABI、其他 guards、资产与事务结果未证。

```sh
cd experiments/observation-certificates/caller-qualification
shasum -a 256 -c MANIFEST.sha256
python3 -B run.py | cmp - results.json
```

[定量评估的动作词边界与增量复用](counted-evaluability/REPORT.md)：固定 scenario × 动作词计数宇宙，分别计算可达/访问坏/全程安全上下界，区分全保证、已知坏见证与未知，绝不将词数当概率。粗 Paint × Storybook closed 20步 33,714,880,634,736 词中 8,981,956,616,976 安全，24,732,924,017,760 未知，加入明示 compatibility 后全认证。未知 writer 时不可直接相乘局部风险；条件图中最早可能坏1、受控已知坏2。沿已验 H100 checkpoint 延伸 H120，DP从冷启动1,310变为新增220，结果精确一致；初次建模和墙钟成本另计。707整数、80随机oracle、5冷/增量及303单调性复验，不是生产系统安全声明。

```sh
cd experiments/observation-certificates/counted-evaluability
shasum -a 256 -c SHA256SUMS
python3 -B run.py --verify .
```

[实际源边界的增量资格化](incremental-source/REPORT.md)：Wave C++/Rust 两种私有调用者修改由真实Clang AST自动定位，原件关系复用及新wire补资格。相同验证目标两次独立计时，preseed全量2.132/2.106秒、增量0.493/0.489秒；删除拒绝return全量2.119/2.081秒、增量0.924/0.911秒，语义输出逐字一致。主线程第三次重放也与封印逐字一致（耗时随环境浮动）。第二种修改390个规范owner依赖变化、实际值仅8变化，证明依赖失效不等同于行为已变。此为局部实测，不包括旧基线首次建立或应用整体验证。

```sh
cd experiments/observation-certificates/incremental-source
shasum -a 256 -c MANIFEST.sha256
python3 -B run.py | cmp - results.json
```

[跨版本行为与证明迁移](version-transport/REPORT.md)：统一 scenario/动作字映射和双极性状态对应，forward upper 传旧安全、reverse lower 须完整chunk lift并反射坏，分开旧微步坏和新宏完成端点。旧H预算依实际展开长度重算，不拷贝旧宇宙计数。Paint粗到细336旧unknown解决，controlled stale 312旧safe不能继承，24闭合兼容区域可复用；Rust prepareε/recheck 可传安全、stale 不可。三版本组合、13版本对、90随机partial、101宏层和15,246原图新词重放通过，限定声明模型而非产品全局。

```sh
cd experiments/observation-certificates/version-transport
shasum -a 256 -c SHA256SUMS
python3 -B run.py --verify .
```

[TypeScript 实际共享根的增量影响](ts-impact/REPORT.md)：Paint 109源文件AST扫描发现15个尺寸guard调用和6个常量读取端口。共享 MAX_EDGE 调整影响15调用及4常量读取，下游不透明保持未知；局部 PNG multiplier 仅影响局部，comment-only仅重绑原始source provenance。共享289行及PNG1252个结构数值元组，全部full/inc精确一致；受控共享/局部/注释首轮实测160.4→43.9ms、143.4→48.1ms、140.0→38.5ms，有限原件而非App benchmark。局部变更300个组合值改变但类别总数相同，单纯计数不足。直接复用C++/Rust实验的通用RowCache，root复采static/native/bridge均逐字一致。

```sh
cd experiments/observation-certificates/ts-impact
shasum -a 256 -c MANIFEST.sha256
node static.mjs > /tmp/ts-static.json && cmp static-results.json /tmp/ts-static.json
node run.mjs > /tmp/ts-impact.json && cmp results.json /tmp/ts-impact.json
python3 -B bridge.py /tmp/ts-impact.json | cmp - bridge-results.json
```

[未知行为语言上的定向探针选择](probe-language/REPORT.md)：固定尝试词宇宙按候选 lower/upper 坏语言 mask 分区，zeta 精确汇总未知量；有限预算适应极小极大优于只按候选数或覆盖贪心。Paint源资格域与受控10 policy：预算2最优剩4.122e12未知词，语言贪心7.655e12；4次自适应 vs 固定最小5（声明域）。原正确Paint三观测边际非次模，预算2按单位gain贪心解216根、精确232根；无通用覆盖近似保证。实际qualified bad prefix 可覆盖相同前缀尝试词下界，但一次安全执行不升级upper。未知partial候选可能使最坏探针增益为零；不以模型字数解释成生产概率。44源阈值、7,218子集、120随机博弈等独立重放通过。

```sh
cd experiments/observation-certificates/probe-language
shasum -a 256 -c SHA256SUMS
python3 -B run.py --verify .
```

[Python 实际 PageStore 生命周期及别名](python-lifecycle/REPORT.md)：自动AST识别经map别名写对象 indexed/parent_id、追加 index list 与读过滤/返回引用，650声明结构输入，两个观察投影9/18。drop parent 仅重验650动作、复用观察9/18；filter parent-none→not-indexed 则只重验18观察、复用650动作及另9观察。后者一般结构域256变化，而已满足一致性约束234输入无变化。旧列表、成员引用和 clear rebind 的原件探针区分owner与alias；重复ID、跨await/IO/重入保持明确范围/UNKNOWN。独立全量和增量表逐字一致；实测局部约178→132ms及181→93/144ms，非App性能承诺。

```sh
cd experiments/observation-certificates/python-lifecycle
shasum -a 256 -c MANIFEST.sha256
python3 -B run.py | cmp - results.json
```

[实际 Python 异步边界与引用 frame](async-frame/REPORT.md)：截取PagedContext第一await，owner活列表/元素浅引用/manifest嵌套外逃引用分离，clear重绑不使旧引用消失。68合法环境词×32子集=2176每模式，四模式8704实际CPython和独立AST/heap逐行相符。仅owner版本守卫仍留240入口frame违反；完整声明切面合成版本守卫192 VALUE三义务均满足，却仍有384已发嵌套manifest被改，STALE不能事后撤销。62不安全环境词推出声明最小五类触发事件；条件单调版本frame组合，不是生产并发bug或开放环境全称。外部router/IO/异常/ABA/后续await明确未知。

```sh
cd experiments/observation-certificates/async-frame
shasum -a 256 -c MANIFEST.sha256
python3 -B run.py | cmp - results.json
```

[探针的可扩展数学搜索与资源限额证书](scalable-probes/REPORT.md)：候选只有语言signature及所有剩余probe响应支持相同才可精确合并；仅语言相同而响应相关性不同反例。独立同构、localized probe、加法不相交义务下，n因子预算B及最小成本c最多触碰k=min(n,floor(B/c))，在线重标号证明 V_n(B)=(n-k)D0+V_k(B)。受控10,000副本B2仅保留2槽/7展开，精确残余；共享证据、跨模块依赖不同权重不适用。24副本B4资源封顶后合并独立合法上下界，保留有效policy与差距而非声称最优；partial Story最坏可证零改善。联合词域需(G,E)双坐标，不能简单相加unknown。60随机精确联合oracle及容量/对称/dominance和篡改负控通过；无生产行为概率假设。

```sh
cd experiments/observation-certificates/scalable-probes
shasum -a 256 -c SHA256SUMS
python3 -B run.py --verify .
```

[PageStore 参数化操作律与最粗观察商](parametric-store/REPORT.md)：按对象引用而非显示ID提取任意有限成员列表右偏字段覆盖及尾append，固定map任意有限词组合律结合；真实过滤器一致 iff 不一致引用集D为空，D_m=D_0\union targets，coherent入态及明示合法add_page/clear/add_index混合词任意有限前缀闭合。固定L、M与未来Boolean一致查询，P为可修复owner引用，U不可达；D触及U均DOOMED，否则保留D⊆P，构造区分词严格证明最粗2^|P|+1_{U≠∅}类。100个对象仅2可达，2^100不一致态精确5类；全部可达则不能压缩。任意长度结论来自书面归纳/区分定理，3328真实原件对照和trace仅机械机制证据。外逃引用历史、开放动态map、完整trace和系统并发不被这个商覆盖。

```sh
cd experiments/observation-certificates/parametric-store
shasum -a 256 -c MANIFEST.sha256
python3 -B run.py | cmp - results.json
```

[多需求最粗距离读出与共享边界](multi-query/REPORT.md)：无标签所有≤H路径三值安全读出，截断双极性距离对是全时限唯一最粗等价；单H仅最多3类。保留距离rank三角与有限降一见证的细化/上界lift即使拼出伪边仍精确原需求radius；不转移动作语言、活性、耦合新义务。多需求共享读出取距离向量交，但10独立位局部20块/统一1024块，避免无必要统一。确定性同scope层稳定meet成立，非确定性或跨scope不一定；局部后继关系join仅上界，joint须共同具体edge witness或无损join。Paint 1680态6需求，局部19块共享11，lift preserve 59边含52伪且原336起点radius精确；Story 32态8需求共享13块，某拼接伪循环仅导致UNKNOWN而非真实loop。9804词、1851层最粗枚举、180 joint及180 lift复验。

```sh
cd experiments/observation-certificates/multi-query
shasum -a 256 -c SHA256SUMS
python3 -B run.py --verify .
```

[动态 owner 与历史引用的精确观察商](dynamic-quotient/REPORT.md)：允许有限持久引用A重新插入、clear与索引，固定当前拓扑的最粗未来当前过滤器一致性查询为D∩A和非A的原商，2^|A|·(2^|P|+1_{U≠∅})类；clear仅清当前所有者，不清持久引用历史。新鲜coherent引用身份可忽略但须保留遮蔽哪个旧map key；不一致可重插引用池无界则无固定有限类界。m个同key不可达引用受控族最短区分期限恰2m；相同当前状态下若分别问n个旧引用是否曾变，可需2^n历史类。全称来自书面构造归纳，368实际源码切面/有限oracle只核验机制，外部写/开放调度未知。初版root发现集合遍历次序hash差异，修订版对全368行规范多重集排序，保留旧manifest及复现说明；root用不同PYTHONHASHSEED 433/791精确重放一致。

```sh
cd experiments/observation-certificates/dynamic-quotient
shasum -a 256 -c MANIFEST.sha256
python3 -B run.py | cmp - results.json
```

[不完全/误差观测的定量保障](uncertain-observation/REPORT.md)：区分upper-compatible U、lower-attainable L及条件lower-qualified J；min_U d⁺给通用稳妥时限，min_(L∩J)d⁻为区域反证，max_U截断d⁻为实际隐状态条件最早坏距上界（非所有路径必坏）。有限整数误差盒精确阈值Pareto反链，δ=0仍alias时提高同字段精度无济于事；无普遍metric→behavior Lipschitz。合理覆盖U的追加观测无法提高所有响应的最坏全域安全下界，但可缩窄实际隐状态未决量，结构性无lower证据不能靠测量填补。Paint真实旧captured/read在foreign callback后安全时限下降，Storybook延迟remaining读数亦如此；相关噪声须资格joint support，不能由边际拼联合。991整数盒、90适应、87非适应独立oracle复验通过，无实际产品执行或概率宣称。

```sh
cd experiments/observation-certificates/uncertain-observation
shasum -a 256 -c SHA256SUMS
python3 -B run.py --verify .
```

[文件流部分写入与发布边界](file-atomicity/REPORT.md)：Paint 实际 TS 源在注入传输契约下 288 行独立原件对照，Rust 11 个函数为完整 token/效应顺序静态资格。任意有限合法写入尝试下，不 seek 的 append 出错前缀累计为物理长度与逻辑长度之差，普通重试不能消除；stage 每次 seek 到逻辑长度，在明示 IO 契约下逻辑前缀恒为成功写入拼接，残留物理尾被 range guard 排除。去 seek 变体失去此保证；1170 有限词每模式，append/变体前缀违例各345、stage 0。发布先消耗 owner，再检查、sync/persist；确认丢失与清理失败须保留独立状态，cancel 不保证撤销已发布目标。真实 Rust IO、文件系统持久性与外部故障可达性仍未知。Root 独立复验源切面和 Python 结果逐字节一致。

```sh
cd experiments/observation-certificates/file-atomicity
shasum -a 256 -c MANIFEST.sha256
node ts-cut.mjs | cmp - ts-results.json
PYTHONHASHSEED=433 python3 -B run.py | cmp - results.json
```

[参数安全区域与 Pareto 证书](parameter-region/REPORT.md)：固定已资格化源关系及非负 sum/max 参数需求向量，双极性可达反链精确表达安全、已知失败和未决区域。最小坏路径可去环，无需逐项展开预算与时限；严格同一具体 seam 才可组合，相关预算不能取坐标外包盒。受控 Rust stale 协议全长安全 iff H≤3 或 pending≤1 或任一 owner apply=0；受控 Paint stale 同理得到有限/无限正交区域，Story 未知 writer 的可能失败最早21步而无具体坏见证。5,821 参数格点独立 budget-product oracle、5次证书篡改拒绝；反链最坏指数，不宣称通用运行加速。Root 独立逐字节复验通过。

```sh
cd experiments/observation-certificates/parameter-region
shasum -a 256 -c SHA256SUMS
python3 -B run.py --verify .
```

[双通道保存、恢复收据与探针下界](recovery-compose/REPORT.md)：Rhythm 实际 TS 持久化控制器与 storage 原件在合成传输/存储边界下，384 完整行独立 oracle 一致；Rust 六个函数全体 token/效应顺序静态资格。明确不可变快照、准确收据、外部不覆盖时，safe() 保障文件或恢复草稿至少一方内容为当前版本，不推出恢复元数据一致。无额外 timer/reentrancy/reset 且 u 次更新时，flush 最多 u+1 轮文件写与 2(u+1) 次恢复写。去第二 recovery 变体增加元数据旧但 safe 成立的行；版本复用越界反例、确认丢失等俱有明确模型边界。宽松收据模型的314不可分辨对最少需两个探针；在经过资格化的严格恢复原子契约下仅一个。Rust/IDB/持久性/真实并发尚未知；不能将长度+mtime 的检查视为 CAS。Root 再次独立逐字节重放通过。

```sh
cd experiments/observation-certificates/recovery-compose
shasum -a 256 -c MANIFEST.sha256
node ts-cut.mjs | cmp - ts-results.json
PYTHONHASHSEED=433 python3 -B run.py | cmp - results.json
```

[部分模型的极小补充资格包](qualification-regions/REPORT.md)：持久候选语义估值 Ω，路径支持取交、备选取并，禁止跨候选随意拼接。Rust 受控 recheck/atomic 两协议分别全长安全，忽略资格身份的并图却产生四步伪坏。Story 未知 writer 首个可能坏21步，精确待证义务是环境排除或 guard/reference/floor 三个 frame；联合证明和局部证明出现不同极小包，局部贪心成本不最优。未知世界可构成明确冲突子句，依赖闭包命中集给极小包及不可解见证；不把未决证明义务当成真实保障，非真空条件和不确定探针仍须保留。11源资格/受控域+88随机图，1,068 world/polarity、5,740 package 子集独立核验和5篡改拒绝；最坏包数指数，结构计数并非真实运行加速。Root 完整重放一致。

```sh
cd experiments/observation-certificates/qualification-regions
shasum -a 256 -c SHA256SUMS
python3 -B run.py --verify .
```

[可执行最大允许行为契约](permissive-contracts/REPORT.md)：指定真正可控制动作、环境闭包、必要动作组和 lower 可达选择义务后，以单调最大不动点构成最宽监督器；不得删除同一动作内的某条坏分支。Paint 条件化 apply gate 保护过期写，但缺独立拦截点或取消能力时不能保证整个操作，安全死锁必须记账。Rust 两 owner 动态 guard 允许12/16状态，两个不可比静态方案限制更多；两位观察可保持全监督器，一位安全但缩小许可域。Story 外部 writer 第21步未决，要求继续可选时 H20 可评估而 H21/永久无法保证。25资格/受控案例、48随机图，5,256策略/状态域与6,531有限动作子集穷举对照、5篡改拒绝；真实执行合同仍须单独资格化。

```sh
cd experiments/observation-certificates/permissive-contracts
shasum -a 256 -c SHA256SUMS
python3 -B run.py --verify .
```

[Vox 长链路证据依赖图与局部复验](evidence-graph/REPORT.md)：真实源码截取、624组 TS 原件模拟/独立 oracle、645个UTF16→UTF8范围模型，Rust12窄切面静态资格。局部原文映射虽正确，混合 CR/LF 剪接可能使两个独立换行合并，破坏整链同步；受控源变体的前端旧选区保护去除不被后端版本 guard 补偿。34声明/31条 typed AND/OR 规则及26基线收据，内容寻址最小重认证组；等效映射重构只需一结构复验，确定性范围条件下后端独立 guard 可保留。有限探针只限诊断，外部 UI 可达、IPC/持久性及真实 Rust 运行未知。Root 全部源切面与独立结果逐字节复验。

```sh
cd experiments/observation-certificates/evidence-graph
shasum -a 256 -c MANIFEST.sha256
node native.mjs | cmp - native-results.json
PYTHONHASHSEED=433 python3 -B run.py | cmp - results.json
```

[版本增量重认证与有限步保障退化](local-recertification/REPORT.md)：以局部语义签名变化为种子，取新旧 upper 关系的最小反向 dirty 闭包；外部前向闭合，保留最大允许域和 lower coaccess 证书，局部重算与冷全量不动点等价。事件驱动 min–max rank 表示首次不能保障的步数；永久安全域不变也可能存在有限时限退化，Storybook 受控提前外部 writer 使 H20→H12。804状态受控副本中39 dirty、765外部证书可复用，结构工作计数273 vs9600，不代表真实 runtime。Paint 删除 cancel 的 lower 资格即使 upper 不变也使初始完成保障消失；Rust纯安全保护不自动保留必须可选功能。跨版同事件模拟、坏反射、控制和可选资格满足前提才迁移定量保障。13版本对+64随机编辑、4751策略域穷举、30 rank 配对、7负例，Root 完整重放通过。

```sh
cd experiments/observation-certificates/local-recertification
shasum -a 256 -c SHA256SUMS
python3 -B run.py --verify .
```
