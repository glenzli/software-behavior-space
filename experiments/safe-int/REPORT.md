# Shadow _orientation 有界精确 int 条件符号域

[数学条件](../../docs/safe-int.md) · [独立请求](request.json) · [证书](receipts/proof.json)。

固定真实 Shadow research_dng.py 源字节 SHA-256
`19cfee436df2a68f8acf497e06f0a4ef5c43dc02ed84ab346c9505a0386d3ed4`，
Stage51 原8点源码资格及 Stage60 finite symbolic tape。先复验既有可信
AST-only 原件，另独立从原字节 AST 重查普通选中定义、精确 int 参数、
四项 literal dict、同 x 的 not-in 分支、默认 f-string 消息及 RAISE、
唯一正常 lookup/RETURN，18个原有精确源 spans 均相同。新数学作用域
是 [−9007199254740991,9007199254740991] 的 abstract exact builtin int，
不是 arbitrary ℤ 或 bool/float/subclass/object。理想标准 primitive
操作语义是条件，完整抽象退出由有限源结构推出，不假定整个函数已完成。
实际 namespace/resource/representation/interruption/exception object identity
未获证，物理上关系 OPEN、实际运行 UNKNOWN。

同一 sourceRef，新 scopeRef
`30d009e6df2aa8e786083421d3a27c5c8c2f7f79f05ab281337e2df06e082327`，
原 scopeRef
`1720e464eebab5e6b0707507962bd268e8fe65cfa3b29a42ec64298f47915a05`
保持不变。新 semantic/qualification/actor/action 均不同。

## 符号来源关系

| 数学 cell | 数量 | 类型化出口 |
|---|---:|---|
| {0} |1|RETURN int 1|
| {3} |1|RETURN int 3|
| {5} |1|RETURN int 8|
| {6} |1|RETURN int 6|
| 其它有界精确 int |18,014,398,509,481,979|RAISE builtins.ValueError(P+dec(x))|

域总数18,014,398,509,481,983；四键六对不等且均入域，补集严格排除它们。
计数以数学 BigInt 精确十进制字符串，覆盖和非空不枚举巨大补集。
固定7个 guarded tape 槽、两个源 guard 分支、五个参数化 cell 每 cell
五个有序事件（25激活模板槽）与独立 AST 角色路径逐一匹配。
异常消息随 exact x 的 canonical decimal 改变；min/max 的16位 magnitude
及符号明确核对。新 fresh table locationRef 绑定新 scope；旧 locationRef
只用于同源语义位置角色的投影比较，不宣称同一实际对象。

原8个输入的完整 projected journal、RETURN/RAISE、消息/返回值、exit/branch
逐点都与旧冻结条件行一致。历史6个实际旧隔离观察+2仅条件点维持原作用域；
旧8域外 guardIR 输入4仍 UNKNOWN、matrix 仍 OPEN，新实际观测为0。
本次用原 BIL 仅核对原有限8个 guard 和4个 normal return；新巨大域
的完备性来自 AST +理想 primitive 语义结构，不为每点求值。

## 独立 typed 字面要求（forbidden）

| 请求 | source cells→refined | PASS 数量 | BAD 数量 | UNKNOWN_OBS | 条件全称 |
|---|---:|---:|---:|---:|---|
| guarded message=P+7 |5→6|N−1|1|0|UNSAT|
| unguarded message=P+7 |5→6|N−5|1|4|UNSAT|
| guarded message=P+07 |5→5|N|0|0|SAT|
| guarded message=P+5（5正常返回） |5→5|N|0|0|SAT|
| guarded message=P+9007199254740992 |5→5|N|0|0|SAT|
| typed 参数等于 MAX |5→6|N−1|1|0|UNSAT|
| typed 参数等于5 |5→5|N−1|1|0|UNSAT|
| guarded return=8 |5→5|N−1|1|0|UNSAT|
| 禁止任何 RAISE |5→5|4|N−4|0|UNSAT|
| 不合法 bool literal 或未资格化 monitor bridge |—|—|—|—|UNKNOWN|

N 是上述精确数学域数量。异常消息前像要验证 P 前缀、canonical 十进制逆、
安全范围与真实 RAISE 源分支；normal RETURN 无 exception.message 的
unguarded 读明确 UNKNOWN_OBSERVATION，而 guarded 先判断 RAISE 可安全跳过。
负零、前导零、加号、Unicode 数字、超界、float/bool/int subclass 表示和
动态 builtin/实际模块作用域都未获证。新数学 BAD 见证由域内 typed 值及
完整参数化类型出口实例给出，不是原程序近期执行。计数不是运行次数或概率。

## 复查

```bash
node --max-old-space-size=192 scripts/safe_int.mjs --check experiments/safe-int/receipts/proof.json
node --max-old-space-size=192 --test test/safe-int.test.mjs
```

7项 focused tests 全通过，含13项 resealed 篡改控制，另核对独立 AST/tape
角色、字面表/作用域、非法 decimal/type、缺读、旧身份不搬运、域外保持 OPEN。
固定证明 SHA-256
`cbee175a9a3b36e47db94902a8e653031d0146abfd644980c2b83fac7c8ba309`，
seal `da08ef688a3291fb5f03fb990922ae8f343dcc7a78034e896fbba293ca258826`，
两次独立例行复查输出相同 SHA
`d60d255415d672a74ac18e6bc69ee071d8329fa71af9be5f3755f216fc217070`。
未运行应用原函数、模块、bytecode、新原件或实际 native probe。
仅有界抽象源语义合同；实际 runtime authority UNKNOWN。
