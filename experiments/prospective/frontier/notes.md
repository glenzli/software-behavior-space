# TypeScript 等值守卫的输入边界

这个补测在阅读目标静态语义后设计。原 Storybook 挑战已经冻结旧版种子；这里保存一份独立方案和证据，原挑战的计数和结果仍按原样本解释。

扫描只读两个固定 Git 对象，不接触活跃工作树。九个变更的生产 TypeScript 文件中共有 38 个同名主体。冻结前端将 34 个主体判为开放或不支持，另外三个没有可认证的新输入。唯一产生新输入的主体是 `app/src/utils/fonts.ts#getFontFamilyStack`。选择器读旧计划的输入列表，未使用其执行答复或随后审计结果。

| 机器推导输入 | 目标源码位置 | 两版原件结果 |
| --- | --- | --- |
| `"Yozai"` | 等值守卫，第 46 行 | 返回的回退链从无衬线组改为衬线组 |
| `"Xiaolai"` | 等值守卫，第 50 行 | 返回的回退链从无衬线组改为衬线组 |
| 一个空格 | 不匹配上述两个键 | 原件逐项一致 |

三组真实配对均符合已封存预测。六组合成原件配对中三组返回改变、三组一致，也均符合预测。合成选择还覆盖了守卫键不变、大小写、旧输入已经通过规范化命中、重复分支提前返回、不能由 `trim` 取得的字面量，以及旧输入触发的参数默认值。选择器为后四类拒绝追加对应原件输入。运行共八次隔离编译，18 次函数调用，资源计数没有增长。

## 适用前提

函数必须由冻结前端认定为封闭，且两侧有同一原始类型族的单参数。补测只尝试两侧均接受的显式原始值。守卫须使用严格等号、字面量及可从参数追溯的不可变别名。支持零参数 `trim()` 和同类型字面缺省的 `||`。直接字面、规范键及可检验的空值原像由固定规则生成。在最短候选被共同前缀拦截时，保守放弃该见证。旧种子是否命中则使用冻结解释器实际检查路径，包括默认参数，不只比对输入文字。

进一步的保持证书要求新增或撤销的分支在命中时直接返回。移除这些分支后，参数与所有其余语句及闭包依赖都逐项相等。新增比较对声明范围内的规范键是总的、无副作用。共同前缀先返回时结果保持；继续时，若每个实际经过的新增守卫均不命中，执行沿共同后继继续。命中输入由配对实验观察。源到语义的覆盖仍限于冻结前端支持的片段。

[Lean 文件](Guards.lean)对任意有限序列证明上述逐步保持，允许共同语句更改状态或提前返回。[证明记录](proof.json)保存了实际检查的定理和公理依赖。

## 离线与复采

离线入口只读[补测计划](plan.json)及[原件证据](evidence.json)：

```sh
node experiments/prospective/frontier/cli.mjs --check
```

复采需要同级的固定 Storybook 仓库和冻结的 TypeScript 6.0.3，也可用 `SBS_REPO_ROOT` 指定仓库共同父目录。下列命令从已归档的旧计划再次推导候选，写入新的 SBS 运行目录：

```sh
mkdir -p runs/prospective/frontier
work="$(mktemp -d runs/prospective/frontier/replay-XXXXXX)"
node experiments/prospective/frontier/cli.mjs plan experiments/prospective/challenge/evidence/plan.json --seal 52606abe11fe744b43f1275a2f8df937ea3d24f394a2c9fd64c8ddef193bfc1a --budget 6 --out "$work"
node experiments/prospective/frontier/cli.mjs run --seal 762946dfde41c12ff2857a52040f9b898363871da32439084af10e88209a0f54 --out "$work"
node experiments/prospective/frontier/cli.mjs --check --out "$work"
```

`node --test experiments/prospective/frontier/test.mjs` 复验合成的选择与分支证书。小定理可用 `lean +leanprover/lean4:v4.37.1 -j1 experiments/prospective/frontier/Guards.lean` 检查。
