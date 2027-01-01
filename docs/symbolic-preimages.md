# 有类型的有限/余有限三值前像

[实验](../experiments/symbolic-preimages/REPORT.md) · [独立谓词基](../experiments/symbolic-preimages/request.json) · [证书](../experiments/symbolic-preimages/receipts/proof.json)

本期只建立一个数学前像代数 owner，不新增评估 CLI、原生监视器或源码提供者。
已独立资格化的阶段63/66抽象条件作用域分别提供 UTF-16 code-unit 原始字符串与
有界 exact builtin Python int。二者 wire 类型、输入身份、作用域及协议文本不能混作一种值。
原有限名册、旧源码资格和历史运行证据都不变。

## 1. 共同代数与语言规则

对已核验源名册的格子 \(C\)，记 \(\mathcal A_C\) 为有限子集及有限子集在 \(C\)
中的补集所成集合代数。相对补、并、交在此封闭。一组有限前像支持 \(K\) 最多
将整个单点/补集分区细化成 \(|K\cup K_{\rm source}|+1\) 格（仅非空者）。
这个支持必须由合格规则给出；任意非余有限 guard 不落入此结论。

实现用 tail bit 与有限 exception-support 表示相对已声明载体 D 的集合。
集合成员资格是 tail XOR 支持集成员；二元运算只访问两有限支持的并及 tail 的
布尔运算，不枚举补集。非空性、精确 cardinal 和见证单独由已资格化载体给出，
而不是从主机语言容器或无限域推断。原来源格子中的同一个 x 及有序事件模板
仍按该输入索引，细化不是把所有值或实际调用出现合并为同一个。

共同 [core](../src/symbolic_preimages/core.py) 不解析任一源语言 wire。
固定 [archive](../src/symbolic_preimages/archive.py) 绑定两个先前已验源回执、
各自数学值/等式及读域规则；整数使用 canonical ASCII decimal 和精确有界整数，
字符串比较按原始 uint16 序列（含 lone surrogate）。协议/ASCII 文本是另一明确
类型；并不默认能与 TS 原始字符串进行同一原生比较。完整退出的已获证字段为
读域；无实际模块、真实观察权限、外部状态或多次执行保证。

参数与合格 typed literal 的相等前像是单点或空；同一已合格参数两个读值相等。
Python 的 \(M_P(x)=P+\operatorname{dec}(x)\) 与合法文本相等，可按固定前缀和
唯一 canonical decimal 逆求单点，且须仍在该 RAISE 源格。两个同一 x 的固定
前缀消息相等当且仅当前缀相等（字符串右消）。固定退出字段在源格中为常量。
支持有限 eager array 的相等/不等与 contains：先要求全部值已定义，再比较结构与
各元素有限前像；当前不支持任意 record 构造、一般算术、动态文本规则或任意 DSL。
不合法的 typed wire 不是已定义不等；可在请求准入直接拒绝。未获证比较为 U。

## 2. 三值及有序停止

在 C 的已获证值比较上，令 E 为有定义且规则合格的区域，\(T\subseteq E\) 为真
前像。则 \(F=E\setminus T\)、\(U=C\setminus E\)。三者不交、覆盖 C。对 not
交换 T/F，保持 U。对有序 and 的第 i 个谓词，写 \(P_0=C\)，
\(P_i=P_{i-1}\cap T_i\)。则

\[
T=P_m,\qquad F=\bigsqcup_i(P_{i-1}\cap F_i),\qquad
U=\bigsqcup_i(P_{i-1}\cap U_i).
\]

证明：每步把尚待求值的前缀 P 分为真（继续）、假（停止）、未知（停止）；
归纳即得不交全覆盖，有限/余有限代数封闭仍成立。因此先 false 可跳过未知读；
先未知读并不会因后来 false 改成已知。eager array 要求其每个元素读都定义，
不能因数组长度不等或前一元素已匹配跳过后面缺读。已获证比较才有上述精确
前像；未获证操作的 U 是保守认识缺口，不推出实际值不存在。

当前 U 最终只输出分类集合，内部 term admission 区分已知缺字段与资格缺口，
**尚无完整逐次 read occurrence/diagnostic ledger**。这不是新的原生监视证据
或实际读取授权；不能用它替换既有 native monitor。对完整非空合格理想载体，
有非空 T（forbidden BAD）即可反驳条件全称，无 T 且全 F 才可给条件 SAT，
其余 UNKNOWN。OPEN 源名册不由监视器关闭；即使常假要求也不自动获源资格。

## 3. 核验与使用边界

[固定证书 owner](../src/symbolic_preimages/certificate.py) 按 exact pin 复用阶段
51/54/60/63/66 的已验归档，**不在本次复跑源码资格**。对独立输入的 13+13
谓词基产生有序公式，在两种抽象数学格子计算前像；仅在原8/19声明点上有
限定 ASCII / safe-int 的投影，用原 data-only monitor 对照。未合格跨 sort 比较、
surrogate wire 桥、旧 OPEN 作用域都不接受。有限逐点一致是交集证据，不是
扩大数学载体或任意语法的证明；数学保证来自本页规则及独立源资格。

从仓库根目录运行 [专项测试](../test/symbolic_preimages/test_certificate.py)：

```sh
python3 -I -S -B test/symbolic_preimages/test_certificate.py -v
```

无需另一个 CLI；固定归档的 `check_archive()` 可直接供专项静态核验。无 app、
源码执行、native 重放或新实际行，实际运行 UNKNOWN，物理 carrier 仍 OPEN。
