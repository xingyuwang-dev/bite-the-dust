# Bite the Dust — 技术架构、模块职责与依赖关系

> 版本：v0.1（架构初稿）  
> 日期：2026-12-29  
> 状态：可作为项目骨架实施依据；性能指标、SDK 接入细节及部分 API 需要在原型阶段验证。
> 配套技术规范： architecture.md

## 1. 项目定位与架构目标

**Bite the Dust** 是面向浏览器游戏平台的第三人称、PS1 风格复古 3D 西部公路动作游戏。玩家驾驶重型摩托，左右移动与踢击，在五个独立关卡中挑战特色敌人及 Boss，利用车辆和场景物体产生可持续传播的连锁破坏，并通过有限金币进行永久装备成长。

核心架构目标：

1. **以玩法为中心**：踢击、受击、击飞、碰撞、连锁、奖励形成独立且可测试的规则链。
2. **轻量、可渐进开发**：采用普通 TypeScript 类与组合对象；暂不引入完整 ECS、状态管理框架、复杂依赖注入容器或自建后端。
3. **规则与技术实现解耦**：游戏规则不直接依赖 Havok 碰撞回调、DOM 或平台 SDK；渲染和音效不决定伤害与奖励。
4. **五关差异化、核心复用**：关卡由内容配置、场景资产和少量专用行为驱动，不复制五套游戏逻辑。
5. **适配浏览器性能**：常规行驶对象用受控运动；只有进入真实击飞/撞击阶段的对象使用必要的动态刚体。
6. **统一版本、多平台交付**：通用游戏主体 + 平台适配层，在不同发行目标中提供对应 SDK 接入。

### 已确定的设计约束

- 自动向前行驶；`A` / `D` 左右移动，鼠标左 / 右键对应左右踢击；触屏交互另行设计。
- **普通命中**：伤害和受击位移；**最后一击**：完整击飞。
- 汽车、卡车等主要载具均可以击飞；被击飞对象还可撞击车辆、油罐、树木、路牌、建筑、路旁敌人等。
- **连锁传播不设人为深度上限**，但每一跳必须满足实际的碰撞、伤害及状态条件；物理模拟资源可以按可见性与互动价值降级。
- 五个关卡有不同场景、敌人组合和 Boss，共享核心系统。
- 关卡制 + 永久装备成长；不能通过重玩已通关关卡无限获取金币；局内可获得临时强化。
- 视觉方向为 PS1-inspired Retro 3D；采用骨骼动画、程序动画、简化/混合 Ragdoll。

## 2. 技术栈

| 层次           | 技术                                       | 职责与约束                                                       |
| -------------- | ------------------------------------------ | ---------------------------------------------------------------- |
| 编程语言       | TypeScript（严格模式）                     | 游戏逻辑、类型定义、配置校验边界                                 |
| 构建与开发     | Vite                                       | 开发服务器、HMR、静态构建、分包；配置平台发行模式                |
| 渲染引擎       | Babylon.js（优先 WebGL）                   | 场景、摄像机、模型、动画、材质、粒子                             |
| 物理           | Babylon.js Physics V2 + `@babylonjs/havok` | 简化碰撞体、刚体、冲量、约束与击飞表现                           |
| 模型与动画制作 | Blender                                    | 模型、骨骼、预制破坏模型；发布为 `.glb`                          |
| 资产载入       | `@babylonjs/loaders`                       | glTF / GLB 等资源导入                                            |
| 复古画面       | Babylon.js + Shader（GLSL / 后处理）       | 内部低分辨率、像素采样、色彩与抖动参数                           |
| 音频           | Babylon.js Audio Engine V2                 | BGM、发动机循环、命中与环境音效、音频总线                        |
| 页面 UI        | HTML / CSS + TypeScript                    | 菜单、HUD、酒馆、结算与设置；暂不引入 React                      |
| 本地存档       | `localStorage` + 存储接口                  | 进度、金币、装备、设置；平台存储后续适配                         |
| 测试           | Vitest                                     | 战斗公式、连锁归属、经济与存档的纯逻辑测试                       |
| 平台接入       | Platform Adapter                           | Standalone、Poki、CrazyGames、Playgama 的生命周期与可选 SDK 服务 |

**实现原则**：在项目早期固定 Babylon.js 主版本，并将 `@babylonjs/core`、`@babylonjs/loaders` 等相关包版本保持兼容。Havok WebAssembly 初始化是异步操作；实际打包和 WASM 资源路径在技术原型中验证。使用 Audio Engine V2，而不是新旧音频 API 混用。

## 3. 目录结构（建议目标结构）

```text
bite-the-dust/
├── public/
│   └── assets/
│       ├── shared/                 # Lance、通用车辆、通用特效/材质
│       ├── levels/                 # 按关卡组织的 GLB、贴图和场景资源
│       │   ├── dust-valley/
│       │   ├── deadwood/
│       │   ├── iron-rail/
│       │   ├── nuclear-ruins/
│       │   └── last-frontier/
│       ├── audio/                  # 游戏发行音频
│       └── ui/                     # 字体、图标、UI 图片
├── art-source/                     # .blend、贴图原稿、音频母版；不参与打包
├── scripts/                        # 资产检查、压缩、构建验证脚本
├── src/
│   ├── main.ts                      # 唯一启动入口
│   ├── core/
│   │   ├── GameApp.ts               # 服务装配、应用初始化、销毁
│   │   ├── GameLoop.ts              # 游戏更新协调（不重复驱动物理）
│   │   ├── GameFlow.ts              # Menu/Loading/Playing/Paused/Result 状态流转
│   │   ├── GameClock.ts             # 游戏时间、暂停、时间缩放
│   │   └── EventBus.ts              # 轻量类型化通知（不替代规则调用）
│   ├── scenes/
│   │   ├── SceneManager.ts
│   │   ├── MenuScene.ts
│   │   ├── GameplayScene.ts         # 五关共用一个游戏场景控制器
│   │   └── GarageScene.ts          # 酒馆界面，可先用 DOM
│   ├── levels/
│   │   ├── LevelManager.ts          # 进入/退出关卡、资源作用域
│   │   ├── LevelDirector.ts         # 波次、阶段、Boss 触发、通关判定
│   │   └── LevelLoader.ts           # 按需载入资源及关卡实例
│   ├── entities/
│   │   ├── Entity.ts                # ID、基础状态与组件引用
│   │   ├── Player.ts
│   │   ├── Vehicle.ts
│   │   ├── Enemy.ts
│   │   └── Destructible.ts          # 油罐、树木、路牌、建筑等
│   ├── systems/
│   │   ├── MovementSystem.ts
│   │   ├── EnemyAISystem.ts
│   │   ├── CombatSystem.ts
│   │   ├── DamageSystem.ts
│   │   ├── DestructionSystem.ts
│   │   ├── ChainSystem.ts
│   │   ├── SpawnSystem.ts
│   │   ├── BossSystem.ts
│   │   ├── PickupSystem.ts
│   │   └── ProgressionSystem.ts
│   ├── physics/
│   │   ├── PhysicsWorld.ts          # Havok 初始化及物理体管理
│   │   ├── CollisionRouter.ts       # 物理碰撞→规范化接触事件
│   │   ├── ImpulseController.ts     # 击飞冲量与运动状态切换
│   │   └── PhysicsTypes.ts          # 物理接口和规范化事件类型
│   ├── input/
│   │   ├── InputManager.ts          # 将键鼠/触控映射为游戏命令
│   │   └── InputTypes.ts
│   ├── rendering/
│   │   ├── CameraController.ts
│   │   ├── AnimationController.ts
│   │   └── RetroRenderer.ts        # 像素化、抖动、关卡视觉预设
│   ├── effects/
│   │   ├── HitEffects.ts
│   │   ├── DestructionEffects.ts
│   │   └── ParticleManager.ts
│   ├── audio/
│   │   └── AudioManager.ts
│   ├── data/
│   │   ├── levels/                 # 五关配置
│   │   ├── enemies/                # 敌人原型及行为参数
│   │   ├── equipment/              # 装备和升级费用
│   │   └── balance.ts              # 基础数值、测试参数
│   ├── ui/
│   │   ├── HUD.ts
│   │   ├── Menu.ts
│   │   ├── Garage.ts
│   │   └── ResultScreen.ts
│   ├── save/
│   │   ├── SaveManager.ts
│   │   ├── SaveData.ts
│   │   └── SaveStorage.ts           # 存储抽象/LocalStorage 实现
│   └── platform/
│       ├── PlatformAdapter.ts
│       ├── StandaloneAdapter.ts
│       ├── PokiAdapter.ts
│       ├── CrazyGamesAdapter.ts
│       └── PlaygamaAdapter.ts
├── tests/
├── index.html
├── package.json
├── tsconfig.json
└── vite.config.ts
```

**注意**：这是随项目扩展的目标结构，而不是第一天必须建立的全部文件。可以先以 `GameApp`、`GameplayScene`、`InputManager`、`PhysicsWorld`、`CombatSystem`、`ChainSystem` 为最小骨架；其余文件在需求出现时再创建。`dist/` 由构建生成，应加入 `.gitignore`。

### 资产目录约束

- `.blend`、WAV 母版、源贴图放在根目录 `art-source/`，而不是 `src/art-source/`。
- `public/assets/` 只放游戏实际下载的资源，不包含源工程文件。
- Vite 将 `public` 中的文件**按原文件名复制**至 `dist`，不会自动内容哈希；若未来需要资源指纹化和依赖追踪，可逐步转向 Vite 管理的 `src/assets/` 导入方式。
- 前端按关卡加载资源：首屏只加载必要公共资产及 Dust Valley 的最小资源；其他关卡延迟加载，离关后释放不再使用的资源。
- 资源路径由资产清单/配置集中维护，避免逻辑中散布字符串路径。

## 4. 模块职责与边界

| 模块        | 负责                                        | 不负责                       |
| ----------- | ------------------------------------------- | ---------------------------- |
| `core`      | 生命周期、流程状态、时钟、系统组装          | 具体敌人、伤害与金币规则     |
| `scenes`    | Babylon 场景初始化、切换、释放              | 五关战斗逻辑分叉             |
| `levels`    | 关卡进出、资源加载、阶段与波次、Boss 时机   | 角色通用伤害计算             |
| `entities`  | ID、生命值、所属阵营、实体状态与引用        | 声音播放、平台 SDK 调用      |
| `systems`   | 输入命令的业务解释、AI、命中/伤害/连锁/成长 | 底层 GPU 渲染、WASM 加载     |
| `physics`   | 刚体、碰撞形状、冲量、接触事件归一化        | 连锁金币、装备成长和关卡胜负 |
| `input`     | 键鼠与触控映射，输出平台无关的游戏命令      | 直接改变敌人 HP              |
| `rendering` | 相机、动画、复古后处理                      | 决定死亡或奖励               |
| `effects`   | 命中停顿、火花、爆炸、画面震动              | 物理伤害结算                 |
| `audio`     | 音频解锁、混音、循环声、音效去重/限流       | 改变战斗结果                 |
| `data`      | 静态参数、敌人/关卡/装备定义                | 运行时 mutable 状态          |
| `ui`        | 游戏状态展示，向上游发送意图                | 直接操作 Havok 或存档底层    |
| `save`      | 进度序列化、迁移、持久化                    | 渲染 Mesh、保存刚体实例      |
| `platform`  | SDK 初始化、生命周期、广告/可选平台服务     | 游戏核心计算与战斗规则       |

### 4.1 Entities 采用轻量组合，而不是强制 ECS

- 每个实体有稳定 `EntityId`；状态字段如 `hp`、`maxHp`、`motionState`、`faction`、`destructionState`。
- 对象可以组合 `CombatStats`、`PhysicsHandle`、`VisualHandle`，但不要求所有实体实现相同的庞大接口。
- `EntityId` 连接游戏状态、物理体和渲染对象；**不能用 Mesh ID 充当规则主键**。
- 一个卡车可以同时拥有游戏状态、渲染网格和物理碰撞体，但规则数据不能仅存在于 Mesh metadata 中。

### 4.2 Scenes / Levels / Data 的区别

- `GameplayScene`：创建共用的相机、灯光、渲染和运行上下文。
- `LevelManager`：负责关卡资源作用域和关卡启动/结束。
- `LevelDirector`：执行配置中的波次、道路事件、Boss 激活及完成条件。
- `data/levels/*.ts`：只描述关卡内容，不直接调用 Babylon.js。

因此五关**共用一套 `GameplayScene` 和 `LevelDirector`**，通过配置、资产、特有 Boss 行为展现差异。

## 5. 依赖关系

### 5.1 原则

1. 游戏系统（`systems`）可以依赖实体数据、配置和**物理接口**，但不应随处直接 `import HavokPlugin`。
2. `physics` 只将碰撞转换成规范化事件，不知道金币、关卡完成或 Combo 奖励。
3. `rendering`、`effects`、`audio` 消费游戏状态与已结算事件，不反向决定命中或死亡。
4. `ui` 发出“开始关卡”“购买升级”“重试”等命令，由对应系统验证并执行。
5. `platform` 对游戏核心暴露统一接口；具体 SDK 名称不进入 `systems`、`entities` 与 `levels`。
6. `core/GameApp` 是组合根（composition root），可以实例化并连接模块；**不**让每个模块都依赖 `GameApp` 全局单例。
7. `EventBus` 用于已发生事实的通知，不用于取代关键同步流程的显式方法调用。

### 5.2 模块依赖示意

```mermaid
flowchart TD
    APP[GameApp / GameFlow] --> SCN[Scenes]
    APP --> LVL[Levels]
    APP --> SYS[Systems]
    APP --> PLN[Platform Adapter]
    APP --> SAVE[Save Manager]
    IN[Input Manager] -->|Command| SYS
    LVL -->|Level config / spawn| SYS
    DAT[Data definitions] --> LVL
    DAT --> SYS
    SYS --> ENT[Entities / Game State]
    SYS -->|Physics abstraction| PHY[Physics World]
    PHY -->|Normalized collisions| SYS
    ENT --> RND[Rendering / Animation]
    SYS -->|Settled events| FX[Effects / Audio / UI]
    SYS -->|Progress changes| SAVE
    PLN -->|SDK state callbacks| APP
```

图中 `Systems ↔ Physics` 是**通过接口和事件进行的运行期交互**，并不意味着 TypeScript 源文件允许循环导入。`GameApp` 负责连接依赖，确保源代码层面的依赖方向可控。

## 6. 游戏生命周期与更新顺序

### 6.1 主状态

```text
Booting → Loading → Menu / Garage → Playing
                              Playing ↔ Paused
                              Playing → Victory / Defeat → Garage
```

加载、广告、浏览器失焦或切换菜单时，应有单一来源控制暂停状态；恢复时重新同步输入、音频与平台 gameplay 事件。不要让多个模块独立控制 `isPaused`，造成部分系统仍继续运行。

### 6.2 更新时间步

建议以 **60 Hz 作为初始固定逻辑/物理步长目标**，结合 Babylon.js 的物理时钟和确定性步进能力，在原型中校验 `onBeforePhysicsObservable`、`onAfterPhysicsObservable` 等集成点。渲染按浏览器帧率运行。具体是否启用 deterministic lockstep、最大追帧数和 30 FPS 降级策略，通过实测确定。

**严格禁止**同时由 Babylon.js 场景自动物理步进和自定义 `GameLoop` 手动推进同一物理世界，否则可能重复求解碰撞。

推荐每个模拟步的逻辑顺序：

1. 获取并锁定当前步输入命令（移动、左踢、右踢）。
2. 更新 AI、敌人遭遇与普通行驶对象的受控运动。
3. 处理玩家主动攻击、命中判定、伤害与受击状态；提交需要施加的冲量。
4. **由唯一物理调度路径**推进 Havok，并获取本步碰撞结果。
5. `CollisionRouter` 规范化接触事件；`ChainSystem` + `DamageSystem` 处理连锁和死亡，标记下一步的物理操作。
6. 处理生成/清理、拾取、临时强化和关卡进度。
7. 发布“事实已结算”的事件；更新 HUD、音效、特效及渲染插值。

说明：第 3–5 步的精确时序必须与所选 Babylon.js 版本的物理生命周期对齐，不能简单地把上述文本直接照搬为多重 `scene.render()` 或重复 `step()` 调用。

## 7. 核心战斗与连锁破坏设计

### 7.1 通用实体运动状态

| 状态          | 控制方式                | 行为                           |
| ------------- | ----------------------- | ------------------------------ |
| `Normal`      | AI / 游戏逻辑受控运动   | 正常行驶、接近与躲避           |
| `HitReaction` | 游戏规则 + 短暂程序位移 | 未死亡受击、倾斜、硬直         |
| `Knockout`    | Havok 动态刚体          | HP 归零后的翻滚、击飞、撞击    |
| `Settled`     | 休眠/简化模拟           | 停止或接近停止且无后续有效互动 |
| `Despawned`   | 已移出模拟              | 释放或回收到对象池             |

`Normal → HitReaction → Normal` 可反复发生；`HP ≤ 0 → Knockout` 原则上仅触发一次。对油罐、建筑等非车辆实体使用各自的状态规则，但通过统一 `DestructionSystem` 处理有效破坏事件。

### 7.2 权责划分

| 系统                | 输入                               | 输出                                         |
| ------------------- | ---------------------------------- | -------------------------------------------- |
| `CombatSystem`      | 踢击命令、攻击范围、目标快照       | 命中/未命中、初始攻击伤害                    |
| `DamageSystem`      | 伤害来源、目标、防御配置           | HP 变化、是否归零                            |
| `DestructionSystem` | HP / 结构值与破坏类型              | 一次性的 `Destroyed`、击飞/爆炸/坍塌状态切换 |
| `PhysicsWorld`      | 体与冲量、运动状态                 | 刚体运动与碰撞原始事件                       |
| `CollisionRouter`   | 原始接触事件                       | 去重后的 `ContactEvent`                      |
| `ChainSystem`       | 已归属的 `ContactEvent` / 爆炸波及 | 连锁来源、伤害请求、传播统计                 |
| `PickupSystem`      | 掉落定义、玩家接近                 | 局内金币/临时强化变化                        |

### 7.3 Chain ID、事件队列与归属

- 每次主动踢击生成 `chainId`，该踢击引发的击飞实体、后续撞击和爆炸伤害均可继承该来源。
- 連锁伤害采用**事件队列**（建议在逻辑步内按稳定顺序处理），避免深层递归。
- 同一接触连续多帧存在时，应以接触开始/重新有效撞击、相对速度阈值等条件决定是否产生新伤害，避免每帧重复计伤。
- 同一目标只允许一次 `Destroyed` 事件；同一奖励对象只结算一次金币或掉落。
- 当多个来源同时造成伤害时，使用明确规则（例如致命一击来源 + 伤害贡献记录）确定连锁归属；不凭回调先后随机决定。
- 不限制“第几跳”的传播次数；但没有足够冲量、没有有效撞击目标或对象已经失去互动价值时，自然停止。
- 场景远处可采用简化运动/事件模拟；**绝不可为了优化而凭空触发未发生的连锁击杀**。

### 7.4 环境对象策略

| 类别             | 触发方式             | 表现与物理                           |
| ---------------- | -------------------- | ------------------------------------ |
| 摩托/汽车/卡车   | HP 归零              | 动态刚体击飞，可继续撞击             |
| 路牌、围栏、树木 | 受力或结构值破坏     | 预制断裂、简化刚体                   |
| 油罐             | 命中、撞击、爆炸引燃 | 一次性爆炸事件，按范围传播伤害与冲量 |
| 建筑物           | 达到结构破坏条件     | 完整→破损→倒塌模型，关键碎块带碰撞   |
| 路旁敌人         | 受到攻击或飞行物撞击 | 预制分离动作 + 轻量 Ragdoll          |
| 纯装饰物         | 无互动标记           | 不参与战斗与物理结算                 |

优先用低复杂度碰撞形状模拟物理；高面数 Mesh 只负责视觉展示。完整破坏与大量碰撞效果的资源消耗需要在原型中测量。

## 8. 关卡驱动与 Boss 复用

### 8.1 五关内容

| 关卡 ID         | 主题         | 特色内容方向                                |
| --------------- | ------------ | ------------------------------------------- |
| `dust-valley`   | 荒漠峡谷     | 基础摩托追击、道路障碍、赏金猎人 Boss       |
| `deadwood`      | 废弃西部小镇 | 警察、路边建筑与木制结构破坏、装甲警车 Boss |
| `iron-rail`     | 铁路矿区     | 矿车、火车及轨道危险、铁路系 Boss           |
| `nuclear-ruins` | 核爆废墟     | 机械狂徒、变异敌人、油罐与危险品 Boss       |
| `last-frontier` | 最终边境     | 精英敌人混合阵容、检查站、重型战争卡车 Boss |

以上是内容方向，不应要求每关重写独立的追逐、碰撞或破坏引擎。

### 8.2 配置驱动

```ts
export interface LevelDefinition {
  id: string;
  assetBundle: string;
  biome: string;
  phases: readonly LevelPhase[];
  bossId: string;
  firstClearReward: number;
}

export interface LevelPhase {
  id: string;
  startDistance: number;
  spawns: readonly SpawnDefinition[];
  environmentEvents?: readonly EnvironmentEventDefinition[];
}
```

`SpawnDefinition`、`EnvironmentEventDefinition` 为独立类型，具体字段在实现生成系统时补充。静态数据加载阶段验证引用到的资源 ID 和敌人原型 ID 是否有效。

### 8.3 Boss 结构

- 共用基础阶段：`Approach → Attack → Recovery → Vulnerable → Defeated`（具体顺序允许各 Boss 配置/扩展）。
- 共用敌人状态、受击、破坏、连锁伤害接口。
- 通过组合招式或少量专用行为类实现差异，避免五个完全不同的控制框架。

## 9. 成长、奖励和存档

### 9.1 成长规则边界

- 装备四部位：Boots、Leg Enhancer、Motorcycle Armor、Engine。
- 金币总获取受关卡有限奖励规则约束；**通关重复游玩不得再次发放已领首通奖励**。
- 局内强化进入本次关卡状态，关卡结束清空；永久装备进入存档。
- 失败后的金币是否清空，遵循当前设计稿的结算规则，不在碰撞回调中直接落盘。
- 装备免费重新分配可作为有限经济下的反锁死措施；实现时保持购买、退款与等级总额守恒。

### 9.2 Save 数据（示例）

```ts
export interface SaveData {
  schemaVersion: number;
  unlockedLevelIds: string[];
  completedLevelIds: string[];
  claimedRewardIds: string[];
  wallet: number;
  equipmentLevels: Record<string, number>;
  settings: {
    masterVolume: number;
    effectsVolume: number;
    musicVolume: number;
    retroQuality: "low" | "medium" | "high";
  };
}
```

**注意**：仅以 `completedLevelIds` 判断首通状态在复杂重试/迁移情况下可能不够，故单独使用 `claimedRewardIds` 幂等记录奖励发放。`Record<string, number>` 初稿便于扩展，正式实现时最好约束装备键为已知联合类型。

### 9.3 存档更新协议

1. `ProgressionSystem` 负责验证购买、升级、退款、通关奖励的合法性。
2. 通过单次**内存状态事务**计算新的完整存档快照；同一奖励 ID 不重复应用。
3. `SaveManager` 持久化快照，并处理版本迁移、无效数据、序列化错误和存储失败。
4. 对 `localStorage`，单个 `setItem` 写入一个序列化快照可降低多键写入不一致，但不能保证意外关闭时绝对不丢数据，也不具备防篡改能力。
5. 平台存储若为异步接口，需串行化写入、处理重试与冲突；不能假设所有平台共享同一用户身份或存档。
6. 前端离线金币规则不能防止恶意改档；本项目首版按单机本地游戏处理，不将其视为安全支付或竞技排名凭据。

## 10. 平台适配与广告

基础接口尽量围绕**游戏语义**，不要把某个平台的 SDK 函数名直接定义为游戏核心规范：

```ts
export interface PlatformAdapter {
  initialize(): Promise<void>;
  onGameplayStarted(): void;
  onGameplayStopped(): void;
  showInterstitial(): Promise<void>;
  showRewardedAd(): Promise<boolean>;
}
```

这只是**内部抽象示例**，不代表平台提供同名接口或每个平台均支持全部功能。可选功能用能力检测或明确的“不支持”结果处理；发布适配器按平台真实回调/Promise 语义封装。存档能力通过单独的 `SaveStorage` 接口注入，避免平台 API 与游戏存档业务相互绑定。

- 首版先实现 `StandaloneAdapter`，所有 SDK 操作在开发环境中可以模拟。
- 进入/离开真实玩法、暂停、返回菜单和关卡结算时，统一报告平台玩法生命周期。
- 广告优先出现在关卡结算、重试前等自然间隙；广告期间暂停输入、游戏时钟、物理、音频；广告完成/失败后恢复一致状态。
- 奖励广告如需引入，只能在平台确认达到奖励条件后发放；**不能将其作为主线通关必需条件**。当前有限金币设计下，避免额外奖励广告直接突破固定金币总预算，除非主动修改经济规则。
- 具体 SDK 接口随平台更新而变。**CrazyGames 当前 HTML5 SDK 已推荐 v3**；不要按旧 v2 说明直接写死实现。
- 可在构建时用 `VITE_PLATFORM=standalone|poki|crazygames|playgama` 选择适配器；实际实现时由 Vite 模式/环境变量显式配置，并为每个平台完成独立测试。

## 11. 渲染、动画、音频与性能

### 11.1 RetroRenderer

统一管理：内部渲染分辨率、Nearest Neighbor 像素放大、Dithering、色彩量化、雾效和五关色板。优先采用功能开关和统一质量档，不把 PS1 风格参数散落在敌人类或关卡业务中。**HUD 可保持独立且清晰的显示分辨率**。

### 11.2 AnimationController

- Lance 骑行与左右踢：骨骼动画。
- 车轮、车身倾斜、轻度受击：程序动画。
- 击飞后车辆翻滚：物理接管。
- 敌人和摩托分离：预制分离动画后可启用简化 Ragdoll；远处目标自动降级。

### 11.3 AudioManager

负责用户交互后解锁音频、音乐和音效总线、发动机循环声、同类爆炸音效并发限流、暂停/恢复以及音量设置。规则系统仅发布 `EnemyHit`、`VehicleDestroyed` 等事实，不直接创建音频实例。

### 11.4 性能与资源策略

- 初始目标：中端 PC 稳定 60 FPS；移动端首先争取稳定 30 FPS，具体以设备实测为准。
- 优先收集：FPS、帧时间、活跃动态刚体、接触事件数、Draw Calls、GPU/CPU 时间、内存、资源加载耗时。
- 普通行驶对象使用受控运动；击飞时切换至动态刚体；静止或离开有效互动区后休眠/释放。
- 采用简单复合碰撞体，避免用可视网格直接充当高复杂度碰撞形状。
- 使用对象池复用常见敌人、粒子和短时碎片；五关按需加载。
- “无限连锁”描述的是**玩法传播规则**，不是允许无限常驻物理刚体或无限音效实例。

## 12. 测试与验收

### 12.1 单元测试（Vitest）

- 受击与击飞：未归零只做 HitReaction；归零只进入一次 Knockout。
- 连锁归属：单链/多来源/爆炸波及；同一接触重复报告不重复结算。
- 连锁终止：无有效目标、低速碰撞、对象已 Despawn；链条没有人为深度截断。
- 有限金币：同一关卡多次通关不会重复领取首通奖励；敌人/掉落不能重复发奖。
- 装备购买、退款、金币不足、存档迁移、异常数据处理。

### 12.2 集成与手工验证

- 多种帧率下的伤害与物理事件行为保持合理一致。
- 同时击飞多辆摩托、汽车和卡车；油罐爆炸再引发建筑破坏；不会出现循环结算或卡死。
- Pause / Resume / 广告回调后没有输入残留、重复物理步进或音频未恢复。
- 不同关卡加载/退出后 Mesh、材质、物理体和事件订阅被释放。
- 各发行目标的 SDK 事件、加载状态和广告回调符合其官方测试工具。

## 13. 分阶段落地

| 阶段           | 实施范围                                                | 完成标准                               |
| -------------- | ------------------------------------------------------- | -------------------------------------- |
| P0：运行骨架   | GameApp、GameplayScene、Input、PhysicsWorld、相机       | 摩托能左右移动，能发起左右踢击         |
| P1：战斗原型   | Combat、Damage、Destruction、Chain、基础碰撞            | 摩托→汽车→油罐→树/路牌的连锁能完成结算 |
| P2：单关闭环   | Dust Valley、基本敌人 AI、Boss、金币、装备、Save、HUD   | 可完整开始、失败、重试、胜利、升级     |
| P3：表现与性能 | RetroRenderer、骨骼/简化 Ragdoll、Audio、特效、资源管线 | 达到预期 PS1 视觉与目标设备性能        |
| P4：扩展内容   | Deadwood、Iron Rail、Nuclear Ruins、Last Frontier       | 五关有不同敌人、场景、Boss，系统可复用 |
| P5：发行适配   | Poki / CrazyGames / Playgama、质量档、加载优化          | 平台测试通过，能够上传交付静态产物     |

**避免过度工程化**：不要为未来别的游戏先开发通用框架；不要在未证明需要前引入完整 ECS、全局服务定位器、复杂 DI、后台服务器、多人同步或完全可模拟的建筑结构物理系统。

## 14. 待原型确定的技术决策

1. `GameLoop` 与 Babylon.js Physics V2 具体时序（定步长、最大追帧次数、暂停后的恢复策略）。
2. 动态刚体数量、接触去重阈值、简化模拟的切换条件。
3. Chain 多来源命中归属、爆炸重复作用的精确判定。
4. 复古内部渲染分辨率与远距离目标可读性。
5. 触控输入方案与不同设备的质量档。
6. 各平台独立 SDK、存储与广告能力是否启用，以及经济系统如何保持有限金币约束。

## 15. 官方技术参考（实施时核对）

- Babylon.js Physics V2：<https://doc.babylonjs.com/features/featuresDeepDive/physics/>
- Babylon.js Havok Plugin：<https://doc.babylonjs.com/features/featuresDeepDive/physics/havokPlugin/>
- Babylon.js 固定时间步/确定性步进：<https://doc.babylonjs.com/features/featuresDeepDive/animation/advanced_animations/>
- Babylon.js Audio：<https://doc.babylonjs.com/features/featuresDeepDive/audio/>
- Vite 静态资源：<https://vite.dev/guide/assets.html>
- Poki HTML5 SDK：<https://developers.poki.com/guide/sdk-html5>
- CrazyGames SDK（现行文档）：<https://docs.crazygames.com/sdk/intro/>
- Playgama 开发者入口：<https://playgama.com/developers>

---

**架构总原则**：`Core` 负责装配与调度，`Entities` 承载状态，`Systems` 决定规则，`Physics` 提供运动与碰撞，`Rendering/Effects/Audio` 负责表现，`Levels/Data` 提供五关差异化内容，`Save/Platform` 负责持久化与平台集成。优先验证击飞和无限连锁玩法，再扩大场景与资产规模。
