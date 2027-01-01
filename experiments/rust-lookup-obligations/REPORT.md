# Rust lookup：独立语法抽取及义务 intake

[定义和边界](../../docs/rust-lookup-obligations.md) · [入口](../../scripts/rust_lookup_obligations.mjs) ·
[固定回执](receipts/proof.json) · [补证 docket](archive/docket.json) ·
[条件研究记录](archive/conditional-research.json)。

使用既有 Stage42 source admission 中固定的 Shadow registry.rs、
MANIFEST.json、claim / cancel AST，新增对归档 lookup AST 的固定摘要及
成员尺寸核对。原件版本 cbc18af56eeef1a584e92fabc4081fe6d8af2423。
所有实验代码只读取原件副本与固定结果；未运行 Rust、旧应用、Cargo、rustc、
旧 native probe、Git 或新增任何业务路径。旧 Stage42 和 Stage48 文件无需修改，
旧的 8 个条件原子 CAS 行、局部可见语言、原有两个 OPEN（lookup/cancel-tail）
不被重新解释。源原件 SHA256
415da987fd3480a452e979398ca6f2c62869cc8beb28284dfb4f3bd185375c5d。

## 核验结果

| 独立核对项 | 结果 |
|---|---:|
| 从固定语法证据重提取跨度 | 22 |
| docket 全部源跨度重绑 | 29 |
| 两组跨度精确相同 / 明确包含关系 | 15 / 7 |
| 结构分支 / 不透明操作及 OPEN 槽 | 22 |
| opaque 元组内固定表面调用 | 3 |
| 语法端口 / 条件数学规则 / OPEN 端口 | 4 / 1 / 21 |
| 建立-使用-失效假设区间 | 6 |
| 已关闭语义提供者请求 | **0** |
| 新的实际源关系行 | **0** |

archive/docket.json 和 archive/conditional-research.json 是原样冻结的研究
材料，包含旧研究格式版本标记；前者在这里作为待解决义务，后者只作为
条件研究来源，不将它们注册为新语义证明。docket SHA256
891db00245903959aadc1ad71f82c589759169193f738251df7b0c5d046dc47c，
后者为 6bf9d788e11d8334471156639ab12599373bf66fa1e29a392019fd62d7bdde52。

生成回执 SHA256
2e2ffd396a02356549ccbb8bd215d43a16f7b9b81b1e71d04535c3d04ac6131c，
内容 seal b30af60bdc500514e672f7a8ea4794261aa87802605d11131d2efb82b158052f。
两次独立 Node 进程生成字节一致。固定候选回执复验通过；
28 个 Node 专项测试全部通过，其中 22 个重封候选结构篡改逐例拒绝，
另拒绝 3 处证据/工具/运行权限假冒和一个坏 seal。对私有副本中 registry
原件、lookup AST、docket、Stage48 回执分别追加一个字节均拒绝固定根漂移，
恢复字节后回执仍精确一致。不运行广泛历史测试或源编译。

## 下一步

先使用可信 Rust typed frontend 证明确切的调用解算、实际 typed
tuple/borrow/drop 及分支 roster。针对非零 lookup 的前缀，再证明 Mutex guard
结构写者覆盖、有限有序视图和 first-match by resolved source 规则。
按需求消费相应投影：对选中行不必先消除外部 clone/tail 的未知性；
要签真实正常返回，必须包含克隆、错误与清理的证据。
要胶接旧 CAS，必须包含同资源/代次/调用实例的 transport、完整干扰约束，
而不能靠 token 值。更强的取消尾部和 intended issuance 各有独立证据端口。

真实 lookup 的响应名册与时钟仍未资格化：全体结构槽 OPEN，
没有实际 pointRef、after、exit 或 journal；下关系为空，
上界 OPEN 且 carrier 未闭。真实运行保持 UNKNOWN。
