# SBS：从 AST 和效果契约闭合条件，而非相信自由文本假设

固定 Storybook 9e3353d39418f1577248dfe74d986099ebd4e16f。上轮 effect-contract 的跨 native 因果证明将几个 frontend 条件暂列 P5。这里选择其中一个实际可拆开的异步状态保持问题，证明什么时候局部 ownership 规则可沿整条异步轨迹传播，以及怎样用真实守卫替代不必要的全域假设。不是完整的 TS/React/Rust checker，不证明生产所有线程可达性。代码与作业均为私有，不修改 app/SBS 源或 driver，无 app/native 构建、Lean、Codex 或网络。

## 1. 局部 guarded frame 的闭包定理

令 X 为一个明确语义域中的程序状态空间（包括 owner、对象引用、暂停的 continuation 及已发生效果）。固定对象 p、捕获基线引用 E。定义观察 π(x)=p.nativeState 的**引用**；它不是该对象的所有内部字段。令 G(x) 表示 p.publishing 为 truthy。令 R_i⊆X×X 为第 i 类可介入的具体动作关系，包含真实分支/外部调用对这一观察的作用。只要对于每个 i 都有

$$
\forall(x,y)\in R_i,\quad G(x)\Rightarrow \bigl(G(y)\land\pi(y)=\pi(x)\bigr),
$$

并且初值满足 G(x₀) 与 π(x₀)=E，则任意有限个这些动作的真实连续执行都保持 G 和 π=E。证明是对轨迹长度归纳：每一步用前一步保证的 G 重新满足该动作的前提，同时沿同一个 p、同一个 π 传递 E。这不是每一步独立挑选可能 state；中间具体见证必须相同。若考虑任意 await 期间动作，除上述逐类条件，尚需证明任意真实介入转移均由这组 R_i（或已证明其有同样保持性的其他关系）覆盖。

为什么写集能成为其中一条可自动检查规则：当某个 AST path 已证明只写普通记录的直接 slot 集合 W，且其中每次被调函数、取属性、赋值等均有不隐藏其他写/回调/异常的适用能力契约时，若 W 与 π 所依赖的字段及 G 所依赖的字段不相交，就得到上述关系的保持性。该条件足够，不是必要：若 W 与 guard 相交，还可以进一步证明写后 G 仍真，而不是见 write 就宣布反例。若未知 call、别名逃逸、getter/proxy 或外部副作用未被覆盖，应当给保守 unknown/top，不可按无写处理。

**不可省略 G 的保持性。** 只知道第一步在 G 时不写 nativeState，并不足以对下一步再次使用本结论。若第一步将 p.publishing 清空，仍保持 π=E，而第二步会走其他分支并改 π，则整个序列打破 π 保持。这个简单逻辑点在实际代码边界有对应的、可重放的反例（第4节）。

允许多个可能 owner 时，必须让每个关系对同一保护对象/slot 声明写权限，证明不同对象之间相关观察无别名；没有这条，名称不同不是独立对象。不同 workspace 或重新安装同名对象必须保留 identity/代；本轮仅做 frontend 同对象 slot 语义，不把它提升为 native generation/commit identity。

## 2. AST 抽取：一个真实、很小的 proof graph

固定 nativeSync.ts:20–22，函数 isEarlierRevision 返回 Date.parse 两个参数的比较；在 primitive string 和原生 intrinsic 无替换时，该 helper 对保护 slot 无写。**本轮 frame 并不需要日期值 canonical，也不要求比较结果正确排序。** 日期合法性只在上轮 rightmost-max/单调因果数值证明才有必要。效果证明依赖的是 Date.parse 不回写引用；TS 参数类型不是针对运行时的无条件事实。

nativeSync.ts:32–41 的真实路径：

1. workspace 不同，return null。
2. publishing truthy 且 workspace 匹配，读旧 deferred；根据已审阅 helper 判断是否替换 deferred；最后 return null。
3. AST 检查得到直接写集恰为 {project.deferredNativeUpdate}，保护集合 {project.nativeState, project.publishing} 不相交。故返回 null，保持引用 π 与 guard G；其它正常 reconcile 路径不会执行。当前 proof 不需要知道 deferred 中所有 payload 内容。

ProjectContext.tsx:178–180 的真实 provider 回调前缀：

1. active.current!==project 则返回。
2. 对同一实际 project,update 调用 reconcileNativeSnapshot。
3. 若结果 falsy，直接返回，不进入 history/UI/dispatch/alert 等后缀。

对 G 为真的同一 p，上一条路径给结果 null，因此前缀的 frame 可以和 callee frame 组成 provider frame。无需为这一次执行展开、分析所有后缀调用。对任意有限的**仅由此已证 provider callback** 构成的介入序列，将前述归纳定理直接应用即可。这个序列允许任意长度与任意合法 update，不是有限采样证明。

但是这一调用边界并非所有 await 干预者：syncTail 排队不是全应用唯一 owner 证明；真实转移还有不同 UI/lifecycle、active 换绑、传来的外部代码、对象别名等。即使已列出所有名字，也尚需证明每个真实可介入转移都保持 π,G。当前固定源包含 transferArtwork 共用 syncTail、另有 publishing/deferred 的写点；不能因选定 callback 的 AST frame 简单，就认定全部外部动作已覆盖。上轮 P5 的全域 owner/slot 隔离仍在 E 环境缺口内。

机器图中的最薄依赖种类见 results.json，分别绑定实际 AST slice、typed capability/predicate、guard cut、证明规则和目标：

| 选定目标 | 直接依赖及未闭合叶子 |
|---|---|
| F-deferral-native-reference | A-deferral + data/primitive string/Date intrinsic 契约；单次 G-path |
| F-deferral-native-and-guard | 同一 AST 写集，额外检查 guard footprint |
| F-provider-native-and-guard | provider 三语句 AST + callee-null frame + data 契约 |
| T-known-callback-prefix | 上述 provider frame + 初始 G、π=E；任意有限该类 callback 序列 |
| T-all-await-interleavings | 上述推导 + E-all-other-interferers-covered-and-frame-preserving；该叶 UNKNOWN |
| T-guard-revalidated-return | 独立 A-sync-path + 普通数据/同步无隐式副作用契约 + 特定 cut 的动态观察；不依赖前四个 frame，也无需 E |

局部 AST fact 的 CLOSED 是「在这个冻结语法子集上，已核验指定结构/显式 footprint」，不是「整个 runtime 的效果契约无条件成立」。typed contract 给出 subject、predicate（普通数据、primitive string、intrinsic、无未建模重入等）和保护写集；动态条件给具体 attempt/cut 与 observation。未知环境给明确量化 obligation，不由自由文本打勾。图回溯递归合并必要叶子：存在 unknown/unsupported 则 UNKNOWN；存在未被普遍证明的 contract/动态条件则 CONDITIONAL；所有适用叶子独立闭合且 proof rule 有效才 CLOSED。循环依赖不能用相互承诺自证，真正的递归推理需单独给不变式/归纳规则证书。已有 fixture 只闭合该 fixture 的观察，不提升到全域。

这种「最低」是选定证明路径的依赖闭包，不宣称所有证明路径存在唯一最小图；可尝试当前结论的其他充分条件，选择少依赖或可核验成本小的路径。下节就是实质删除需要未证 E 的另一证明。

## 3. 不一定要证明历史不变：源码守卫重新建立的最小布尔条件

固定一次真实 frontend 写尝试，从 await invoke 及 verifyWorkspace **正常完成、written=true 写入之后**开始考虑。记捕获的引用 state=S、expected=E；令 N 是紧接着 nativeState===expected 判定前 p.nativeState 的引用。限定随后普通 data 属性访问/赋值无隐藏钩子和异常、同步片段无外部插入；finally 时实际取出的局部变量 deferred 为 falsy。这里是已知条件下的一次 continuation，不声称全部真实执行满足这些观察，不要求过去 await 期间 π 从未改变。

nativeSync.ts:102–106 的语义为

$$
N'=\begin{cases}S,&N=E,\\ N,&N\ne E.\end{cases}
$$

并且只有前一分支才可能清 versionKind，需再满足 p.state===S。finally :110–115 清 publishing、取出并清 deferred；由于实际局部 deferred 为 falsy，短路使 isActive 和 receiveNativeUpdate 都不被调用。上述 scope 内其余写入不触及 nativeState，因此 post-finally 仍为 N'。:116–119 written 为 true，直接 return S 当且仅当 N'=S，否则 continue。

**精确结论（在所选 cut 及 scope 上）：**

$$
\mathrm{ImmediateReturn}(S)\iff (N=E)\lor(N=S).
$$

只需求两个引用相等谓词的 OR 这一 bit，不需要重新证明所有可能 await 历史都保持 N=E；它也是此条件域内判断立即返回的充分且必要的布尔分类，非整个状态/效果的最小商。证明直接分 N=E 与不等两类。特别地，N=S≠E 时仍可直接返回，却不会走清 versionKind 的分支，所以如果观察 versionKind，不能把二者折成同一 bit。初始 E=S 的退化情形公式仍成立，因为两个条件重复，source guard 进入 E 分支。

这给一般可复用的实践原则：若全历史 frame 只被后续真实 guard 用来重新检查某个值，而 query 只关心 guard 所决定的同步 suffix，不如沿该 guard cut 建立到 suffix postcondition 的精确关系；无须证明过强的历史不变性。只有当需求还包括旧效果/持续保持、progress 或 guard 之前某个变化，才需补足 history。不能把一次运行看到 guard=true 当作所有调用的普遍前提。因此本轮结论是可检的 path-conditioned theorem，不等于上轮 genuine native commit identity、monotonicity 或 effect-prefix 证明。

实际检查器利用 TypeScript AST 验证 capture、同一 local scope 的 await/verify、written=true、引用守卫及分支赋值、finally 的清槽/const deferred、短路 call、written/引用 return 和 continue。它不需要解析 invoke 内部作用，因为 theorem cut 位于其正常完成后；这正是减少未证条件的原因。若新增一个异步 await、调用、未知属性钩子或失去 same lexical binding，当前路径识别应失败或转入新的契约检查，而不是沿用原证书。

## 4. 真实 source 的虚拟局部编辑与实测证伪

只在私有内存版本的 deferral branch 最终 return null 之前插入：

    project.publishing = undefined;

AST 重新计算：显式写集从 {deferredNativeUpdate} 变为 {deferredNativeUpdate,publishing}。单次 nativeState reference frame 依旧可证；guard frame 不再满足，所有依赖其归纳的 provider frame/known-callback prefix 证明失效。这里不能仅凭写集相交叫产品 bug；进一步在同一私有虚拟版本中做两个受控实际 TS 函数调用，确实给出反例。原件与变体都用同一固定历史 helper、migrate clone、reconcile 返回 incoming、禁止原生 invoke 的显式 mock；底座引用 E 的 revision=0、local S=2、匹配 workspace 的两个消息 revisions=3,4。

| 源 | 第一次调用 | 第二次调用 |
|---|---|---|
| 冻结原件 | null；π=E；G 真；deferred=d3 | null；π=E；G 真；deferred=d4 |
| 仅内存的虚拟编辑 | null；π=E；G 假；deferred=d3 | 非 null；π≠E；G 假；旧 deferred=d3 |

变体确实分两步破坏目标；它不声称生产当前有该 edit 或这就是已观测产品故障。反例在约定语义下是对「只需要 π-frame，不需要 guard 保持即可任意次组合」这一假定的实际源变体见证。

无须重新证明所有不相关结论：虚拟 edit 在 deferral branch，独立 direct-return AST slice 的 digest 完全相同；重新抽取依然得到上节的路径定理，不依赖 deferral/Date 或 E。这种可复用性以**新源的实际重新抽取、相同词法绑定与契约仍在、严格 scope**为准，不是无条件依据旧 hash 传播到新整个仓库。此次检查重新生成虚拟源整体 SHA 和各局部摘要，未改真实 source。

三条受控原件同步尝试进一步独立实测 direct-return 条件。每条都在 mocked await 期间**真正重绑** p.nativeState=other，再将最终 N 设为 E、S 或 other；三种均正常 resolve，finally deferred 空，isActive mock 返回 true。

| N | N=E | N=S | 结果 | versionKind |
|---|---:|---:|---|---|
| E（曾改变后恢复） | 1 | 0 | return_submitted | cleared |
| S | 0 | 1 | return_submitted | raw 保留 |
| other | 0 | 0 | 继续到下一次外部调用 | raw 保留 |

第三条使用 STOP_AFTER_FIRST_ATTEMPT sentinel 只观察「继续」，不冒充完整产品失败。它们真实执行 frozen nativeSync.ts 的前端函数，验证表中每个路径，不证明生产预设这些干预能发生。包括 N=E 时曾经发生过引用改变，也说明 query 不需要全前缀的持续不变；另一方面若要证明没有发生这些改变，当然仍需独立 E/frame 证书。

## 5. 核验、失效与后续最小接线

check.mjs 使用现有固定 TypeScript 6.0.3（SHA 已核），读固定 Git nativeSync.ts、ProjectContext.tsx、history.ts 三个文件，核对全 SHA；AST 识别特定语法路径，显式拒绝 unknown call/作用域不合的 receiver/未知表达式等，不是通用 JS effect inference/类型系统。results.json 包含真实行段、AST slice hash、字段写读集、typed contracts/义务图、原件/变体与三条 guarded fixture 观察。所谓 reads 仅为分支内直接扫描结果，不是完整依赖闭包；guard 读取字段由单独 AST guard 记录。文件 liveSame 作为旁证，证书仅 frozen，不能以当前 live 文件不同而宣称新源已证明。

  node check.mjs > replay.json
  cmp results.json replay.json

两次输出字节一致。三类原 AST 事实、六个 proof targets；全 await coverage 明确 UNKNOWN。虚拟 edit 的 guard 帧传播停止；单步引用帧保持，direct-return 独立路径证明不失效；unknownExternal(project) 的虚拟插入被保守拒绝，循环依赖拒绝。两条实际隔离调用序列 × 2 events，加三条受控原件同步 continuation；非全程序测试，不编译运行 React/native。所有检查只在私有内存做 TS transpile，不修改仓库，不联网。

若将来给现有 orchestration 注册此 narrow capability，可保持输出很小：query 的 scope+cut；抽取到的 receiver/slot/guard 与 call summary 身份；带路径 guards 和 contract 标识的 proof edges；未闭合叶；证据/源摘要。只有真正从类型/对象构造、封闭 call graph、接口规约或 runtime trace 验收获得相应事实，才可将具体契约或动态叶改变为 closed/observed。新增源/编辑使相应局部抽取或调用绑定发生变化，则失效并沿反向边传播；同一个 dependency digest 仍需核对 scope 与观察目标。上轮 P1/P2/P3/P4 的 native 同代/单调/真实 event ID/commit-ACK binding 并未因此自动闭合：本轮只是把 P5 拆成一个可重复的有限关系定理、一个独立路径精确结论，以及不得隐去的剩余 owner closure。
