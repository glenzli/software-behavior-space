# 有界精确 builtin int 的抽象表查找与类型化异常符号域

[实验报告](../experiments/safe-int/REPORT.md) · [独立作用域请求](../experiments/safe-int/request.json) · [归档证书](../experiments/safe-int/receipts/proof.json)。

本期针对 Stage51 的固定 Shadow _orientation 和 Stage60 的有限符号 tape，
建立**另一个明确的抽象语义合同**。旧8点 caller、旧源码资格、matrix OPEN
均保持不变。不是任意 Python 程序到 BIL，也不把历史观察扩大为全域实测。
旧可信 AST 核验只固定原源/证据；新的完整条件出口由独立语法和数学合同证明。

## 1. 精确有界数学域与理想 primitive 语义

令 M=2^53−1=9007199254740991，D 为闭区间 [−M,M] 内的全部整数。
此处精确整数的类型是 abstract exact builtin Python int，不能以 bool、float、
int subclass、可转换对象或任意 ℤ 代替。

使用 `{sort:"EXACT_BUILTIN_PYTHON_INT_SAFE_DECIMAL",decimal:"…" }` 的独立
带类型 canonical decimal 表示。只接受 ASCII 十进制：0 只用 "0"，
其它为非零首位的十进制数字，负数仅一个前置负号；无加号、负零、前导零、
空白、指数、小数点或其它 Unicode 数字。以 BigInt 检查精确有界性、再核对
canonical roundtrip。此对象是**数学表示**，不能从 JSON 对象或数字 token
推断实际 Python 运行时类型。D 中最大 magnitude 16 个十进制数字，
标准理想 exact-int decimal 表示为全函数且单射。此处不是任意大整数
转换定理，亦不承诺实际引擎的 allocation/formatting/resource 成功。

固定 _orientation 原字节及 Stage51 可信 Python 3.14.2 AST parser 配置。
前端不导入应用文件、不执行模块/annotation、原函数或应用 bytecode。
独立核对唯一普通选中定义、一个精确参数（int 注解只是定义类型信息），
三个语句实际 shape：唯一 fresh local int literal dict；同一 x 对其
not-in 检查；真分支单一标准 ValueError(f"fixed-prefix{x}") RAISE，
无 else；假后继单一同表同 x lookup RETURN。检查所有18个源码 span、
键/值均确切 builtin int literal、键互异、f-string 单一 x、
默认 format 无显式 conversion/format_spec、实际控制及调用 roster。
无法仅靠 AST 对任意 Python 对象或外部库保证这些语义，故需要新合同：
标准理想 exact-int equality/hash、literal dict 的 extensional membership
与对应 lookup；standard default exact-int decimal 格式、固定前缀、标准
builtin ValueError 的类型和消息构造及 RAISE；普通干净孤立的选中定义绑定、
无 monkeypatch、动态别名或外部环境变化。理想 primitive operation 的语义
为全函数，**不是假定整个函数已经完成**。由有限的三个语句及成员分支
结构可推出抽象完整 RETURN 或 RAISE。在真实机器上 actual builtin、入口
类型、分配/格式化/异常构造等资源、可表示性及无外部中断须另外取得资格，
否则物理关系保持 OPEN。只投影 typed RETURN int 或 typed builtins.ValueError
+确切 message 与有序本地源事件，不是 traceback、异常对象物理身份或内存。

## 2. 精确集合分区和参数化出口

从独立 AST 的 literal map f 读取键 K={0,3,5,6}（均在新数学 D 内）。
四个单点 {k} 两两不交；补集 D∖K 排除恰是 K，因此与它们互斥且合起来
精确覆盖 D。无须枚举非成员，直接由集合规则与键唯一性证明：
每个 k 返回 f(k)，非成员必走一个标准 RAISE 路径，消息为固定 P+dec(x)。
TypeError、其它异常和资源破坏等未获证真实情况仍 OPEN，不以抽象 RAISE
排除实际的其它响应。精确整数数量：

- |D| = 2M+1 = 18,014,398,509,481,983。
- |D∖K| = |D|−4 = 18,014,398,509,481,979。

数量以精确十进制字符串表示，不转成不安全 JSON Number。补集的域内
非空见证可取 −M；去掉独立需求的新有限点后，从 −M 开始跳过被排除键即可
取得一个确切当前数学域成员。没有枚举大量输入，不根据少数实际旧点来断言
整个 D。集合计数不是运行次数或真实概率。

同一套 Stage60 guarded tape 原规则生成7个事件槽，按新 scope 重新计算
fresh local locationRef；此引用是同一调用内局部表的来源位置模式，不是
跨调用同一物理对象。源类型和 scope 的身份分离。参数项保留同一 typed x，
正常 lookup 返回值及其键/值 source anchor 固定；非成员 message 的符号项
保留 x 的 canonical decimal，而不是用某个异常代表行代替全部异常。
独立 AST 分支 checker 逐一核对四个单点和补集的五个完整有序模板及对应
源角色/出口：PARAMETER_BOUND、LOCAL_LITERAL_TABLE_BUILD、
LOCAL_MEMBERSHIP_GUARD 后，分别 LOOKUP/RETURN 或异常构造/RAISE。
两个 true/false guard 源分支，五个值语义 cell，每 cell 5个有序事件。
相同 guard 的 INPUT 仍不是同一个调用出现或完整具体异常。
此数学条件域内参数化投影上下关系相等；真实运行上关系 OPEN。
不声明跨调用组合或实际时钟。

## 3. 原有限8点与独立 typed monitor

仅对原8点恢复各旧完整 projected ordered journal、RETURN/RAISE、exit，
同一原功能分支和语义值；新 local locationRef 仅以源位置角色投影到旧
source-location 字段作比较，不等同物理身份。老证据六个实际隔离观察、
两个仅条件点都留原 scope，不被复用于新域的实际调用。原 matrix 保持 OPEN，
原有限 guardIR 的域外值4仍 UNKNOWN。旧 evaluator 只核验8点和其中 normal
四点，**不**用其去计算巨大新域或改掉旧声明。

独立需求只用本数学 scope 合格的少数字面监视器。精确 typed 参数等值：
在 D 的前像是对应单点。标准异常 message 字面匹配：只有当固定 prefix
一致、余串是 canonical bounded decimal，且逆出的 x 不属于 K，才可能有
单点异常前像；前导零、负零、超界、普通 table key（它走 RETURN）都没有
该异常匹配前像。在补集中匹配时独立拆成该单点和余下补集，仍互斥全覆盖，
精确 count 由减法，不枚举补集。若已是源 key 单点，不增加分区。
typed outcome.kind 和有 guard 的 RETURN 精确整数比较在 source cell 恒定。

guarded exception-message 先判断 RAISE，普通 RETURN 不读取异常字段；
unguarded message 在普通 RETURN 没有字段，为 UNKNOWN_OBSERVATION，
不得补 false。对一个合格非空 BAD cell，可给出当前数学 D 的具体 typed x
和已参数化出口实例，反驳该条件全称。无 BAD 且全体条件合格、读数定义且
PASS 才 SAT；其余 UNKNOWN。BAD 不抹去其它观察未知。
不支持的 literal type/monitor bridge/任意谓词不作推断；
新范围不注册为原 native assessment monitor。全部计数是抽象声明点数，
没有新增实际运行、调用、探针、跨调用或环境权限。

## 4. 核验

```bash
node --max-old-space-size=192 scripts/safe_int.mjs --check experiments/safe-int/receipts/proof.json
node --max-old-space-size=192 --test test/safe-int.test.mjs
```

固定源资格、独立 AST、明确 bounded math scope、literal map partition、
有序 typed tape、原8点投影与 independent monitor 前像均需复验。
全部真实运行 authority UNKNOWN；不执行应用/原函数、原生编译或新原件采集。
