# 当前多记录影响目录：只读分流与来源身份组（阶段 77）

持久入口新增 maintain scan，接收明确列举的当前目录记录及允许的源 workspace 与 request/qualification/proof 文件。不搜寻仓库目录或任意 provider 名称，不修改已有单条 typed inspect、记录 owner、原核/descriptor、历史 Stage62 固定归档目录或 providers 默认 schema。当前支持 Stage71 TS/Python stateless 单项/批记录与 Stage75 固定 Wave pair 记录，调用各自现有 inspect；只是把多项只读计划集中呈现，不声称已重新验证任何底层 proof 或当前实际运行。

## 输入与分流

扫描清单 sbs.current-evidence-scan-request/1 包含 1–16 项、不同稳定 id。每项显式 workspace, record, request, qualification, proof，路径绝对或相对当前工作目录。清单 bounded 64 KiB；record 4 MiB；其他文件沿用现有各 typed owner 的大小/路径边界（例如 Wave 8 MiB external qualifier）。在读取记录内容前检查所有明确文件路径，拒绝 stdin 或路径末项 symlink；由 typed inspect 自己明确固定的 source relative path/workspace 边界读取实际源码（不从候选 record 读取任意路径）。文件缺失/损坏或 record 不可识别只使对应记录当前检查不可用，不静默丢弃它或误撤其他独立记录。清单本身末尾重新核对实际字节，不接受消费过程中观察到的清单漂移；不是所有文件同时加锁的原子快照。

每项返回 typed inspect 的当前只读 metadata 结果、该 record 字节/封印与目录 identity、对应下一步能力。MATCHES_RECORDED_METADATA_ONLY_EXPLICIT_REPLAY_REQUIRED 只是所给记录和当前观察到的 bytes/tool identity 匹配，且原 typed inspect 下一步仅为明确原 owner replay；不会报其原历史 SAT/UNSAT 为当前结论。自封印 record 也可能 metadata match，仍不是来源 provenance 或当前已检查；有一致记录字节但原 typed inspect 提示所给 source request stale 时，不匹配并撤回当前资格。源/工具/请求/回执/证明、source pair 不可取得或 workspace 观察到漂移时，当前证据资格撤回/不可用，原历史证据保留其原范围；不把漂移误判为软件 BAD。TS/Python 可在旧证明确重验及新范围资格成立时选择原域 reissue，两个版本证明都必须独立资格成立才有 compare；Wave 当前是固定 header/test bytes 检查，changed-source compare/reissue unavailable。没有自动重新资格化、执行、探针或外部 action。

## 相同来源元数据组：不是一次共享证明

完成每项 metadata inspect 后，仅在该项所有 typed identity 匹配、所声明 workspace 先解析成固定 root 并传给对应 owner且之后仍解析到同一 root、实际 source bytes 与所给记录匹配、记录的 qualification receipt identity（实际所给回执 SHA 与记录一致）和 source request/scope/clock/observation/authority 等 identity 自身一致时，将记录放入纯规划组。

组键使用先前传给 typed inspect 的同一个已解析明确 workspace root 字符串 hash（不再重新解析）、实际 source 字节向量及原记录 source qualification identity、sourceRequestRef、scope/semantic/qualification/actor/action（Wave 为 owner/epoch/join）和回执 SHA/seal。同一根和 bytes 但不同 caller/原 source scope 不合组；bytes 相同、scope 记录相同但不同明确 root 也不合组。检测到 root alias 在本次读取前后变了、来源或资格身份漂移、任一必要输入不可得或记录作用域一致性不足时不合组。不同独立 requirement 可以在同一记录来源资格组中显式列出，**不将需求结果合并**。Wave source vector 保持 header + diagnostic test OPEN 的两文件角色。

这种 grouping 是 exact recorded source-scope claims + observed byte identity 的对齐；不证明当前 semantic scope、receipt 真伪、owner/source 资格或物理对象等同。扫描仍调用每条记录的已有 typed inspect，独立读取该次 source snapshot，**没有共享/cache source bytes 或复用 source qualification**。组只提示在未来获得实际独立当前资格后，哪些明确记录可能使用同一范围进行独立再验/批评估；当前不申请、执行或自动生成再验。

实际计数只给 record load attempts、typed inspect invocation/complete 及来源身份组。实验另包裹真实 snapshot/qualifier 调用计数：不是 OS read syscalls 或耗时，不做速度宣称。未调用原 qualifier/monitor proof owner。每个 typed inspect 都作自己的当前 bytes 观察，不能推出整个扫描期间 source 全局不变。

## 入口

    python3 -B scripts/sbs_current.py maintain scan --manifest experiments/assessment-current-impact/requests/clean.json

clean/drift 示例中的记录、workspace 与文件路径都是明确列出的；替换成自己的允许 workspace 后重新扫描。输出为 canonical JSON metadata 记录，内容 seal 仅约束该输出字节，不是源 proof。输出加换行同现有4 MiB记录限额。无 catalog/file 自动更新、Git、探针或实际运行资格。见 [阶段报告](../experiments/assessment-current-impact/REPORT.md)。
