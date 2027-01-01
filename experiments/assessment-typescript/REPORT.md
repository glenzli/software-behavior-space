# 阶段 55：TypeScript 固定资格提供者的单次退出评估

## 数据与范围

Stage54 原资格回执 experiments/typescript-qualification/receipts/proof.json SHA-256 e7a018673ec2d13f1cfa445a77ad3aa70606ab8cd07a12ee05a42fd16b9d0124，seal e41d77ee0dcd50047e7aff9281fc0793f68c23aa4a64b06aeb416a7742e5498e；旧源是 Paint src/ui/tools.ts 固定字节 SHA-256 414a3f1e5a298022df530d62b6e4bdc1a9f643305f96ff317fa8c1003715afae。只调用原 AST-only 资格 checker，未执行原应用、函数或模块。

类型化扩展注册 experiments/assessment-typescript/provider-v2.json SHA-256 da9da9d130e63eda31f11ec408b30ba974b10ad8dcd926c105ee8f1a49c4e584，未改原注册表及 Stage50–54 冻结代码。原调用完整前提、primitive-string 源域和源/作用域/身份/时钟均从已复核回执绑定。旧 Python builtin-int 与 TS primitive-string-or-null caller 不混合。TS 范围内只有实际已资格化的 Boolean RETURN，没有异常资格的扩大。

| 独立请求 | 主结论 | 原消费者的分类 |
|---|---|---|
| typed-returns | SAT | 19 PASS |
| only-select-true | UNSAT | 15 PASS，4 BAD |
| mixed-accept | UNKNOWN | 1 PASS，2 OPEN_SOURCE |
| mixed-refute | UNSAT | 1 BAD，2 OPEN_SOURCE |
| dom-open | UNKNOWN | 1 OPEN_SOURCE |

typed-returns 的十九个输入均有条件 Boolean RETURN，历史十九点也有归档隔离观察；五 true、十四 false，六条已资格化短路路径。only-select-true 是独立且故意不匹配的需求，只允许 select 为真，四个真实条件坏出口足以反驳它。mix 两个请求使用另一个作用域，select 的已资格化 true 是此域的条件源证明而非历史观察；另两个输入仍 OPEN，禁止谓词恒假也不能证完成。混合域的已获证 select 违反 no-true 全称要求时即可 UNSAT，两个未闭合点不构成额外反例。DOM 的未支持 textInput(null) 无合格语义名册，不能凭可读语法定位判定退出，亦未据此推断异常。

所有 OPEN 都无合格完成步（null），其缺口不凭想象增加后继、返回或 journal。不把 Python、TS 同名的单次完成时钟与 Storybook 的尝试/空转/拒绝命令时钟合并。TS 同源直接 helper 的操作顺序仅作原提供者绑定和审计，保留外层一次完成，不由局部 helper 合成任意方法时钟。

## 验收

7 项聚焦测试通过（一次本地开发验证约 1.427 s，非性能基准）。覆盖完整与混合域、已知条件坏见证保留、DOM OPEN、删除分支绑定、伪造 RAISE/OPEN 完成、跨 Python/TS 来源或证明（即使重新密封）、旧 provider 复验，以及伪造原报告的拒绝。

隔离副本五项 TS 封装独立 --check 均通过；旧 Storybook 和 Python 原封装通过 v2 校验后代表报告与阶段 53 原结果逐字节相同（没有改写原封装或旧 checker）。新增 TS 代表报告亦与开发回执逐字节一致。另在同一可弃副本做实际源字节变动负控：固定归档 tools.ts.txt 追加换行，旧 TS 封装校验拒绝（exit 2，ENTRY_PROVIDER_DEPENDENCY_DRIFT，checked=false / UNKNOWN），之后恢复原字节。原 SHA/变动 SHA 与实际结果见 receipts/source-drift-control.json，非生产源修改或数学反例。当前支持目标仅为独立退出谓词，不证明多调用、实际外部权限或任意 TypeScript 语言；实际运行仍 UNKNOWN。
