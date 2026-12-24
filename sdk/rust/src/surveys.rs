//! 快速调查：何时弹出、展示记录与答卷提交。
//!
//! 本地状态随事件采集走：同一个命名空间、同一份状态文件，共三个键——
//! `survey_cache`（调查清单）、`survey_state`（展示与关闭记录）、
//! `survey_outbox`（待补发的答卷）。没调用过 `on_survey` / `get_survey` 时，
//! 不发任何调查请求，也不写这三个键。

use std::collections::{HashMap, HashSet, VecDeque};
use std::fmt;
use std::future::Future;
use std::panic::{catch_unwind, AssertUnwindSafe};
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::{Arc, Mutex, MutexGuard, Weak};
use std::time::{Duration, Instant};

use reqwest::Method;
use serde::{Deserialize, Serialize};
use serde_json::{json, Map, Value};
use tokio::runtime::Handle;
use tokio::sync::Mutex as AsyncMutex;
use tokio::task::AbortHandle;

use crate::analytics::{now_seconds, EventQueue};
use crate::error::{Error, Result};
use crate::http::{segment, Inner};
use crate::models::{SurveyAnswers, SurveyQuestion};
use crate::public_api::flush_events;

const CACHE_KEY: &str = "survey_cache";
const STATE_KEY: &str = "survey_state";
const OUTBOX_KEY: &str = "survey_outbox";

const EVENT_SHOWN: &str = "survey_shown";
const EVENT_DISMISSED: &str = "survey_dismissed";
const EVENT_SUBMITTED: &str = "survey_submitted";

/// 清单有效期的允许范围（秒）。
const MIN_TTL: i64 = 60;
const MAX_TTL: i64 = 86_400;

/// 拉取清单失败后多久内不再重试。
const FAILURE_WINDOW: Duration = Duration::from_secs(60);

/// 待补发答卷的上限，超出丢最旧的。
const MAX_OUTBOX: usize = 20;

/// 展示记录与关闭记录各自的上限，超出丢最旧的。
const MAX_HISTORY: usize = 200;

/// 等待匹配的触发上限，超出丢最旧的。
const MAX_PENDING: usize = 500;

/// [`PublicApi::on_survey`](crate::PublicApi::on_survey) 与
/// [`PublicApi::get_survey`](crate::PublicApi::get_survey) 的选项，都可以省略。
///
/// 省略（`None`）的项沿用上一次给过的值。
#[derive(Debug, Clone, Default, PartialEq, Eq)]
pub struct SurveyOptions {
    /// 希望用哪种语言显示，如 `zh-CN`。后台设了投放语言的调查，不给语言就收不到。
    pub locale: Option<String>,
    /// 当前应用版本；默认取 `app_identifier` 里的版本。
    pub version: Option<String>,
}

impl SurveyOptions {
    /// 合并新给的选项，省略的保持原值。
    fn merge(&mut self, newer: SurveyOptions) {
        if newer.locale.is_some() {
            self.locale = newer.locale;
        }
        if newer.version.is_some() {
            self.version = newer.version;
        }
    }
}

/// 一条可以展示的调查。
///
/// 按 [`questions`](Self::questions) 渲染界面，用户提交时调用
/// [`submit`](Self::submit)，关掉时调用 [`dismiss`](Self::dismiss)。克隆得到的是
/// 同一条调查，提交状态共享。
#[derive(Clone)]
pub struct Survey {
    pub id: String,
    /// 后台设置的调查 key。
    pub key: String,
    pub title: String,
    pub description: Option<String>,
    /// 文案实际所用的语言；`None` 表示默认文案。
    pub locale: Option<String>,
    pub questions: Vec<SurveyQuestion>,
    shared: Arc<Shared>,
}

/// 同一条调查的各个克隆共用的部分。
struct Shared {
    inner: Arc<Inner>,
    queue: Arc<EventQueue>,
    context: Context,
    /// 提交期间持有，使并发的提交排队、提交中的关闭被忽略。
    busy: AsyncMutex<()>,
    /// 已提交（含待补发），再次提交是空操作。
    submitted: AtomicBool,
    /// 已关闭，再次关闭是空操作，仍可提交。
    dismissed: AtomicBool,
    /// 提交途中收到的关闭，提交被拒绝时再记录。
    closing: AtomicBool,
}

impl Shared {
    /// 这条调查所属命名空间的事件队列。
    fn queue(&self) -> Arc<EventQueue> {
        let current = self.inner.analytics();
        if current.namespace() == self.queue.namespace() {
            current
        } else {
            Arc::clone(&self.queue)
        }
    }
}

impl fmt::Debug for Survey {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        f.debug_struct("Survey")
            .field("id", &self.id)
            .field("key", &self.key)
            .field("title", &self.title)
            .field("description", &self.description)
            .field("locale", &self.locale)
            .field("questions", &self.questions)
            .finish_non_exhaustive()
    }
}

impl Survey {
    fn new(inner: &Arc<Inner>, definition: &Definition, context: &Context) -> Self {
        Self {
            id: definition.id.clone(),
            key: definition.key.clone(),
            title: definition.title.clone(),
            description: definition.description.clone(),
            locale: definition.locale.clone(),
            questions: definition.questions.clone(),
            shared: Arc::new(Shared {
                inner: Arc::clone(inner),
                queue: inner.analytics(),
                context: context.clone(),
                busy: AsyncMutex::new(()),
                submitted: AtomicBool::new(false),
                dismissed: AtomicBool::new(false),
                closing: AtomicBool::new(false),
            }),
        }
    }

    /// 提交答案。
    ///
    /// - 答案不合法（必答题没答、选项不存在等）时返回 [`Error::Api`]，状态码 400；
    ///   改正后可以再次提交。
    /// - 网络不通或服务端暂时不可用时，答案存在本地稍后自动补发，返回 `Ok(())`。
    /// - 调查已结束、名额已满时也返回 `Ok(())`。
    /// - 其他无法靠重试解决的 4xx（如 403）同样返回 [`Error::Api`]。
    ///
    /// 成功后再次调用、或采集未激活时，是空操作。[`dismiss`](Self::dismiss) 之后
    /// 仍可提交。
    pub async fn submit(&self, answers: &SurveyAnswers) -> Result<()> {
        let result = self.send(answers).await;
        if result.is_err() && self.shared.closing.swap(false, Ordering::SeqCst) {
            self.dismiss();
        }
        result
    }

    /// 发送答案并记录结果。
    async fn send(&self, answers: &SurveyAnswers) -> Result<()> {
        let shared = &self.shared;
        let _busy = shared.busy.lock().await;
        if shared.submitted.load(Ordering::SeqCst)
            || shared.inner.surveys().lock().submitted.contains(&self.id)
        {
            return Ok(());
        }
        let queue = shared.queue();
        let Some(distinct_id) = queue.current_distinct_id() else {
            return Ok(());
        };
        if !self.report_shown(&queue) {
            return Ok(());
        }

        let entry = OutboxEntry {
            project_key: shared.context.project_key.clone(),
            survey_id: self.id.clone(),
            body: ResponseBody {
                distinct_id: distinct_id.clone(),
                answers: answers.clone(),
                locale: shared.context.locale.clone(),
                app_version: shared
                    .inner
                    .app_version()
                    .or_else(|| shared.context.version.clone()),
            },
        };
        let keep_for_later = match entry.send(&shared.inner).await {
            Ok(()) => false,
            Err(err) if err.status() == Some(404) => false,
            Err(err) if is_temporary(&err) => {
                log::debug!("verhub: 调查答卷暂未送达，稍后补发：{err}");
                true
            }
            Err(err) => return Err(err),
        };
        shared.submitted.store(true, Ordering::SeqCst);

        let first_time = {
            let mut state = shared.inner.surveys().lock();
            // 等待响应期间退出或换了标识，就不再留下任何本地记录。
            if queue.current_distinct_id().as_deref() != Some(distinct_id.as_str()) {
                return Ok(());
            }
            if keep_for_later {
                let mut outbox = read_outbox(&queue);
                outbox.push(entry);
                write_outbox(&queue, outbox);
            }
            close(&queue, &self.id);
            state.submitted.insert(self.id.clone())
        };
        if first_time {
            self.report(&queue, EVENT_SUBMITTED);
        }
        Ok(())
    }

    /// 记录用户关掉了这条调查，之后不再自动弹出。
    ///
    /// 已提交或重复调用时是空操作，所以对话框关闭时可以无条件调用；正在提交时以
    /// 提交结果为准，提交被拒绝才记为关闭。
    pub fn dismiss(&self) {
        let shared = &self.shared;
        let Ok(_busy) = shared.busy.try_lock() else {
            shared.closing.store(true, Ordering::SeqCst);
            return;
        };
        if shared.submitted.load(Ordering::SeqCst) || shared.dismissed.load(Ordering::SeqCst) {
            return;
        }
        let queue = shared.queue();
        if !self.report_shown(&queue) {
            return;
        }
        let first_time = {
            let _state = shared.inner.surveys().lock();
            queue.active() && close(&queue, &self.id)
        };
        shared.dismissed.store(true, Ordering::SeqCst);
        if first_time {
            self.report(&queue, EVENT_DISMISSED);
        }
    }

    /// 没报过展示就补报一次。采集未激活时返回 `false`。
    fn report_shown(&self, queue: &EventQueue) -> bool {
        let first_time = {
            let _state = self.shared.inner.surveys().lock();
            if !queue.active() {
                return false;
            }
            let mut saved = SavedState::load(queue);
            let first_time =
                !saved.closed.contains(&self.id) && remember(&mut saved.shown, &self.id);
            if first_time {
                saved.save(queue);
            }
            first_time
        };
        if first_time {
            self.report(queue, EVENT_SHOWN);
        }
        true
    }

    /// 把一条调查事件放进事件队列，需要发送时在后台发。
    fn report(&self, queue: &EventQueue, name: &str) {
        let mut properties = Map::new();
        properties.insert("survey_id".into(), json!(self.id));
        properties.insert("survey_key".into(), json!(self.key));
        let project_key = Some(self.shared.context.project_key.as_str());
        if queue.enqueue(name, Some(properties), project_key) {
            let inner = Arc::clone(&self.shared.inner);
            let runtime = runtime(&mut self.shared.inner.surveys().lock());
            if let Some(runtime) = runtime {
                runtime.spawn(async move { flush_events(&inner).await });
            }
        }
    }
}

type Handler = Arc<dyn Fn(Survey) + Send + Sync>;

/// 一个客户端的调查运行时状态。落盘的部分在 [`SavedState`] 等结构里。
#[derive(Default)]
pub(crate) struct Surveys {
    /// 同时保护本地三个键的「读出—改写」。持有期间不等待、不调用回调。
    state: Mutex<State>,
    /// 同一时刻只拉一份清单，其余调用等它的结果。
    fetching: AsyncMutex<()>,
    /// 同一时刻只有一处在补发。
    draining: AsyncMutex<()>,
}

#[derive(Default)]
struct State {
    handler: Option<Handler>,
    options: SurveyOptions,
    /// 是否用过调查功能；没用过就不补发答卷。
    used: bool,
    /// 最近一次见到的运行时，供同步方法起后台任务。
    runtime: Option<Handle>,
    catalog: Option<Arc<Catalog>>,
    failure: Option<(Context, Instant)>,
    /// 有后台任务正在处理触发。
    pumping: bool,
    /// 需要主动走一遍拉取、补发与启动匹配。
    kicked: bool,
    /// 已做过启动匹配的项目。
    started_projects: HashSet<String>,
    /// 本进程提交过（含待补发）的调查。
    submitted: HashSet<String>,
    pending: VecDeque<EventTrigger>,
    /// 正在等待延迟的那一条。
    waiting: Option<Waiting>,
    next_token: u64,
}

struct Waiting {
    token: u64,
    task: AbortHandle,
}

impl State {
    /// 是否有一条调查在等待延迟。任务随运行时关闭而消失时按没有处理。
    fn is_waiting(&self) -> bool {
        self.waiting.as_ref().is_some_and(|w| !w.task.is_finished())
    }

    /// 取消等待中的展示与未匹配的触发。
    fn cancel(&mut self) {
        if let Some(waiting) = self.waiting.take() {
            waiting.task.abort();
        }
        self.pending.clear();
        self.kicked = false;
    }

    /// 丢掉内存里的清单，下次重新读取或拉取。
    fn forget_catalog(&mut self) {
        self.catalog = None;
        self.failure = None;
    }
}

impl fmt::Debug for Surveys {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        f.debug_struct("Surveys").finish_non_exhaustive()
    }
}

impl Surveys {
    /// 锁被毒化时取回内部值继续用。
    fn lock(&self) -> MutexGuard<'_, State> {
        self.state.lock().unwrap_or_else(|e| e.into_inner())
    }
}

/// 决定清单内容的几项；任一变化，旧清单即作废。
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
struct Context {
    project_key: String,
    distinct_id: String,
    version: Option<String>,
    locale: Option<String>,
    platform: Option<String>,
}

impl Context {
    /// 当前的上下文；没绑定项目或采集未激活时为 `None`。
    fn current(inner: &Inner, options: &SurveyOptions) -> Option<Self> {
        Some(Self {
            project_key: inner.project_key()?,
            distinct_id: inner.analytics().current_distinct_id()?,
            version: options.version.clone().or_else(|| inner.app_version()),
            locale: options.locale.clone(),
            platform: inner.platform().map(|p| p.as_str().to_string()),
        })
    }
}

/// 服务端下发的一条调查。
#[derive(Debug, Deserialize)]
struct Definition {
    id: String,
    key: String,
    title: String,
    #[serde(default)]
    description: Option<String>,
    #[serde(default)]
    locale: Option<String>,
    #[serde(default)]
    trigger: Trigger,
    questions: Vec<SurveyQuestion>,
}

/// 触发设置。`kind` 用字符串，未知取值按不自动触发处理。
#[derive(Debug, Default, Deserialize)]
struct Trigger {
    #[serde(rename = "type", default)]
    kind: String,
    #[serde(default)]
    event: Option<String>,
    #[serde(default)]
    count: Option<u64>,
    #[serde(default)]
    properties: Option<Map<String, Value>>,
    #[serde(default)]
    delay_seconds: Option<u64>,
}

impl Trigger {
    /// 事件名相同且属性条件全部满足。
    fn matches(&self, event: &EventTrigger) -> bool {
        self.kind == "event"
            && self.event.as_deref() == Some(event.name.as_str())
            && self.properties.iter().flatten().all(|(key, expected)| {
                event
                    .properties
                    .as_ref()
                    .and_then(|properties| properties.get(key))
                    .is_some_and(|actual| same_value(expected, actual))
            })
    }
}

/// 同类型等值比较，数字按数值比（`1` 等于 `1.0`）。
fn same_value(left: &Value, right: &Value) -> bool {
    match (left, right) {
        (Value::Number(a), Value::Number(b)) => a == b || a.as_f64() == b.as_f64(),
        _ => left == right,
    }
}

/// 清单接口的响应。
#[derive(Debug)]
struct ListResponse {
    ttl_seconds: Option<i64>,
    cooldown_seconds: Option<i64>,
    data: Vec<Value>,
}

impl ListResponse {
    /// 从响应对象取值；没有 `data` 数组时返回 [`Error::Decode`]。
    fn parse(mut body: HashMap<String, Value>) -> Result<Self> {
        let Some(Value::Array(data)) = body.remove("data") else {
            return Err(Error::Decode(serde::de::Error::custom("缺少 data 数组")));
        };
        let seconds = |key: &str| body.get(key).and_then(Value::as_f64).map(|n| n as i64);
        Ok(Self {
            ttl_seconds: seconds("ttl_seconds"),
            cooldown_seconds: seconds("cooldown_seconds"),
            data,
        })
    }
}

/// `survey_cache` 的内容。
#[derive(Debug, Serialize, Deserialize)]
struct CacheRecord {
    context: Context,
    fetched_at: i64,
    ttl_seconds: i64,
    cooldown_seconds: i64,
    data: Vec<Value>,
}

/// 解析好的调查清单。
#[derive(Debug)]
struct Catalog {
    context: Context,
    fetched_at: i64,
    ttl_seconds: i64,
    cooldown_seconds: i64,
    surveys: Vec<Arc<Definition>>,
}

impl Catalog {
    /// 解析不了的调查跳过，不影响其余的。
    fn parse(record: CacheRecord) -> Self {
        let surveys = record
            .data
            .into_iter()
            .filter_map(|raw| match serde_json::from_value(raw) {
                Ok(definition) => Some(Arc::new(definition)),
                Err(err) => {
                    log::debug!("verhub: 跳过一条无法解析的调查：{err}");
                    None
                }
            })
            .collect();
        Self {
            context: record.context,
            fetched_at: record.fetched_at,
            ttl_seconds: record.ttl_seconds,
            cooldown_seconds: record.cooldown_seconds,
            surveys,
        }
    }

    /// 是否还在有效期内。设备时钟往回拨过时视为过期。
    fn is_fresh(&self) -> bool {
        let age = now_seconds() - self.fetched_at;
        (0..self.ttl_seconds).contains(&age)
    }
}

/// `survey_state` 的内容。
#[derive(Debug, Default, Serialize, Deserialize)]
#[serde(default)]
struct SavedState {
    shown: Vec<String>,
    /// 已提交或已关闭。
    closed: Vec<String>,
    /// 各调查的事件命中次数。
    counts: HashMap<String, u64>,
    /// 上次自动展示的时间。
    last_shown_at: Option<i64>,
}

impl SavedState {
    fn load(queue: &EventQueue) -> Self {
        queue
            .read_survey(STATE_KEY)
            .and_then(|raw| serde_json::from_str(&raw).ok())
            .unwrap_or_default()
    }

    fn save(&self, queue: &EventQueue) {
        if let Ok(raw) = serde_json::to_string(self) {
            queue.write_survey(STATE_KEY, &raw);
        }
    }

    /// 这条调查是否还能自动展示。
    fn is_open(&self, id: &str) -> bool {
        !self.shown.iter().any(|seen| seen == id) && !self.closed.iter().any(|seen| seen == id)
    }

    /// 距上次自动展示是否还不足间隔。设备时钟往回拨过时不算。
    fn is_cooling(&self, cooldown_seconds: i64) -> bool {
        self.last_shown_at
            .is_some_and(|at| (0..cooldown_seconds).contains(&(now_seconds() - at)))
    }
}

/// 把 id 记进列表，返回是否为新增。
fn remember(list: &mut Vec<String>, id: &str) -> bool {
    if list.iter().any(|seen| seen == id) {
        return false;
    }
    list.push(id.to_string());
    if list.len() > MAX_HISTORY {
        let excess = list.len() - MAX_HISTORY;
        list.drain(..excess);
    }
    true
}

/// 记为已了结，返回是否为首次。
fn close(queue: &EventQueue, id: &str) -> bool {
    let mut saved = SavedState::load(queue);
    let first_time = remember(&mut saved.closed, id);
    if first_time {
        saved.counts.remove(id);
        saved.save(queue);
    }
    first_time
}

/// `survey_outbox` 里的一份答卷。
#[derive(Debug, Clone, Serialize, Deserialize)]
struct OutboxEntry {
    project_key: String,
    survey_id: String,
    body: ResponseBody,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
struct ResponseBody {
    distinct_id: String,
    answers: SurveyAnswers,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    locale: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    app_version: Option<String>,
}

impl OutboxEntry {
    /// 是否为同一使用者对同一条调查的答卷。
    fn is_same(&self, other: &OutboxEntry) -> bool {
        self.survey_id == other.survey_id && self.body.distinct_id == other.body.distinct_id
    }

    /// 发出这份答卷。服务端是否采纳不影响结果；响应体不是 JSON 对象时返回
    /// [`Error::Decode`]。
    async fn send(&self, inner: &Inner) -> Result<()> {
        let path = format!(
            "/public/{}/surveys/{}/responses",
            segment(&self.project_key),
            segment(&self.survey_id)
        );
        let response = inner
            .request::<HashMap<String, Value>, _>(Method::POST, &path, &[], Some(&self.body), false)
            .await?;
        if response.get("accepted").is_some_and(Value::is_boolean) {
            Ok(())
        } else {
            Err(Error::Decode(serde::de::Error::custom("缺少 accepted")))
        }
    }
}

/// 是否值得稍后再试。
fn is_temporary(err: &Error) -> bool {
    match err {
        Error::Api { status, .. } => matches!(status, 408 | 429) || *status >= 500,
        Error::Connection(_) | Error::Decode(_) => true,
        _ => false,
    }
}

/// 读取待发答卷，跳过解析不了的。
fn read_outbox(queue: &EventQueue) -> Vec<OutboxEntry> {
    queue
        .read_survey(OUTBOX_KEY)
        .and_then(|raw| serde_json::from_str::<Vec<Value>>(&raw).ok())
        .unwrap_or_default()
        .into_iter()
        .filter_map(|raw| serde_json::from_value(raw).ok())
        .collect()
}

/// 写入待发答卷，超出上限丢最旧的，为空则删除该键。
fn write_outbox(queue: &EventQueue, mut entries: Vec<OutboxEntry>) {
    if entries.is_empty() {
        queue.remove_survey(OUTBOX_KEY);
        return;
    }
    if entries.len() > MAX_OUTBOX {
        let excess = entries.len() - MAX_OUTBOX;
        entries.drain(..excess);
    }
    if let Ok(raw) = serde_json::to_string(&entries) {
        queue.write_survey(OUTBOX_KEY, &raw);
    }
}

/// 补发待发答卷。送达或被服务端拒绝的移除，暂时失败的留下。
async fn drain_outbox(inner: &Arc<Inner>) {
    let _draining = inner.surveys().draining.lock().await;
    let queue = inner.analytics();
    let entries = {
        let _state = inner.surveys().lock();
        if !queue.active() {
            return;
        }
        read_outbox(&queue)
    };

    for entry in entries {
        // 中途可能退出采集或重置标识，每份发送前都确认它还在。
        let still_there = {
            let _state = inner.surveys().lock();
            queue.active() && read_outbox(&queue).iter().any(|e| e.is_same(&entry))
        };
        if !still_there {
            continue;
        }
        match entry.send(inner).await {
            Err(err) if is_temporary(&err) => {
                log::debug!("verhub: 调查答卷补发失败，稍后重试：{err}");
                if matches!(err, Error::Connection(_)) {
                    return;
                }
                continue;
            }
            Err(err) => log::debug!("verhub: 调查答卷被拒绝，不再补发：{err}"),
            Ok(()) => {}
        }
        let _state = inner.surveys().lock();
        let mut remaining = read_outbox(&queue);
        let before = remaining.len();
        remaining.retain(|e| !e.is_same(&entry));
        if remaining.len() != before {
            write_outbox(&queue, remaining);
        }
    }
}

/// 一次已上报的事件，等待与调查的触发条件比对。
#[derive(Debug)]
pub(crate) struct EventTrigger {
    name: String,
    properties: Option<Map<String, Value>>,
}

impl EventTrigger {
    /// 没有注册回调或采集未激活时返回 `None`，事件不参与匹配。
    pub(crate) fn capture(
        inner: &Inner,
        name: &str,
        properties: Option<&Map<String, Value>>,
    ) -> Option<Self> {
        if inner.surveys().lock().handler.is_none() || !inner.analytics().active() {
            return None;
        }
        Some(Self {
            name: name.trim().to_lowercase(),
            properties: properties.cloned(),
        })
    }
}

/// 注册（或替换）回调，并在后台拉清单、补发答卷、匹配启动触发。
pub(crate) fn register(inner: &Arc<Inner>, handler: Handler, options: SurveyOptions) {
    {
        let mut state = inner.surveys().lock();
        state.handler = Some(handler);
        state.options.merge(options);
        state.used = true;
        state.kicked = true;
    }
    if !start_pump(inner) {
        log::warn!("verhub: on_survey 不在 tokio 运行时里调用，调查要等下一次异步调用才开始工作");
    }
}

/// 取消回调与等待中的展示。
pub(crate) fn unregister(inner: &Arc<Inner>) {
    let mut state = inner.surveys().lock();
    state.handler = None;
    state.cancel();
}

/// 用户同意或撤销退出之后调用；注册过回调就补上拉取与启动触发。
pub(crate) fn activated(inner: &Arc<Inner>) {
    kick(inner);
}

/// 退出采集：删掉本地全部调查状态，取消等待中的展示。
pub(crate) fn opted_out(inner: &Arc<Inner>) {
    let queue = inner.analytics();
    let mut state = inner.surveys().lock();
    state.cancel();
    state.forget_catalog();
    state.submitted.clear();
    for key in [CACHE_KEY, STATE_KEY, OUTBOX_KEY] {
        queue.remove_survey(key);
    }
}

/// 换了匿名标识：清单与待发答卷作废，展示记录保留。
pub(crate) fn identity_reset(inner: &Arc<Inner>) {
    let queue = inner.analytics();
    let mut state = inner.surveys().lock();
    state.forget_catalog();
    for key in [CACHE_KEY, OUTBOX_KEY] {
        queue.remove_survey(key);
    }
}

/// 执行 `request` 删除某个标识在服务端的数据，成功后丢掉它的待发答卷。期间不补发。
pub(crate) async fn forget_answers_after<T>(
    inner: &Arc<Inner>,
    distinct_id: &str,
    request: impl Future<Output = Result<T>>,
) -> Result<T> {
    let queue = inner.analytics();
    let _draining = inner.surveys().draining.lock().await;
    let deleted = request.await?;
    let _state = inner.surveys().lock();
    let mut entries = read_outbox(&queue);
    let before = entries.len();
    entries.retain(|entry| entry.body.distinct_id != distinct_id);
    if entries.len() != before {
        write_outbox(&queue, entries);
    }
    Ok(deleted)
}

/// 换绑项目：进程内状态从头来，回调保留并重新拉取。
pub(crate) fn project_changed(inner: &Arc<Inner>) {
    {
        let mut state = inner.surveys().lock();
        state.cancel();
        state.forget_catalog();
    }
    kick(inner);
}

/// 上报了一条事件。只登记，匹配在后台进行。
pub(crate) fn event_tracked(inner: &Arc<Inner>, trigger: EventTrigger) {
    {
        let mut state = inner.surveys().lock();
        if state.handler.is_none() {
            return;
        }
        state.pending.push_back(trigger);
        if state.pending.len() > MAX_PENDING {
            state.pending.pop_front();
        }
    }
    start_pump(inner);
}

/// 补发答卷；没用过调查功能时什么都不做。
pub(crate) async fn flush(inner: &Arc<Inner>) {
    if !inner.surveys().lock().used {
        return;
    }
    start_pump(inner);
    drain_outbox(inner).await;
}

/// 按 key 取调查，忽略首尾空白与大小写。
pub(crate) async fn find(inner: &Arc<Inner>, key: &str, options: SurveyOptions) -> Option<Survey> {
    {
        let mut state = inner.surveys().lock();
        state.options.merge(options);
        state.used = true;
    }
    start_pump(inner);
    let catalog = load_catalog(inner, false).await?;
    let started = {
        let state = inner.surveys().lock();
        state
            .started_projects
            .contains(&catalog.context.project_key)
    };
    if !started {
        // 清单由本次调用拉到，注册过回调就补上启动匹配。
        kick(inner);
    }
    let key = key.trim().to_lowercase();
    let _state = inner.surveys().lock();
    let queue = inner.analytics();
    if !queue.active() {
        return None;
    }
    let definition = catalog.surveys.iter().find(|survey| survey.key == key)?;
    if SavedState::load(&queue).closed.contains(&definition.id) {
        return None;
    }
    Some(Survey::new(inner, definition, &catalog.context))
}

/// 当前运行时，取不到则用最近一次见到的。
fn runtime(state: &mut State) -> Option<Handle> {
    if let Ok(handle) = Handle::try_current() {
        state.runtime = Some(handle);
    }
    state.runtime.clone()
}

/// 注册过回调时，主动走一遍拉取、补发与启动匹配。
fn kick(inner: &Arc<Inner>) {
    {
        let mut state = inner.surveys().lock();
        if state.handler.is_none() {
            return;
        }
        state.kicked = true;
    }
    start_pump(inner);
}

/// 「有后台任务在处理触发」的标记，任务以任何方式结束都会清掉。
struct Pumping {
    inner: Arc<Inner>,
    finished: bool,
}

impl Drop for Pumping {
    fn drop(&mut self) {
        if !self.finished {
            self.inner.surveys().lock().pumping = false;
        }
    }
}

/// 有待处理的触发且没有任务在跑时，起一个后台任务。没有可用运行时返回 `false`，
/// 触发留到下一次调用。
fn start_pump(inner: &Arc<Inner>) -> bool {
    let handle = {
        let mut state = inner.surveys().lock();
        let runtime = runtime(&mut state);
        let has_work = state.kicked || !state.pending.is_empty();
        if state.handler.is_none() || state.pumping || !has_work {
            return true;
        }
        let Some(handle) = runtime else {
            return false;
        };
        state.pumping = true;
        handle
    };
    let pumping = Pumping {
        inner: Arc::clone(inner),
        finished: false,
    };
    // 此处不能持锁：运行时已关闭时，任务当场被丢弃并执行 Drop。
    handle.spawn(pump(pumping));
    true
}

/// 逐个处理触发，直到没有新的为止。
async fn pump(mut pumping: Pumping) {
    let inner = Arc::clone(&pumping.inner);
    loop {
        let kicked = {
            let mut state = inner.surveys().lock();
            if !state.kicked && state.pending.is_empty() {
                state.pumping = false;
                pumping.finished = true;
                return;
            }
            std::mem::take(&mut state.kicked)
        };
        match load_catalog(&inner, kicked).await {
            Some(catalog) => while match_next(&inner, &catalog) {},
            // 没有清单可用，这段时间的触发按无匹配处理。
            None => inner.surveys().lock().pending.clear(),
        }
    }
}

/// 处理一个触发，返回是否可能还有下一个。
fn match_next(inner: &Arc<Inner>, catalog: &Arc<Catalog>) -> bool {
    let ready = {
        let mut state = inner.surveys().lock();
        if state.handler.is_none() {
            state.cancel();
            return false;
        }
        if Context::current(inner, &state.options).as_ref() != Some(&catalog.context) {
            // 上下文变了，下一轮按新清单匹配。
            state.kicked = true;
            return false;
        }

        let queue = inner.analytics();
        let mut saved = SavedState::load(&queue);
        let hits: Vec<&Arc<Definition>> = if state
            .started_projects
            .insert(catalog.context.project_key.clone())
        {
            catalog
                .surveys
                .iter()
                .filter(|survey| survey.trigger.kind == "startup")
                .collect()
        } else if let Some(event) = state.pending.pop_front() {
            let mut hits = Vec::new();
            let mut counted = false;
            for survey in &catalog.surveys {
                if !saved.is_open(&survey.id) || !survey.trigger.matches(&event) {
                    continue;
                }
                let count = saved.counts.entry(survey.id.clone()).or_default();
                *count = count.saturating_add(1);
                counted = true;
                if *count >= survey.trigger.count.unwrap_or(1) {
                    hits.push(survey);
                }
            }
            if counted {
                saved.save(&queue);
            }
            hits
        } else {
            return false;
        };

        let Some(survey) = hits.into_iter().find(|survey| saved.is_open(&survey.id)) else {
            return true;
        };
        if state.is_waiting() || saved.is_cooling(catalog.cooldown_seconds) {
            return true;
        }
        let delay = survey.trigger.delay_seconds.unwrap_or(0);
        if delay > 0 {
            wait_then_show(inner, &mut state, survey, catalog, delay);
            return true;
        }
        Arc::clone(survey)
    };
    show(inner, &ready, catalog, None);
    true
}

/// 等待设定的秒数后再判定一次并展示。任务不持有客户端，也不会拖住运行时退出。
fn wait_then_show(
    inner: &Arc<Inner>,
    state: &mut State,
    survey: &Arc<Definition>,
    catalog: &Arc<Catalog>,
    delay: u64,
) {
    let Some(handle) = runtime(state) else {
        return;
    };
    state.next_token += 1;
    let token = state.next_token;
    let client: Weak<Inner> = Arc::downgrade(inner);
    let (survey, catalog) = (Arc::clone(survey), Arc::clone(catalog));
    let task = handle.spawn(async move {
        tokio::time::sleep(Duration::from_secs(delay)).await;
        if let Some(inner) = client.upgrade() {
            show(&inner, &survey, &catalog, Some(token));
        }
    });
    state.waiting = Some(Waiting {
        token,
        task: task.abort_handle(),
    });
}

/// 最后判定一次，通过则落盘、上报并调用回调。`token` 是等待过延迟的那一次的编号。
fn show(inner: &Arc<Inner>, definition: &Definition, catalog: &Catalog, token: Option<u64>) {
    let (handler, queue) = {
        let mut state = inner.surveys().lock();
        match token {
            Some(token) => {
                if state.waiting.as_ref().map(|w| w.token) != Some(token) {
                    return;
                }
                state.waiting = None;
            }
            None if state.is_waiting() => return,
            None => {}
        }
        let Some(handler) = state.handler.clone() else {
            return;
        };
        let queue = inner.analytics();
        if !queue.active()
            || inner.project_key().as_deref() != Some(catalog.context.project_key.as_str())
        {
            return;
        }
        // 重新读一遍本地状态：别的进程可能刚展示过。
        let mut saved = SavedState::load(&queue);
        if !saved.is_open(&definition.id) || saved.is_cooling(catalog.cooldown_seconds) {
            return;
        }
        remember(&mut saved.shown, &definition.id);
        saved.last_shown_at = Some(now_seconds());
        saved.counts.remove(&definition.id);
        saved.save(&queue);
        (handler, queue)
    };

    let survey = Survey::new(inner, definition, &catalog.context);
    survey.report(&queue, EVENT_SHOWN);
    if catch_unwind(AssertUnwindSafe(|| handler(survey))).is_err() {
        log::error!("verhub: on_survey 的回调发生 panic，已忽略");
    }
}

/// 查本地清单的结果。
enum Lookup {
    /// 不用发请求，内容可能为空。
    Done(Option<Arc<Catalog>>),
    Fetch(Context),
}

/// 按当前上下文查内存与本地的清单。
fn look_up(inner: &Inner) -> Lookup {
    let mut state = inner.surveys().lock();
    let Some(context) = Context::current(inner, &state.options) else {
        return Lookup::Done(None);
    };
    if state.catalog.as_ref().map(|c| &c.context) != Some(&context) {
        state.catalog = inner
            .analytics()
            .read_survey(CACHE_KEY)
            .and_then(|raw| serde_json::from_str::<CacheRecord>(&raw).ok())
            .filter(|record| record.context == context)
            .map(|record| Arc::new(Catalog::parse(record)));
    }
    if state.catalog.as_ref().is_some_and(|c| c.is_fresh()) {
        return Lookup::Done(state.catalog.clone());
    }
    let failed_recently = state
        .failure
        .as_ref()
        .is_some_and(|(failed, at)| *failed == context && at.elapsed() < FAILURE_WINDOW);
    if failed_recently {
        return Lookup::Done(state.catalog.clone());
    }
    Lookup::Fetch(context)
}

/// 取可用的清单：本地有效就用本地的，否则拉一次；拉不到用过期的，再没有则为 `None`。
///
/// 真正拉取之前先补发答卷；`drain` 为真时不拉取也补发。
async fn load_catalog(inner: &Arc<Inner>, drain: bool) -> Option<Arc<Catalog>> {
    if let Lookup::Done(catalog) = look_up(inner) {
        if drain {
            drain_outbox(inner).await;
        }
        return catalog;
    }

    let _fetching = inner.surveys().fetching.lock().await;
    // 请求期间上下文可能又变了，按新的重来，最多三次。
    for _ in 0..3 {
        let context = match look_up(inner) {
            Lookup::Done(catalog) => return catalog,
            Lookup::Fetch(context) => context,
        };
        drain_outbox(inner).await;
        let response = inner
            .request::<HashMap<String, Value>, ()>(
                Method::GET,
                &format!("/public/{}/surveys", segment(&context.project_key)),
                &[
                    ("distinct_id", Some(context.distinct_id.clone())),
                    ("version", context.version.clone()),
                    ("locale", context.locale.clone()),
                    ("platform", context.platform.clone()),
                ],
                None,
                false,
            )
            .await
            .and_then(ListResponse::parse);

        let mut state = inner.surveys().lock();
        if Context::current(inner, &state.options).as_ref() != Some(&context) {
            continue;
        }
        match response {
            Ok(response) => {
                state.failure = None;
                state.catalog = Some(store_catalog(&inner.analytics(), context, response));
            }
            Err(err) => {
                log::debug!("verhub: 调查清单拉取失败，稍后重试：{err}");
                state.failure = Some((context, Instant::now()));
            }
        }
        return state.catalog.clone();
    }
    None
}

/// 把拉到的清单写进本地，并清掉已下线调查的命中次数。
fn store_catalog(queue: &EventQueue, context: Context, response: ListResponse) -> Arc<Catalog> {
    let record = CacheRecord {
        context,
        fetched_at: now_seconds(),
        ttl_seconds: response.ttl_seconds.unwrap_or(3600).clamp(MIN_TTL, MAX_TTL),
        cooldown_seconds: response.cooldown_seconds.unwrap_or(0).max(0),
        data: response.data,
    };
    if let Ok(raw) = serde_json::to_string(&record) {
        queue.write_survey(CACHE_KEY, &raw);
    }
    let catalog = Catalog::parse(record);

    let mut saved = SavedState::load(queue);
    let known: HashSet<&str> = catalog.surveys.iter().map(|s| s.id.as_str()).collect();
    let before = saved.counts.len();
    saved.counts.retain(|id, _| known.contains(id.as_str()));
    if saved.counts.len() != before {
        saved.save(queue);
    }
    Arc::new(catalog)
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::analytics::{AnalyticsOptions, AnalyticsPersistence};
    use crate::VerhubClient;

    fn client() -> VerhubClient {
        // 端口 1 上没有服务，连接必然失败。
        VerhubClient::builder("http://127.0.0.1:1/api/v1")
            .project_key("demo")
            .retries(0)
            .analytics(AnalyticsOptions {
                persistence: AnalyticsPersistence::Session,
                ..Default::default()
            })
            .build()
            .expect("构造客户端")
    }

    fn response(ttl_seconds: i64) -> ListResponse {
        ListResponse {
            ttl_seconds: Some(ttl_seconds),
            cooldown_seconds: Some(0),
            data: Vec::new(),
        }
    }

    #[test]
    fn 有效期钳制到一分钟至一天() {
        let client = client();
        let inner = &client.inner;
        let context = Context::current(inner, &SurveyOptions::default()).expect("上下文");
        for (given, expected) in [(1, 60), (3600, 3600), (999_999, 86_400)] {
            let catalog = store_catalog(&inner.analytics(), context.clone(), response(given));
            assert_eq!(catalog.ttl_seconds, expected);
        }
    }

    #[tokio::test]
    async fn 拉取失败后六十秒内不再请求_之后恢复() {
        let client = client();
        let inner = &client.inner;
        assert!(load_catalog(inner, false).await.is_none());
        assert!(matches!(look_up(inner), Lookup::Done(None)));

        // 把失败时刻往前推，模拟时间过去。
        if let Some((_, at)) = inner.surveys().lock().failure.as_mut() {
            *at = at.checked_sub(FAILURE_WINDOW).expect("可回推");
        }
        assert!(matches!(look_up(inner), Lookup::Fetch(_)));
    }

    #[tokio::test]
    async fn 清单过期后重新拉取_拉不到沿用旧的() {
        let client = client();
        let inner = &client.inner;
        let context = Context::current(inner, &SurveyOptions::default()).expect("上下文");
        let stale = CacheRecord {
            context,
            fetched_at: now_seconds() - 3600,
            ttl_seconds: 3600,
            cooldown_seconds: 7,
            data: Vec::new(),
        };
        inner.surveys().lock().catalog = Some(Arc::new(Catalog::parse(stale)));

        assert!(matches!(look_up(inner), Lookup::Fetch(_)));
        let catalog = load_catalog(inner, false).await.expect("旧清单");
        assert_eq!(catalog.cooldown_seconds, 7);
    }

    #[test]
    fn 时钟往回拨后视为间隔已过() {
        let shown_at = |at| SavedState {
            last_shown_at: Some(at),
            ..Default::default()
        };
        assert!(shown_at(now_seconds() - 10).is_cooling(3600));
        assert!(!shown_at(now_seconds() - 3600).is_cooling(3600));
        assert!(!shown_at(now_seconds() + 600).is_cooling(3600));
    }

    /// 首次拉取失败，之后经 `track` 或 `get_survey` 拉到时都要补上启动匹配。
    #[tokio::test]
    async fn 首次拉取失败恢复后仍做启动匹配() {
        for via_track in [true, false] {
            let client = client();
            let inner = &client.inner;
            let (sender, receiver) = std::sync::mpsc::channel();
            client.public().on_survey(
                move |survey| {
                    let _ = sender.send(survey.id.clone());
                },
                SurveyOptions::default(),
            );
            let deadline = Instant::now() + Duration::from_secs(10);
            while inner.surveys().lock().pumping {
                assert!(Instant::now() < deadline, "首次拉取没有结束");
                tokio::time::sleep(Duration::from_millis(5)).await;
            }
            assert!(inner.surveys().lock().failure.is_some());
            assert!(receiver.try_recv().is_err());

            // 放进一份有效清单，模拟恢复后拉取成功。
            let context = Context::current(inner, &SurveyOptions::default()).expect("上下文");
            let mut recovered = response(3600);
            recovered.data = vec![json!({
                "id": "s1", "key": "s1-key", "title": "标题",
                "trigger": { "type": "startup" }, "questions": []
            })];
            let catalog = store_catalog(&inner.analytics(), context, recovered);
            inner.surveys().lock().catalog = Some(catalog);

            for _ in 0..2 {
                if via_track {
                    client.public().track("clicked", None).await.expect("记录");
                } else {
                    let options = SurveyOptions::default();
                    assert!(client
                        .public()
                        .get_survey("s1-key", options)
                        .await
                        .is_some());
                }
            }
            while inner.surveys().lock().pumping {
                tokio::time::sleep(Duration::from_millis(5)).await;
            }
            assert_eq!(receiver.try_iter().collect::<Vec<_>>(), ["s1"]);
        }
    }

    #[test]
    fn 属性条件同类型等值且数字按数值比() {
        assert!(same_value(&json!(1), &json!(1.0)));
        assert!(same_value(&json!("a"), &json!("a")));
        assert!(same_value(&json!(true), &json!(true)));
        assert!(!same_value(&json!(1), &json!("1")));
        assert!(!same_value(&json!(1), &json!(true)));
        assert!(!same_value(&json!(1), &json!(2)));
    }

    #[test]
    fn 展示记录与待发答卷有上限且丢最旧的() {
        let mut shown = Vec::new();
        for index in 0..=MAX_HISTORY {
            assert!(remember(&mut shown, &index.to_string()));
        }
        assert_eq!(shown.len(), MAX_HISTORY);
        assert_eq!(shown[0], "1");
        assert!(!remember(&mut shown, "5"));

        let client = client();
        let queue = client.inner.analytics();
        let entries = (0..=MAX_OUTBOX)
            .map(|index| OutboxEntry {
                project_key: "demo".into(),
                survey_id: index.to_string(),
                body: ResponseBody {
                    distinct_id: "d".into(),
                    answers: SurveyAnswers::new(),
                    locale: None,
                    app_version: None,
                },
            })
            .collect();
        write_outbox(&queue, entries);
        let kept = read_outbox(&queue);
        assert_eq!(kept.len(), MAX_OUTBOX);
        assert_eq!(kept[0].survey_id, "1");
    }

    /// 运行时关闭后，标记不能卡住，换一个运行时照常工作。
    #[test]
    fn 运行时关闭不会卡住后续处理() {
        let client = client();
        let first = tokio::runtime::Builder::new_current_thread()
            .enable_all()
            .build()
            .expect("运行时");
        first.block_on(async {
            client.public().on_survey(|_| {}, SurveyOptions::default());
        });
        assert!(client.inner.surveys().lock().pumping);
        drop(first);
        assert!(!client.inner.surveys().lock().pumping);

        // 记下的运行时已经关闭，任务当场被丢弃，不死锁也不卡标记。
        client.inner.surveys().lock().kicked = true;
        start_pump(&client.inner);
        assert!(!client.inner.surveys().lock().pumping);
    }
}
