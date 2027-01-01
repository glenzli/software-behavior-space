# 已资格化有限输入的符号来源名册与字面监视器细化

[实验报告](../experiments/symbolic-roster/REPORT.md) · [独立监视器请求](../experiments/symbolic-roster/monitor-request.json) · [证书](../experiments/symbolic-roster/receipts/proof.json)。

本期只对[阶段 51](python-qualification.md)与[阶段 54](typescript-qualification.md)
原有有限源资格作符号表示，保留每个原输入的精确装饰行、身份、条件关系和历史证据。
不是扩大 source 类型/输入域、合并物理事件或提供连续/无限域证明。
源回执及其工具固定后，先分别运行已有独立资格核验，再建立下面的符号侧车；
既不执行源程序，也不运行原生夹具或产生新的实际运行观测。

## 1. 原源 guard 的分区

固定独立声明的有限输入集合 D0。源资格已经核验的输入 D 是 D0 的子集；
其余 D0\D 显式 OPEN。原有源范围、标准类型、绑定和资源假设、外层单次
完成时钟都不变。对当前有资格的 Python table/guard 和 TypeScript 纯
原始字符串相等、短路 OR & 同源局部 helper 语法，从已独立核验的 AST
读取不同 guard 常量 C，而非从需求或候选报告取常量。

对每个 c∈C，cell Dc=D∩{c}；最后一份 D*=D\C。
这些 cell 互斥覆盖 D。为空的 cell 仅在**当前资格域**为空，不证明任意输入
域不可达，也不抹去未资格化点。每个非空 cell 对源基本 guard 的真假向量
固定；任何不同输入仍保留其 x、来源、退出及逐点关系引用。用一个
依赖 x 的参数化装饰式，而不是选定一个代表并覆盖别人的日志。
有限点集可直接核对覆盖与互斥，不从历史采样推定新域。

## 2. 有序 guarded tape

TypeScript 已资格化 tree 只含比较、OR 和把同一 x 传入静态 helper。
从左至右展开比较的出现次序为 1..n，j 是第一项相等的位置，若都不等，
j=n+1。重复字面量只可能由第一次命中决定 j。一个子树的比较连续占据
[l,r]；在其左边没有相等之前才进入，即 j≥l。若进入，则比较 i 的真值
是 j=i，OR 的左段末尾 u 给出左真短路条件 l≤j≤u，左假后转右条件 j≥u+1；
helper 进入/参数绑定/退出保留，返回 bool 来自 j∈[l,r]，整个外层返回
j≤n。由子树归纳可知有序 tape 的每个激活事件与旧 AST 路径一致。
每组守卫和所有源字节 span 都被固定；本证书另外逐点核对全结构路径
和旧独立 roster，含未命中分支，不以归纳文字代替机器校验。

Python 同理只需成员/非成员两种源分支。保留三个共同事件、成员的 lookup
及 RETURN、非成员的标准 ValueError 构造及 RAISE。参数槽 x、表值及键/值
源码引用的唯一查找、异常 message=已资格化固定 prefix+exact safe builtin
int 的标准十进制表示，都是明确受限的符号项。fresh local locationRef
是原调用内源位置模式，不被解释为跨次调用同一物理对象。

两种 tape 的激活顺序、结果项、外层 exit 和原源 branch ID 全部独立从
已核验来源读取、计算或比对。每个当前合格输入恢复完整 params/before/after、
source/actor/action/scope/qualification refs、原 pointRef/relationRef、
R⁻/R⁺、journal 和 exit，必须与原条件 receipt 的**完整行**逐字段相同。
历史记录保留原逐点 digest、资格及 evidence，不以代表行的观测替换其它行。
TypeScript 内层 helper 事件不是独立外层时钟。Python 异常消息及 TS
operand 都依输入变化。因而这是符号表示，不是原始完整行为关系的商，
也不是一次实际调用证明任意同组输入实际出现。

当前严格只读两个既有固定来源的5个 case：完整8/19输入、TS mixed 的一个
合格点和两个 OPEN、未知 Python 与 DOM 入口各一个 OPEN。不受支持的来源
没有 tape，没有完成出口或真实效果；未知点保持原 reason、身份、null 后继
和 OPEN 上关系。外部输入不能通过 tape materialization 自动变成合格行；
重构入口先核对原 caller 域与已资格化输入。原始历史或模型输出对此无授权。

## 3. 原 BIL 复用与独立需求细化

能使用现有 scalar IR 求值器的 cell 仍必须通过原输入域检查。
字符串集合直接使用现有 finite values domain。Python 残余整数集合可能不
连续；原 int domain 是区间，并要求区间所有整数都在声明域内。因此将离散
同 guard cell 的现有成员拆为其连续区间分量；不拿整个 hull 假装 exact，
不改变既有数值语义。BIL 证明只核验标量/guard，不代替 AST roster、日志、
条件调用或实际运行证据。源覆盖计数和每组标量表达访问均独立记录。

另取独立请求的 forbidden 公式，仅支持已有 monitor 的 bool literal、
not、有序短路 and、eq/ne 对已资格化 params/outcome read 与一个类型化
字面量的这个小 fragment。对每个 source cell 的此类原子读取：

- x 的等值前像按精确类型在当前 D 中取空或单点（bool 不是 int）。
- exception.message 的字面匹配取固定 prefix 与 canonical safe-int
  十进制逆，核验字符串表示及当前 cell 的成员资格。错误表示（如前导零）
  不会产生匹配。此处只证明当前 source 合格消息合同，不推及巨大整数或
  其它运行时消息构造。
- 常量读的等值前像是全 cell 或空集；不存在的字段标为 MISSING_READ，
  让原 monitor 按它的有序三值逻辑处理，而不是提前把未定义读当 false。

取各可变字面前像的并，把原 cell 细化为需要的单点以及剩余补集。
所有原子在细化 cell 中的值或未定义性固定；按 not、eq/ne 与**原有顺序**
短路 and 的结构归纳，原 monitor 分类在 cell 内固定。因此可复用一个
组内具体成员的评估。实际仍额外逐点运行旧 monitor 进行独立有限对照，
不声称本次端到端已跳过全部逐点检查。原始 source roster、tape、作用域和
全部具体 rowRef 不被 monitor 修改。匹配的非空 BAD cell 必须有当前真实
声明域的具体条件行 ref 作下见证；source OPEN 不会消费一次完成时钟。
全域完整、非空且全部 PASS 才条件 SAT；合格 BAD 足以反驳全称（UNSAT），
其余 UNKNOWN。UNKNOWN_OBSERVATION 与 OPEN_SOURCE 分开，BAD 不抹去
其它未知。

## 4. 复核

```bash
node --max-old-space-size=192 scripts/symbolic_roster.mjs --check experiments/symbolic-roster/receipts/proof.json
node --max-old-space-size=192 --test test/symbolic-roster.test.mjs
```

固定证书必须重新通过两个源资格核、独立分区、参数化 tape、全部旧装饰行、
旧历史引用、既有 BIL、独立 monitor 前像以及组/逐点对照。只计实际
modelSteps、expressionVisits、组/点 monitor 调用数、模板槽/展开事件数；
不计为端到端运行时加速或无限输入空间计算。真实运行一律 UNKNOWN，
跨调用组合 NOT_QUALIFIED，不产生新实际探针使用权限。
