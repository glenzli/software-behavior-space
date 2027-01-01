# Shadow 同实例续行与 Qt 对照

固定 Shadow 修订 `cbc18af56eeef1a584e92fabc4081fe6d8af2423`。从同一个已封存主计划绑定 `requestAutosave` 与 `clearAutosaveRequest` 的 IR 和三个源码锚点，然后单独封存同实例实验。第四个来源是原仓的 `apps/desktop/tests/edit_persistence_state_test.cpp`。

夹具通过公开方法设置三个布尔初态。对全部八种初态分别构造一个真实 `EditPersistenceState`，同实例执行 `request → request → clear → clear → request`，记录 40 步前态、结果和后态。IR 解释用每步后态接续下一动作，离线复核逐步比对。设置初态额外调用四次 request。

原 `.cpp` 编译成一个对象文件，夹具和原仓测试分别链接同一对象与本机 Qt6Core。夹具另设零毫秒定时器探针，用有界事件循环观察回调次数与前后 `isActive`。原仓测试有独立的定时器断言。两个执行均使用 headless `QCoreApplication` 和合成对象，分别保存整理源件、编译链接、夹具执行和原测试执行时间。

```sh
node experiments/compile/continuation/cli.mjs prepare --main <主计划目录> --main-seal <主计划公布摘要>
node experiments/compile/continuation/cli.mjs run --seal <续行计划公布摘要>
node experiments/compile/continuation/cli.mjs verify --seal <续行计划公布摘要>
```

`verify` 完全离线。复采时在 `prepare` 和 `run` 上都传工作区下一个新的 `--dir`，保留已有档案。此处覆盖固定动作序列、三个布尔值和这一回调路径。主计划里的 `scheduleAutosave` 保持静态拒答，Qt 观测是本次运行中的外部效果证据。

## 结果

真实 `EditPersistenceState` 的 8 个初态、40 步全部与 IR 匹配。原仓测试退出码为 0。零毫秒定时器调度后为 active，观察到一次回调，随后为 inactive。

| 阶段 | 毫秒 |
| --- | ---: |
| 整理固定源件 | 101.523 |
| 编译共用原件对象 | 1,032.303 |
| 编译和链接续行夹具 | 1,024.717 |
| 编译和链接原仓测试 | 1,060.851 |
| 执行续行夹具 | 350.100 |
| 执行原仓测试 | 286.415 |

合成离线对照分别改动一步前态和定时器回调数。两种记录重新封签后均被拒绝。

## 复核

```sh
node experiments/compile/cli.mjs verify experiments/compile/evidence --seal af4a3fd199beaa001d2dc2ea6f3ad05e8ef6f07fb39cb3b6618f13f9d71006ee
node experiments/compile/continuation/cli.mjs verify --seal b45b6a43b5f7918659d56b2d68c7f7fef1bd23f3998d5b41aebe58f86af31599 --evidence-seal af992fe0c12eff632f106d60c2f702d4800e293ea14871f4a49656d94c51ebc5
```
