# 局部关系的共同中间边界：投影、连接及见证

[共同中间状态](call-link.md) · [有类型切面](qualified-cut.md) ·
[归档 C++ 方法资格](cpp-qualification.md) · [Rust 查找义务](rust-lookup-obligations.md) ·
[固定实验](../experiments/partial-glue/REPORT.md)。

此入口只核对 Stage38 固定串行有限夹具中 release→collect 的连接证据，
复用 Stage58 collect 六格条件来源资格。它不是通用组合求解器、
新语言前端或生产运行证明，不改变 Stage58 的 composition=NOT_QUALIFIED。
实际作用域、来源和未获证边界继续独立保存。

## 可组合条件

给定两段在同一细边界及身份/历史范围内已获证的上下关系
$L_i\subseteq T_i\subseteq U_i$，且入口、退出与权限合格，则有

$$
L_2\circ L_1\subseteq T_2\circ T_1\subseteq U_2\circ U_1.
$$

若存在中间环境更新或跨组件传递，须另证其合格关系 $B$，在三个关系之间
作有共同细边界的复合；不能把未资格化的 $B$ 当成恒等，也不要求已独立
获证的实际更新前后值相同。实际响应覆盖和相干下见证分别验证。
若局部上下界只作用于投影 $\pi$，两段各自存在的细中间状态 $y_1,y_2$
满足 $\pi(y_1)=\pi(y_2)$，并不能推出 $y_1=y_2$。因此投影下关系
不可直接当成共用中间见证的下关系。

一种可复用的充分条件是：对每个实际可接的、满足作用域的细中间态 $y$，
所需投影后继在**同一** $y$ 上拥有合格细提升。若全部允许响应均有
相应上覆盖且保持观察、出口及计步，才可推精确的相应投影关系。
一个具体连贯细见证足以支持相应存在性；它不证明每个同投影世界都存在
或按时完成。

连接证书需独立保存：

- 来源、工具、规则、作用域与实际证据/条件资格的身份；
- 中间细态及资源、分配出现、代次、调用实例和控制阶段；
- 同一物理/数学对象映射或已获证的显式资源传递；不能以来源名字、
  callerRef、token 值或两个字段名称不同推导真实身份或非别名；
- 读写足迹、相关别名与所有允许干扰/外部生命周期的证明；frame 只在
  确定证据范围内成立。顺次访问同一物理位置不必互斥，但要由真实前后
  序列连接；若重排或消去，需要另证读写与外部效果条件；
- 合格退出或可消费的前驱 token、有序事件出现及钟的独立对应。
  同一源码位置再次出现也是新的执行出现；幂等 WRITE 不删除。

对 OPEN 上界，保留已证前缀与缺口，不能填空后继、假返回或完成时钟。
需要全称最终保障时须处理所有实际许可响应；未获证动作不能由控制策略
删除后变成已完成。任何环境间隔、资源更换或时钟映射必须另外获证。

## 归档连接例与反例

Stage38 的固定模型有单 owner、两个读者槽、稳定外部保留 A/B 对象、
最多三次 publish 和完整串行命令边界。其完整状态含 fuel、current、
callback、retired 有序列表、readers 和两个 slots。Stage58 collect
记录的只是 (readerCount,retiredNonempty) 投影。

在此固定范围内，release:0 从 state25 到 state74，collect 到 state16。
共同完整中间态 74 的 retained list 为 [A]、current/callback 为 B、
读者数为零；collect 清空列表并返回 true。固定归档试次 507 的输入
确实为 acquire:0、publish:A、publish:B、release:0、collect，
仅最后一步的 before/after/out 实测记入该行；试次179 独立记录 release
的边界。二者是独立 fresh Fixture，不宣称两条日志为物理上的同一次
执行采样。连贯路径出自已获证有限图及试次507 的前缀，保留该试次同一 f.owner
及 epoch、外部保活和串行控制。右侧 Stage58 的 READ/WRITE/READ/EXIT
为条件源码顺序而非实际微步采样。release 的旧记录是夹具命令完成
与 null 输出，不新签析构函数的类型化 RETURN。

共同完整前态/后态和旧有限投影提升均核对后，352 个 release 进入的
collect 边各有一个正确的全态接点。只以两个投影值相等连接，得到
16,944 个候选配对，其中 16,592 个中间态不相等；132 个错误配对甚至
最终完整模型态也一样。**这是候选见证组合的错误，不是程序实际故障、
线上事件统计或物理执行次数。** 例如 state26 release:0→76，retired=[A]。
另一 state88 同投影却 retired=[B]，collect 可同样到17。从76 必须
提升到合法的 76→17 行，不得换用88→17 行冒充具体见证。条件投影
值结论仍可能正确，实际中间证据却错误。

Rust Stage42 中 cancel-gate 成功 CAS 的后生命周期=1 也匹配 claim2 的
某个前生命周期=1，但前者是取消前缀而非 claim1 的 observed_cancelled
同资源、同调用继续 token。故不能连接。真正 claim1→claim2 的局部
条件路径可用旧范围内的同分配/代次/调用实例及许可干扰证明；不获得
整方法完成。Stage57 lookup 仍 OPEN，尚无真实 lookup→claim1 的
资源及代次 transport；取消尾亦 OPEN。Wave 的完整串行方法钟与 Rust
ATOMIC_MICROSTEP 没有默认换算。

## 离线复验

以下只读取固定的 Stage38/42/48/57/58 源/归档/回执及候选字节。
检查候选封印并完整重新导出接点身份；不运行任何源、旧夹具、编译器或
真实应用，不重新签发旧语言资格。

    python3 -B scripts/partial_glue.py --proof
    python3 -B scripts/partial_glue.py --check experiments/partial-glue/receipts/proof.json
    python3 -B -m unittest discover -s test/partial_glue -v

该入口限定已固定完整模型，外部环境更新、其它 owner 或 OPEN 方法
不能由候选自报关系闭合。所有实际运行仍 UNKNOWN，无新增实际执行行。
