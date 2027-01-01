# Deck 审计后的字段投影与分页门

主线计划封存并审计后，对两版 print.rs 做独立提取。冻结适配器仍保留原来的拒答和统计。这项实验只尝试恢复原来因 Imposition 和导入变化一起拒答的两个局部入口。

## 投影的依据和执行范围

在函数体逐记号追踪 imposition 与 composition 参数的每一次使用。grid 只读 columns 与 rows，select_copies 只读 content、card_id、copies 和 composition.cards。每个出现在函数体的参数名都必须紧随字段访问；裸传参、别名、解构、字段增读和未知调用形状会拒绝。实际被访问的五个 Imposition 字段在两版类型一致。两版 grid 与 Content 记号相同，select_copies 只差旧版的页数子条件。用相同的五字段合成类型承载两份原 Rust 局部函数，作用范围为已形成类型值后的调用，Serde 和新增双面字段的验证或排序规则仍由完整应用负责。

两版各执行冻结的 18 个同输入局部案例。其中 grid 6 组一致，select_copies 12 组中只有 capacity=1、257 枚的一组分叉。另执行九组跨层对照，其中八组页数或枚数边界与一组混合顺序。这九组通过真实 grid 得到明确的列行，再从已通过几何约束的位置开始。没有执行 Shape 项目、图像或印刷作业。

## 门的位置和观察契约

旧版先调用 Shape 的 plan_card_print_request，之后才由 select_copies 检查页数。目标先调用 imposed_job，再交给 Shape 的 plan_card_print_job_request。提取器核对两处相对顺序、待比较的相同正 capacity、目标选择到页数门再到 BTreeMap 的连续语句。下述结论以相同 capacity 并且各自已经通过前置几何等检查为条件，整体印刷接纳、出错优先级和渲染仍超出范围。

每页一项时，两套局部在 256 枚的返回一致。257 枚在旧局部报 print_pages，消息为 card_print.page_limit: too many copies or pages。目标局部返回 257 个有序元素，而原上层的连续切片报同一个错误码和消息。删除上层条件的控制则返回 pear:257。每页 2 项的 512/513、每页 15 项的 3840/3841 与每页 16 项的 4096/4097 把页数边界与枚数边界分开。

混合夹具的原局部序列依次为 pear1、pear2、pear3、fig1、fig2，目标上层的 BTreeMap 聚合则为 fig:2、pear:3。后一项是观察到的有序计数表示，有别于逐枚身份顺序。

在允许 Repeat 成功产生 1 至 4096 枚且 capacity=c>0 的算术模型中，局部差异恰为 n>256c。把 1 至 64 个整型 capacity 都当作候选，得到 30,720 格。改用真实显式网格的 1 至 8 行列乘积并对 capacity 去重，得到 28,672 格。没有对这些格运行原件。

运行 node experiments/prospective/refinement/run.mjs --check 可以离线复算首次归档。指定 --execute 可用本地旧新两个 Git 对象重新编译，复采时保留原归档，比较去掉计时的全部稳定结果。两次实际编译均为单文件 rustc，未重建 Deck 或 Shape。
