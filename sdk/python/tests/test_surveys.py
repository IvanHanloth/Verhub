"""
快速调查的行为约定，按内部规则逐条覆盖。

用 ``httpx.MockTransport`` 在进程内接管请求，不碰网络与用户目录。
"""

from __future__ import annotations

import asyncio
import json
import subprocess
import sys
import threading
import time
from typing import Any, Callable, Dict, List, Optional

import httpx
import pytest

from verhub_sdk import (
    AsyncVerhubClient,
    MemoryStorage,
    VerhubApiError,
    VerhubClient,
    _analytics,
    _surveys,
)

BASE_URL = "https://example.com/api/v1"
SURVEY_KEYS = ("survey_cache", "survey_state", "survey_outbox")


def make_survey(survey_id: str = "s1", kind: str = "manual", **trigger: Any) -> Dict[str, Any]:
    """:return: 清单接口里的一条调查"""
    return {
        "id": survey_id,
        "key": f"key-{survey_id}",
        "title": f"标题 {survey_id}",
        "description": None,
        "locale": None,
        "trigger": {
            "type": kind,
            "event": None,
            "count": 1,
            "properties": None,
            "delay_seconds": 0,
            **trigger,
        },
        "questions": [{"key": "q1", "type": "text", "title": "说点什么", "max_length": 500}],
    }


class Backend:
    """假后端：记录请求，按属性决定回什么。"""

    def __init__(self, *surveys: Dict[str, Any], cooldown: int = 0, ttl: int = 3600) -> None:
        self.surveys = list(surveys)
        self.cooldown = cooldown
        self.ttl = ttl
        self.requests: List[httpx.Request] = []
        self.list_status = 200
        self.submit_status = 200
        self.delete_status = 200
        #: 非 ``None`` 时原样作为清单 / 提交的 200 响应体。
        self.list_body: Any = None
        self.submit_body: Any = None
        self.accepted = True
        self.offline = False
        self.offline_submit = False
        #: 拉清单的闸门，未放开时请求挂起。
        self.gate = threading.Event()
        self.gate.set()
        self.on_submit: Optional[Callable[[], Any]] = None

    def _respond(self, request: httpx.Request) -> httpx.Response:
        path = request.url.path
        if self.offline:
            raise httpx.ConnectError("断网", request=request)
        if path.endswith("/surveys"):
            if self.list_status != 200:
                return httpx.Response(self.list_status, json={"message": "失败"})
            if self.list_body is not None:
                return httpx.Response(200, json=self.list_body)
            body = {
                "ttl_seconds": self.ttl,
                "cooldown_seconds": self.cooldown,
                "data": self.surveys,
            }
            return httpx.Response(200, json=body)
        if path.endswith("/responses"):
            if self.on_submit is not None:
                self.on_submit()
            if self.offline_submit:
                raise httpx.ConnectError("断网", request=request)
            if self.submit_status != 200:
                return httpx.Response(self.submit_status, json={"message": "失败"})
            if self.submit_body is not None:
                return httpx.Response(200, json=self.submit_body)
            return httpx.Response(200, json={"accepted": self.accepted})
        if request.method == "DELETE":
            return httpx.Response(self.delete_status, json={"deleted": 0})
        return httpx.Response(202, json={"accepted": 1, "skipped": 0, "suppressed": False})

    def __call__(self, request: httpx.Request) -> httpx.Response:
        self.requests.append(request)
        if request.url.path.endswith("/surveys"):
            assert self.gate.wait(5)
        return self._respond(request)

    async def handle_async(self, request: httpx.Request) -> httpx.Response:
        """异步客户端用的入口，挂起时让出事件循环。"""
        self.requests.append(request)
        while request.url.path.endswith("/surveys") and not self.gate.is_set():
            await asyncio.sleep(0.002)
        return self._respond(request)

    @property
    def lists(self) -> List[httpx.Request]:
        """拉清单的请求。"""
        return [r for r in self.requests if r.url.path.endswith("/surveys")]

    @property
    def submits(self) -> List[Dict[str, Any]]:
        """收到的答卷。"""
        return [json.loads(r.content) for r in self.requests if r.url.path.endswith("/responses")]

    def events(self, client: Any) -> List[str]:
        """:return: 已发送与仍在队列里的事件名"""
        sent = [
            event["name"]
            for request in self.requests
            if request.url.path.endswith("/events")
            for event in json.loads(request.content)["events"]
        ]
        return sent + [event["name"] for event in client._http.analytics._queue]


def wait_until(condition: Callable[[], Any], timeout: float = 5.0) -> None:
    """等条件成立，超时即失败。"""
    deadline = time.monotonic() + timeout
    while not condition():
        assert time.monotonic() < deadline, "等待超时"
        time.sleep(0.002)


def settle(client: VerhubClient) -> None:
    """等后台线程把排队的工作与延迟都处理完。"""
    surveys = client._http._surveys
    wait_until(lambda: surveys._thread is None and not surveys._jobs)


@pytest.fixture
def make_client():
    """造接到假后端上的同步客户端，用例结束自动关闭。"""
    opened: List[Any] = []

    def factory(backend: Any, storage: Any = None, **kwargs: Any) -> VerhubClient:
        http_client = httpx.Client(transport=httpx.MockTransport(backend))
        analytics = {
            "storage": storage or MemoryStorage(),
            "flush_interval": 3600.0,
            **kwargs.pop("analytics", {}),
        }
        kwargs.setdefault("retries", 0)
        client = VerhubClient(
            BASE_URL,
            kwargs.pop("project_key", "demo"),
            http_client=http_client,
            analytics=analytics,
            **kwargs,
        )
        opened.append((client, http_client))
        return client

    yield factory
    for client, http_client in opened:
        client.close()
        http_client.close()


def stored(client: Any, key: str) -> Any:
    """读本地存储里的一个键。"""
    queue = client._http.analytics
    raw = queue._storage.read(queue._prefix + key)
    return None if raw is None else json.loads(raw)


def hammer(*writers: Callable[[int], Any]) -> None:
    """每个写入函数各占一个线程，同时起跑，各调用 50 次。"""
    barrier = threading.Barrier(len(writers))

    def run(write: Callable[[int], Any]) -> None:
        barrier.wait(5)
        for i in range(50):
            write(i)

    threads = [threading.Thread(target=run, args=(write,)) for write in writers]
    for thread in threads:
        thread.start()
    for thread in threads:
        thread.join(30)


class Clock:
    """可拨动的时钟，同时替换墙钟与单调时钟。"""

    def __init__(self, monkeypatch: pytest.MonkeyPatch) -> None:
        self.offset = 0
        monkeypatch.setattr(_surveys, "_now", lambda: int(time.time()) + self.offset)
        monkeypatch.setattr(_surveys, "_monotonic", lambda: time.monotonic() + self.offset)


@pytest.fixture
def clock(monkeypatch: pytest.MonkeyPatch) -> Clock:
    """:return: 已接管调查模块时间的时钟"""
    return Clock(monkeypatch)


# ---- 规则 1：不用就没有任何动静 ----


def test_rule1_没用过调查就没有请求也没有写盘(make_client) -> None:
    backend = Backend(make_survey(kind="startup"))
    client = make_client(backend)
    client.public.track("a")
    client.public.flush()
    client.public.on_survey(None)
    client.public.reset_identity()

    assert backend.lists == []
    assert client._http._surveys is None
    assert all(stored(client, key) is None for key in SURVEY_KEYS)


# ---- 规则 2：采集未激活 ----


@pytest.mark.parametrize("options", [{"enabled": False}, {"require_consent": True}])
def test_rule2_未激活时不请求不展示(make_client, options: Dict[str, Any]) -> None:
    backend = Backend(make_survey(kind="startup"))
    client = make_client(backend, analytics=options)
    shown: List[Any] = []
    client.public.on_survey(shown.append)
    client.public.track("a")

    assert client.public.get_survey("key-s1") is None
    assert backend.requests == [] and shown == []


def test_rule2_同意后自动补上拉取与启动触发(make_client) -> None:
    backend = Backend(make_survey(kind="startup"))
    client = make_client(backend, analytics={"require_consent": True})
    shown: List[Any] = []
    client.public.on_survey(shown.append)
    client.public.grant_consent()

    wait_until(lambda: shown)
    assert len(backend.lists) == 1


def test_rule2_退出后提交是空操作_重新加入后恢复(make_client) -> None:
    backend = Backend(make_survey(kind="event", event="buy"))
    client = make_client(backend)
    shown: List[Any] = []
    survey = client.public.get_survey("key-s1")
    client.public.on_survey(shown.append)
    settle(client)
    client.public.opt_out()
    survey.submit({"q1": "x"})
    survey.dismiss()
    assert backend.submits == []

    client.public.opt_in()
    settle(client)
    client.public.track("buy")
    wait_until(lambda: shown)


# ---- 规则 3：缓存 ----


def test_rule3_缓存落盘并被下一个进程复用(make_client) -> None:
    storage = MemoryStorage()
    backend = Backend(make_survey())
    assert make_client(backend, storage).public.get_survey("key-s1") is not None
    assert make_client(backend, storage).public.get_survey("key-s1") is not None
    assert len(backend.lists) == 1


@pytest.mark.parametrize(("ttl", "expected"), [(1, 60), (600, 600), (10**9, 86400)])
def test_rule3_有效期钳到区间内(make_client, clock: Clock, ttl: int, expected: int) -> None:
    backend = Backend(make_survey(), ttl=ttl)
    client = make_client(backend)
    client.public.get_survey("key-s1")
    clock.offset = expected - 5
    client.public.get_survey("key-s1")
    assert len(backend.lists) == 1
    clock.offset = expected + 1
    client.public.get_survey("key-s1")
    assert len(backend.lists) == 2


def test_rule3_上下文变化即重拉_省略的选项沿用上次(make_client) -> None:
    backend = Backend(make_survey())
    client = make_client(backend, app_identifier="MyApp/1.2", platform="linux")
    get = client.public.get_survey
    get("key-s1")
    get("key-s1", locale="zh-CN")
    get("key-s1")
    assert len(backend.lists) == 2
    get("key-s1", version="2.0")
    client.set_platform("macos")
    get("key-s1")
    client.public.reset_identity()
    get("key-s1")

    params = [dict(r.url.params) for r in backend.lists]
    assert [p.get("version") for p in params] == ["1.2", "1.2", "2.0", "2.0", "2.0"]
    assert [p.get("locale") for p in params] == [None] + ["zh-CN"] * 4
    assert [r.headers["x-verhub-platform"] for r in backend.lists][-2:] == ["macos", "macos"]
    assert params[-1]["distinct_id"] != params[-2]["distinct_id"]


# ---- 规则 4：何时拉、失败怎么办 ----


def test_rule4_没注册时_track_不拉_注册后过期才拉(make_client, clock: Clock) -> None:
    backend = Backend(make_survey(), ttl=60)
    client = make_client(backend)
    client.public.get_survey("key-s1")
    clock.offset = 100
    client.public.track("a")
    assert len(backend.lists) == 1

    client.public.on_survey(lambda survey: None)
    settle(client)
    assert len(backend.lists) == 2
    client.public.track("a")
    settle(client)
    assert len(backend.lists) == 2
    clock.offset = 200
    client.public.track("a")
    settle(client)
    assert len(backend.lists) == 3


def test_rule4_并发共用一个在途请求(make_client) -> None:
    backend = Backend(make_survey())
    backend.gate.clear()
    client = make_client(backend)
    client.public.on_survey(lambda survey: None)
    results: List[Any] = []
    threads = [
        threading.Thread(target=lambda: results.append(client.public.get_survey("key-s1")))
        for _ in range(4)
    ]
    for thread in threads:
        thread.start()
    wait_until(lambda: backend.lists)
    backend.gate.set()
    for thread in threads:
        thread.join(5)
    assert len(backend.lists) == 1
    assert [survey.key for survey in results] == ["key-s1"] * 4


def test_rule4_失败后静默六十秒_不抛错(make_client, clock: Clock) -> None:
    backend = Backend(make_survey())
    backend.list_status = 500
    client = make_client(backend)
    assert client.public.get_survey("key-s1") is None
    assert client.public.get_survey("key-s1") is None
    assert len(backend.lists) == 1

    backend.list_status = 200
    clock.offset = 61
    assert client.public.get_survey("key-s1") is not None
    assert len(backend.lists) == 2


def test_rule4_失败时用旧缓存(make_client, clock: Clock) -> None:
    backend = Backend(make_survey(), ttl=60)
    client = make_client(backend)
    client.public.get_survey("key-s1")
    backend.offline = True
    clock.offset = 100
    assert client.public.get_survey("key-s1") is not None
    assert len(backend.lists) == 2


@pytest.mark.parametrize("body", ["<html>", {"data": None}, {"data": [{"id": 1}, None]}])
def test_rule4_响应格式不对不抛错(make_client, body: Any) -> None:
    client = make_client(lambda request: httpx.Response(200, json=body))
    assert client.public.get_survey("key-s1") is None


@pytest.mark.parametrize("body", ["<html>", [], {"data": None}, {"items": []}])
def test_rule4_响应格式不对按失败处理_保留旧缓存与计数(
    make_client, clock: Clock, body: Any
) -> None:
    backend = Backend(make_survey(kind="event", event="buy", count=5), ttl=60)
    client = make_client(backend)
    client.public.on_survey(lambda survey: None)
    client.public.track("buy")
    settle(client)
    cache = stored(client, "survey_cache")

    backend.list_body = body
    clock.offset = 61
    assert client.public.get_survey("key-s1") is not None
    assert stored(client, "survey_cache") == cache
    assert stored(client, "survey_state")["counts"] == {"s1": 1}
    client.public.get_survey("key-s1")
    assert len(backend.lists) == 2

    backend.list_body = None
    clock.offset = 122
    client.public.get_survey("key-s1")
    assert len(backend.lists) == 3


# ---- 规则 5：启动触发 ----


def test_rule5_启动触发每个进程只匹配一次(make_client) -> None:
    storage = MemoryStorage()
    backend = Backend(make_survey("s1", "startup"), make_survey("s2", "startup"))
    client = make_client(backend, storage)
    shown: List[str] = []

    def handler(survey: Any) -> None:
        shown.append(survey.id)

    client.public.on_survey(handler)
    settle(client)
    client.public.on_survey(handler)
    settle(client)
    assert shown == ["s1"]

    restarted = make_client(backend, storage)
    restarted.public.on_survey(handler)
    settle(restarted)
    assert shown == ["s1", "s2"]


def test_rule5_拉取失败不消耗启动触发(make_client, clock: Clock) -> None:
    backend = Backend(make_survey(kind="startup"))
    backend.list_status = 503
    client = make_client(backend)
    shown: List[Any] = []
    client.public.on_survey(shown.append)
    settle(client)
    assert shown == []
    backend.list_status = 200
    clock.offset = 61
    client.public.track("anything")
    wait_until(lambda: shown)


def test_rule5_由_get_survey_恢复清单时也匹配启动触发(make_client, clock: Clock) -> None:
    backend = Backend(make_survey("s1", "startup"), make_survey("s2", "startup"))
    backend.list_status = 503
    client = make_client(backend)
    shown: List[str] = []
    client.public.on_survey(lambda survey: shown.append(survey.id))
    settle(client)

    backend.list_status = 200
    clock.offset = 61
    client.public.get_survey("key-s1")
    wait_until(lambda: shown)
    client.public.get_survey("key-s1")
    settle(client)
    assert shown == ["s1"]


# ---- 规则 6：事件触发 ----


def test_rule6_归一化事件名并累计次数_跨重启(make_client) -> None:
    storage = MemoryStorage()
    backend = Backend(make_survey(kind="event", event="buy", count=3))
    shown: List[Any] = []
    first = make_client(backend, storage)
    first.public.on_survey(shown.append)
    first.public.track("  BUY ")
    first.public.track("buy")
    first.public.track("other")
    settle(first)
    assert shown == []
    assert stored(first, "survey_state")["counts"] == {"s1": 2}

    second = make_client(backend, storage)
    second.public.on_survey(shown.append)
    second.public.track("buy")
    wait_until(lambda: shown)


@pytest.mark.parametrize(
    ("properties", "matched"),
    [
        ({"plan": "pro", "n": 1, "trial": True}, True),
        ({"plan": "pro", "n": 1.0, "trial": True, "extra": 0}, True),
        ({"plan": "pro", "n": 1}, False),
        ({"plan": "pro", "n": True, "trial": True}, False),
        ({"plan": "pro", "n": 1, "trial": 1}, False),
        ({"plan": "pro", "n": "1", "trial": True}, False),
        (None, False),
    ],
)
def test_rule6_属性条件同类型等值(make_client, properties: Any, matched: bool) -> None:
    conditions = {"plan": "pro", "n": 1, "trial": True}
    backend = Backend(make_survey(kind="event", event="buy", properties=conditions))
    client = make_client(backend)
    shown: List[Any] = []
    client.public.on_survey(shown.append)
    client.public.track("buy", properties)
    settle(client)
    assert bool(shown) is matched


def test_rule6_加载期间的事件补匹配且_track_不等网络(make_client) -> None:
    backend = Backend(make_survey(kind="event", event="buy", count=2))
    backend.gate.clear()
    client = make_client(backend)
    shown: List[Any] = []
    client.public.on_survey(shown.append)
    wait_until(lambda: backend.lists)
    client.public.track("buy")
    client.public.track("buy")
    # 闸门仍关着，走到这里即说明 track 没有等清单。
    assert shown == []
    backend.gate.set()
    wait_until(lambda: shown)


# ---- 规则 7：展示判定 ----


def test_rule7_同时命中只取第一条_冷却中保留计数(make_client, clock: Clock) -> None:
    backend = Backend(
        make_survey("s1", "event", event="buy"),
        make_survey("s2", "event", event="buy", count=2),
        cooldown=1000,
    )
    client = make_client(backend)
    shown: List[str] = []
    client.public.on_survey(lambda survey: shown.append(survey.id))
    for _ in range(3):
        client.public.track("buy")
        settle(client)
    assert shown == ["s1"]
    assert stored(client, "survey_state")["counts"]["s2"] == 3

    clock.offset = 1001
    client.public.track("buy")
    wait_until(lambda: shown == ["s1", "s2"])


def test_rule7_时钟回拨视为已过冷却(make_client, clock: Clock) -> None:
    backend = Backend(
        make_survey("s1", "event", event="a"),
        make_survey("s2", "event", event="b"),
        cooldown=1000,
        ttl=86400,
    )
    client = make_client(backend)
    shown: List[str] = []
    client.public.on_survey(lambda survey: shown.append(survey.id))
    client.public.track("a")
    settle(client)
    client.public.track("b")
    settle(client)
    assert shown == ["s1"]

    clock.offset = -100
    client.public.track("b")
    settle(client)
    assert shown == ["s1", "s2"]


def test_rule7_等待延迟期间不排第二条_先落盘再回调(make_client) -> None:
    backend = Backend(
        make_survey("s1", "event", event="a", delay_seconds=0.2),
        make_survey("s2", "event", event="b"),
    )
    client = make_client(backend)
    seen: List[Any] = []

    def handler(survey: Any) -> None:
        seen.append((survey.id, stored(client, "survey_state"), backend.events(client)))

    client.public.on_survey(handler)
    client.public.track("a")
    client.public.track("b")
    wait_until(lambda: (stored(client, "survey_state") or {}).get("counts") == {"s1": 1, "s2": 1})
    assert seen == []
    settle(client)
    assert len(seen) == 1
    survey_id, state, events = seen[0]
    assert survey_id == "s1"
    assert state["shown"] == ["s1"] and state["last_shown_at"] is not None
    assert events.count("survey_shown") == 1


@pytest.mark.parametrize("action", ["off", "opt_out", "dismiss", "other_process"])
def test_rule7_延迟结束后再判定一次(make_client, action: str) -> None:
    backend = Backend(make_survey(kind="startup", delay_seconds=0.2))
    client = make_client(backend)
    shown: List[Any] = []
    client.public.on_survey(shown.append)
    wait_until(lambda: client._http._surveys._pending is not None)
    if action == "off":
        client.public.on_survey(None)
    elif action == "opt_out":
        client.public.opt_out()
    elif action == "dismiss":
        client.public.get_survey("key-s1").dismiss()
    else:
        queue = client._http.analytics
        state = {"shown": ["s1"], "closed": [], "counts": {}, "last_shown_at": 1}
        queue._storage.write(queue._prefix + "survey_state", json.dumps(state))
    settle(client)
    assert shown == []


# ---- 规则 8：每条最多自动展示一次 ----


def test_rule8_只自动展示一次_handler_抛错只记日志(make_client, caplog) -> None:
    backend = Backend(make_survey("s1", "event", event="a"), make_survey("s2", "event", event="b"))
    client = make_client(backend)
    calls: List[str] = []

    def handler(survey: Any) -> None:
        calls.append(survey.id)
        raise SystemExit("炸了")

    client.public.on_survey(handler)
    for name in ("a", "a", "b"):
        client.public.track(name)
        settle(client)
    assert calls == ["s1", "s2"]
    assert "handler" in caplog.text


# ---- 规则 9：主动入口 ----


def test_rule9_不受触发类型冷却与已展示限制(make_client) -> None:
    backend = Backend(
        make_survey("s1", "startup"), make_survey("s2", "event", event="x"), cooldown=9999
    )
    client = make_client(backend)
    shown: List[Any] = []
    client.public.on_survey(shown.append)
    settle(client)
    assert [s.id for s in shown] == ["s1"]
    assert client.public.get_survey("key-s1") is not None
    survey = client.public.get_survey("key-s2")
    assert client.public.get_survey("没有这条") is None
    # 取到本身不算展示。
    assert backend.events(client).count("survey_shown") == 1

    survey.dismiss()
    assert backend.events(client).count("survey_shown") == 2
    assert client.public.get_survey("key-s2") is None


def test_rule9_key_去空白并忽略大小写(make_client) -> None:
    client = make_client(Backend(make_survey()))
    assert client.public.get_survey("  KEY-S1 ").id == "s1"


def test_rule9_改动返回的题目不影响缓存(make_client) -> None:
    client = make_client(Backend(make_survey()))
    client.public.get_survey("key-s1").questions.clear()
    assert len(client.public.get_survey("key-s1").questions) == 1


# ---- 规则 10：事件 ----


def test_rule10_事件各报一次带属性且不参与匹配(make_client) -> None:
    backend = Backend(
        make_survey("s1", "startup"), make_survey("s2", "event", event="survey_shown")
    )
    client = make_client(backend)
    shown: List[Any] = []
    client.public.on_survey(shown.append)
    settle(client)
    shown[0].submit({"q1": "好"})
    shown[0].submit({"q1": "好"})
    shown[0].dismiss()
    settle(client)

    assert [s.id for s in shown] == ["s1"]
    assert backend.events(client) == ["survey_shown", "survey_submitted"]
    event = client._http.analytics._queue[-1]
    assert event["properties"] == {"survey_id": "s1", "survey_key": "key-s1"}
    assert len(backend.submits) == 1


def test_rule10_重复关闭只报一次(make_client) -> None:
    backend = Backend(make_survey())
    client = make_client(backend)
    survey = client.public.get_survey("key-s1")
    survey.dismiss()
    survey.dismiss()
    assert backend.events(client) == ["survey_shown", "survey_dismissed"]


# ---- submit 的结果处理 ----


def test_提交体带标识版本与语言(make_client) -> None:
    backend = Backend(make_survey())
    client = make_client(backend, app_identifier="MyApp/1.2")
    client.public.get_survey("key-s1", locale="zh-CN").submit({"q1": "好"})
    assert backend.submits == [
        {
            "distinct_id": client.public.distinct_id,
            "answers": {"q1": "好"},
            "app_version": "1.2",
            "locale": "zh-CN",
        }
    ]


@pytest.mark.parametrize(
    ("identifier", "expected"), [("MyApp/1.2", "1.2"), ("MyApp", "9.9"), (None, "9.9")]
)
def test_提交的版本优先取应用标识(make_client, identifier: Optional[str], expected: str) -> None:
    backend = Backend(make_survey())
    client = make_client(backend, app_identifier=identifier)
    client.public.get_survey("key-s1", version="9.9").submit({"q1": "好"})
    assert backend.submits[0]["app_version"] == expected


@pytest.mark.parametrize("body", ["<html>", [], 1])
def test_提交响应不是对象时转待发(make_client, body: Any) -> None:
    backend = Backend(make_survey())
    backend.submit_body = body
    client = make_client(backend)
    client.public.get_survey("key-s1").submit({"q1": "好"})
    assert len(stored(client, "survey_outbox")) == 1
    client.public.flush()
    assert len(stored(client, "survey_outbox")) == 1

    backend.submit_body = None
    client.public.flush()
    assert stored(client, "survey_outbox") is None


def test_答案不合法抛错后可重试(make_client) -> None:
    backend = Backend(make_survey())
    backend.submit_status = 400
    client = make_client(backend)
    survey = client.public.get_survey("key-s1")
    with pytest.raises(VerhubApiError) as caught:
        survey.submit({"q1": 1})
    assert caught.value.status == 400
    assert backend.events(client) == ["survey_shown"]
    backend.submit_status = 200
    survey.submit({"q1": "好"})
    assert backend.events(client) == ["survey_shown", "survey_submitted"]


@pytest.mark.parametrize("reason", ["rejected", "404"])
def test_服务端不收也正常返回且不补发(make_client, reason: str) -> None:
    backend = Backend(make_survey())
    backend.accepted = reason != "rejected"
    backend.submit_status = 404 if reason == "404" else 200
    client = make_client(backend)
    client.public.get_survey("key-s1").submit({"q1": "好"})
    assert stored(client, "survey_outbox") is None
    assert client.public.get_survey("key-s1") is None


def test_提交途中的关闭不算关闭_被拒后补记(make_client) -> None:
    backend = Backend(make_survey("s1"), make_survey("s2"))
    client = make_client(backend)
    survey = client.public.get_survey("key-s1")
    backend.on_submit = survey.dismiss
    survey.submit({"q1": "好"})
    assert backend.events(client) == ["survey_shown", "survey_submitted"]

    other = client.public.get_survey("key-s2")
    backend.on_submit = other.dismiss
    backend.submit_status = 400
    with pytest.raises(VerhubApiError):
        other.submit({"q1": 1})
    assert backend.events(client)[-1] == "survey_dismissed"


def test_先关闭后提交不丢答卷(make_client) -> None:
    """GUI 把 submit 交给后台线程时，关窗触发的 dismiss 可能先到。"""
    backend = Backend(make_survey())
    client = make_client(backend)
    survey = client.public.get_survey("key-s1")
    survey.dismiss()
    survey.submit({"q1": "好"})
    survey.submit({"q1": "好"})
    assert len(backend.submits) == 1
    assert backend.events(client) == ["survey_shown", "survey_dismissed", "survey_submitted"]


def test_并发重复提交只发一次(make_client) -> None:
    backend = Backend(make_survey())
    backend.on_submit = lambda: time.sleep(0.05)
    client = make_client(backend)
    survey = client.public.get_survey("key-s1")
    threads = [threading.Thread(target=survey.submit, args=({"q1": "好"},)) for _ in range(3)]
    for thread in threads:
        thread.start()
    for thread in threads:
        thread.join(5)
    assert len(backend.submits) == 1


# ---- 规则 11：本地状态与补发 ----


@pytest.mark.parametrize("status", [0, 408, 429, 500, 503])
def test_rule11_暂时失败转待发_flush_时补发(make_client, status: int) -> None:
    backend = Backend(make_survey())
    backend.offline_submit = status == 0
    backend.submit_status = status or 200
    client = make_client(backend)
    survey = client.public.get_survey("key-s1")
    survey.submit({"q1": "好"})
    survey.submit({"q1": "好"})
    assert len(stored(client, "survey_outbox")) == 1
    assert backend.events(client) == ["survey_shown", "survey_submitted"]
    assert client.public.get_survey("key-s1") is None

    backend.offline_submit, backend.submit_status = False, 200
    client.public.flush()
    assert stored(client, "survey_outbox") is None
    assert len(backend.submits) == 2 and backend.submits[0] == backend.submits[1]
    assert backend.events(client).count("survey_submitted") == 1


def test_rule11_下个进程注册时补发_清单仍有效也补(make_client) -> None:
    storage = MemoryStorage()
    backend = Backend(make_survey())
    backend.offline_submit = True
    make_client(backend, storage).public.get_survey("key-s1").submit({"q1": "好"})
    backend.offline_submit = False
    second = make_client(backend, storage)
    second.public.on_survey(lambda survey: None)
    settle(second)
    assert stored(second, "survey_outbox") is None
    assert len(backend.submits) == 2 and len(backend.lists) == 1


def test_rule11_拉清单时补发(make_client) -> None:
    backend = Backend(make_survey())
    backend.offline_submit = True
    client = make_client(backend)
    client.public.get_survey("key-s1").submit({"q1": "好"})
    backend.offline_submit = False
    client.public.get_survey("key-s1", locale="en")
    assert stored(client, "survey_outbox") is None


def test_rule11_补发遇_4xx_丢弃并继续(make_client) -> None:
    backend = Backend(make_survey("s1"), make_survey("s2"))
    backend.offline_submit = True
    client = make_client(backend)
    for key in ("key-s1", "key-s2"):
        client.public.get_survey(key).submit({"q1": "好"})
    backend.offline_submit, backend.submit_status = False, 400
    client.public.flush()
    assert stored(client, "survey_outbox") is None
    assert len(backend.submits) == 4


def test_rule11_待发上限二十条丢最旧(make_client) -> None:
    backend = Backend(*[make_survey(f"s{i}") for i in range(22)])
    backend.offline_submit = True
    client = make_client(backend)
    for i in range(22):
        client.public.get_survey(f"key-s{i}").submit({"q1": "好"})
    kept = [entry["survey_id"] for entry in stored(client, "survey_outbox")]
    assert kept == [f"s{i}" for i in range(2, 22)]


def test_rule11_清理计数保留历史并截断(make_client) -> None:
    storage = MemoryStorage()
    client = make_client(Backend(make_survey("s1")), storage)
    prefix = client._http.analytics._prefix
    old = [f"old{i}" for i in range(205)]
    state = {"shown": old, "closed": old, "counts": {"s1": 1, "gone": 4}, "last_shown_at": 5}
    storage.write(prefix + "survey_state", json.dumps(state))
    client.public.get_survey("key-s1")
    after = stored(client, "survey_state")
    assert after["counts"] == {"s1": 1}
    assert after["shown"] == old[-200:] and after["closed"] == old[-200:]
    assert after["last_shown_at"] == 5


@pytest.mark.parametrize("raw", ["{", "[]", '{"shown": 1, "counts": [], "last_shown_at": "x"}'])
def test_rule11_本地内容损坏时当作空(make_client, raw: str) -> None:
    storage = MemoryStorage()
    client = make_client(Backend(make_survey(kind="startup")), storage)
    for key in SURVEY_KEYS:
        storage.write(client._http.analytics._prefix + key, raw)
    shown: List[Any] = []
    client.public.on_survey(shown.append)
    wait_until(lambda: shown)


def test_rule11_存储写不进去时本进程内仍记得(make_client) -> None:
    class Broken(MemoryStorage):
        def write(self, key: str, value: str) -> None:
            if "survey_" in key:
                raise OSError("只读")
            super().write(key, value)

    client = make_client(Backend(make_survey(kind="event", event="a")), Broken())
    shown: List[Any] = []
    client.public.on_survey(shown.append)
    for _ in range(2):
        client.public.track("a")
        settle(client)
    assert len(shown) == 1


# ---- 规则 12：退出与重置 ----


@pytest.mark.parametrize("method", ["opt_out", "revoke_consent"])
@pytest.mark.parametrize("used", [True, False])
def test_rule12_退出删除三个键(make_client, method: str, used: bool) -> None:
    storage = MemoryStorage()
    backend = Backend(make_survey())
    backend.offline_submit = True
    client = make_client(backend, storage)
    client.public.get_survey("key-s1").submit({"q1": "好"})
    assert all(stored(client, key) is not None for key in SURVEY_KEYS)
    # 本进程没用过调查时，上个进程留下的数据同样要删。
    target = client if used else make_client(backend, storage)
    getattr(target.public, method)()
    assert all(stored(target, key) is None for key in SURVEY_KEYS)


def test_rule12_退出发生在提交途中时不再写回(make_client) -> None:
    backend = Backend(make_survey())
    client = make_client(backend)
    survey = client.public.get_survey("key-s1")
    backend.offline_submit = True
    backend.on_submit = client.public.opt_out
    survey.submit({"q1": "好"})
    assert all(stored(client, key) is None for key in SURVEY_KEYS)


def test_rule12_退出发生在拉取途中时不再写回(make_client) -> None:
    backend = Backend(make_survey(kind="startup"))
    backend.gate.clear()
    client = make_client(backend)
    shown: List[Any] = []
    client.public.on_survey(shown.append)
    wait_until(lambda: backend.lists)
    client.public.opt_out()
    backend.gate.set()
    settle(client)
    assert shown == []
    assert all(stored(client, key) is None for key in SURVEY_KEYS)


def test_rule12_重置标识只清缓存与待发(make_client) -> None:
    backend = Backend(make_survey())
    backend.offline_submit = True
    client = make_client(backend)
    client.public.get_survey("key-s1").submit({"q1": "好"})
    client.public.reset_identity()
    assert stored(client, "survey_cache") is None and stored(client, "survey_outbox") is None
    assert stored(client, "survey_state")["closed"] == ["s1"]


@pytest.mark.parametrize("persistence", ["device", "session", "none"])
@pytest.mark.parametrize("explicit", [False, True])
def test_删除当前标识的数据后清掉待发答卷(make_client, persistence: str, explicit: bool) -> None:
    backend = Backend(make_survey())
    backend.offline_submit = True
    client = make_client(backend, analytics={"persistence": persistence})
    client.public.get_survey("key-s1").submit({"q1": "好"})
    scope = client._http._surveys._scope
    assert len(scope.outbox()) == 1

    client.public.delete_my_data("其他标识")
    assert len(scope.outbox()) == 1
    backend.delete_status = 500
    with pytest.raises(VerhubApiError):
        client.public.delete_my_data()
    assert len(scope.outbox()) == 1

    backend.delete_status = 200
    client.public.delete_my_data(*([client.public.distinct_id] if explicit else []))
    assert scope.outbox() == []


def test_删除数据也清掉上个进程留下的待发答卷(make_client) -> None:
    storage = MemoryStorage()
    backend = Backend(make_survey())
    backend.offline_submit = True
    make_client(backend, storage).public.get_survey("key-s1").submit({"q1": "好"})
    second = make_client(backend, storage)
    second.public.delete_my_data()
    assert second._http._surveys is None
    assert stored(second, "survey_outbox") is None


def test_删除其他标识的数据不生成本机标识(make_client) -> None:
    client = make_client(Backend())
    client.public.delete_my_data("其他标识")
    queue = client._http.analytics
    assert queue._storage.read(queue._prefix + "distinct_id") is None


def test_删除数据时等补发结束且期间不补发(make_client) -> None:
    backend = Backend(make_survey("s1"), make_survey("s2"))
    backend.offline_submit = True
    client = make_client(backend)
    for key in ("key-s1", "key-s2"):
        client.public.get_survey(key).submit({"q1": "好"})
    surveys = client._http._surveys
    before = len(backend.submits)

    started, finish = threading.Event(), threading.Event()

    def hold() -> None:
        started.set()
        assert finish.wait(5)

    backend.offline_submit = False
    backend.on_submit = hold
    resending = threading.Thread(target=surveys.resend)
    resending.start()
    assert started.wait(5)
    deleting = threading.Thread(target=client.public.delete_my_data)
    deleting.start()
    time.sleep(0.05)
    assert not any(r.method == "DELETE" for r in backend.requests)
    finish.set()
    resending.join(5)
    deleting.join(5)
    assert len(backend.submits) == before + 1
    assert any(r.method == "DELETE" for r in backend.requests)
    assert surveys._scope.outbox() == []

    with surveys.pause_resend():
        surveys._scope.save_outbox([{"project_key": "demo", "survey_id": "x", "body": {}}])
        surveys.resend()
        assert len(backend.submits) == before + 1


def test_async_删除数据时等补发结束且期间不补发() -> None:
    async def scenario() -> None:
        backend = Backend(make_survey("s1"), make_survey("s2"))
        backend.offline_submit = True
        order: List[str] = []
        finish, release = asyncio.Event(), asyncio.Event()

        async def handle(request: httpx.Request) -> httpx.Response:
            if request.method == "DELETE":
                order.append("delete")
                await release.wait()
            elif request.url.path.endswith("/responses") and not backend.offline_submit:
                order.append("submit")
                await finish.wait()
            return await backend.handle_async(request)

        client = AsyncVerhubClient(
            BASE_URL,
            "demo",
            retries=0,
            http_client=httpx.AsyncClient(transport=httpx.MockTransport(handle)),
            analytics={"storage": MemoryStorage(), "flush_interval": 3600.0},
        )
        async with client:
            for key in ("key-s1", "key-s2"):
                await (await client.public.get_survey(key)).submit({"q1": "好"})
            backend.offline_submit = False
            resending = asyncio.ensure_future(client._http._surveys.resend())
            await until(lambda: order)
            deleting = asyncio.ensure_future(client.public.delete_my_data())
            await asyncio.sleep(0.05)
            assert order == ["submit"]
            finish.set()
            await resending
            await until(lambda: len(order) == 2)
            await client._http._surveys.resend()
            assert order == ["submit", "delete"]
            release.set()
            await deleting
            assert stored(client, "survey_outbox") is None

    asyncio.run(scenario())


def test_提交响应没有accepted时待补发(make_client) -> None:
    backend = Backend(make_survey())
    backend.submit_body = {}
    client = make_client(backend)
    client.public.get_survey("key-s1").submit({"q1": "好"})
    assert len(client._http._surveys._scope.outbox()) == 1


# ---- 规则 13：非设备级持久化与多实例 ----


@pytest.mark.parametrize("persistence", ["session", "none"])
def test_rule13_状态只在内存里(make_client, persistence: str) -> None:
    backend = Backend(make_survey(kind="event", event="a", count=2))
    client = make_client(backend, analytics={"persistence": persistence})
    shown: List[Any] = []
    client.public.on_survey(shown.append)
    for _ in range(4):
        client.public.track("a")
        settle(client)
    assert len(shown) == 1 and len(backend.lists) == 1
    assert all(stored(client, key) is None for key in SURVEY_KEYS)


def test_rule13_两个客户端共用存储不重复弹(make_client) -> None:
    storage = MemoryStorage()
    backend = Backend(make_survey(kind="event", event="a"))
    shown: List[Any] = []
    clients = [make_client(backend, storage) for _ in range(2)]
    for client in clients:
        client.public.on_survey(shown.append)
        settle(client)
    for client in clients:
        client.public.track("a")
        settle(client)
    assert len(shown) == 1


# ---- 规则 14：换绑 ----


@pytest.mark.parametrize("namespace", [None, "shared"])
def test_rule14_换绑后保留_handler_并重拉(make_client, namespace: Optional[str]) -> None:
    backend = Backend(make_survey("s1", "startup"))
    client = make_client(backend, analytics={"namespace": namespace} if namespace else {})
    shown: List[Any] = []
    client.public.on_survey(shown.append)
    settle(client)
    backend.surveys = [make_survey("s2", "startup")]
    client.set_project_key("other")
    wait_until(lambda: len(shown) == 2)
    assert backend.lists[-1].url.path.endswith("/public/other/surveys")

    # 换绑前取得的调查仍提交到原来的项目。
    shown[0].submit({"q1": "好"})
    assert "/public/demo/surveys/s1/" in backend.requests[-1].url.path


def test_rule14_换绑一圈回来后并发写盘不丢键(
    make_client, tmp_path: Any, monkeypatch: pytest.MonkeyPatch
) -> None:
    monkeypatch.setattr(_analytics, "_default_state_path", lambda name: tmp_path / f"{name}.json")
    client = make_client(Backend(make_survey()), analytics={"storage": None})
    client.public.get_survey("key-s1")
    client.set_project_key("other")
    client.set_project_key("demo")

    queue, store = client._http.analytics, client._http._surveys._scope.store
    distinct_id = client.public.distinct_id
    hammer(
        lambda i: queue._storage.write(queue._prefix + f"q{i}", str(i)),
        lambda i: store.write(f"s{i}", i),
    )
    assert queue._storage.read(queue._prefix + "distinct_id") == distinct_id
    for i in range(50):
        assert queue._storage.read(queue._prefix + f"q{i}") == str(i)
        assert store.read(f"s{i}") == i
    assert store._fallback == {}


def test_rule14_先注册后绑定项目(make_client) -> None:
    backend = Backend(make_survey(kind="startup"))
    client = make_client(backend, project_key=None)
    shown: List[Any] = []
    client.public.on_survey(shown.append)
    assert client.public.get_survey("key-s1") is None
    assert backend.requests == []
    client.set_project_key("demo")
    wait_until(lambda: shown)


# ---- 规则 15：不吊住进程 ----

EXIT_SCRIPT = """
import time
import httpx
from verhub_sdk import MemoryStorage, VerhubClient

trigger = {"type": "startup", "delay_seconds": 600}
survey = {"id": "s", "key": "k", "title": "t", "trigger": trigger, "questions": []}
body = {"ttl_seconds": 60, "cooldown_seconds": 0, "data": [survey]}
transport = httpx.MockTransport(lambda request: httpx.Response(200, json=body))
client = VerhubClient(
    "https://example.com/api/v1",
    "demo",
    http_client=httpx.Client(transport=transport),
    analytics={"storage": MemoryStorage()},
)
client.public.on_survey(print)
while client._http._surveys._pending is None:
    time.sleep(0.005)
print("armed")
"""


def test_rule15_等待延迟时进程照常退出() -> None:
    result = subprocess.run(
        [sys.executable, "-c", EXIT_SCRIPT], capture_output=True, text=True, timeout=30
    )
    assert result.returncode == 0, result.stderr
    assert result.stdout.strip() == "armed"


def test_rule15_后台线程是守护线程且空闲时结束(make_client) -> None:
    client = make_client(Backend(make_survey(kind="startup")))
    seen: List[threading.Thread] = []
    client.public.on_survey(lambda survey: seen.append(threading.current_thread()))
    wait_until(lambda: seen)
    assert seen[0].daemon and seen[0] is not threading.main_thread()
    seen[0].join(5)
    assert not seen[0].is_alive()


# ---- 规则 16：兼容 ----


def test_rule16_事件队列满批时_dismiss_不在当前线程发请求(make_client) -> None:
    client = make_client(Backend(make_survey()), analytics={"batch_size": 2})
    survey = client.public.get_survey("key-s1")
    queue = client._http.analytics
    original = queue._send
    senders: List[threading.Thread] = []

    def send(*args: Any) -> Any:
        senders.append(threading.current_thread())
        return original(*args)

    queue._send = send
    survey.dismiss()
    wait_until(lambda: senders)
    assert senders[0] is not threading.current_thread()


def test_关闭客户端后提交的答卷留待下次(make_client) -> None:
    client = make_client(Backend(make_survey()))
    survey = client.public.get_survey("key-s1")
    client.close()
    client._http.client.close()
    survey.submit({"q1": "好"})
    assert len(stored(client, "survey_outbox")) == 1
    assert client.public.get_survey("key-s1") is None


def test_handler_不可调用时报错(make_client) -> None:
    with pytest.raises(TypeError):
        make_client(Backend()).public.on_survey("x")


# ---- 异步客户端 ----


def make_async(backend: Backend, **analytics: Any) -> AsyncVerhubClient:
    """:return: 接到假后端上的异步客户端"""
    return AsyncVerhubClient(
        BASE_URL,
        "demo",
        retries=0,
        http_client=httpx.AsyncClient(transport=httpx.MockTransport(backend.handle_async)),
        analytics={"storage": MemoryStorage(), "flush_interval": 3600.0, **analytics},
    )


async def until(condition: Callable[[], Any]) -> None:
    """等条件成立，期间让出事件循环。"""

    async def poll() -> None:
        while not condition():
            await asyncio.sleep(0.002)

    await asyncio.wait_for(poll(), 5)


@pytest.mark.parametrize("is_async", [True, False])
def test_async_handler_在注册时的循环里执行(is_async: bool) -> None:
    async def scenario() -> None:
        backend = Backend(make_survey(kind="startup"))
        loops: List[Any] = []

        async def on_async(survey: Any) -> None:
            await survey.submit({"q1": "好"})
            loops.append(asyncio.get_running_loop())

        def on_sync(survey: Any) -> None:
            survey.dismiss()
            loops.append(asyncio.get_running_loop())

        async with make_async(backend) as client:
            client.public.on_survey(on_async if is_async else on_sync)
            await until(lambda: loops)
            assert loops == [asyncio.get_running_loop()]
            assert len(backend.submits) == (1 if is_async else 0)
            finished = "survey_submitted" if is_async else "survey_dismissed"
            assert backend.events(client) == ["survey_shown", finished]

    asyncio.run(scenario())


def test_async_循环外注册_首次调用时开始() -> None:
    backend = Backend(make_survey(kind="startup"))
    client = make_async(backend)
    shown: List[Any] = []
    client.public.on_survey(shown.append)
    assert backend.requests == []

    async def scenario() -> None:
        await client.public.track("a")
        await until(lambda: shown)
        await client.aclose()

    asyncio.run(scenario())


def test_async_加载期间的事件补匹配_track_不等网络() -> None:
    async def scenario() -> None:
        backend = Backend(make_survey(kind="event", event="buy", count=2, delay_seconds=0.02))
        backend.gate.clear()
        shown: List[Any] = []
        async with make_async(backend) as client:
            client.public.on_survey(shown.append)
            await client.public.track("buy")
            await client.public.track("buy")
            assert shown == []
            surveys = asyncio.gather(*[client.public.get_survey("key-s1") for _ in range(3)])
            await until(lambda: backend.lists)
            backend.gate.set()
            assert all(await surveys)
            assert len(backend.lists) == 1
            await until(lambda: shown)

    asyncio.run(scenario())


def test_async_取消一个等待者不影响其他人() -> None:
    async def scenario() -> None:
        backend = Backend(make_survey())
        backend.gate.clear()
        async with make_async(backend) as client:
            first = asyncio.ensure_future(client.public.get_survey("key-s1"))
            second = asyncio.ensure_future(client.public.get_survey("key-s1"))
            await until(lambda: backend.lists)
            first.cancel()
            backend.gate.set()
            assert await second is not None
            assert first.cancelled() and len(backend.lists) == 1

    asyncio.run(scenario())


def test_async_提交错误可重试_断网转待发_flush_补发() -> None:
    async def scenario() -> None:
        backend = Backend(make_survey())
        async with make_async(backend) as client:
            survey = await client.public.get_survey("key-s1")
            backend.submit_status = 400
            with pytest.raises(VerhubApiError):
                await survey.submit({"q1": 1})
            backend.submit_status, backend.offline_submit = 200, True
            await asyncio.gather(survey.submit({"q1": "好"}), survey.submit({"q1": "好"}))
            assert len(backend.submits) == 2
            assert len(stored(client, "survey_outbox")) == 1
            backend.offline_submit = False
            await client.public.flush()
            assert stored(client, "survey_outbox") is None
            assert await client.public.get_survey("key-s1") is None

    asyncio.run(scenario())


def test_async_由_get_survey_恢复时匹配启动触发_删除数据清掉待发(clock: Clock) -> None:
    async def scenario() -> None:
        backend = Backend(make_survey(kind="startup"))
        backend.list_status = 503
        backend.submit_body = []
        shown: List[Any] = []
        async with make_async(backend) as client:
            client.public.on_survey(shown.append)
            assert await client.public.get_survey("key-s1") is None
            backend.list_status = 200
            clock.offset = 61
            await client.public.get_survey(" KEY-S1 ")
            await until(lambda: shown)

            await shown[0].submit({"q1": "好"})
            assert len(stored(client, "survey_outbox")) == 1
            assert await client.public.delete_my_data() == {"deleted": 0}
            assert stored(client, "survey_outbox") is None

    asyncio.run(scenario())


def test_async_handler_抛错只记日志_其他线程同意也生效(caplog) -> None:
    async def scenario() -> None:
        backend = Backend(make_survey(kind="startup"))
        threads: List[Any] = []

        async def handler(survey: Any) -> None:
            threads.append(threading.current_thread())
            raise ValueError("炸了")

        async with make_async(backend, require_consent=True) as client:
            client.public.on_survey(handler)
            await client.public.track("a")
            assert backend.requests == []
            await asyncio.to_thread(client.public.grant_consent)
            await until(lambda: threads)
            assert threads == [threading.current_thread()]

    asyncio.run(scenario())
    assert "handler" in caplog.text


def test_async_退出取消等待_延迟不吊住循环() -> None:
    shown: List[Any] = []

    async def scenario() -> None:
        backend = Backend(make_survey(kind="startup", delay_seconds=0.05))
        async with make_async(backend) as client:
            client.public.on_survey(shown.append)
            await until(lambda: client._http._surveys._pending is not None)
            client.public.opt_out()
            await asyncio.sleep(0.08)
            assert shown == []

        slow = make_async(Backend(make_survey(kind="startup", delay_seconds=600)))
        slow.public.on_survey(shown.append)
        await until(lambda: slow._http._surveys._pending is not None)

    started = time.monotonic()
    asyncio.run(scenario())
    assert time.monotonic() - started < 10


def test_async_第二次_asyncio_run_仍可用() -> None:
    backend = Backend(make_survey(kind="event", event="a"))
    client = make_async(backend)
    shown: List[Any] = []
    client.public.on_survey(shown.append)

    async def first() -> None:
        await client.public.track("b")
        await until(lambda: backend.lists)

    async def second() -> None:
        await client.public.track("a")
        await until(lambda: shown)

    asyncio.run(first())
    asyncio.run(second())


# ---- 管理接口 ----


def test_admin_方法的路径与载荷(make_client) -> None:
    seen: List[Any] = []

    def backend(request: httpx.Request) -> httpx.Response:
        body = json.loads(request.content) if request.content else None
        path = request.url.raw_path.decode().split("/admin/projects/demo")[1]
        seen.append((request.method, path, body))
        return httpx.Response(200, json={})

    admin = make_client(backend, token="t").admin
    question = {"key": "q", "type": "rating", "title": "评分"}
    admin.list_surveys(status="active", search="x", limit=5)
    admin.get_survey("i")
    admin.create_survey(key="k", title="t", questions=[question], max_responses=None)
    admin.update_survey("i", status="paused", ends_at=None)
    admin.delete_survey("i")
    admin.duplicate_survey("i")
    admin.get_survey_results("i", country_code="CN", start_time=1)
    admin.list_survey_responses("i", platform="web", limit=1, offset=2)
    admin.update_project(survey_cooldown_days=0)

    created = {"key": "k", "title": "t", "questions": [question], "max_responses": None}
    assert seen == [
        ("GET", "/surveys?status=active&search=x&limit=5", None),
        ("GET", "/surveys/i", None),
        ("POST", "/surveys", created),
        ("PATCH", "/surveys/i", {"status": "paused", "ends_at": None}),
        ("DELETE", "/surveys/i", None),
        ("POST", "/surveys/i/duplicate", None),
        ("GET", "/surveys/i/results?country_code=CN&start_time=1", None),
        ("GET", "/surveys/i/responses?platform=web&limit=1&offset=2", None),
        ("PATCH", "", {"survey_cooldown_days": 0}),
    ]
