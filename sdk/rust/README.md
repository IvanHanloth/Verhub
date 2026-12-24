# Verhub SDK (Rust)

[Verhub](https://github.com/IvanHanloth/verhub) 版本与发布管理平台的官方 Rust SDK。

接口面与 Python / TypeScript / 纯 JS 版一一对应，方法名按 Rust 习惯写成 snake_case。
完整的方法清单与跨语言对照见[《SDK 参考》](https://ivanhanloth.github.io/Verhub/reference/sdk)。

## 安装

```bash
cargo add verhub-sdk
```

异步接口，基于 `reqwest`，需要一个 async 运行时（如 `tokio`）。
默认走 `rustls`，不依赖系统 OpenSSL；想用系统 TLS 就换 feature：

```toml
verhub-sdk = { version = "0.1", default-features = false, features = ["native-tls"] }
```

## 快速开始

```rust
use verhub_sdk::{models::CheckUpdateInput, VerhubClient};

#[tokio::main]
async fn main() -> Result<(), Box<dyn std::error::Error>> {
    // 绑定项目后，项目作用域的方法不再逐次传 project_key
    let client = VerhubClient::builder("https://verhub.example.com/api/v1")
        .project_key("verhub")
        .build()?;

    let result = client
        .public()
        .check_update(&CheckUpdateInput {
            current_version: Some("1.1.0".into()),
            ..Default::default()
        })
        .await?;

    if result.should_update {
        println!("{}", result.latest_version.version);
    }

    Ok(())
}
```

`base_url` 要带上 `/api/v1` 前缀，也就是浏览器里能直接打开 `/health` 的那个地址。

## 两个命名空间

- `client.public()` — 公开接口，不需要凭据，客户端 App 直接调用
- `client.admin()` — 管理接口，需要管理员 JWT 或 API Key

```rust
use std::time::Duration;
use verhub_sdk::{models::UpsertVersionInput, Platform, VerhubClient};

let client = VerhubClient::builder("https://verhub.example.com/api/v1")
    .project_key("verhub")
    .token("vh_xxx")
    .platform(Platform::Linux)
    .platform_version("ubuntu 24.04")
    .timeout(Duration::from_secs(10))
    .build()?;

client
    .admin()
    .upsert_version(
        "v1.2.0",
        &UpsertVersionInput {
            comparable_version: Some("1.2.0".into()),
            title: Some("稳定版".into()),
            is_latest: Some(true),
            ..Default::default()
        },
    )
    .await?;
```

凭据与绑定项目都可以事后更换：`client.set_token(token)` / `client.set_project_key(key)`。
没绑定项目就调项目作用域的方法会返回 `Error::MissingProjectKey`。
`VerhubClient` 内部是 `Arc`，克隆开销极小，跨任务共享直接 clone。

### 条款文档

隐私政策与 SDK 合规性文档是**实例级**的，不作用于绑定项目，因此不需要
`project_key` 也能读：

```rust
use verhub_sdk::{models::UpdateTermsDocumentInput, TermsDocumentSlug};

for doc in client.public().list_terms().await?.data {
    println!("{} {} {}", doc.slug, doc.title, doc.updated_at);
}

let policy = client.public().get_terms(TermsDocumentSlug::PrivacyPolicy).await?;
println!("{}", policy.content);   // Markdown；实例未自定义时是内置正文
```

管理端可以改写正文，只接受管理员 JWT（API Key 会得到 401）：

```rust
client
    .admin()
    .update_terms_document(
        TermsDocumentSlug::PrivacyPolicy,
        &UpdateTermsDocumentInput {
            custom: Some(true),
            content: Some("# 隐私政策\n...".into()),
        },
    )
    .await?;

// 关掉自定义并丢弃草稿
client.admin().reset_terms_document(TermsDocumentSlug::PrivacyPolicy).await?;
```

## 省略与置空

输入结构体的可选字段是 `Option<T>`，`None` 表示不提交该字段，更新接口会保持原值。
少数允许显式置空的字段（如 `download_url`）用 `Option<Option<String>>`：

```rust
UpdateVersionInput {
    download_url: Some(None),          // 提交 null，清空下载地址
    title: Some("改个标题".into()),     // 只动标题
    ..Default::default()
}
```

## 平台与系统版本声明

SDK 默认按编译目标探测平台，并用 `os_info` 从系统信息提取系统版本（Windows `11`、
`ubuntu 24.04`、macOS `14.5.0` 等），通过 `x-verhub-platform` /
`x-verhub-platform-version` 两个请求头声明，供服务端做来源统计——这不影响任何接口
的返回内容。用 `.platform(...)` / `.platform_version(...)` 覆盖，用
`.without_platform()` 完全不声明；也可事后 `client.set_platform(...)` /
`client.set_platform_version(...)`。

两项各管各的：显式给了就用给的，没给就自己探测——指定 `.platform(...)` 不影响版本
探测。只有 `.without_platform()` 这个明确的退出声明会连带停掉版本探测（此时仍可用
`.platform_version(...)` 单独指定）。

版本明细会在存入时清洗成能安全进 HTTP 头的形式：非可打印 ASCII 按空白处理、折叠
空白、按 32 字符截断，洗完为空则不发这个头。用错编码读出来的 `...[�汾 10.0...]`
这类串因此既不会让整个头被静默丢掉，也不会弄挂请求。

## 本地时间声明

每个请求（含 admin 接口与事件上报，重试的每一次都现取）默认带上
`x-verhub-client-time`：设备本地时间加显式 UTC 偏移，如
`2026-09-24T10:00:00.123+08:00`（UTC 也写 `+00:00`）。服务端据此按用户当地时间统计、
校正设备时钟偏差（离线补发的事件靠它还原发生时间）。取不到合规值时不发这个头，请求
照常进行。std 没有取本地时区偏移的接口，这里用 `chrono`（只开
`clock` 特性）。

```rust
let client = VerhubClient::builder(base_url).without_client_time().build()?; // 不发
```

## 重试与超时

**GET / HEAD** 在连接失败与 502/503/504 时默认自动重试 3 次并指数退避；其余方法
（含 `check_update` 这类 POST）一律不重放。用 `.retries(n)` 调整，`0` 关闭。
`.timeout(...)` 管整体超时，`.connect_timeout(...)` 可单独让连接阶段快速失败：

```rust
let client = VerhubClient::builder(base_url)
    .project_key("verhub")
    .retries(3)
    .connect_timeout(Duration::from_secs(3))
    .timeout(Duration::from_secs(20))
    .build()?;
```

## User-Agent 与日志

默认 UA 是 `verhub-sdk-rust/<版本>`。想加自家应用标识做统计，用
`.app_identifier("MyApp/1.2")`（保留 SDK 版本）而非 `.user_agent(...)` 整体覆盖。
标识里的版本还会随事件上报，供后台按版本对比。
SDK 通过 `log` 门面在 `debug` 级打印每次请求的方法、URL 与状态码，接一个 `log`
实现（如 `env_logger`）即可看到。

## 错误处理

`Error` 区分了本地前置校验与服务端返回：缺凭据（`Error::MissingToken`）、未绑定
项目（`Error::MissingProjectKey`）、`base_url` 非法（`Error::InvalidBaseUrl`）都在
请求发出前返回，与服务端拒绝的 `Error::Api` 分得清清楚楚。

```rust
use verhub_sdk::Error;

match client.admin().list_projects().await {
    Ok(page) => println!("{}", page.total),
    Err(Error::MissingToken) => eprintln!("忘了设 token，请求没发出去"),
    Err(Error::Api { status, message, .. }) => eprintln!("{status}: {message}"),
    Err(Error::Connection(err)) => eprintln!("网络错误：{err}"),
    Err(err) => eprintln!("{err}"),
}
```

## 事件采集

```rust
client.public().track("checkout_clicked", None).await?;
client.public().flush().await?;   // 进程退出前必须调一次
```

发送失败不会从 `track()` 报错：事件留在队列里等下次重发，靠幂等键保证不重复入库。

**事件名无需预先在后台登记**，服务端第一次收到就自动建立定义。建议用小写下划线
形式，服务端只接受字母、数字、下划线、点、连字符与冒号。

> **与其余三个语言的唯一差异**：Rust 版不自己起后台定时任务——那会要求调用方必须在
> tokio 运行时里，且任务生命周期不受控。改成在 `track()` 时顺带检查「距上次发送是否
> 已超过 `flush_interval`」。因此**攒着的最后一批必须靠 `flush()` 发出去**，进程退出
> 前漏调就只能等下次启动补发。

### 攒批与发送时机

```rust
use std::time::Duration;
use verhub_sdk::{AnalyticsOptions, VerhubClient};

let client = VerhubClient::builder(base_url)
    .project_key("verhub")
    .analytics(AnalyticsOptions {
        flush_interval: Duration::from_secs(24 * 60 * 60),
        max_queue_size: 2000,
        ..Default::default()
    })
    .build()?;
```

| 字段              | 默认    | 说明                      |
| ----------------- | ------- | ------------------------- |
| `flush_interval`  | 5 秒    | 攒批的时间上限            |
| `batch_size`      | 20      | 攒够就发，**钳到 1..=50** |
| `max_queue_size`  | 500     | 队列上限，超出丢最旧的    |
| `session_timeout` | 30 分钟 | 会话空闲多久换新          |
| `state_path`      | 自动    | 自定义状态文件位置        |

两个条件谁先到算谁。`batch_size` 的上限 50 来自服务端单批限制
`VERHUB_EVENT_BATCH_MAX`，它同时也是每个请求的分片大小。

> 硬边界：**攒够 50 条一定会立即发**，`batch_size` 拦不住。所以「24 小时发一次」
> 成立的前提是这段时间内不足 50 条事件。低频功能通常没问题。

队列是落盘的，进程提前退出不会丢数据，下次启动读回来补发。所以拉长间隔的实际语义
是「**最长** 24 小时」。整个采集能力可以直接关掉：`.without_analytics()`。

### 本地存储

只有事件采集与[快速调查](#快速调查)会在设备上写入数据。其余能力（查询、检查更新、反馈、
日志）一个字节都不落盘。

| 平台    | 位置                                                                  |
| ------- | --------------------------------------------------------------------- |
| Windows | `%LOCALAPPDATA%\verhub-sdk\<命名空间>.json`                           |
| macOS   | `~/Library/Application Support/verhub-sdk/<命名空间>.json`            |
| Linux   | `$XDG_STATE_HOME/verhub-sdk/<命名空间>.json`，未设则 `~/.local/state` |

每个命名空间一个文件，文件里六个键：

| 键              | 内容                       |
| --------------- | -------------------------- |
| `distinct_id`   | 匿名标识，随机 UUIDv4      |
| `queue`         | 待发送事件                 |
| `opt_out`       | 退出标记，值为 `"1"`       |
| `survey_cache`  | 可参与的调查               |
| `survey_state`  | 哪些调查弹过、答过或关掉过 |
| `survey_outbox` | 断网时没交上去的答卷       |

后三个只在用了[快速调查](#快速调查)时才会出现。

**匿名标识是随机数，不含任何设备特征**，也不读取设备上的既有标识（序列号、MAC、
广告 ID）。它只在本应用本实例内有效，跨应用、跨设备都识别不出同一个人。存在的唯一
理由是把同一使用者的事件串成序列——单条行为记录没有分析价值，漏斗与留存必须能组合
才算得出来。

标识不引 `uuid` / `getrandom`：合规文档逐条列出 SDK 的第三方依赖，为一个非安全用途
的标识多一项依赖不划算。`RandomState` 每次构造都由操作系统播种，两次取样即得 128 位。

#### 多实例、多项目怎么隔离

本地状态按**服务实例地址 + 项目标识**隔离，命名空间是 `<origin 哈希>-<小写 project_key>`
（origin 只看协议+主机+端口，路径忽略）。这一层是必须的：同一个 `project_key` 在两套
自部署实例上是两批毫不相干的用户，共用匿名标识会让统计串味，共用待发队列更会把事件
投递到错误的实例。

同一实例同一项目下的两个应用如需各自独立，显式给 `namespace`；四个语言的哈希实现逐位
一致，同一实例在任何语言下都落到同一个命名空间。

```rust
.analytics(AnalyticsOptions { namespace: Some("my-app".into()), ..Default::default() })
```

写入是「先写临时文件再 rename」，进程中途退出不会留下损坏的状态文件。同一命名空间下
两个进程同时写仍是后写者赢——事件带幂等键，最坏结果是重发（服务端去重）。

`set_project_key()` 换绑项目后，旧项目还没发完的事件留在本地，绑定回去后随下次发送补发，
**不会**错发进新项目，多个项目共用一个 `namespace` 时也一样。想尽量在换绑前发完，先调 `flush()`。

目录不可写时静默退回内存。`persistence` 控制落盘程度：`Device`（默认）、`Session`
（只在内存里，重启即换新）、`None`（完全不生成持久标识，也不落盘）。

### 退出与同意

```rust
client.public().opt_out();          // 停采 + 清空队列 + 删除本地标识 + 落盘退出标记
client.public().opt_in();           // 撤销退出，生成【新的】标识，不复用退出前那个
client.public().has_opted_out();
client.public().reset_identity();   // 继续采集但换新标识，切断与既往序列的关联
client.public().distinct_id();      // 当前标识；未采集状态下为 None
```

`opt_out()` 会**删掉** `distinct_id`、`queue` 与三个 `survey_` 开头的键，同时**写入** `opt_out`。退出标记本身
必须落盘，否则重启即失效——存「用户已拒绝」这个事实是执行用户选择所必需的，不在需要
同意的范围内。

面向欧盟用户必须开 `require_consent`：

```rust
.analytics(AnalyticsOptions { require_consent: true, ..Default::default() })
```

```rust
client.public().grant_consent();    // 取得同意后开闸
client.public().revoke_consent();   // 撤回，等价于 opt_out 并回到未同意状态
```

开启后在 `grant_consent()` 之前**一个字节都不写、一条都不采**（含匿名标识的生成），
事件直接丢弃而非在内存里暂存。ePrivacy Directive Art.5(3) 要求在设备上写入或读取
信息**之前**取得同意，分析用途不适用「严格必要」例外。同意的取得与举证由接入方
负责，SDK 无从判断某次调用是否已获授权。

Rust 侧没有浏览器的 GPC / DNT 信号，因此没有对应选项。服务端另有两道不依赖 SDK 的
闸门：请求头 `x-verhub-do-not-track: 1`，以及项目级总开关 `event_collection_enabled`。
命中任一都返回 202 但不入库、不计数——这是正常的用户选择，不是错误，所以不返回 4xx。

### 数据主体权利

```rust
client.public().export_my_data(None).await?;   // 导出（Art.15 / Art.20）
client.public().delete_my_data(None).await?;   // 删除（Art.17）
```

传 `None` 用本机当前标识；拿不到标识（采集未启用或已退出）返回
`Error::MissingDistinctId`，请求不会发出去。管理端可代为删除：
`client.admin().delete_event_subject(id)`。

删除成功后，本机还没交上去的调查答卷也会一并丢弃。

删除范围是事件明细、日活去重记录与调查答卷；**小时汇总不删**。它只保存计数、不含任何标识符、
精度为自然小时，无法回溯到具体设备或还原访问序列，属于匿名数据。

## 快速调查

在应用里弹出一到三道题的小调查。题目、投放对象和弹出时机都在后台设置，应用里只写一次
展示代码，以后新建调查不用再发版。

### 三步接入

1. 后台「快速调查」里新建一条调查，选好触发方式，点发布。
2. 登记一个回调，SDK 会在合适的时机把调查交给它：

   ```rust
   use verhub_sdk::SurveyOptions;

   let (sender, receiver) = std::sync::mpsc::channel();
   client.public().on_survey(
       move |survey| { let _ = sender.send(survey); },
       SurveyOptions { locale: Some("zh-CN".into()), ..Default::default() },
   );
   ```

3. 在界面线程里从 `receiver` 取出调查并画出题目；使用者提交时调
   `survey.submit(&answers).await`，关掉时调 `survey.dismiss()`。

`survey` 上有 `id`、`key`、`title`、`description`、`locale`、`questions` 和上面这两个方法。
`SurveyOptions` 的两项都可省：`locale` 是文案语言，`version` 是应用版本（默认取
`app_identifier` 里的版本）。不想再接收时调 `client.public().off_survey()`。

### 完整示例

在终端里答题，五种题型都能显示。新建一个项目，`cargo add verhub-sdk` 与
`cargo add tokio --features full`，把下面的代码存成 `src/main.rs`，再设好环境变量
`VERHUB_BASE_URL` 运行 `cargo run -- 你的项目标识` 即可。

```rust
use std::env;
use std::io::{self, Write};
use std::time::Duration;

use verhub_sdk::{
    Survey, SurveyAnswers, SurveyChoice, SurveyOptions, SurveyQuestion, SurveyQuestionKind,
    VerhubClient,
};

#[tokio::main]
async fn main() -> Result<(), Box<dyn std::error::Error>> {
    let base_url =
        env::var("VERHUB_BASE_URL").unwrap_or_else(|_| "http://localhost:3080/api/v1".into());
    let mut args = env::args().skip(1);
    let client = VerhubClient::builder(base_url)
        .project_key(args.next().unwrap_or_else(|| "verhub".into()))
        .app_identifier("SurveyDemo/1.0.0")
        .build()?;
    let options = SurveyOptions {
        locale: Some("zh-CN".into()),
        ..Default::default()
    };

    let survey = if let Some(key) = args.next() {
        // 主动入口：有资格就返回调查，否则 None。
        client.public().get_survey(&key, options).await
    } else {
        // 自动触发：回调只负责转交，界面在主流程里画。
        let (sender, receiver) = std::sync::mpsc::channel();
        client.public().on_survey(
            move |survey| {
                let _ = sender.send(survey);
            },
            options,
        );
        println!("等待调查弹出（最多 30 秒）……");
        tokio::task::spawn_blocking(move || receiver.recv_timeout(Duration::from_secs(30)).ok())
            .await?
    };

    match survey {
        Some(survey) => run(survey).await?,
        None => println!("现在没有可以回答的调查。"),
    }

    // 退出前把还没发出去的内容发完。
    client.public().flush().await?;
    Ok(())
}

/// 展示一条调查，直到提交成功或用户放弃。
async fn run(survey: Survey) -> Result<(), Box<dyn std::error::Error>> {
    loop {
        let shown = survey.clone();
        // 读终端会阻塞，放到专门的线程里。
        let answers = tokio::task::spawn_blocking(move || ask(&shown)).await??;
        let Some(answers) = answers else {
            survey.dismiss();
            println!("已关闭。");
            return Ok(());
        };
        match survey.submit(&answers).await {
            Ok(()) => {
                println!("谢谢！");
                return Ok(());
            }
            // 答案不合法，让用户改一改再交。
            Err(err) if err.status() == Some(400) => {
                println!("没有提交成功：{err}\n请重新填写。");
            }
            // 其他错误重填也没用。
            Err(err) => {
                println!("没有提交成功：{err}");
                return Ok(());
            }
        }
    }
}

/// 逐题提问；用户输入 q 时返回 `None`。
fn ask(survey: &Survey) -> io::Result<Option<SurveyAnswers>> {
    println!("\n== {} ==", survey.title);
    if let Some(description) = &survey.description {
        println!("{description}");
    }
    println!("（选填题直接回车跳过，输入 q 关闭）");

    let mut answers = SurveyAnswers::new();
    for question in &survey.questions {
        // 当前 SDK 不认识的题型没法渲染，跳过。
        if matches!(question.kind, SurveyQuestionKind::Other(_)) {
            continue;
        }
        loop {
            describe(question);
            let line = read_line()?;
            match line.as_str() {
                "q" => return Ok(None),
                "" if !question.required => break,
                text => {
                    if collect(question, text, &mut answers) {
                        break;
                    }
                    println!("输入无效，请重试。");
                }
            }
        }
    }
    Ok(Some(answers))
}

/// 打印一道题与作答方式。
fn describe(question: &SurveyQuestion) {
    let mark = if question.required { "*" } else { "" };
    println!("\n{}{mark}", question.title);
    if let Some(description) = &question.description {
        println!("{description}");
    }
    match &question.kind {
        SurveyQuestionKind::Boolean {
            true_label,
            false_label,
        } => {
            let yes = true_label.as_deref().unwrap_or("是");
            let no = false_label.as_deref().unwrap_or("否");
            println!("  y = {yes}，n = {no}");
        }
        SurveyQuestionKind::Rating {
            min,
            max,
            min_label,
            max_label,
        } => println!(
            "  {min} {} — {max} {}",
            min_label.as_deref().unwrap_or(""),
            max_label.as_deref().unwrap_or("")
        ),
        SurveyQuestionKind::SingleChoice { options, .. } => {
            list(options);
            println!("  输入一个序号");
        }
        SurveyQuestionKind::MultipleChoice {
            options,
            max_selections,
            ..
        } => {
            list(options);
            match max_selections {
                Some(max) => println!("  输入序号，用逗号分隔，最多 {max} 项"),
                None => println!("  输入序号，用逗号分隔"),
            }
        }
        SurveyQuestionKind::Text {
            max_length,
            placeholder,
        } => println!(
            "  {}（最多 {max_length} 字）",
            placeholder.as_deref().unwrap_or("请输入")
        ),
        _ => {}
    }
}

/// 打印带序号的选项。
fn list(options: &[SurveyChoice]) {
    for (index, option) in options.iter().enumerate() {
        println!("  {}. {}", index + 1, option.label);
    }
}

/// 把一行输入变成这道题的答案，输入无效返回 `false`。
fn collect(question: &SurveyQuestion, text: &str, answers: &mut SurveyAnswers) -> bool {
    let key = question.key.as_str();
    match &question.kind {
        SurveyQuestionKind::Boolean { .. } => match text {
            "y" => answers.insert(key, true),
            "n" => answers.insert(key, false),
            _ => return false,
        },
        SurveyQuestionKind::Rating { min, max, .. } => match text.parse::<i64>() {
            Ok(score) if (*min..=*max).contains(&score) => answers.insert(key, score),
            _ => return false,
        },
        SurveyQuestionKind::SingleChoice { options, .. } => match pick(options, text) {
            Some(choice) => answers.insert(key, choice),
            None => return false,
        },
        SurveyQuestionKind::MultipleChoice {
            options,
            max_selections,
            ..
        } => {
            let choices: Option<Vec<String>> =
                text.split(',').map(|part| pick(options, part)).collect();
            match choices {
                Some(choices)
                    if max_selections.map_or(true, |max| choices.len() <= max as usize) =>
                {
                    answers.insert(key, choices)
                }
                _ => return false,
            }
        }
        SurveyQuestionKind::Text { max_length, .. } => {
            if text.chars().count() > *max_length as usize {
                return false;
            }
            answers.insert(key, text);
        }
        _ => {}
    }
    true
}

/// 由序号取选项的 key。
fn pick(options: &[SurveyChoice], text: &str) -> Option<String> {
    let index: usize = text.trim().parse().ok()?;
    options
        .get(index.checked_sub(1)?)
        .map(|option| option.key.clone())
}

/// 读一行输入；输入流结束时当作关闭。
fn read_line() -> io::Result<String> {
    print!("> ");
    io::stdout().flush()?;
    let mut line = String::new();
    if io::stdin().read_line(&mut line)? == 0 {
        return Ok("q".into());
    }
    Ok(line.trim().to_string())
}
```

### 题型与答案

答案用 `SurveyAnswers` 收集：逐题 `insert(题目 key, 值)`，或一次写完：

```rust
use verhub_sdk::SurveyAnswers;

let answers = SurveyAnswers::new()
    .with("score", 5)
    .with("features", vec!["dark", "sync"]);
```

| `question.kind`                      | 题目自带的字段                               | 答案的值                  |
| ------------------------------------ | -------------------------------------------- | ------------------------- |
| `SurveyQuestionKind::Boolean`        | `true_label`、`false_label`                  | 是 `true` / 否 `false`    |
| `SurveyQuestionKind::Rating`         | `min`、`max`、`min_label`、`max_label`       | `min` 到 `max` 之间的整数 |
| `SurveyQuestionKind::SingleChoice`   | `options`（每项有 `key` 与 `label`）         | 选中项的 `key`            |
| `SurveyQuestionKind::MultipleChoice` | `options`、`max_selections`（`None` 为不限） | 选中项 `key` 的 `Vec`     |
| `SurveyQuestionKind::Text`           | `max_length`、`placeholder`                  | 字符串                    |

每道题都有 `key`、`title`、`description`、`required`。没答的选填题不用放进答案。
`match` 时请留一个 `_` 分支，以后新增的题型会落到那里。

### 主动入口

「参与调查」「功能投票」这类按钮用 `get_survey`，参数是后台填写的调查标识：

```rust
if let Some(survey) = client.public().get_survey("feature-vote", SurveyOptions::default()).await {
    run(survey).await?; // 上面示例里的展示函数
}
```

任何触发方式的调查都能这样取，不受调查间隔限制，也不需要先登记回调。返回 `None` 表示
现在不该展示：已经答过或关掉过、不在投放范围内，或者暂时连不上服务端。

### 什么时候会弹

| 后台的触发方式 | 弹出时机                                           |
| -------------- | -------------------------------------------------- |
| 主动入口       | 不会自动弹，只能用 `get_survey` 取                 |
| 启动时         | 登记回调后弹一次，每次启动应用只判断一次           |
| 事件发生时     | `track()` 了指定事件，且属性与次数都达到后台要求时 |

设了延迟的会再等几秒。同一个人对同一条调查最多自动弹一次，关掉也算；两次弹出之间至少隔
「调查间隔」（项目设置里改，默认 7 天，0 为不限）。

**没弹出来时依次检查：**

1. 调查是「进行中」吗？是否还没到开始时间、已过结束时间或已收满？
2. 是不是弹过了，或者离上一条还不到调查间隔？见下面的「反复测试」。
3. 使用者同意采集了吗？开了 `require_consent` 要先调 `grant_consent()`。
4. 调查限定了版本或语言吗？限定版本要设 `app_identifier`（或传 `version`），限定语言要传
   `locale`，且该语言已在项目里注册。平台、国家、抽样比例也会筛掉一部分人。
5. 刚发布或刚修改？调查清单在本地保留约一小时，刷新或重启都不会提前更新。
6. 设为「事件发生时」的，`track()` 的事件名、属性名和属性类型都对得上吗？数字 `2` 与字符串 `"2"` 不算
   相等。

**反复测试：**

1. 后台项目设置里把「调查间隔」设为 0。这个设置和清单一起保留在本地，同样约一小时才更新。
2. 依次调用 `opt_out()` 与 `opt_in()` 清掉本地记录，再重启应用，就会当作新使用者重新开始，
   清单和调查间隔也会立刻重新获取。没发出去的事件与答卷会一起清掉。

### 注意事项

- **在 tokio 运行时里调用 `on_survey`**（例如 `#[tokio::main]` 之内），并让客户端一直活着；
  客户端被丢弃后，还在等延迟的调查不会再弹。
- **回调在后台任务里执行，不要阻塞它**。读终端、开窗口这类操作放到自己的线程里，像上面的
  示例那样用通道转交。回调里 panic 只记日志。
- **离线不丢**：提交时断网或服务端暂时不可用，答卷会存在本地稍后自动补发，`submit()` 照常
  返回 `Ok(())`。
- **`submit()` 可能返回错误**：答案不合法时是 `Error::Api`，`status` 为 400，`message` 可以
  直接显示，改完再交；403 等其他 4xx 也会返回错误，重填没有用，提示一下即可。
- **`persistence` 设为 `Session` 或 `None` 时什么都不留**：设为「启动时」的调查每次启动都会再弹，
  没交上去的答卷退出后就丢了。
- **未同意或已退出采集时整个功能不工作**：不联网、不弹出，`get_survey` 返回 `None`。同意之后
  自动开始，不用重新登记。
- **展示、关闭与提交会自动记成事件** `survey_shown`、`survey_dismissed`、`survey_submitted`，
  不用自己 `track()`。退出前照例调一次 `flush()`。

## 示例

```bash
VERHUB_BASE_URL=http://localhost:3080/api/v1 cargo run --example check_update -- verhub 1.1.0
VERHUB_BASE_URL=http://localhost:3080/api/v1 cargo run --example survey -- verhub
```
