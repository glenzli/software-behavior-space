# Wave 准备态 PCM 读取

对照固定版本 `e3c33d32acf3e8392be09b76870940ce3c91268d` 和 `dc8ce2d21b9d07ee9fd3201e2408cf1530971442`。前者的底层是 `std::ifstream`，后者改用 `FILE`。探针直接编译 Wave 原件 `prepared_pcm_reader.cpp` 和定义取消异常的 `offline_render.cpp`，不需要播放器、FFmpeg 或 Qt。Clang `-MM` 机械记录读取器编译单元的仓内头文件闭包。每版从 Git 读取个人原件并记下相同路径上的 SHA-256。工作文件和合成 WAV 都放在隔离目录，公开证据仅含哈希、输入与动作记录。

6 个脚本各执行于旧版、新版及一个受控变体，每个版本产生 51 条动作记录，其中 21 条读记录。输入为合成的 8 帧双声道整数标记及其边界变体。比较读取状态、帧数、逐样本 float32 位表示、取消、短读、输出尾部哨兵与原有保留区计数。帧游标通过下一次读取的输出和已执行的 seek 推得，未窥探内部状态。完整文件覆盖 PCM16、PCM24、符号边界、空和奇数输出容量、越界 seek、EOF、截断及不支持的格式标签。渐进文件覆盖前缀、独立末端窗口、保留区跨界、读请求等待窗口拓展、取消、前缀衔接和正常结束。单独的 `overpublished24` 有意违反先写后发布约定，检验短读分类与失败后下一次读的位置。

## 本地原测试与增量

两版 `cpp/echo-audio/tests/assembly_playback_test.cpp` 的 `growing_pcm` 仅阅源，记录实际行号。原测试断言混音块与完整文件相等，跨过保留边界时第二块从正确文件位置读取，向后定位时不能越过未发布洞。新提交新增 `file_bytes` 计量断言。这次执行的是隔离读取器探针。它重做这些条件下的读取器检查，未运行混音、环形缓冲或播放器原测试。

受控变体只改实际新版本的窗口就绪条件，删除 `begin >= window_begin_`。先写头与帧 0 至 1，再跳过帧 2 至 3 写入帧 4 至 7。定位帧 2 后保持同一取消回调协议。两份未修改原件取消而没有交付帧；变体交付 1 帧双声道零。受控变体未触碰外部仓库。`file_bytes` 的新语义是本次文件路径请求的字节量计一次。短读用例在实际只写 6 字节的区间请求 12 字节，新版本记 12，不能据此推断传输量、系统调用次数或吞吐。

真实的同观测反例来自未修改新版本。只保留「打开且逻辑游标为帧 2」，读取在补洞发布前产生取消，发布后按同一回调协议立即交付 `[8388607, 0]`。第一次取消留下逻辑游标，探针在两次读取之间没有 seek。发布前缀和独立窗口需要分别进入状态，保留区还决定已就绪块的字节来自内存或文件。保留边界本身不构成观察到的样本差异。

## 复验与限制

从 SBS 根目录执行 `node --test experiments/transfer/wave/test.mjs` 可离线检查已保存结果，包括篡改位表示、误读新增计数和清除受控反例。要重新编译原件，使用 SBS transfer 入口，或传实际的 Wave 仓库绝对路径运行下方独立入口。Apple Clang 可能把绝对 SDK 设置路径放进 `-MM` 输出，证据的依赖列表只保留仓内相对路径。

```bash
WAVE_REPO=/absolute/path/to/wave node --input-type=module <<'NODE'
import { mkdtemp } from 'node:fs/promises';
import { resolve } from 'node:path';
import { capture, verify } from './experiments/transfer/wave/adapter.mjs';
const work = await mkdtemp(resolve('runs/transfer/wave', 'capture-'));
console.log(verify(await capture({ repo: process.env.WAVE_REPO, work })));
NODE
```

潜在竞争分支通过首次取消回调的 promise 握手安排写入或提出取消，探针有进程超时。没有穷举通知顺序、staging 路径切换到缓存路径时既有读者的行为、设备输出、异常线程时序或跨平台短读与重试。这里的原件结论限于记录的输入、运行环境和动作序列。
