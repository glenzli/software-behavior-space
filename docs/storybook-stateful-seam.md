# Storybook：固定历史类的有状态来源接缝

此实验连接以前保存的真实 `ProjectHistory` 类片段、两次独立旧 AST 资格记录、既有 `sbs.retry-ir/1` 和受控的跨调用接缝。它不是新通用编译器，不重新访问 Storybook 项目，也不从单次函数返回推断实际应用可以继续执行。

## 来源与范围

- `experiments/storybook-stateful-seam/HISTORY_CLASS.ts.txt` 是旧 archive JSON 中完整类声明的精确 1276 字节，原文件从第 27 行开始；独立保存片段字节跨度及原文件行号，不补造缺失的模块、比较器或完整原文件字节。
- 固定 TS 6.0.3 语法 AST，要求明确提供内容哈希匹配的绝对编译器依赖路径；不搜索实际 app 包目录，不运行类、模块、类型检查器、转译代码或应用。复用旧 `parse/inspectClass`，按 Stage17 独立语法指纹核对存储、构造绑定、getter、导航 guard/写入/clone-return 顺序。随后才重绑定 Stage16 以前从完整旧 AST 机械生成的、独立固定摘要的 BIL。不是从输出相同来决定来源相同；不声称已能将任意编辑后的类降到 BIL。
- 四个固定前态，条目 A/B/C/D、游标 0–3、pending=[]；一条词内一个声明的独占初始化历史对象及生命周期。无其他写入、重入、异步干预。clone 是同步环境响应，条件正常返回对应原始字符串或向已声明调用者抛错，允许注入一个局部观察事件。缺少响应证据时保持 OPEN。它不是用户可以控制的返回值。
- 原有真正的上层 caller 涉及项目状态、异步队列及动态接收者；旧版本调用者和后来收集的另一份调用者片段不是同一来源。无生产 caller/生命周期/异常捕获资格，不得跨版本补接。

## 固定验收

沿用原有 `prepareProgram/finiteActions/finiteTable`，一次局部表计算 4×2×5 = 40 个前态/方法/环境槽。封存的独立预期给出 34 完成（12 字符串返回、12 局部 throw、10 阻挡时 null 返回）、6 OPEN；30 到达 clone 请求切点、10 直接无切点返回，共 240 条有序 BIL journal 记录。闭合的四响应菜单有 32 个槽；第五个响应缺证据的菜单不等于已闭合目标。已知前缀保留真实模型中 cursor 写先于请求，但删除 callback outcome 和 qualifiedResponse，未完成目标无完整后态、完成时钟或 lower witness。无切点不是无完成：直接返回独立 boundaryRef，selectedCutRef 为 null。

局部模板、环境槽及词内调用身份独立。对七条封存词逐段查已经验证的局部表：共同来源、owner、epoch、独占 frame/caller 条件、完整前后态和 pending=[]、新 invocation ordinal；throw 之后还需要独立的 catch-and-continue 条件。不能以局部 occurrence=1、相同终点、一个未完成请求的游标相同来接下一调用。已确认的完成次数与尝试次数分别记录。未闭合的响应不贡献完成步，未获得 catch 资格的下一调用也不算已尝试。词内完成的异常和阻挡 null 均计一个方法完成边界，非普通成功。BIL journal 序号不是源语句时钟或物理时间。

生成可供已有 `assessment/continuation.py` 后续接受的本地 STATUS/PREFIX/ROW/WITNESS/GAPS 输入数据包（不运行该 Python 消费者及目标判定）。其中 lower 仅为声明条件解释中的 coherent witness，非 actual。局部模板成员标识不由目标结果推断。词内新成员、调用和事件关联单独绑定。receipt 中完整关系记录与前缀观察端口不同：不能把 receipt 全字段作为在切点已经可观测的状态。

独立预期先封存，再核对 4 个旧初始化观察和 3 条旧两调用历史（6 个已有受控 frame、6 个旧 journal 投影）；不执行旧 native，不把旧证据当成本次实际发生。反例仅检查已读固定数据/角色指纹，包括同值不同 owner/epoch、缺 catch、pending 改变、重复 invocation、OPEN 假完成、prefix 响应泄漏、无切点伪造 selected cut、角色/顺序漂移及回到原位置仍有异常+事件。未重新 parse 突变源代码。

## 运行边界

只有在独立授权的离线静态 AST + 既有有限 BIL 复核窗口内，从 SBS 仓库或固定私有副本：

```sh
SBS_COMPILE_TYPESCRIPT=/absolute/approved/real/path/typescript.js node experiments/storybook-stateful-seam/check.mjs
```

该依赖必须匹配固定 SHA-256 `569177652966bd528c319171c7dd22860dbf72bde116cbc4f644f1d02bb12e39` 且版本为 6.0.3；不可走 parser 的 fallback 搜索。校验固定计划七项及旧 53 个 pins 后，终点输出一次具有规范内容 seal 的 JSON。实现阶段不预生成或伪造已检查 receipt。没有现有 registry/current route 改动，无运行时/实测性能/线上安全门授权。对于来源到更广泛实际 caller 的连续行为，状态仍为 UNKNOWN。
