# Rust 查找切面：语法证据与语义资格缺口

[旧有类型切面](qualified-cut.md) · [局部微步消去](weak-cut.md) ·
[本轮归档证据](../experiments/rust-lookup-obligations/REPORT.md)。

这一入口只接收已封存 Shadow 的 Rust entry_handles、其包装及两个调用方的
语法证据，**不是 Rust 语言的语义资格提供者**。沿用阶段 42 的归档准入与
源码 UTF-8 字节跨度核对；额外固定原有 lookup AST、阶段 42/48 回执和两份
研究记录。不执行 Rust 源程序、不调用编译器、不重新解析源码、不改旧
标量 compileCut。对 AST 中不透明的元组仅核对三个固定源码片段；
不从普通名称推出 DefId、trait 实例、编译器确认的类型、所有权或副作用。

## 从结构到候选路径

- entry_handles 已封存 AST 显示零 token 分支、lock/try/map_err、
  iter/find 和 Option map/ok_or 形状。AST 的元组合成仍标为 opaque。
  包装 state 只有固定源码片段，两个调用方的 AST 分别显示
  state(token)? 和 entry_handles(token) 的 let-else。
  本轮独立重建 22 处源码跨度和 22 个结构槽（分支、未解析操作和
  OPEN 边界）；这些槽不是完整、互斥的实际语言响应名册。
- 归档 docket 是独立的补证任务清单而非 solver 的输入点。其 29 处
  源码跨度同时重绑到固定原件；22 处语法跨度与之有 15 个精确相同、
  7 个明确包含关系。三元组的三条调用面跨度分别为
  [8006,8030)、[8052,8085)、[8107,8144)，均在 opaque
  父节点 [7984,8163) 中。字段声明的两种取法是整行和精确声明片段。
  声明类型与返回元组签名相符不意味着运行类型和真实 clone 目标已获证。
- 独立归档重建的结构槽与 docket 的 22 槽按 ID、种类一致；
  每槽的实际响应或不可达证明仍没有签发。后继、异常、等待、清理及没有
  返回的操作可能需要细化。真实轨迹覆盖应由语言规则与可信依赖的独立响应
  roster 证明，并处理各分支的映射、排除或 OPEN；不能把语法槽数、所有
  提供者的请求数或未见到异常当作完成率。

## 补证连接

docket 有 26 个具体义务端口：4 项归档语法事实、1 项条件数学规则、
21 个 OPEN 提供者请求。每项固定来源、语义规则及作用域身份、实际依赖
投影、源码锚点及端口身份；六项假设区间保存建立、使用与失效边界。
本轮验证引用和依赖有向无环、独立源锚点及旧回执绑定，不执行请求中的
证明提供者。归档研究记录的条件数学规则本身不提供实际源执行见证。
后续可信提供者须独立证明实际消费的投影，不得直接提交自封 digest。

对于**已获得、被结构锁稳定保护的有限有序表** $L$ 和非零 token $k$，
如果已经独立确认正常的标准 iter/find、字段读取和 u64 相等语义，
选择索引为

$$
j=\min\{i\mid L_i.\mathrm{token}=k\}
$$

（集合为空则 miss）。这个条件规则不是实际锁取得、扫描完成或
整个 lookup 成功的证明。零 token 的提前返回同样还需要真实的 primitive
控制与构造语义；不依赖 clone/lock 的条件分支不应因无关证明而阻塞。

一个共同的选中行索引确定 registry、entry epoch、allocation occurrence、
world/invocation 和三种**字段接收者**的关系。禁止把三种投影分别取值做
笛卡尔乘积：同 token 的不同表实例或时刻可产生不同对象，甚至单时刻各自唯一
也不推出跨时刻相同。获得结构锁不冻结 Arc 指向的原子值；行借用、Arc 自身
所有权、真实 clone 目标、外部取消句柄的 effect 和 wrapper 丢弃句柄的 Drop
是不同的语义义务。用后续 CAS 的前提时须另证许可的全部写者干扰范围、
同一实际分配/代次/调用实例、正常退出和清理。具体 join 中不必证明无关的
外部取消传播，但若需求涵盖 cancel 尾部的实际结果则必须另签 tail 证据。

## 证书边界与复查

sourceRef 仍是旧源身份，原 qualificationRef 只是旧证据谱系。
syntaxRef 和 docket 的 semanticRuleRef 标识本轮语法记录/待验证规则，
**不是新的语义 qualificationRef**。新 pointRef、newQualificationRef、
after、exit、journal 全为 null，下关系 Rminus=[]，
上界 Rplus={kind:"OPEN",carrierClosed:false}；不删除潜在实际后继。
实际查找完成、取消尾部、实际时钟与运行均 UNKNOWN，时钟 UNQUALIFIED。
没有语法事实提升成真实执行行，亦未把 lookup 时钟绑定为阶段 42/48 的
ATOMIC_MICROSTEP。此类型不注册为已完成调用提供者、不进入需求过滤后的
solver roster。

    node --max-old-space-size=96 scripts/rust_lookup_obligations.mjs
    node --max-old-space-size=96 scripts/rust_lookup_obligations.mjs --check experiments/rust-lookup-obligations/receipts/proof.json
    node --max-old-space-size=96 --test test/rust-lookup-obligations.test.mjs

校验以可信固定根重建整个回执；候选不能决定来源、语法、义务和完整性。
固定根漂移拒绝旧证书，不等于反驳源命题或自动签发新语义结果。
