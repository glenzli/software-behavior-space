# 观察保持与条件化作用

作用摘要记录动作、版本化状态域、覆盖范围、守卫、条件化可能写集与未解析效果。观察摘要记录同一状态域内的完整依赖。字段是该域内经过别名归并的状态位置。逻辑返回状态可以用字段表示，复制给新对象而逻辑字段值保持时，字段身份和内存写入行为仍有各自的观察边界。

求解器枚举作用域内至多 12 个布尔命题。在当前条件和守卫成立的赋值中，若所有重叠写入条件及未解析效果均不成立，匹配 [frame_finite](Laws.lean) 的逐步前提。输出给出此规则可用的布尔条件、必要的命题取值，以及有限求解中通过和受阻的赋值计数。多个动作逐步满足各自条件时，任意有限的有定义执行保持该观察。合法性、终止和未来可区分性有独立义务。

- `frame` 表示当前条件内全部建模赋值通过。
- `partial-frame` 表示存在通过赋值和受阻赋值，须保留分界。
- `needs-check` 表示分析到重叠写入，需要进一步证明写入保持值或核查作用。它不推出实际改值。
- `unknown` 表示未解析效果或开放覆盖阻碍推导。状态域或版次不一致会拒绝匹配。无可用赋值时只报告当前布尔模型无赋值。

| 原件与作用 | 当前观察 | 结果 |
| --- | --- | --- |
| Shadow 原版的 `captureAutosaveSnapshot` | 是否有延迟完成动作 | 保持。机械写摘要只写版本字段 |
| 同一动作 | 存档版本 | 写集与观察相交 |
| Shadow 受控版增加「版本为零时调用关闭请求」 | 是否有延迟完成动作 | 非零保持。零时写到参与观察的关闭标志 |
| Rhythm 原件向已有分组暂存候选，推进标志为 false | 每组工作版本编号 | 保持。返回的 `workingId` 来自同一分组的原值 |
| 同一动作与条件，且没有匹配候选 | 每组候选池 | 写集与观察相交，存档运行实际新增候选 |
| Rhythm 受控版强制已有分组的推进分支 | 每组工作版本编号 | 无法应用保持规则。存档运行实际改号 |

Shadow 用封存的 Clang CFG 重算内部调用的读写，并从分支识别实参的零值边界。getter 的依赖取完整读取集。变体保留该读依赖，使用该变体自己的状态域证据。原件和变体的零值及非零值探针全部取自旧存档的实际执行。重新运行本章节只复算摘要及行关联。

Rhythm 从固定 Git 对象读取原件，用 TypeScript 6.0.3 核对目标方法的限定语法形状，提取分组守卫、返回同一 `workingId` 的分支、候选池条件和创建分组路径。AST 验证器只认可这组明确形状。数组和助手的效果、正常输入的对象访问，以及逻辑投影本身的依赖完备性由列明的桥接假设提供。旧原件和负对照的执行记录用于检验对应结果，未参与建立通用写覆盖。源码顺序、引用身份、异步调度、用户访问器等另需建模。

```bash
npm run sbs -- transfer frame examples
npm run sbs -- transfer frame verify
npm run sbs -- transfer frame capture
node --test test/transfer-frame.test.mjs
```

`verify` 离线核对封存记录。 `capture` 用已安装的 TypeScript 重新提取固定对象及受控变体，比较封存的源码指纹和 AST 摘要，并保留隔离副本。`check` 接受 JSON 文件或标准输入，仅在输入摘要列明的覆盖前提下推导。下例把写集与观察的交点限制于 `special`，并用当前条件排除它。

```bash
npm run sbs -- transfer frame check - <<'JSON'
{
  "effect": {
    "format":"sbs.effect/1", "action":"edit", "atoms":["special"], "guard":true,
    "mayWrites":[{"fields":["tracked"],"when":{"atom":"special"}}], "unresolved":[],
    "coverage":"complete-in-domain",
    "source":{"domain":"demo:fixed","scope":"declared demo","evidence":["effect-1"],"assumptions":[]}
  },
  "observation": {
    "format":"sbs.observation/1", "id":"view", "dependencies":["tracked"],
    "coverage":"complete-in-domain",
    "source":{"domain":"demo:fixed","scope":"declared demo","evidence":["observation-1"],"assumptions":[]}
  },
  "context":{"not":{"atom":"special"}}
}
JSON
```
