# 从冷运行表求最少额外观察

这个入口读取第十七期的本地归档。[外部摘要](pins.json)独立登记两条轨道的计划、增量批和冷跑批。Node 把六个摘要传给共享校验器。随后 Python 对应每一行的 ID 与输入，比较预测、冷跑和任何已采得或复用的增量观测。事件次序也必须一致。已声明的真实行缺测、冷记录变化、切面无法提供正反实例时，退出为未知。

每一修订各建一张关系。Storybook 选出 `push` 前可重做且实际抛错的行。答案是下一次 `redo` 是否取回合成的 `future`。将 `push` 视作初始观察，候选量是 `canRedoAfterPush`、内部历史长度和游标，以及注入器的通知次数。`redoValue` 只裁定答案。Shadow 选出 `actor-unavailable` 的行，以 `reply` 为初始观察，问目标提交是否持久存在于合成目录库。收到请求、获得确认和查询精确头部是不同的信息。`targetCommits` 要靠独立目录查询，是实验裁判的信息。

每行给“是”和“否”各附一个可判真的后件。版本、测试 ID、故障位置和预先选测标记不进入观察字段。[现成求解器](../../observation-certificates/generic-query/query_entry.py)重放证书，再穷举至多五个准许字段的子集核对最优值及全部并列解。单位成本计算额外字段个数。两个切面已经固定了初始结果，所以最小方案可以省去这个常量字段。

## 已核对结果

[证书](evidence.json)来自 114 条完整冷记录。六个版本切面合计有 42 条适用记录。

| 修订 | 切面行数 | 答“是” | 一字段最小方案 |
| --- | ---: | ---: | --- |
| History `b33ed49` | 10 | 4 | `canRedoAfterPush` 或 `lengthAfterPush` |
| History `ab8371d`、`9e3353d` | 每版 10 | 每版 8 | 同上 |
| Writer `3e85289c`、`9947e605`、`cbc18af5` | 每版 4 | 每版 1 | 获知精确的 `head`，或查询裁判计数 `targetCommits` |

- 新版 History 中，`rewound-keys-after` 和 `rewound-edit-after` 都在游标 1 抛错并留下 1 次通知。前者的历史长度是 3，下一次重做取回 `future`。后者的长度是 2，重做无返回。旧版对应的配对用 `rewound-metadata-after` 保住未来。
- Writer 中，`after_commit` 和 `prior_head_no_reply` 都收到请求且未获成功确认。前者的头为 `target`，目录里有目标提交。后者的头为 `rival`，目录里无目标提交。同名通道错误再附加收到和确认信息仍不能决定答案。

```sh
python3 -B experiments/assurance/observation/check.py --check
python3 -B experiments/assurance/observation/test.py
```

结论限于归档中的夹具与观察时刻。Storybook 的历史长度和游标从原件内部探针取值。Shadow 的有效头与目标提交计数相对应需要固定的目标身份和本次声明的观察区间。之后再次写入可能让最新头失去辨认较早提交的能力，合成负对照单独验证了这一点。
