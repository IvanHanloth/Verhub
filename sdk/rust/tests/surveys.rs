//! 快速调查：触发、展示判定、提交与补发、本地状态，以及管理接口发出的请求。
//!
//! 起一个本地 TCP 服务按路径应答，记录收到的全部请求，不碰外网。

use std::io::{Read, Write};
use std::net::{TcpListener, TcpStream};
use std::path::PathBuf;
use std::sync::{mpsc, Arc, Mutex};
use std::thread;
use std::time::{Duration, Instant};

use serde_json::{json, Map, Value};
use verhub_sdk::models::{
    CreateSurveyInput, EventSubjectDeleteResponse, EventSubjectExport, ListSurveyResponsesOptions,
    ListSurveysOptions, SurveyResultsOptions, SurveyStatus, SurveyTrigger, SurveyTriggerType,
    UpdateSurveyInput,
};
use verhub_sdk::{
    AnalyticsOptions, AnalyticsPersistence, Error, Platform, Survey, SurveyAnswers, SurveyChoice,
    SurveyOptions, SurveyQuestion, SurveyQuestionKind, VerhubClient,
};

const HEADER_END: &str = "\r\n\r\n";

#[derive(Debug, Clone)]
struct Request {
    method: String,
    /// 去掉 `/api/v1` 前缀、含查询串。
    path: String,
    body: Value,
}

/// 服务端的应答设置，测试中途可改。
struct Replies {
    list: (u16, Value),
    list_delay: Duration,
    submit: (u16, Value),
    submit_delay: Duration,
    delete: (u16, Value),
    admin: Value,
}

struct Server {
    base_url: String,
    replies: Arc<Mutex<Replies>>,
    requests: Arc<Mutex<Vec<Request>>>,
}

fn read_request(stream: &mut TcpStream) -> Option<Request> {
    let mut raw = Vec::new();
    let mut buffer = [0u8; 4096];
    loop {
        let read = stream.read(&mut buffer).ok()?;
        raw.extend_from_slice(&buffer[..read]);
        let split = raw
            .windows(HEADER_END.len())
            .position(|w| w == HEADER_END.as_bytes());
        let Some(split) = split else {
            if read == 0 {
                return None;
            }
            continue;
        };
        let head = String::from_utf8_lossy(&raw[..split]).to_string();
        let length = head
            .lines()
            .find_map(|line| {
                let (name, value) = line.split_once(':')?;
                name.eq_ignore_ascii_case("content-length")
                    .then(|| value.trim().parse::<usize>().ok())?
            })
            .unwrap_or(0);
        let start = split + HEADER_END.len();
        if raw.len() < start + length && read > 0 {
            continue;
        }
        let mut parts = head.lines().next()?.split(' ');
        return Some(Request {
            method: parts.next()?.to_string(),
            path: parts.next()?.trim_start_matches("/api/v1").to_string(),
            body: serde_json::from_slice(&raw[start..]).unwrap_or(Value::Null),
        });
    }
}

impl Server {
    /// 起一个服务，清单里是给定的调查，冷却为 0。
    fn start(surveys: Value) -> Self {
        let listener = TcpListener::bind("127.0.0.1:0").expect("绑定本地端口");
        let base_url = format!("http://{}/api/v1", listener.local_addr().unwrap());
        let replies = Arc::new(Mutex::new(Replies {
            list: (200, list(surveys, 0)),
            list_delay: Duration::ZERO,
            submit: (200, json!({ "accepted": true })),
            submit_delay: Duration::ZERO,
            delete: (
                200,
                json!({ "success": true, "distinct_id": "x", "deleted": 0, "deleted_survey_responses": 0 }),
            ),
            admin: Value::Null,
        }));
        let requests = Arc::new(Mutex::new(Vec::new()));

        let (shared_replies, shared_requests) = (Arc::clone(&replies), Arc::clone(&requests));
        thread::spawn(move || {
            for stream in listener.incoming() {
                let Ok(mut stream) = stream else { return };
                let replies = Arc::clone(&shared_replies);
                let requests = Arc::clone(&shared_requests);
                thread::spawn(move || {
                    let Some(request) = read_request(&mut stream) else {
                        return;
                    };
                    let ((status, body), delay) = {
                        let replies = replies.lock().unwrap();
                        if request.path.starts_with("/admin/") {
                            ((200, replies.admin.clone()), Duration::ZERO)
                        } else if request.method == "DELETE" {
                            (replies.delete.clone(), Duration::ZERO)
                        } else if request.path.ends_with("/responses") {
                            (replies.submit.clone(), replies.submit_delay)
                        } else if request.path.contains("/surveys") {
                            (replies.list.clone(), replies.list_delay)
                        } else {
                            let body = json!({ "accepted": 1, "skipped": 0, "suppressed": false });
                            ((202, body), Duration::ZERO)
                        }
                    };
                    requests.lock().unwrap().push(request);
                    thread::sleep(delay);
                    let body = body.to_string();
                    let _ = stream.write_all(
                        format!(
                            "HTTP/1.1 {status} X\r\ncontent-type: application/json\r\ncontent-length: {}\r\nconnection: close{HEADER_END}{body}",
                            body.len()
                        )
                        .as_bytes(),
                    );
                });
            }
        });

        Self {
            base_url,
            replies,
            requests,
        }
    }

    fn set(&self, change: impl FnOnce(&mut Replies)) {
        change(&mut self.replies.lock().unwrap());
    }

    fn matching(&self, filter: impl Fn(&Request) -> bool) -> Vec<Request> {
        let requests = self.requests.lock().unwrap();
        requests.iter().filter(|r| filter(r)).cloned().collect()
    }

    /// 清单请求。
    fn lists(&self) -> Vec<Request> {
        self.matching(|r| r.method == "GET" && r.path.contains("/surveys"))
    }

    /// 答卷提交请求。
    fn submissions(&self) -> Vec<Request> {
        self.matching(|r| r.path.ends_with("/responses"))
    }

    /// 已送达的 survey_* 事件，按发生顺序。
    fn survey_events(&self) -> Vec<(String, Value)> {
        self.matching(|r| r.path.ends_with("/events"))
            .iter()
            .flat_map(|r| r.body["events"].as_array().cloned().unwrap_or_default())
            .filter(|e| e["name"].as_str().unwrap().starts_with("survey_"))
            .map(|e| {
                (
                    e["name"].as_str().unwrap().to_string(),
                    e["properties"].clone(),
                )
            })
            .collect()
    }

    fn survey_event_names(&self) -> Vec<String> {
        self.survey_events().into_iter().map(|e| e.0).collect()
    }
}

fn list(surveys: Value, cooldown: i64) -> Value {
    json!({ "ttl_seconds": 3600, "cooldown_seconds": cooldown, "data": surveys })
}

fn survey(id: &str, trigger: Value) -> Value {
    json!({
        "id": id, "key": format!("{id}-key"), "title": "标题", "description": null,
        "locale": null, "trigger": trigger,
        "questions": [{
            "key": "score", "type": "rating", "title": "评分", "description": null,
            "required": true, "min": 1, "max": 5, "min_label": null, "max_label": null
        }]
    })
}

fn startup(id: &str) -> Value {
    survey(
        id,
        json!({ "type": "startup", "event": null, "count": 1, "properties": null, "delay_seconds": 0 }),
    )
}

fn manual(id: &str) -> Value {
    survey(
        id,
        json!({ "type": "manual", "event": null, "count": 1, "properties": null, "delay_seconds": 0 }),
    )
}

fn on_event(id: &str, event: &str, count: u32, properties: Value) -> Value {
    survey(
        id,
        json!({ "type": "event", "event": event, "count": count, "properties": properties, "delay_seconds": 0 }),
    )
}

fn delayed(id: &str, seconds: u32) -> Value {
    survey(
        id,
        json!({ "type": "startup", "event": null, "count": 1, "properties": null, "delay_seconds": seconds }),
    )
}

/// 测试专用的状态文件，结束时删除。
struct StateFile(PathBuf);

impl StateFile {
    fn new(name: &str) -> Self {
        let path = std::env::temp_dir().join(format!(
            "verhub-survey-test-{}-{name}.json",
            std::process::id()
        ));
        let _ = std::fs::remove_file(&path);
        Self(path)
    }

    fn options(&self) -> AnalyticsOptions {
        AnalyticsOptions {
            state_path: Some(self.0.clone()),
            ..Default::default()
        }
    }

    /// 读一个键，忽略命名空间前缀。
    fn read(&self, name: &str) -> Option<Value> {
        let raw = std::fs::read_to_string(&self.0).ok()?;
        let data: Map<String, Value> = serde_json::from_str(&raw).ok()?;
        let (_, value) = data
            .iter()
            .find(|(key, _)| key.ends_with(&format!(".{name}")))?;
        serde_json::from_str(value.as_str()?).ok()
    }
}

impl Drop for StateFile {
    fn drop(&mut self) {
        let _ = std::fs::remove_file(&self.0);
    }
}

fn session() -> AnalyticsOptions {
    AnalyticsOptions {
        persistence: AnalyticsPersistence::Session,
        ..Default::default()
    }
}

fn client(server: &Server, analytics: AnalyticsOptions) -> VerhubClient {
    VerhubClient::builder(&server.base_url)
        .project_key("demo")
        .app_identifier("Demo/1.2.3")
        .platform(Platform::Linux)
        .retries(0)
        .analytics(analytics)
        .build()
        .expect("构造客户端")
}

/// 注册一个把调查转进通道的回调。
fn listen(client: &VerhubClient) -> mpsc::Receiver<Survey> {
    let (sender, receiver) = mpsc::channel();
    client.public().on_survey(
        move |survey| {
            let _ = sender.send(survey);
        },
        SurveyOptions::default(),
    );
    receiver
}

/// 等条件成立，超时即失败。
async fn until(what: &str, condition: impl Fn() -> bool) {
    let deadline = Instant::now() + Duration::from_secs(5);
    while !condition() {
        assert!(Instant::now() < deadline, "等待超时：{what}");
        tokio::time::sleep(Duration::from_millis(5)).await;
    }
}

async fn next(receiver: &mpsc::Receiver<Survey>) -> Survey {
    let deadline = Instant::now() + Duration::from_secs(5);
    loop {
        if let Ok(survey) = receiver.try_recv() {
            return survey;
        }
        assert!(Instant::now() < deadline, "没有等到调查");
        tokio::time::sleep(Duration::from_millis(5)).await;
    }
}

/// 给后台任务留出时间，确认没有调查弹出。
async fn nothing(receiver: &mpsc::Receiver<Survey>) {
    tokio::time::sleep(Duration::from_millis(200)).await;
    assert!(receiver.try_recv().is_err(), "不该弹出");
}

fn score(value: i64) -> SurveyAnswers {
    SurveyAnswers::new().with("score", value)
}

fn props(value: Value) -> Option<Map<String, Value>> {
    value.as_object().cloned()
}

// ---- 规则 1、2：何时工作 ----

#[tokio::test]
async fn 不用调查功能就没有任何请求与写盘() {
    let server = Server::start(json!([startup("s1")]));
    let file = StateFile::new("unused");
    let client = client(&server, file.options());
    client.public().track("clicked", None).await.unwrap();
    client.public().flush().await.unwrap();
    client.public().reset_identity();
    client.public().off_survey();

    assert!(server.lists().is_empty() && server.submissions().is_empty());
    for key in ["survey_cache", "survey_state", "survey_outbox"] {
        assert!(file.read(key).is_none(), "{key}");
    }
}

#[tokio::test]
async fn 未同意时不工作_同意后补上启动触发() {
    let server = Server::start(json!([startup("s1")]));
    let file = StateFile::new("consent");
    let client = client(
        &server,
        AnalyticsOptions {
            require_consent: true,
            ..file.options()
        },
    );
    let shown = listen(&client);
    client.public().track("clicked", None).await.unwrap();
    let found = client
        .public()
        .get_survey("s1-key", SurveyOptions::default())
        .await;
    assert!(found.is_none());
    nothing(&shown).await;
    assert!(server.lists().is_empty());
    assert!(!file.0.exists(), "同意之前不写盘");

    client.public().grant_consent();
    assert_eq!(next(&shown).await.id, "s1");
}

#[tokio::test]
async fn 关闭采集时完全不工作() {
    let server = Server::start(json!([startup("s1")]));
    let client = client(
        &server,
        AnalyticsOptions {
            enabled: false,
            ..session()
        },
    );
    let shown = listen(&client);
    let found = client
        .public()
        .get_survey("s1-key", SurveyOptions::default())
        .await;
    assert!(found.is_none());
    nothing(&shown).await;
    assert!(server.lists().is_empty());
}

#[tokio::test]
async fn 退出后提交与关闭是空操作_撤销退出后恢复() {
    let server = Server::start(json!([]));
    let client = client(&server, session());
    let shown = listen(&client);
    until("清单", || server.lists().len() == 1).await;
    server.set(|r| r.list.1 = list(json!([manual("s1")]), 0));
    client.public().reset_identity();
    let survey = client
        .public()
        .get_survey("s1-key", SurveyOptions::default())
        .await
        .expect("调查");

    client.public().opt_out();
    survey.submit(&score(5)).await.unwrap();
    survey.dismiss();
    assert!(server.submissions().is_empty());

    server.set(|r| r.list.1 = list(json!([on_event("s2", "go", 1, Value::Null)]), 0));
    client.public().opt_in();
    client.public().track("go", None).await.unwrap();
    assert_eq!(next(&shown).await.id, "s2");
}

// ---- 规则 3、4：清单 ----

#[tokio::test]
async fn 清单请求带齐上下文且重启后沿用本地清单() {
    let server = Server::start(json!([manual("s1")]));
    let file = StateFile::new("cache");
    let options = SurveyOptions {
        locale: Some("zh-CN".into()),
        version: None,
    };
    let first = client(&server, file.options());
    assert!(first
        .public()
        .get_survey("s1-key", options.clone())
        .await
        .is_some());
    let path = server.lists()[0].path.clone();
    let id = first.public().distinct_id().unwrap();
    for part in [
        format!("distinct_id={id}"),
        "version=1.2.3".into(),
        "locale=zh-CN".into(),
        "platform=linux".into(),
    ] {
        assert!(path.contains(&part), "{path} 缺 {part}");
    }

    // 省略的选项沿用上一次的值，上下文没变就不重拉。
    assert!(first
        .public()
        .get_survey("s1-key", SurveyOptions::default())
        .await
        .is_some());
    let restarted = client(&server, file.options());
    assert!(restarted
        .public()
        .get_survey("s1-key", options)
        .await
        .is_some());
    assert_eq!(server.lists().len(), 1);

    // 语言、版本、平台任一变化都重拉。
    let english = SurveyOptions {
        locale: Some("en".into()),
        version: None,
    };
    restarted.public().get_survey("s1-key", english).await;
    assert_eq!(server.lists().len(), 2);
    let newer = SurveyOptions {
        locale: None,
        version: Some("2.0".into()),
    };
    restarted.public().get_survey("s1-key", newer).await;
    let path = server.lists()[2].path.clone();
    assert!(path.contains("version=2.0") && path.contains("locale=en"));
    restarted.set_platform(Some(Platform::Macos));
    restarted
        .public()
        .get_survey("s1-key", SurveyOptions::default())
        .await;
    assert_eq!(server.lists().len(), 4);
}

#[tokio::test]
async fn 并发调用共用一次拉取() {
    let server = Server::start(json!([manual("s1")]));
    server.set(|r| r.list_delay = Duration::from_millis(100));
    let client = client(&server, session());
    let _shown = listen(&client);
    let public = client.public();
    let (a, b, c) = tokio::join!(
        public.get_survey("s1-key", SurveyOptions::default()),
        public.get_survey("s1-key", SurveyOptions::default()),
        public.get_survey("missing", SurveyOptions::default()),
    );
    assert!(a.is_some() && b.is_some() && c.is_none());
    assert_eq!(server.lists().len(), 1);
}

#[tokio::test]
async fn 拉取失败不报错且短期内不重试() {
    let server = Server::start(json!([startup("s1")]));
    server.set(|r| r.list.0 = 404);
    let client = client(&server, session());
    for _ in 0..3 {
        let found = client
            .public()
            .get_survey("s1-key", SurveyOptions::default())
            .await;
        assert!(found.is_none());
    }
    assert_eq!(server.lists().len(), 1);
}

// ---- 规则 5、6：触发 ----

#[tokio::test]
async fn 启动触发每个进程只匹配一次() {
    let server = Server::start(json!([startup("s1"), startup("s2")]));
    let client = client(&server, session());
    let shown = listen(&client);
    // 同一时刻多条命中只取第一条。
    assert_eq!(next(&shown).await.id, "s1");
    let again = listen(&client);
    client.public().track("clicked", None).await.unwrap();
    nothing(&again).await;
}

#[tokio::test]
async fn 事件触发按名字与属性累计并跨重启() {
    let server = Server::start(json!([on_event(
        "s1",
        "export_done",
        3,
        json!({ "format": "pdf", "pages": 2 })
    )]));
    let file = StateFile::new("counts");
    let first = client(&server, file.options());
    let shown = listen(&first);
    let hit = || props(json!({ "format": "pdf", "pages": 2.0, "extra": true }));
    first.public().track(" Export_Done ", hit()).await.unwrap();
    for miss in [
        json!({ "format": "pdf" }),
        json!({ "format": "png", "pages": 2 }),
        json!({ "format": "pdf", "pages": "2" }),
    ] {
        first
            .public()
            .track("export_done", props(miss))
            .await
            .unwrap();
    }
    first.public().track("export_done", hit()).await.unwrap();
    first.public().track("other", hit()).await.unwrap();
    until("计数落盘", || {
        file.read("survey_state")
            .is_some_and(|s| s["counts"]["s1"] == 2)
    })
    .await;
    nothing(&shown).await;

    let restarted = client(&server, file.options());
    let shown = listen(&restarted);
    restarted
        .public()
        .track("export_done", hit())
        .await
        .unwrap();
    assert_eq!(next(&shown).await.id, "s1");
}

#[tokio::test]
async fn 清单加载期间的事件不丢且track不等待() {
    let server = Server::start(json!([on_event("s1", "go", 2, Value::Null)]));
    server.set(|r| r.list_delay = Duration::from_millis(500));
    let client = client(&server, session());
    let shown = listen(&client);
    let started = Instant::now();
    client.public().track("go", None).await.unwrap();
    client.public().track("go", None).await.unwrap();
    assert!(started.elapsed() < Duration::from_millis(300));
    assert_eq!(next(&shown).await.id, "s1");
}

// ---- 规则 7、8：展示判定 ----

#[tokio::test]
async fn 冷却中不弹但计数保留() {
    let server = Server::start(json!([]));
    server.set(|r| {
        r.list.1 = list(
            json!([startup("s1"), on_event("s2", "go", 1, Value::Null)]),
            2,
        )
    });
    let file = StateFile::new("cooldown");
    let client = client(&server, file.options());
    let shown = listen(&client);
    assert_eq!(next(&shown).await.id, "s1");
    client.public().track("go", None).await.unwrap();
    until("计数落盘", || {
        file.read("survey_state")
            .is_some_and(|s| s["counts"]["s2"] == 1)
    })
    .await;
    nothing(&shown).await;

    tokio::time::sleep(Duration::from_secs(2)).await;
    client.public().track("go", None).await.unwrap();
    assert_eq!(next(&shown).await.id, "s2");
}

#[tokio::test]
async fn 回调之前已落盘_同一条不再弹_回调panic不影响后续() {
    let server = Server::start(json!([startup("s1"), on_event("s2", "go", 1, Value::Null)]));
    let file = StateFile::new("shown");
    let client = client(&server, file.options());
    let (sender, receiver) = mpsc::channel();
    let path = StateFile(file.0.clone());
    client.public().on_survey(
        move |survey| {
            let state = path.read("survey_state").expect("已落盘");
            assert_eq!(
                state["shown"].as_array().unwrap().last().unwrap(),
                &survey.id
            );
            assert!(state["last_shown_at"].is_i64());
            let id = survey.id.clone();
            sender.send(survey).unwrap();
            assert_ne!(id, "s1", "故意 panic");
        },
        SurveyOptions::default(),
    );
    assert_eq!(next(&receiver).await.id, "s1");
    client.public().track("go", None).await.unwrap();
    assert_eq!(next(&receiver).await.id, "s2");

    let restarted = self::client(&server, file.options());
    let shown = listen(&restarted);
    restarted.public().track("go", None).await.unwrap();
    nothing(&shown).await;
}

#[tokio::test]
async fn 延迟后再判定一次() {
    let server = Server::start(json!([
        delayed("s1", 1),
        on_event("s2", "go", 1, Value::Null)
    ]));
    let client = client(&server, session());
    let shown = listen(&client);
    let survey = client
        .public()
        .get_survey("s1-key", SurveyOptions::default())
        .await
        .expect("调查");
    until("启动匹配", || server.lists().len() == 1).await;
    tokio::time::sleep(Duration::from_millis(100)).await;
    // 有一条在等时，别的命中不弹。
    client.public().track("go", None).await.unwrap();
    survey.dismiss();
    tokio::time::sleep(Duration::from_millis(1200)).await;
    assert!(shown.try_recv().is_err(), "等待期间已关闭，不该再弹");
    client.public().track("go", None).await.unwrap();
    assert_eq!(next(&shown).await.id, "s2");
}

#[tokio::test]
async fn 延迟到点后弹出() {
    let server = Server::start(json!([delayed("s1", 1)]));
    let client = client(&server, session());
    let started = Instant::now();
    let shown = listen(&client);
    assert_eq!(next(&shown).await.id, "s1");
    assert!(started.elapsed() >= Duration::from_secs(1));
}

#[tokio::test]
async fn 取消回调后不再弹() {
    let server = Server::start(json!([delayed("s1", 1)]));
    let client = client(&server, session());
    let shown = listen(&client);
    until("清单", || server.lists().len() == 1).await;
    tokio::time::sleep(Duration::from_millis(100)).await;
    client.public().off_survey();
    tokio::time::sleep(Duration::from_millis(1200)).await;
    assert!(shown.try_recv().is_err());
}

// ---- 规则 9、10：主动入口与事件 ----

#[tokio::test]
async fn 主动获取不受冷却与已展示限制_了结后返回空() {
    let server = Server::start(json!([]));
    server.set(|r| r.list.1 = list(json!([startup("s1"), manual("s2")]), 3600));
    let client = client(&server, session());
    let shown = listen(&client);
    assert_eq!(next(&shown).await.id, "s1");
    let get = |key: &'static str| {
        let client = client.clone();
        async move {
            client
                .public()
                .get_survey(key, SurveyOptions::default())
                .await
        }
    };
    let first = get("s1-key").await.expect("展示过仍可获取");
    let second = get("s2-key").await.expect("冷却中仍可获取");
    client.public().flush().await.unwrap();
    assert_eq!(server.survey_event_names(), ["survey_shown"]);

    second.dismiss();
    second.dismiss();
    first.submit(&score(5)).await.unwrap();
    first.submit(&score(5)).await.unwrap();
    first.dismiss();
    assert!(get("s1-key").await.is_none());
    assert!(get("s2-key").await.is_none());

    client.public().flush().await.unwrap();
    let ids = |id: &str| json!({ "survey_id": id, "survey_key": format!("{id}-key") });
    assert_eq!(
        server.survey_events(),
        [
            ("survey_shown".to_string(), ids("s1")),
            ("survey_shown".to_string(), ids("s2")),
            ("survey_dismissed".to_string(), ids("s2")),
            ("survey_submitted".to_string(), ids("s1")),
        ]
    );
    assert_eq!(server.submissions().len(), 1);
}

#[tokio::test]
async fn 调查自己的事件不参与触发() {
    let server = Server::start(json!([
        startup("s1"),
        on_event("s2", "survey_shown", 1, Value::Null)
    ]));
    let client = client(&server, session());
    let shown = listen(&client);
    next(&shown).await.dismiss();
    nothing(&shown).await;
}

// ---- 提交 ----

#[tokio::test]
async fn 提交内容完整_答案不合法可改正重试() {
    let server = Server::start(json!([manual("s1")]));
    server.set(|r| r.submit = (400, json!({ "message": ["score 超出范围"] })));
    let client = client(&server, session());
    let options = SurveyOptions {
        locale: Some("zh-CN".into()),
        version: None,
    };
    let survey = client
        .public()
        .get_survey("s1-key", options)
        .await
        .expect("调查");
    let err = survey.submit(&score(9)).await.unwrap_err();
    assert!(matches!(&err, Error::Api { status: 400, message, .. } if message.contains("score")));

    server.set(|r| r.submit = (200, json!({ "accepted": true })));
    survey.submit(&score(5)).await.unwrap();
    let sent = server.submissions();
    assert_eq!(sent.len(), 2);
    assert_eq!(sent[1].path, "/public/demo/surveys/s1/responses");
    assert_eq!(
        sent[1].body,
        json!({
            "distinct_id": client.public().distinct_id().unwrap(),
            "answers": { "score": 5 },
            "locale": "zh-CN",
            "app_version": "1.2.3"
        })
    );
}

#[tokio::test]
async fn 未采纳与调查不存在都正常返回() {
    for (status, body) in [
        (200, json!({ "accepted": false })),
        (404, json!({ "message": "x" })),
    ] {
        let server = Server::start(json!([manual("s1")]));
        server.set(|r| r.submit = (status, body));
        let client = client(&server, session());
        let survey = client
            .public()
            .get_survey("s1-key", SurveyOptions::default())
            .await
            .expect("调查");
        survey.submit(&score(5)).await.unwrap();
        survey.submit(&score(5)).await.unwrap();
        client.public().flush().await.unwrap();
        assert_eq!(server.submissions().len(), 1);
    }
}

#[tokio::test]
async fn 提交途中的关闭被忽略_并发提交只发一次() {
    let server = Server::start(json!([manual("s1")]));
    server.set(|r| r.submit_delay = Duration::from_millis(100));
    let client = client(&server, session());
    let survey = client
        .public()
        .get_survey("s1-key", SurveyOptions::default())
        .await
        .expect("调查");
    let copy = survey.clone();
    let answers = score(5);
    let (a, b, ()) = tokio::join!(survey.submit(&answers), copy.submit(&answers), async {
        tokio::time::sleep(Duration::from_millis(30)).await;
        survey.dismiss();
    });
    a.unwrap();
    b.unwrap();
    client.public().flush().await.unwrap();
    assert_eq!(server.submissions().len(), 1);
    assert_eq!(
        server.survey_event_names(),
        ["survey_shown", "survey_submitted"]
    );
}

#[tokio::test]
async fn 提交途中关闭而提交被拒时记为关闭() {
    let server = Server::start(json!([manual("s1")]));
    server.set(|r| {
        r.submit = (400, json!({ "message": "x" }));
        r.submit_delay = Duration::from_millis(100);
    });
    let client = client(&server, session());
    let survey = client
        .public()
        .get_survey("s1-key", SurveyOptions::default())
        .await
        .expect("调查");
    let answers = score(9);
    let (result, ()) = tokio::join!(survey.submit(&answers), async {
        tokio::time::sleep(Duration::from_millis(30)).await;
        survey.dismiss();
    });
    assert_eq!(result.unwrap_err().status(), Some(400));
    client.public().flush().await.unwrap();
    assert_eq!(
        server.survey_event_names(),
        ["survey_shown", "survey_dismissed"]
    );
}

#[tokio::test]
async fn 关闭之后仍可提交_只有提交过才是空操作() {
    let server = Server::start(json!([manual("s1")]));
    let client = client(&server, session());
    let public = client.public();
    let (survey, other) = tokio::join!(
        public.get_survey("s1-key", SurveyOptions::default()),
        public.get_survey("s1-key", SurveyOptions::default()),
    );
    let (survey, other) = (survey.expect("调查"), other.expect("调查"));
    survey.dismiss();
    survey.submit(&score(5)).await.unwrap();
    survey.submit(&score(5)).await.unwrap();
    other.submit(&score(5)).await.unwrap();
    survey.dismiss();
    other.dismiss();
    client.public().flush().await.unwrap();
    assert_eq!(server.submissions().len(), 1);
    assert_eq!(
        server.survey_event_names(),
        ["survey_shown", "survey_dismissed", "survey_submitted"]
    );
}

#[tokio::test]
async fn 没有应用标识时提交带上选项里的版本() {
    let server = Server::start(json!([manual("s1")]));
    let options = SurveyOptions {
        locale: None,
        version: Some("2.0".into()),
    };
    let anonymous = VerhubClient::builder(&server.base_url)
        .project_key("demo")
        .retries(0)
        .analytics(session())
        .build()
        .unwrap();
    // 有应用标识时以它为准。
    for (client, expected) in [(anonymous, "2.0"), (client(&server, session()), "1.2.3")] {
        let survey = client
            .public()
            .get_survey("s1-key", options.clone())
            .await
            .expect("调查");
        survey.submit(&score(5)).await.unwrap();
        let sent = server.submissions().pop().unwrap();
        assert_eq!(sent.body["app_version"], expected);
    }
}

#[tokio::test]
async fn 主动获取忽略key的空白与大小写() {
    let server = Server::start(json!([manual("s1")]));
    let client = client(&server, session());
    let found = client
        .public()
        .get_survey("  S1-Key ", SurveyOptions::default())
        .await;
    assert_eq!(found.expect("调查").id, "s1");
}

// ---- 规则 11：补发 ----

#[tokio::test]
async fn 清单响应结构不对按失败处理_旧清单与计数保留() {
    let file = StateFile::new("malformed-list");
    let server = Server::start(json!([on_event("s1", "go", 5, Value::Null)]));
    {
        let client = client(&server, file.options());
        let _shown = listen(&client);
        client.public().track("go", None).await.unwrap();
        until("计数落盘", || {
            file.read("survey_state")
                .is_some_and(|s| s["counts"]["s1"] == 1)
        })
        .await;
    }
    // 把本地清单改成已过期。
    let raw = std::fs::read_to_string(&file.0).unwrap();
    let mut data: Map<String, Value> = serde_json::from_str(&raw).unwrap();
    let (_, cache) = data
        .iter_mut()
        .find(|(key, _)| key.ends_with(".survey_cache"))
        .unwrap();
    let mut record: Value = serde_json::from_str(cache.as_str().unwrap()).unwrap();
    record["fetched_at"] = json!(1);
    *cache = json!(record.to_string());
    std::fs::write(&file.0, serde_json::to_string(&data).unwrap()).unwrap();

    for body in [
        Value::Null,
        json!([3600, 0, []]),
        json!({}),
        json!({ "data": null }),
        json!({ "data": {} }),
        json!("ok"),
    ] {
        server.set(|r| r.list.1 = body.clone());
        let before = server.lists().len();
        let client = client(&server, file.options());
        for _ in 0..2 {
            let found = client
                .public()
                .get_survey("s1-key", SurveyOptions::default())
                .await;
            assert!(found.is_some(), "{body} 应沿用旧清单");
        }
        assert_eq!(server.lists().len(), before + 1, "{body} 短期内不重试");
        assert_eq!(file.read("survey_state").unwrap()["counts"]["s1"], 1);
        assert_eq!(file.read("survey_cache").unwrap()["fetched_at"], 1);
    }
}

#[tokio::test]
async fn 提交响应不是对象时转待发() {
    for (index, body) in [Value::Null, json!([]), json!("ok"), json!(true)]
        .into_iter()
        .enumerate()
    {
        let server = Server::start(json!([manual("s1")]));
        server.set(|r| r.submit.1 = body.clone());
        let file = StateFile::new(&format!("malformed-submit-{index}"));
        let client = client(&server, file.options());
        let survey = client
            .public()
            .get_survey("s1-key", SurveyOptions::default())
            .await
            .expect("调查");
        survey.submit(&score(5)).await.unwrap();
        client.public().flush().await.unwrap();
        assert!(file.read("survey_outbox").is_some(), "{body} 应留待补发");

        server.set(|r| r.submit.1 = json!({ "accepted": false }));
        client.public().flush().await.unwrap();
        assert!(file.read("survey_outbox").is_none());
    }
}

#[tokio::test]
async fn 删除本人数据成功后清掉待发答卷() {
    for explicit in [false, true] {
        let server = Server::start(json!([manual("s1")]));
        server.set(|r| r.submit.0 = 503);
        let file = StateFile::new(&format!("delete-{explicit}"));
        let client = client(&server, file.options());
        let survey = client
            .public()
            .get_survey("s1-key", SurveyOptions::default())
            .await
            .expect("调查");
        survey.submit(&score(5)).await.unwrap();

        let public = client.public();
        public.delete_my_data(Some("someone-else")).await.unwrap();
        assert!(file.read("survey_outbox").is_some(), "别人的标识不影响本机");

        server.set(|r| r.delete.0 = 500);
        assert!(public.delete_my_data(None).await.is_err());
        assert!(file.read("survey_outbox").is_some(), "删除失败时保留");

        server.set(|r| r.delete.0 = 200);
        let id = public.distinct_id().unwrap();
        let target = explicit.then_some(id.as_str());
        public.delete_my_data(target).await.unwrap();
        assert!(file.read("survey_outbox").is_none());
        let before = server.submissions().len();
        public.flush().await.unwrap();
        assert_eq!(server.submissions().len(), before);
    }
}

#[tokio::test]
async fn 提交响应没有_accepted_时转为待发() {
    let server = Server::start(json!([manual("s1")]));
    server.set(|r| r.submit = (200, json!({})));
    let file = StateFile::new("no-accepted");
    let client = client(&server, file.options());
    let survey = client
        .public()
        .get_survey("s1-key", SurveyOptions::default())
        .await
        .expect("调查");
    survey.submit(&score(5)).await.unwrap();
    assert!(file.read("survey_outbox").is_some());
}

#[tokio::test]
async fn 暂时失败转待发并在重启后补发() {
    for status in [503, 429, 408] {
        let server = Server::start(json!([manual("s1")]));
        server.set(|r| r.submit.0 = status);
        let file = StateFile::new(&format!("outbox-{status}"));
        let first = client(&server, file.options());
        let survey = first
            .public()
            .get_survey("s1-key", SurveyOptions::default())
            .await
            .expect("调查");
        survey.submit(&score(5)).await.unwrap();
        survey.submit(&score(5)).await.unwrap();
        let sent = server.submissions();
        assert_eq!(sent.len(), 1);
        assert_eq!(
            file.read("survey_outbox")
                .unwrap()
                .as_array()
                .unwrap()
                .len(),
            1
        );
        first.public().flush().await.unwrap();
        assert!(file.read("survey_outbox").is_some(), "仍失败就留着");
        assert_eq!(
            server.survey_event_names(),
            ["survey_shown", "survey_submitted"]
        );

        // 重启后注册回调即补发，内容与当时一致；清单仍有效，不需要重拉。
        server.set(|r| r.submit.0 = 200);
        let before = server.submissions().len();
        let restarted = client(&server, file.options());
        let _shown = listen(&restarted);
        until("补发完成", || file.read("survey_outbox").is_none()).await;
        let sent_again = server.submissions();
        assert_eq!(sent_again.len(), before + 1);
        assert_eq!(sent_again.last().unwrap().body, sent[0].body);
        assert_eq!(server.lists().len(), 1);
        assert!(restarted
            .public()
            .get_survey("s1-key", SurveyOptions::default())
            .await
            .is_none());
    }
}

#[tokio::test]
async fn 补发被拒绝即丢弃() {
    let server = Server::start(json!([manual("s1")]));
    server.set(|r| r.submit.0 = 500);
    let file = StateFile::new("outbox-rejected");
    let client = client(&server, file.options());
    let survey = client
        .public()
        .get_survey("s1-key", SurveyOptions::default())
        .await
        .expect("调查");
    survey.submit(&score(5)).await.unwrap();
    server.set(|r| r.submit.0 = 400);
    client.public().flush().await.unwrap();
    assert!(file.read("survey_outbox").is_none());
    client.public().flush().await.unwrap();
    assert_eq!(server.submissions().len(), 2);
}

#[tokio::test]
async fn 连不上服务端时提交视为成功() {
    let server = Server::start(json!([manual("s1")]));
    let file = StateFile::new("offline");
    client(&server, file.options())
        .public()
        .get_survey("s1-key", SurveyOptions::default())
        .await
        .expect("调查");
    // 超时同样算网络失败。
    server.set(|r| r.submit_delay = Duration::from_millis(600));
    let impatient = VerhubClient::builder(&server.base_url)
        .project_key("demo")
        .app_identifier("Demo/1.2.3")
        .platform(Platform::Linux)
        .retries(0)
        .timeout(Duration::from_millis(200))
        .analytics(file.options())
        .build()
        .unwrap();
    let survey = impatient
        .public()
        .get_survey("s1-key", SurveyOptions::default())
        .await
        .expect("调查");
    survey.submit(&score(5)).await.unwrap();
    assert!(file.read("survey_outbox").is_some());
}

// ---- 规则 12：退出与重置 ----

#[tokio::test]
async fn 退出删除三个键并取消等待_重置只清清单与待发() {
    let server = Server::start(json!([delayed("s1", 1), manual("s2")]));
    server.set(|r| r.submit.0 = 503);
    let file = StateFile::new("reset");
    let client = client(&server, file.options());
    let shown = listen(&client);
    let survey = client
        .public()
        .get_survey("s2-key", SurveyOptions::default())
        .await
        .expect("调查");
    survey.submit(&score(5)).await.unwrap();

    client.public().reset_identity();
    assert!(file.read("survey_cache").is_none());
    assert!(file.read("survey_outbox").is_none());
    assert_eq!(file.read("survey_state").unwrap()["closed"], json!(["s2"]));

    client
        .public()
        .get_survey("s2-key", SurveyOptions::default())
        .await;
    assert!(file.read("survey_cache").is_some());
    client.public().opt_out();
    for key in ["survey_cache", "survey_state", "survey_outbox"] {
        assert!(file.read(key).is_none(), "{key}");
    }
    tokio::time::sleep(Duration::from_millis(1200)).await;
    assert!(shown.try_recv().is_err(), "退出后不该再弹");
    assert!(file.read("survey_state").is_none());
}

#[tokio::test]
async fn 撤回同意同样清空() {
    let server = Server::start(json!([startup("s1")]));
    let file = StateFile::new("revoke");
    let client = client(&server, file.options());
    let shown = listen(&client);
    next(&shown).await;
    client.public().revoke_consent();
    for key in ["survey_cache", "survey_state", "survey_outbox"] {
        assert!(file.read(key).is_none(), "{key}");
    }
}

// ---- 规则 13、14：持久化与换绑 ----

#[tokio::test]
async fn 不落盘的模式同样工作() {
    for persistence in [AnalyticsPersistence::Session, AnalyticsPersistence::None] {
        let server = Server::start(json!([startup("s1"), on_event("s2", "go", 2, Value::Null)]));
        server.set(|r| r.submit.0 = 503);
        let client = client(
            &server,
            AnalyticsOptions {
                persistence,
                ..Default::default()
            },
        );
        let shown = listen(&client);
        next(&shown).await.submit(&score(5)).await.unwrap();
        client.public().track("go", None).await.unwrap();
        client.public().track("go", None).await.unwrap();
        assert_eq!(next(&shown).await.id, "s2");
        client.public().track("go", None).await.unwrap();
        nothing(&shown).await;

        server.set(|r| r.submit.0 = 200);
        let before = server.submissions().len();
        client.public().flush().await.unwrap();
        client.public().flush().await.unwrap();
        assert_eq!(server.submissions().len(), before + 1);
        assert_eq!(server.lists().len(), 1);
    }
}

#[tokio::test]
async fn 展示前重新读取存储以免两个实例都弹() {
    let server = Server::start(json!([on_event("s1", "go", 1, Value::Null)]));
    let file = StateFile::new("two-clients");
    let (a, b) = (
        client(&server, file.options()),
        client(&server, file.options()),
    );
    let (shown_a, shown_b) = (listen(&a), listen(&b));
    a.public().track("go", None).await.unwrap();
    next(&shown_a).await;
    b.public().track("go", None).await.unwrap();
    nothing(&shown_b).await;
}

#[tokio::test]
async fn 换绑项目保留回调并重新拉取() {
    let server = Server::start(json!([startup("s1")]));
    let client = client(&server, session());
    let shown = listen(&client);
    let old = next(&shown).await;
    server.set(|r| r.list.1 = list(json!([startup("s9")]), 3600));
    client.set_project_key("other");
    assert_eq!(next(&shown).await.id, "s9");
    assert!(server.lists()[1].path.starts_with("/public/other/surveys"));

    // 旧项目的调查仍交到旧项目。
    old.submit(&score(5)).await.unwrap();
    assert_eq!(
        server.submissions()[0].path,
        "/public/demo/surveys/s1/responses"
    );
    client.set_project_key("other");
    tokio::time::sleep(Duration::from_millis(100)).await;
    assert_eq!(server.lists().len(), 2, "重复绑定同一项目不重拉");

    // 绑回做过启动匹配的项目：清单未过期时不重拉，也不再匹配一次。
    client.set_project_key("demo");
    nothing(&shown).await;
    assert_eq!(server.lists().len(), 2);
}

// ---- 规则 15：不拖住退出 ----

#[test]
fn 等待延迟不拖住运行时退出() {
    let server = Server::start(json!([delayed("s1", 600)]));
    let client = client(&server, session());
    let runtime = tokio::runtime::Builder::new_multi_thread()
        .enable_all()
        .build()
        .unwrap();
    let _shown = runtime.block_on(async {
        let shown = listen(&client);
        until("清单", || server.lists().len() == 1).await;
        tokio::time::sleep(Duration::from_millis(100)).await;
        shown
    });
    let started = Instant::now();
    drop(runtime);
    assert!(started.elapsed() < Duration::from_secs(2));
}

#[test]
fn 运行时之外注册不崩溃_进入运行时后照常工作() {
    let server = Server::start(json!([startup("s1")]));
    let client = client(&server, session());
    let shown = listen(&client);
    let runtime = tokio::runtime::Builder::new_multi_thread()
        .enable_all()
        .build()
        .unwrap();
    runtime.block_on(async {
        client.public().track("clicked", None).await.unwrap();
        assert_eq!(next(&shown).await.id, "s1");
    });
}

// ---- 并发 ----

#[tokio::test(flavor = "multi_thread", worker_threads = 4)]
async fn 并发记录事件与调查互不覆盖() {
    let server = Server::start(json!([on_event("s1", "go", 1000, Value::Null)]));
    let file = StateFile::new("parallel");
    let client = client(
        &server,
        AnalyticsOptions {
            batch_size: 50,
            ..file.options()
        },
    );
    let _shown = listen(&client);
    let tasks: Vec<_> = (0..40)
        .map(|_| {
            let client = client.clone();
            tokio::spawn(async move { client.public().track("go", None).await })
        })
        .collect();
    for task in tasks {
        task.await.unwrap().unwrap();
    }
    until("全部计数", || {
        file.read("survey_state")
            .is_some_and(|s| s["counts"]["s1"] == 40)
    })
    .await;
    client.public().flush().await.unwrap();
    let sent: usize = server
        .matching(|r| r.path.ends_with("/events"))
        .iter()
        .map(|r| r.body["events"].as_array().unwrap().len())
        .sum();
    assert_eq!(sent, 40);
    assert!(file.read("survey_cache").is_some());
}

// ---- 题目解析 ----

#[tokio::test]
async fn 五种题型都能解析_未知题型与坏数据不影响清单() {
    let mut full = manual("s1");
    full["questions"] = json!([
        { "key": "a", "type": "boolean", "title": "A", "description": "说明", "required": true, "true_label": "是", "false_label": null },
        { "key": "b", "type": "single_choice", "title": "B", "description": null, "required": false, "options": [{ "key": "x", "label": "X" }] },
        { "key": "c", "type": "multiple_choice", "title": "C", "description": null, "required": true, "options": [{ "key": "x", "label": "X" }], "max_selections": 1 },
        { "key": "d", "type": "text", "title": "D", "description": null, "required": false, "max_length": 100, "placeholder": "写点什么" },
        { "key": "e", "type": "matrix", "title": "E", "description": null, "required": false, "rows": 3 }
    ]);
    let mut odd = manual("s2");
    odd["trigger"]["type"] = json!("scroll");
    let server = Server::start(json!([{ "broken": true }, odd, full]));
    let client = client(&server, session());
    let get = |key: &'static str| {
        let client = client.clone();
        async move {
            client
                .public()
                .get_survey(key, SurveyOptions::default())
                .await
        }
    };
    assert!(get("s2-key").await.is_some(), "未知触发方式仍可主动获取");
    let survey = get("s1-key").await.expect("调查");
    let kinds: Vec<_> = survey.questions.iter().map(|q| &q.kind).collect();
    assert!(matches!(
        kinds[0],
        SurveyQuestionKind::Boolean { true_label: Some(label), false_label: None } if label == "是"
    ));
    assert_eq!(survey.questions[0].description.as_deref(), Some("说明"));
    assert!(
        matches!(kinds[1], SurveyQuestionKind::SingleChoice { options, .. } if options[0].key == "x")
    );
    assert!(matches!(
        kinds[2],
        SurveyQuestionKind::MultipleChoice {
            max_selections: Some(1),
            ..
        }
    ));
    assert!(matches!(
        kinds[3],
        SurveyQuestionKind::Text {
            max_length: 100,
            ..
        }
    ));
    let SurveyQuestionKind::Other(raw) = kinds[4] else {
        panic!("应为未知题型：{:?}", kinds[4]);
    };
    assert_eq!((&raw["type"], &raw["rows"]), (&json!("matrix"), &json!(3)));
    // 原样写回，不丢字段。
    let written = serde_json::to_value(&survey.questions[4]).unwrap();
    assert_eq!(written["type"], "matrix");
    assert_eq!(written["rows"], 3);
    assert_eq!(written["key"], "e");
}

// ---- 管理接口 ----

fn admin_survey() -> Value {
    json!({
        "id": "s 1", "key": "nps", "title": "标题", "description": null, "status": "active",
        "questions": [{ "key": "q", "type": "single_choice", "title": "Q", "description": null, "required": true,
            "options": [{ "key": "a", "label": "A" }, { "key": "b", "label": "B" }], "shuffle": true }],
        "trigger": { "type": "event", "event": "go", "count": 2, "properties": { "a": 1 }, "delay_seconds": 5 },
        "platforms": ["web"], "min_comparable_version": null, "max_comparable_version": null,
        "locales": [], "countries": ["CN"], "sample_percent": 50, "max_responses": null,
        "starts_at": null, "ends_at": null, "response_count": 3, "questions_locked": true,
        "translations": [{ "locale": "en", "title": "T", "description": null,
            "questions": { "q": { "title": "Q", "options": { "a": "AA" } } } }],
        "published_at": 1, "created_at": 1, "updated_at": 2
    })
}

#[tokio::test]
async fn 管理接口的路径方法与请求体() {
    let server = Server::start(json!([]));
    let client = client(&server, session());
    client.set_token("tok");
    let admin = client.admin();

    server.set(|r| r.admin = json!({ "total": 1, "data": [admin_survey()] }));
    let page = admin
        .list_surveys(&ListSurveysOptions {
            status: Some(SurveyStatus::Active),
            limit: Some(10),
            ..Default::default()
        })
        .await
        .unwrap();
    assert_eq!(page.data[0].trigger.kind, SurveyTriggerType::Event);

    server.set(|r| r.admin = admin_survey());
    let item = admin.get_survey("s 1").await.unwrap();
    assert!(matches!(
        item.questions[0].kind,
        SurveyQuestionKind::SingleChoice { shuffle: true, .. }
    ));
    let translated = &item.translations[0].questions.as_ref().unwrap()["q"];
    assert_eq!(translated.options.as_ref().unwrap()["a"], "AA");
    admin
        .create_survey(&CreateSurveyInput {
            key: "nps".into(),
            title: "标题".into(),
            questions: vec![
                SurveyQuestion::rating("score", "推荐度", 0, 10),
                SurveyQuestion::single_choice("why", "原因", vec![SurveyChoice::new("a", "A")]),
                SurveyQuestion::text("more", "补充"),
            ],
            trigger: Some(SurveyTrigger {
                kind: SurveyTriggerType::Startup,
                ..Default::default()
            }),
            ..Default::default()
        })
        .await
        .unwrap();
    admin
        .update_survey(
            "s 1",
            &UpdateSurveyInput {
                status: Some(SurveyStatus::Paused),
                max_responses: Some(None),
                ..Default::default()
            },
        )
        .await
        .unwrap();
    admin.duplicate_survey("s 1").await.unwrap();

    server.set(|r| r.admin = json!({ "success": true }));
    assert!(admin.delete_survey("s 1").await.unwrap().success);

    server.set(|r| {
        r.admin = json!({
            "survey_id": "s 1", "total_responses": 2, "shown": 5, "dismissed": 1,
            "questions": [
                { "key": "q", "type": "rating", "title": "Q", "answered": 2, "average": 9.5, "nps": 100,
                  "distribution": [{ "value": 10, "label": null, "count": 1 }] },
                { "key": "b", "type": "boolean", "title": "B", "answered": 2, "average": null, "nps": null,
                  "distribution": [{ "value": true, "label": "是", "count": 2 }] }
            ],
            "dimensions": { "platforms": [{ "value": "web", "count": 2 }], "app_versions": [],
                "countries": [{ "value": "CN", "label": "中国", "count": 2 }] }
        })
    });
    let filter = SurveyResultsOptions {
        platform: Some(Platform::Web),
        country_code: Some("CN".into()),
        ..Default::default()
    };
    let results = admin.get_survey_results("s 1", &filter).await.unwrap();
    assert_eq!(results.questions[0].nps, Some(100.0));
    assert_eq!(results.questions[1].distribution[0].value, json!(true));

    server.set(|r| {
        r.admin = json!({ "total": 1, "data": [{
            "id": "r1", "distinct_id": "d", "answers": { "q": "a" }, "locale": null,
            "app_version": "1.0", "platform": "web", "platform_version": null,
            "country_code": null, "country_name": null, "region_name": null, "created_at": 1
        }] })
    });
    let responses = admin
        .list_survey_responses(
            "s 1",
            &ListSurveyResponsesOptions {
                filter,
                limit: Some(5),
                offset: Some(10),
            },
        )
        .await
        .unwrap();
    assert_eq!(responses.data[0].answers.get("q"), Some(&json!("a")));

    let sent: Vec<_> = server
        .matching(|r| r.path.starts_with("/admin/"))
        .into_iter()
        .map(|r| (format!("{} {}", r.method, r.path), r.body))
        .collect();
    let base = "/admin/projects/demo/surveys";
    let paths: Vec<&str> = sent.iter().map(|(line, _)| line.as_str()).collect();
    assert_eq!(
        paths,
        [
            format!("GET {base}?status=active&limit=10"),
            format!("GET {base}/s%201"),
            format!("POST {base}"),
            format!("PATCH {base}/s%201"),
            format!("POST {base}/s%201/duplicate"),
            format!("DELETE {base}/s%201"),
            format!("GET {base}/s%201/results?platform=web&country_code=CN"),
            format!("GET {base}/s%201/responses?platform=web&country_code=CN&limit=5&offset=10"),
        ]
    );
    assert_eq!(
        sent[2].1,
        json!({
            "key": "nps", "title": "标题",
            "questions": [
                { "key": "score", "type": "rating", "title": "推荐度", "required": true, "min": 0, "max": 10 },
                { "key": "why", "type": "single_choice", "title": "原因", "required": true,
                  "options": [{ "key": "a", "label": "A" }], "shuffle": false },
                { "key": "more", "type": "text", "title": "补充", "required": false, "max_length": 500 }
            ],
            "trigger": { "type": "startup", "event": null, "count": 1, "properties": null, "delay_seconds": 0 }
        })
    );
    assert_eq!(
        sent[3].1,
        json!({ "status": "paused", "max_responses": null })
    );
}

#[test]
fn 旧服务端缺少调查字段时仍能解析() {
    let export: EventSubjectExport =
        serde_json::from_value(json!({ "distinct_id": "d", "total": 0, "data": [] })).unwrap();
    assert!(export.survey_responses.is_empty());
    let deleted: EventSubjectDeleteResponse =
        serde_json::from_value(json!({ "success": true, "deleted": 3 })).unwrap();
    assert_eq!(deleted.deleted_survey_responses, 0);

    let export: EventSubjectExport = serde_json::from_value(json!({
        "distinct_id": "d", "total": 0, "data": [],
        "survey_responses": [{
            "survey_id": "s", "survey_key": "k", "answers": { "q": [ "a" ] }, "locale": "en",
            "app_version": null, "platform": null, "platform_version": null, "country_code": null,
            "country_name": null, "region_name": null, "created_at": 1
        }]
    }))
    .unwrap();
    assert_eq!(
        export.survey_responses[0].answers.get("q"),
        Some(&json!(["a"]))
    );
}
