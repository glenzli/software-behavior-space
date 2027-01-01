# 第五十一期 · 实际源码怎样自动进入有类型的行为关系：Python 首个切面

重点不再手写某个应用的行为行。新 CLI 接收实际完整源码字节和独立声明的调用者有限参数域，从已审阅 Python AST template 自动生成条件资格、来源跨度、控制 roster、现有 BIL 值计算与可核验的局部关系。旧第十五期前端与旧 Stage42 切面编译器的文件不改，不扩张为通用 Python 编译器。

## 实际原件与新关系

当前本地个人 Shadow 的 tools/raw-highlight-oracle/research_dng.py 为23,424字节，SHA256 19cfee436df2a68f8acf497e06f0a4ef5c43dc02ed84ab346c9505a0386d3ed4，与第十五期已固定源完全相同，归档为不可执行文本。已核对独立公布旧主计划、run、冷复验、工具、源 blob 与异常控制记录哈希及封印。新程序从完整字节再次解析 _orientation，使用旧 AST compiler 和通用 typed scalar BIL；旧正常提取完全一致。18个精确源跨度，以及两个由原 AST 三语句结构独立产生的分支，而非候选关系自报的名单。

本期有限调用者域独立声明为 [-1,0,1,2,3,5,6,7]，精确 builtin int，孤立串行直接调用及成功局部构造。值域不从正常返回键集偷换为所有调用。八个点全部在同一条件模型中资格化：

| 输入 | 已资格化的隔离条件调用出口 | 原有实际隔离观察 |
|---:|---|---|
| −1 | RAISE ValueError（对应原 f-string 消息） | 没有，静态条件证明 |
| 0 | RETURN 1 | 主批与冷复验原件 |
| 1 | RAISE ValueError | 独立异常原件 |
| 2 | RAISE ValueError | 独立异常原件 |
| 3 | RETURN 3 | 主批与冷复验原件 |
| 5 | RETURN 8 | 主批与冷复验原件 |
| 6 | RETURN 6 | 主批与冷复验原件 |
| 7 | RAISE ValueError | 没有，静态条件证明 |

第十五期正常 scalar IR 参数域 K={0,3,5,6} 未改写；新 guard IR 使用独立的八点 caller 域求成员否定，非成员只进入真实 RAISE 分支，不执行正常 IR 的默认值。两分支各覆盖四个 pointRef，无漏无重。四条异常不被筛除，不当作普通 false。重新复验全部四个正常点的主批/冷实际返回与两个既有实际 ValueError，保留历史证据与条件语义两种资格：没有新原件执行，−1/7不称为已观察实际异常。

同一文件的 _camera_matrix 以独立声明 caller 输入尝试进入该子集，模板拒绝 ordinary-annotated-integer-function-required；1 个点为 OPEN，空下关系、上载体不闭合、无虚构后态/退出/journal。AST 额外自动记录入口和10个控制/调用语法候选，均标 OPEN_UNQUALIFIED_SYNTAX_ONLY，不称为完整语义控制流。实际函数可能怎样响应未获证。

## 针对源资格的可证伪控制

原始源文件及 caller 可直接输入：

```sh
node --max-old-space-size=192 scripts/python_qualification.mjs --source REQUEST.json SOURCE.py
node --max-old-space-size=192 scripts/python_qualification.mjs --source REQUEST.json SOURCE.py --check RECEIPT.json
```

从实际本地原源码以相同请求走这个入口，产生的 relation 与档案 runner 一致；独立 raw check 通过（不运行该文件）。已固定 CPython3.14.2、AST 模块/启动程序指纹、解析配置、原型 AST 工具和现有 IR 语义及本期实现哈希，可信 parser 是显式前提。一个不同名字、不同表的合成源码也自动获得两种出口：模块故意包含一条会使执行立即失败的 top-level raise，仍仅解析孤立定义、不执行模块；UTF-8 多字节字元在入口前也不影响精确跨度。将独立调用者域限制成只有成员时，异常分支明确为声明域内无匹配点，不宣称全局不可达。

八个聚焦测试包括反例：去掉真实 raise、改为 RuntimeError、动态调用、重复表键、装饰器、选中函数名或模块绑定遮蔽 builtin；均保持 UNKNOWN 而不静默变成返回。改变输入 SHA、伪用 bool/非整数或错误调用合同被拒绝，参数绑定错位保持 OPEN。重新封印却删除异常点、修改分支 roster、伪造返回或源跨度的 raw receipt 均被独立 recompile 拒绝。历史实际异常证据省略、旧语义工具漂移、runtime 提升同样拒绝。

归档 runner 的常规复验：

```sh
node --max-old-space-size=192 scripts/python_qualification.mjs --check experiments/python-qualification/receipts/proof.json
node --max-old-space-size=192 --test test/python-qualification.test.mjs
```

详细条件见[原始 Python 源资格](../../docs/python-qualification.md)。本期只资格化一个狭义完整定义模板及明确输入，未执行应用、未新编译原件、未安装观察权、未获得实际模块/复杂对象/异常捕获或后续组合语义。真实运行仍 UNKNOWN。
