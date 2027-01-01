# Storybook Stage97 固定历史模型：截断时域查表与固定词语义的精确粒度差

本札记用已独立静态审阅的 Stage97 frozen plan/oracle，而非假定未来 checker 已验收，推导原「3个 query 类、7个词/转换类」之外的**按有限时域的最小类数**及恢复精确接口所缺的最小坐标。没有读当前应用源、运行模型/监控器/求解器、测试或实际应用。Stage97 是旧 source-bound History IR 在显式同一初始化普通 owned history、无重入/外部写、clone 正常或受控直接 throw、caller 捕获后继续等前提下的 n=7 声明数学模型；旧 native 校准未观察 n=7 target，实际 source/runtime/caller 仍不获证。opaque 是另一个环境菜单/声明 scope，并非同一 evidence view 的撤回，不能虚构 opaque 成功/坏/已完成。

## 1. 固定 n=7：query horizon 切面的精确最小粒度

令 i=0,…,6，r(i)=max(1,min(i,6−i))，序列为 1,1,2,3,2,1,1。Q0 为 cursor 合法且长度7不变，Q1 为 throw 不改变两按钮 getter，Q2 为 throw 不改变 cursor。Stage97 oracle 的 closed 菜单含 undo/redo 各自 normal/fail 四种完整响应槽；disabled null 是合法完成而非缺 offer；每个声明命令尝试计一步且 closed 都完成同一调用端口。扩展菜单加 opaque，enabled 对应 OPEN，无 qualified after/exit/完成钟，block 仍为已证 null。已证的 normal/fail 独立前提和路径保持，但不假定 opaque 后的任何结果。

在闭合固定模型中 Q1 首个可证反例的长度 r(i)：要有 failure 改变一按钮，须从边界进/出；每正常操作至多动1，重复靠近最近边界的 normal (r−1) 次后 fail（端点直接 inward fail）可达到；在此以前没有坏/OPEN。Q2 任一位置有启用方向的 fail 使 cursor 改变，首坏长度1。Q0 在所有已知边上保持。本数学关系中的 upper 完整和 lower witness 在这些前提下是条件模型的，不是现实 app 的证。

对 horizon 最大值 H≥0，记 M=H+1，$r_H(i)=\min(r(i),M)$。以 horizon-profile-support 的 (a,b) 表示固定三值 verdict lookup，逐菜单的 profile tuple 如下（全部数字同为声明 command-attempt clock，clipped；无坏/未排除风险在域外用 M）：

|菜单|Q0|Q1|Q2|
|---|---|---|---|
|closed|(M,M)|(r_H,r_H)|(1,1)|
|opaque extension|(1,M)|(1,r_H)|(1,1)|

第二行所有位置均存在一个启用方向的 immediate OPEN，故首次不能保证至多1，H0仍好；它不产生下坏、既有 normal/fail 下路径仍在独立原模型范围内，Q1/Q2 b 保原值。M>=1 所以 H=0 表中 (1,1) 都是 sentinel 同值，不是声称 H0 有坏。这里不比较两菜单为证据单调关系，也不把 opaque 的 attempt1 当完成方法1。

由已证三值前缀端点最小商，三个独立目标的所有 H∈[0,Hmax] verdict lookup 的唯一最粗 kernel 正为 $r_{Hmax}$ 的纤维（在每菜单**分别**），精确类数及成员：

|Hmax|两菜单各自的 query 类数|类|
|---:|---:|---|
|0|1|{0,1,2,3,4,5,6}|
|1|2|{0,1,5,6}；{2,3,4}|
|≥2|3|{0,1,5,6}；{2,4}；{3}|

证明：Q0,Q2 两端点在相应 scope 中恒定，Q1 的 b 即 r_H，closed 的 a 也等于 r_H。r_H 相异时两 profile 相异，从端点首次区分 horizon 直接得必要；相等时全部固定查询有同样标签。因而只需 Hmax=2 就已保留该模型任意未来**单纯 verdict horizon query**所需三类区分，但 H2的 clipped r_H=3 是 sentinel，若要复原 H3及更长的实际端点数值，仍需独立未截断 rank 证（已在 Stage97 预测），不能从截断符号3直接当作实有坏3。

对于固定授权 getters (canUndo,canRedo)（单纯数学候选观察，真实 gate 无权限），其三纤维为{0},{1,…,5},{6}。closed h1 安全域{2,3,4}，h2 安全域{3}，两者均无全安全非空 getter 纤维；h≥3无安全点。若仅求该门槛的精确可表达安全子域，可添加预知且独立合格的 bit $[r(i)>h]$；h1 getter 内出现真假，至少1 bit，足够1 bit。该 bit 必须由真实许可 pre-entry observer 或证明其数学值取得，不能事后读 outcome。若 h2 同理。若要求保这两问的完整 lookup（合并最大时域2）且 getters 已保，在内点{1,…,5} 同一 getter 纤维需区分 r_H=1,2,3，至少3 个新增取值（若独立二值字段至少2个）；例如共同已资格的阈值 bits [r>1],[r>2] 充分。这个信息数量界不等同实际采证成本或执行权限。

## 2. 同一 n=7：逐词 prefix 读出，而非全词量化结果

定义 W_H(i) 为每个原命令/环境**带标签的词** w（长度≤H）的 Q1 prefix 判定，closed 取 PASS/BAD；opaque 取按原已资格图的 PASS/BAD/OPEN，遇目标坏或 OPEN 的首界停止相应证明，不推断未知后的真实词。环境标签不是用户可选控制。这里只问词 verdict，不要求附具体返回 payload、readout/路径身份、首次失败位置或完整 observer（后者可能带来额外区分）。按所有 W_H 的 kernel 得到精确最粗有限 suffix-query 商，区别于所有 word 经 env/action 全称量化后仅问某 H 的 (a,b)。

closed Q1 的一命令直接失败分类如下（U=undo.fail、D=redo.fail；normal 全通过该 Q1）：

|i|0|1|2|3|4|5|6|
|---:|---|---|---|---|---|---|---|
|U|P|B|P|P|P|P|B|
|D|B|P|P|P|P|B|P|

由此 H1 恰三个类 {0,5},{1,6},{2,3,4}，与上一节的两类不同。到 H2：

- 0 vs 5：undo.normal ; redo.fail。0 blocked 后 redo.fail 坏；5→4→5，getter 不变。
- 1 vs 6：redo.normal ; undo.fail。1→2→1 getter 不变；6 blocked 后 undo.fail 坏。
- 2 vs 3 vs 4：undo.normal ; undo.fail 只使2初态这一组三点失败（2→1→0）；redo.normal ; redo.fail 只使4失败（4→5→6）；3 两者都好。
- H1 不同类已分，各前缀的判定继续可查，无需重新合并。

故 closed Q1 固定词查表 H=0/1/≥2 的精确最小类数为1/3/7。若同时保三目标的逐词判定，Q2 的 enabled fail 改 cursor 使 i0 vs5、i1 vs6 在 H1 进一步区分；其余 {2,3,4} 的所有四单命令 Q0/Q1/Q2 标签一致，所以 H1 恰五类 {0},{1},{2,3,4},{5},{6}。opaque 扩展 Q1 自身 H1 已同样五类：i0 的 undo.opaque block 为 PASS，而5该方向 OPEN；1 的 redo.opaque OPEN，而6 block PASS；三个中间点 normal/fail 都 Q1 PASS，两方向 opaque OPEN。opaque 三目标亦这五类。H2 的 closed 区分词均由独立合格的 normal/fail 路径组成，故扩展菜单也分出全7；没有对真实 arbitrary opaque 结果的完整词语言证明。

|目标接口|每 scope H0|H1|H2 或以后|
|---|---:|---:|---:|
|三个全称 horizon verdict (任一菜单)|1|2|3|
|closed Q1 逐词 prefix|1|3|7|
|closed 三目标或 opaque Q1/三目标的逐词 prefix|1|5|7|

这些是依所问只输出 label 的最小类数，并非工程实测。若另外要求保 getters/current observation、block/return/throw 的完整退出标签、实际下证引用等，增加相应 base 约束（不能借上表把这些合并）；例如 H0 查询单方面没有发生动作，label相同并不表示实际 getter 也相同。对于能精确执行**任意固定标签**连续动作且按原 Q1 回答 prefix 的 Markov/强商，H2已经给每两个 i 的区分词，故它至少7类；原完整模型 i 的七态自身满足，所以恰7（无需额外返回 payload，但在固定范围有资格的语义/身份不同于真实指针）。这比「当前三类 centroid」更精确：在 H=1 只需3/5个词查表类，仍不能称这样的有限 H 商可用于任意连续操作；需随着后续需求使用相应更强的可组合接口。若只求 sound upper，全称证明允许更粗关系并保留所有伪路径；不是所有粗 quotient 都必须7类才正确。

## 3. 独立符号参数族：两种粒度的增长及何时停止细化

以下仅定义**纯数学**导航族 i∈{0,…,N}, N≥1，采用同义 guard/getter、normal/fail/blocked 和 Q1；若还讨论 Q0，另定义其 length=N+1 的参数 requirement（不是原 Stage97 literal7 自动变化），Q2 同 cursor 失败条件。N 任意的证明只是上述符号关系的数学推广，不主张当前旧 source 对任意长度、caller 或 clone 行为都已资格，实际 Stage97 校准仅 N=6。

令 d(i)=max(1,min(i,N−i)), D=max(1,⌊N/2⌋)。与 §1 同一到边界导出 closed Q1 bad rank d，closed Q1 全 horizon verdict 的 clipped 端点 d_H=min(d,H+1)。0..N 的 d 恰取整数集合1..D（N=1 或2 均D=1），故最少 query 类数

$$
             C_{\mathrm{horizon}}(N,H)=\min(D,H+1).
$$

所有阈值查询的分区一旦 H≥D−1 就不再细分（精确未截断数值仍须独立证）。H1 的 closed Q1 逐词 readout 对 N≥3 有两个立即坏分组：{0,N−1} 仅 redo.fail 坏，{1,N} 仅 undo.fail 坏；若 N≥4 还有其余中间点一组。H0 全1类。N=1 两点在 H1 即被各自 inward failure 区分，N=2 中点两方向 failure 均坏、两个端点坏方向分别不同，H1 即三类。N=0 的单点退化 model（无启用方向、全部 blocked）只一类，d=∞、非本式的 N≥1 情形。

**命题（H≥2 的 closed Q1 固定词查表类数）。** 若 N≥3，最少类数为

$$
             C_{\mathrm{word}}(N,H)=\min(N+1,2H+3)\qquad(H\ge2).
$$

证明：所有 d(i)>H 的点在至 H 的任意词都好（即使实际位置不同），故同一类。每个 d(i)≤H 的点与这些 core 点可由一条长度 d(i) 的坏词区分。两点 d 不同且较小者≤H，沿较短 rank witness 区分，另一点到该时域所有词好。两点 d 相同、d≥2 时，必是镜像 i=d, j=N−d 且 i≠j，取 d−1 次 undo.normal 然后 undo.fail；前者到0触发 Q1，后者在最后一次失败前位于 N−2d+1≥2，且处在中间（j 本来≤N−2），失败后仍为内部，getter 不变。故 d 以内区分。d=1 的四点，两不同立即坏方向在1步分；同坏方向 (0,N−1) 用 undo.normal;redo.fail，(1,N) 用对称 redo.normal;undo.fail，在2步分，N≥3 成立。这样 d≤H 的所有点各自为一类，其数量是两端厚度 H+1 合计 $\min(N+1,2H+2)$，若尚有 d>H 的点加1个 core 类，得 $\min(N+1,2H+3)$。所有等值/差值已覆盖，没有根据单一经验轨迹猜出。

对同样固定符号族，若额外查询 Q0/Q2 或加入 opaque 的**已资格 prefix verdict**，前述 closed Q1 区分词仍有效；d>H core 对每个前 H 的已完成正常/失败前缀都距离任一端点至少1（末端之前至少2），故所有方向都启用；Q1始终好，Q2遇任何 fail 即坏，Q0已知边全好；若第一 opaque 在该词中出现必在内部，按独立合同 OPEN。故这些 core 的全部相应 proof-side 查询标签仍相同，H≥2 最小数仍如公式。H1的额外 query/opaque 情况在边上至少区分 endpoint/near-end：N≥3 恰4个近边点各自一类，若有 interior core 再加1；这不表示完整 opaque 真语言可得。

在 N≥3 的 closed Q1 族，全部状态首次在固定词查询中拆尽的 horizon 为 $\max(2,\lfloor(N-1)/2\rfloor)$：由前式要求 $2H+3\ge N+1$ 等价 $H\ge\lceil(N-2)/2\rceil=\lfloor(N-1)/2\rfloor$，且 H1仍至少有同类两不同点。稳定可执行 quotient 至少 N+1 类，因有限 H 已使每对可分；而保完整 i 本身足以精确按每个声明动作/response 转换并监控 Q1。这里不是说所有未来新 source 的强商有限，也不支持无关属性/实际 payload 的全局状态删除。只是显示同一固定语义中「多久前没有未知」所需的数值半径信息，和「某个具体动作词如何走」所需的方向、端点等信息不同。

## 4. 在定量 rank 粒度上恢复可复合接口的精确必要位

以 Stage97 n7 未截断 r 为已保留的 proof-side 字段，需要把它升级成可精确预测固定 labeled Q1 长词的 Markov/强接口（全7类必要，见 §2）。rank1 类有四个点 0,1,5,6，仅就在此 fiber，任何额外接口必须取至少4种**联合**不同值；若新增只允许二值字段，信息容量至少2个 bit。无需实际读整段文档内容：定义 proof-side

$$
 S(i)=[i>3],\quad E(i)=[i=0\ \lor\ i=6].
$$

rank1 时 (S,E) 分别为 (0,1),(0,0),(1,0),(1,1)，四点全分；rank2 仅 S 已区分2和4；rank3 单点。故 (r,S,E) 与 i 在数学细载体上双向因子化，具有完整同标签后继信息，作为强接口充分且容量下界达到。如果候选只有这两个额外 binary 字段，去掉其中任一个一定在 rank1 留下一对同类而有≤2的区分词，所以该有限字段目录的最小加性费用是 w_S+w_E（若两字段 tuple 联合资格/获取条件完整）。若 base 已保两 getter 布尔值，则端点与近端可区分，r1 只剩中间1/5配对，r2 同剩2/4，S 单 bit 即充分且必要；在同候选二值目录第一个区别需求至少1 bit。原完整 i 也可作为一多值字段，是否更廉价必须另按已授权获取成本比较。

这个小例的必要性不是由“i 在 AST 中被读写”直接推出：若仅 horizon lookup r 足够，且不必保 S/E；新增具体词的功能，才出现必要区分对、由粒度最小性证明所需坐标。也不是要求将 S/E 暴露给真实用户/控制器；证明侧状态或原隐藏 i 的数学获取资格与运行时允许的 pre-entry 观测是两份独立证明。若只有 getter 真实获准、没有取得 r 或 S，不能据此 implement gate 或 policy。若允许保守 upper，则可拒绝引入精确坐标并继续保留上伪路径；不足的 proof 作为 directed refinement 义务，而非制造真实 lower。

## 5. 独立静态边界

本札记只用 Stage97 frozen plan/ORACLE/GOALS/SCOPE 与独立 audit 已核验的固定七位置数学转移和需求；新增有限词类数、符号 N 推广、坐标容量/成本下界是演绎证明，未把 source/实际 n7 执行或未知 opaque 提升为闭合。实际非空、原环境和计步均按固定前提使用。未来若要执行这个模型、维护证据或在新版本复用，按现有 Stage97 owner 与 source/identity/phase/clock/coverage transport 核对；此处无新 owner/求解器/当前 source 复验、无共享 Git/实验/性能任务。
