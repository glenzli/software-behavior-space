# 阶段73：当前 Wave 条件 pair 进入持久需求入口

阶段72源码 checker 原封不动，实际当前 Wave header/test 两处原件
只读字节匹配；读取归档 typed header 与完整固定 retained serial pair
条件资格，不运行 Clang/应用/真实测试，不从旧 graph edge/native
history 生成明细。新 static descriptor 归属于独立 pair owner，
原持久 qualify/assess/verify 分派不改，不冒充 stateless provider。
6 份冻结独立需求证明只引用外部阶段72资格（同原 seal），不重复嵌入
2.5MiB 回执，最大冻结 proof 413,819 bytes。

| 独立需求 | PASS | BAD | 缺口/不在 entered 域 | 主结果 |
|---|---:|---:|---|---|
| G1 n1-retired nonempty entered | 72 | 0 | 72 outside | SAT |
| G1 同域要求 slot0 offer | 36 | 0 | 36 missing offer | UNSAT |
| G1 同域所有 slot0 requested attempts | 36 | 0 | 36 source OPEN | UNKNOWN |
| G1 positive n-retired nonempty entered | 72 | 192 | 72 outside | UNSAT |
| G2 pair before empty ⇒ final empty | 88 | 0 | 52 outside | SAT |
| G3 n1 成功后继续两次 collect | 0 | 0 | 104 continuation OPEN /104 outside | UNKNOWN |

独立 G2 repeat 控制：160 个成功已完成前缀后 OPEN continuation，192 个
pair false 不进入成功前提，152 个未提供；下一完成钟均未知。G3 single
控制104个已进入 n1 pair 各有一次 clear 事件（源表达式出现），104
未提供，SAT 仅当前 pair。重复请求不对较短前缀冒充最终谓词。检查
unknown selection、已完成但监视缺读、空选择域等保守控制。
MISSING_REQUIRED_OFFER 反证保留 verified false guard 与 null 完成钟/
结果，不捏造 throw。已验坏 pair clock2。已证主判断的候选获取不追加。

专项6项全通过（一次私有运行4.363秒，非性能基准），包含冻结6 proof
逐项原核一次复验、现有 CLI owner dispatch 一次、external canonical
receipt >2MiB，拒绝 source/test 漂移、符号链接、伪造资格重封、错
clock/slots/selector/continuation、伪造缺 offer clock 与 actualRuntime
等。私有 owner 在**当前实际 Wave workspace**通过现有 verify 只读
header/test 并独立复验，g1-admitted 条件 SAT，source SHA
639210ea0fb3bff98c36f75cf378796ca79344388be4780fa89bae55968c83ec，
实际 runtime UNKNOWN（当前报告字节 SHA
d984ca1df65d59cccebdf127aefae5e87c73236717ffbb28dc8420c7008113b5）。
未运行应用/Compiler/native test，未新增实际观测行、探针或权限。

[规则](../../docs/assessment-wave-pair.md) · [专项测试](../../test/assessment/test_wave_pair.py)
