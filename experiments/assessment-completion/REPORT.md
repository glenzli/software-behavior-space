# 阶段 52：同一评估报告接入 Python 已资格化单次调用

## 检查对象

使用阶段 51 已封存的源验证器和回执 experiments/python-qualification/receipts/proof.json（SHA-256 76c36fbf1bb2d8a6be2264dcb8cc71a9dc0daa56dc8cc9eee37112fab1252efc，seal 18440f5a27f8887302a2761eb6424ca0abbb2d63feebaad1fd6e8e18dd313721）。原始 Shadow 文件字节 SHA-256 19cfee436df2a68f8acf497e06f0a4ef5c43dc02ed84ab346c9505a0386d3ed4，原件历史对照仍由阶段 51 管理。复验用固定 AST-only 原核，不执行原函数或应用、不改生产。

源关系区分：

- _orientation：独立请求的源输入名册是 [-1,0,1,2,3,5,6,7] 八个 builtin-int 调用点；两个源守卫分支各有四点，精确类型结果为四 RETURN、四 RAISE 至调用者。历史观测仅 0、3、5、6 四正常和 1、2 两异常；-1、7 是条件源资格结果而非历史运行证据。条件包含隔离命名空间、标准 builtin 操作、成功必要分配、无外部异步中断，仅覆盖该有限输入域。
- _camera_matrix：当前名册声明一个参数点，但原前端未资格化该方法语义。语法位置可定位，分支语义覆盖 OPEN，结果、退出、journal 和完成步均未知，不将它推成实际异常或恒等。

## 5 个独立需求、原核复验

| 请求 | 主结果 | 逐点监视器分类 |
|---|---|---|
| typed-exits | SAT | 8 PASS（完整条件调用结果为 RETURN 或 RAISE） |
| no-raise | UNSAT | 4 PASS，4 BAD，输入 -1、1、2、7 的条件异常结果 |
| wrong-normal | UNSAT | 7 PASS，1 BAD，正常输入 5 的返回是 8 而非要求的 5 |
| missing-observation | UNKNOWN | 8 UNKNOWN_OBSERVATION；退出全部获证，但指定字段未获证 |
| open-even-tautology | UNKNOWN | 1 OPEN_SOURCE，加未闭合语义名册缺口；forbidden 恒假也无法证明完整完成 |

no-raise 的四点反例均属于条件源命题，其中两点明确标为历史隔离异常证据，另两点仅条件源资格，绝不称观察到当前软件异常。wrong-normal 的反例对照已有正常历史行，仍非实时发送。missing-observation 的缺口是监视器读数，不误报源码分支 OPEN。open-even-tautology 不读取未获证退出、不生成完成时钟；无安全时域数值。五个请求的作用域与原规则固定，绑定所有必要身份；声明输入名册不由通过的监视器行倒推。

报告与阶段 50 的顶层键、每阶段四对象及 gapPlan 键逐一相同，独立 primaryGoal 和时钟不同，原阶段 50 代码及回执原样保留。复验时调用原源资格 checker，通过后消费独立守卫/点名册，已有 monitor DSL 逐点判定；没有装入重复调用图或额外求解器。候选缺口不自动得到物理探针许可。

## 失败控制

8 项聚焦 Python 测试通过（约 0.854 s，一次本机开发验收，不是性能基准）；另增报告兼容性单测独立通过。验证包括遗漏输入、空名册和重叠输入；跨作用域点、篡改来源与时钟、未授观察根；完整分支名册消去一点、改闭合资格、给 OPEN 伪造完成；未知字段单独处理；重算摘要的假运行报告不能通过。纯消费者的混合已知/OPEN 控制表明全称通过必须闭合，但已有合格 bad 不因另一个未知点而消失；这只是合成逻辑负控，非新增真实源码证据。

保持范围：没有生产程序运行、实际观察权限、实际控制权限、跨调用组合、全源语义覆盖、长时域或全局性能结论。报告始终 actualRuntime=UNKNOWN、mayPromoteLive=false、actualProbeExecuted=false。
