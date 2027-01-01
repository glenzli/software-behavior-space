# C++ 到公共行为 IR

`host.mjs` 将固定 Git 对象中的两个翻译单元和逐层字面量双引号头文件放进工作目录。Qt 与标准头来自已安装的编译环境。Clang 对翻译单元执行语法与类型检查并输出 JSON AST，`adapter.mjs` 按声明 ID、成员访问接收器和控制流提取。原件通道独立转译 AST 锚定的原方法与布尔字段，一次进程处理整批输入。

| Shadow 入口 | 声明与效果 |
| --- | --- |
| `admitsDisplayScope` | 九位 `EditWorkAdmissionState` 投影，读取七位，无写入 |
| `admitsIdleDetailWarmup` | 以同一个 `const EditWorkAdmissionState &` 调用前者，再读取 `state_task_running` 和 `scope_pending` |
| `requestAutosave` | 三个固定修订均读取请求位。请求位为假才写真并返回真 |
| `clearAutosaveRequest` | 请求位为真才写假并返回真 |
| `scheduleAutosave` | 定位到 `QTimer.start`，事件循环外部效果拒答 |

保存投影保留 `autosave_requested_`、`close_after_autosave_`、`close_photo_after_autosave_` 三个布尔字段。扫描还记录 `QTimer`、三个待处理对象、失败对象、快照修订和调度器的 `QThreadPool`。隔离切片合成所属对象前，静态检查方法只直接访问布尔投影且无外部效果。条件写入保留路径守卫，失败分支保持请求位且无写入。

共享子集支持布尔字面量、短路、相等与不等、条件、显式返回、经声明 ID 确认的字段访问和写入，以及同对象 `const &` 纯内部调用。宏展开、不同接收器、递归、继承、外部或未识别调用、未封闭字段操作均可能触发拒答。头文件可见性与宿主 Qt SDK 是翻译前提。单线程投影外的互斥、队列、回调与生命周期有各自的证据边界。

已阅读 `tests/edit_work_scheduler_test.cpp` 中空闲、活动、挂起 scope 及写入状态的断言。`tests/edit_persistence_state_test.cpp` 属于 [同实例追加实验](../continuation/notes.md) 的独立原测试。主批隔离入口、预算和逐样本记录见第十五期主归档。

首轮原件编译的子进程环境缺少 `TMPDIR`，Clang 在沙箱回退到不可写的临时路径。将副本的 `TMPDIR` 指向隔离工作目录后，保留的实际探针成功编译链接。新封存版仅增加这一环境项，首轮代码副本保留在 [attempt1-host.mjs.txt](../continuation/attempt1-host.mjs.txt)。

修正版主批的 C++ 部分共有七个修订位，提取六个，拒答一个。首轮和独立冷轮各匹配 1,056 个原件样本，包含各自 1,088 个动作调用。两个调度入口各枚举 512 种布尔赋值。四个保存修订位各从 8 种初态运行两次，并用第一次原件后态确定第二次的入参。同实例跨动作留给 [Qt 续行实验](../continuation/notes.md)。
