//! 换绑项目：事件只发往入队时绑定的项目。

use std::io::{BufRead, BufReader, Read, Write};
use std::net::{TcpListener, TcpStream};
use std::path::PathBuf;
use std::sync::{Arc, Mutex};
use std::thread;
use std::time::Duration;

use serde_json::Value;
use verhub_sdk::{AnalyticsOptions, AnalyticsPersistence, VerhubClient};

type Log = Arc<Mutex<Vec<String>>>;

/// 记下一次上报的事件，形如 `first:a`，并应答 202。
fn answer(mut stream: TcpStream, log: &Log) {
    let mut reader = BufReader::new(stream.try_clone().unwrap());
    let mut head = Vec::new();
    loop {
        let mut line = String::new();
        if reader.read_line(&mut line).unwrap_or(0) == 0 || line == "\r\n" {
            break;
        }
        head.push(line);
    }
    let Some(first_line) = head.first() else {
        return;
    };
    let project = first_line.split('/').rev().nth(2).unwrap().to_string();
    let length = head
        .iter()
        .find_map(|line| {
            line.to_lowercase()
                .strip_prefix("content-length:")
                .map(|v| v.trim().parse::<usize>().unwrap())
        })
        .unwrap_or(0);
    let mut body = vec![0; length];
    reader.read_exact(&mut body).unwrap();
    let body: Value = serde_json::from_slice(&body).unwrap();
    for event in body["events"].as_array().unwrap() {
        assert!(event.get("project_key").is_none(), "归属标记不上报");
        let name = event["name"].as_str().unwrap();
        log.lock().unwrap().push(format!("{project}:{name}"));
    }
    let body = r#"{"accepted":1,"skipped":0,"suppressed":false}"#;
    let _ = write!(
        stream,
        "HTTP/1.1 202 Accepted\r\nContent-Type: application/json\r\nContent-Length: {}\r\nConnection: close\r\n\r\n{body}",
        body.len()
    );
}

fn server() -> (String, Log) {
    let listener = TcpListener::bind("127.0.0.1:0").unwrap();
    let url = format!("http://{}/api/v1", listener.local_addr().unwrap());
    let log = Log::default();
    let shared = Arc::clone(&log);
    thread::spawn(move || {
        for stream in listener.incoming().flatten() {
            answer(stream, &shared);
        }
    });
    (url, log)
}

/// 用完即删的状态文件。
struct StateFile(PathBuf);

impl StateFile {
    fn new(name: &str) -> Self {
        let file = format!("verhub-switch-{}-{name}.json", std::process::id());
        let path = std::env::temp_dir().join(file);
        let _ = std::fs::remove_file(&path);
        Self(path)
    }

    fn options(&self, namespace: Option<&str>) -> AnalyticsOptions {
        AnalyticsOptions {
            state_path: Some(self.0.clone()),
            namespace: namespace.map(str::to_string),
            flush_interval: Duration::from_secs(3600),
            ..Default::default()
        }
    }
}

impl Drop for StateFile {
    fn drop(&mut self) {
        let _ = std::fs::remove_file(&self.0);
    }
}

fn client(url: &str, project_key: &str, options: AnalyticsOptions) -> VerhubClient {
    VerhubClient::builder(url)
        .project_key(project_key)
        .analytics(options)
        .build()
        .unwrap()
}

#[tokio::test]
async fn 换绑后旧事件留给原项目() {
    let file = StateFile::new("switch");
    let session = AnalyticsOptions {
        persistence: AnalyticsPersistence::Session,
        ..file.options(None)
    };
    for options in [file.options(None), session, file.options(Some("shared"))] {
        let (url, log) = server();
        let client = client(&url, "first", options);
        client.public().track("a", None).await.unwrap();
        client.set_project_key("second");
        client.public().flush().await.unwrap();
        assert!(log.lock().unwrap().is_empty());
        client.public().track("b", None).await.unwrap();
        client.public().flush().await.unwrap();
        client.set_project_key("FIRST");
        client.public().flush().await.unwrap();
        client.public().flush().await.unwrap();
        assert_eq!(*log.lock().unwrap(), ["second:b", "FIRST:a"]);
    }
}

#[tokio::test]
async fn 共用命名空间时重启后也只补发当前项目的事件() {
    let (url, log) = server();
    let file = StateFile::new("restart");
    let options = || file.options(Some("shared"));
    let first = client(&url, "first", options());
    first.public().track("a", None).await.unwrap();

    let second = client(&url, "second", options());
    second.public().track("b", None).await.unwrap();
    second.public().flush().await.unwrap();
    assert_eq!(*log.lock().unwrap(), ["second:b"]);

    let restarted = client(&url, "first", options());
    restarted.public().flush().await.unwrap();
    assert_eq!(*log.lock().unwrap(), ["second:b", "first:a"]);
}

#[tokio::test]
async fn 换绑回来需重新同意且退出仍有效() {
    let (url, log) = server();
    let file = StateFile::new("consent");
    let options = AnalyticsOptions {
        require_consent: true,
        ..file.options(None)
    };
    let client = client(&url, "first", options);
    let switch = || {
        for key in ["second", "first"] {
            client.set_project_key(key);
            let _ = client.public().has_opted_out();
        }
    };
    client.public().grant_consent();
    client.public().track("a", None).await.unwrap();
    switch();
    client.public().track("dropped", None).await.unwrap();
    client.public().flush().await.unwrap();
    assert!(log.lock().unwrap().is_empty());
    client.public().grant_consent();
    client.public().flush().await.unwrap();
    assert_eq!(*log.lock().unwrap(), ["first:a"]);

    client.public().opt_out();
    switch();
    assert!(client.public().has_opted_out());
}

#[tokio::test]
async fn 换绑回来时并入其他进程存下的事件与新标识() {
    let (url, log) = server();
    let file = StateFile::new("merge");
    let client = client(&url, "first", file.options(None));
    client.public().track("a", None).await.unwrap();
    let old = client.public().distinct_id();
    client.set_project_key("second");
    let _ = client.public().distinct_id();

    let other = self::client(&url, "first", file.options(None));
    other.public().reset_identity();
    other.public().track("elsewhere", None).await.unwrap();

    client.set_project_key("first");
    assert_eq!(client.public().distinct_id(), other.public().distinct_id());
    assert_ne!(client.public().distinct_id(), old);
    client.public().flush().await.unwrap();
    assert_eq!(*log.lock().unwrap(), ["first:a", "first:elsewhere"]);
}
