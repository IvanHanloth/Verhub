"""
快速调查：拉清单、匹配触发、决定展示、提交答卷。

入口是 ``client.public.on_survey()`` 与 ``client.public.get_survey()``；两者都没调用过
时，本模块不发请求也不写盘。

:class:`BaseSurveys` 存放同步与异步共用的状态与判定，不碰网络。
:class:`SyncSurveys` 用一个按需启动的守护线程跑后台工作，:class:`AsyncSurveys`
把后台工作挂到事件循环上。
"""

from __future__ import annotations

import asyncio
import contextlib
import copy
import inspect
import json
import logging
import threading
import time
from collections import deque
from typing import (
    TYPE_CHECKING,
    Any,
    AsyncIterator,
    Callable,
    Deque,
    Dict,
    Iterator,
    List,
    NamedTuple,
    Optional,
    Set,
    Tuple,
)

from ._analytics import SURVEY_KEYS, MemoryStorage
from .errors import VerhubApiError, VerhubConnectionError

if TYPE_CHECKING:
    from ._analytics import BaseEventQueue
    from ._http import BaseHttpClient
    from .models import SurveyQuestion

logger = logging.getLogger("verhub_sdk")

#: SDK 自动上报的调查事件，不参与触发匹配。
SURVEY_SHOWN = "survey_shown"
SURVEY_DISMISSED = "survey_dismissed"
SURVEY_SUBMITTED = "survey_submitted"
SURVEY_EVENTS = frozenset({SURVEY_SHOWN, SURVEY_DISMISSED, SURVEY_SUBMITTED})

#: 清单缓存时长的下限、上限与默认值（秒）。
MIN_TTL = 60
MAX_TTL = 86400
DEFAULT_TTL = 3600

#: 拉取失败后的静默时长（秒）。
FAILURE_BACKOFF = 60.0

#: 待补发答卷的条数上限，超出丢最旧的。
MAX_OUTBOX = 20

#: 已展示 / 已关闭记录的条数上限，超出丢最旧的。
MAX_HISTORY = 200

_CACHE, _STATE, _OUTBOX = SURVEY_KEYS

#: 提交结果的三种归类，含义见 :func:`_outcome`。
_DONE, _RETRY, _FATAL = "done", "retry", "fatal"


def _now() -> int:
    """当前 Unix 秒。"""
    return int(time.time())


def _monotonic() -> float:
    """单调时钟（秒）。"""
    return time.monotonic()


def _as_int(value: Any, default: int) -> int:
    """取非负整数；不是数字或为负时返回 ``default``。"""
    if isinstance(value, bool) or not isinstance(value, (int, float)) or value < 0:
        return default
    return int(value)


def _normalize(name: Any) -> str:
    """去首尾空白并转小写。"""
    return str(name).strip().lower()


def _same_value(expected: Any, actual: Any) -> bool:
    """同类型等值比较。整数与浮点数按数值比较，布尔不等同于数字。"""
    if isinstance(expected, bool) or isinstance(actual, bool):
        return isinstance(expected, bool) and isinstance(actual, bool) and expected == actual
    if isinstance(expected, (int, float)) and isinstance(actual, (int, float)):
        return expected == actual
    return type(expected) is type(actual) and expected == actual


def _properties_match(conditions: Any, properties: Dict[str, Any]) -> bool:
    """属性条件是否全部满足；没有条件视为满足，缺键视为不满足。"""
    if not isinstance(conditions, dict):
        return True
    return all(
        key in properties and _same_value(value, properties[key])
        for key, value in conditions.items()
    )


def _valid_surveys(items: Any) -> List[Dict[str, Any]]:
    """滤掉缺少 id 或 key 的条目。"""
    return [
        item
        for item in items
        if isinstance(item, dict)
        and isinstance(item.get("id"), str)
        and isinstance(item.get("key"), str)
    ]


def _trigger(item: Dict[str, Any]) -> Dict[str, Any]:
    """取调查的触发配置；缺失时为空字典。"""
    trigger = item.get("trigger")
    return trigger if isinstance(trigger, dict) else {}


def _event_matches(item: Dict[str, Any], event: str, properties: Dict[str, Any]) -> bool:
    """调查是否由该事件触发，且属性条件全部满足。"""
    trigger = _trigger(item)
    return (
        trigger.get("type") == "event"
        and _normalize(trigger.get("event")) == event
        and _properties_match(trigger.get("properties"), properties)
    )


def _same_entry(left: Dict[str, Any], right: Dict[str, Any]) -> bool:
    """两份待补发答卷是否属于同一条调查的同一个使用者。"""
    return left["survey_id"] == right["survey_id"] and left["body"].get("distinct_id") == right[
        "body"
    ].get("distinct_id")


def _outcome(result: Any, error: Optional[BaseException]) -> str:
    """
    把一次提交的结果归类。

    :param result: 响应体
    :param error: 请求抛出的异常
    :return: ``done`` 已有定论，含服务端不收（``accepted: false`` 与 404）/ ``retry`` 待补发 /
        ``fatal`` 抛给调用方
    """
    if error is None:
        accepted = result.get("accepted") if isinstance(result, dict) else None
        return _DONE if isinstance(accepted, bool) else _RETRY
    if isinstance(error, VerhubConnectionError):
        return _RETRY
    if isinstance(error, VerhubApiError):
        if error.status in (408, 429) or error.status >= 500:
            return _RETRY
        if error.status == 404:
            return _DONE
    return _FATAL


class _Context(NamedTuple):
    """清单适用的上下文，任一项不同即需重新拉取。"""

    project_key: str
    distinct_id: str
    version: Optional[str]
    locale: Optional[str]
    platform: Optional[str]


class _Listing(NamedTuple):
    """一份拉取到的清单。"""

    context: _Context
    fetched_at: int
    expires_at: int
    cooldown: int
    surveys: List[Dict[str, Any]]

    def fresh(self) -> bool:
        """是否仍在有效期内。"""
        return self.fetched_at <= _now() < self.expires_at


class _Pending(NamedTuple):
    """已命中、正在等待 ``delay_seconds`` 的调查。"""

    survey: Dict[str, Any]
    listing: _Listing
    due: float


class _Job(NamedTuple):
    """一件后台工作。``event`` 为 ``None`` 表示注册或激活后的首次检查。"""

    event: Optional[str]
    properties: Dict[str, Any]


class _Store:
    """带命名空间前缀的 JSON 读写。底层写入不生效时，本进程内以内存值为准。"""

    def __init__(self, storage: Any, prefix: str) -> None:
        self._storage = storage
        self._prefix = prefix
        self._fallback: Dict[str, Optional[str]] = {}

    def _read_raw(self, key: str) -> Optional[str]:
        try:
            return self._storage.read(self._prefix + key)
        except Exception as exc:  # noqa: BLE001
            logger.debug("verhub: 读取调查状态失败：%s", exc)
            return None

    def read(self, key: str) -> Any:
        """读一个键；不存在或内容损坏时返回 ``None``。"""
        raw = self._fallback[key] if key in self._fallback else self._read_raw(key)
        if not raw:
            return None
        try:
            return json.loads(raw)
        except ValueError:
            return None

    def write(self, key: str, value: Any) -> None:
        """写一个键，覆盖旧值。"""
        raw = json.dumps(value)
        try:
            self._storage.write(self._prefix + key, raw)
        except Exception as exc:  # noqa: BLE001
            logger.debug("verhub: 写入调查状态失败：%s", exc)
        self._verify(key, raw)

    def remove(self, key: str) -> None:
        """删一个键；不存在时静默返回。"""
        if key not in self._fallback and self._read_raw(key) is None:
            return
        try:
            self._storage.remove(self._prefix + key)
        except Exception as exc:  # noqa: BLE001
            logger.debug("verhub: 删除调查状态失败：%s", exc)
        self._verify(key, None)

    def _verify(self, key: str, expected: Optional[str]) -> None:
        if self._read_raw(key) == expected:
            self._fallback.pop(key, None)
        else:
            self._fallback[key] = expected


class _State:
    """``survey_state`` 的内容：已展示、已关闭、触发计数与上次自动展示时间。"""

    def __init__(self, raw: Any) -> None:
        data = raw if isinstance(raw, dict) else {}

        def ids(name: str) -> List[str]:
            value = data.get(name)
            return [i for i in value if isinstance(i, str)] if isinstance(value, list) else []

        counts = data.get("counts")
        last = data.get("last_shown_at")
        self.shown = ids("shown")
        self.closed = ids("closed")
        self.counts: Dict[str, int] = (
            {str(key): _as_int(value, 0) for key, value in counts.items()}
            if isinstance(counts, dict)
            else {}
        )
        self.last_shown_at: Optional[int] = (
            int(last) if isinstance(last, (int, float)) and not isinstance(last, bool) else None
        )

    def dump(self) -> Dict[str, Any]:
        """转成可写入本地的字典。"""
        return {
            "shown": self.shown[-MAX_HISTORY:],
            "closed": self.closed[-MAX_HISTORY:],
            "counts": self.counts,
            "last_shown_at": self.last_shown_at,
        }

    def finished(self, survey_id: str) -> bool:
        """该调查是否已展示或已关闭，即不再自动展示。"""
        return survey_id in self.shown or survey_id in self.closed

    def cooling(self, cooldown: int) -> bool:
        """是否仍在冷却中；当前时间早于上次展示时间时视为已过冷却。"""
        return self.last_shown_at is not None and 0 <= _now() - self.last_shown_at < cooldown


class _Scope:
    """一个绑定项目的调查状态。换绑后，先前取得的调查对象仍指向它原来的项目。"""

    def __init__(self, project_key: str, queue: "BaseEventQueue", store: _Store) -> None:
        self.project_key = project_key
        self.queue = queue
        self.store = store
        #: 启动触发是否已匹配过，每个进程一次。
        self.startup_done = False
        #: 本进程内提交成功（含待补发）的调查。
        self.submitted: Set[str] = set()
        #: 正在提交的调查。
        self.submitting: Set[str] = set()
        #: 提交途中收到关闭的调查，提交被拒时再记录关闭。
        self.closing: Set[str] = set()

    def state(self) -> _State:
        """从本地读出当前状态。"""
        return _State(self.store.read(_STATE))

    def save_state(self, state: _State) -> None:
        """把状态写回本地。"""
        self.store.write(_STATE, state.dump())

    def outbox(self) -> List[Dict[str, Any]]:
        """从本地读出待补发的答卷。"""
        raw = self.store.read(_OUTBOX)
        if not isinstance(raw, list):
            return []
        return [
            item
            for item in raw
            if isinstance(item, dict)
            and isinstance(item.get("project_key"), str)
            and isinstance(item.get("survey_id"), str)
            and isinstance(item.get("body"), dict)
        ]

    def save_outbox(self, entries: List[Dict[str, Any]]) -> None:
        """覆盖待补发的答卷；为空时删除该键。"""
        if entries:
            self.store.write(_OUTBOX, entries[-MAX_OUTBOX:])
        else:
            self.store.remove(_OUTBOX)


class BaseSurvey:
    """
    一条待展示的调查，由 SDK 创建。

    题目是普通字典，按 ``question["type"]`` 渲染；答案是 ``{题目 key: 值}``：

    - ``boolean``：``True`` / ``False``
    - ``rating``：``min`` 到 ``max`` 之间的整数
    - ``single_choice``：选项的 ``key``
    - ``multiple_choice``：选项 ``key`` 的列表
    - ``text``：字符串
    """

    def __init__(self, owner: Any, scope: _Scope, data: Dict[str, Any], context: _Context) -> None:
        """由 SDK 内部调用；业务代码从 ``on_survey`` / ``get_survey`` 取得实例。"""
        self._owner = owner
        self._scope = scope
        self._context = context
        #: 调查 id。
        self.id: str = data["id"]
        #: 调查标识，即 ``get_survey`` 的入参。
        self.key: str = data["key"]
        #: 标题。
        self.title: str = data.get("title") or ""
        #: 说明，可能为 ``None``。
        self.description: Optional[str] = data.get("description")
        #: 内容实际使用的语言；``None`` 表示默认内容。
        self.locale: Optional[str] = data.get("locale")
        #: 题目列表，1 到 3 题。
        self.questions: "List[SurveyQuestion]" = copy.deepcopy(data.get("questions") or [])

    def __repr__(self) -> str:
        return f"<{type(self).__name__} key={self.key!r} title={self.title!r}>"

    def dismiss(self) -> None:
        """
        记录使用者关闭了调查。

        立即返回，不发起网络请求，不抛错；已提交或重复调用时是空操作。
        同步与异步客户端上都是普通方法，不需要 ``await``。
        """
        try:
            self._owner.dismiss(self)
        except Exception:  # noqa: BLE001
            logger.exception("verhub: 记录调查关闭失败")


class Survey(BaseSurvey):
    """同步客户端的调查对象。"""

    def __init__(self, owner: Any, scope: _Scope, data: Dict[str, Any], context: _Context) -> None:
        """由 SDK 内部调用；业务代码从 ``on_survey`` / ``get_survey`` 取得实例。"""
        super().__init__(owner, scope, data, context)
        self._submit_lock = threading.Lock()

    def submit(self, answers: Dict[str, Any]) -> None:
        """
        提交答案，在当前线程上发起请求并等待结果。

        网络不通或服务端暂时不可用时答卷存入本地，视为成功，之后自动补发。提交成功后
        再次调用是空操作；未同意或已退出采集时也是空操作。GUI 主线程上用
        ``client.background.submit(survey.submit, answers)``，不会卡住界面。

        :param answers: ``{题目 key: 值}``，选答题可以不给
        :raises VerhubApiError: 答案不合法（``status == 400``），改正后可再次调用；
            或服务端以其他 4xx 拒绝
        """
        with self._submit_lock:
            self._owner.submit(self, answers)


class AsyncSurvey(BaseSurvey):
    """异步客户端的调查对象。``submit()`` 要 ``await``，``dismiss()`` 不用。"""

    def __init__(self, owner: Any, scope: _Scope, data: Dict[str, Any], context: _Context) -> None:
        """由 SDK 内部调用；业务代码从 ``on_survey`` / ``get_survey`` 取得实例。"""
        super().__init__(owner, scope, data, context)
        self._submit_lock = asyncio.Lock()

    async def submit(self, answers: Dict[str, Any]) -> None:
        """
        提交答案。行为与 :meth:`Survey.submit` 一致。

        :param answers: ``{题目 key: 值}``，选答题可以不给
        :raises VerhubApiError: 答案不合法（``status == 400``），改正后可再次调用；
            或服务端以其他 4xx 拒绝
        """
        async with self._submit_lock:
            await self._owner.submit(self, answers)


class BaseSurveys:
    """调查的共享逻辑：上下文、缓存、匹配、展示判定与本地状态。"""

    _survey_class: Any = BaseSurvey

    def __init__(self, http: "BaseHttpClient") -> None:
        """
        :param http: 底层 HTTP 客户端
        """
        self._http = http
        self._lock = threading.RLock()
        self._handler: Optional[Callable[[Any], Any]] = None
        self._locale: Optional[str] = None
        self._version: Optional[str] = None
        self._closed = False
        self._listing: Optional[_Listing] = None
        #: 最近一次失败的上下文与静默截止时刻。
        self._failure: Optional[Tuple[_Context, float]] = None
        self._pending: Optional[_Pending] = None
        self._jobs: Deque[_Job] = deque()
        self._resending = False
        #: 大于 0 时不补发。
        self._paused = 0
        self._memory = MemoryStorage()
        self._scopes: Dict[Tuple[str, str], _Scope] = {}
        self._scope = self._bind()

    # ---- 由子类给出 ----

    def _wake(self) -> None:
        """有新的后台工作或等待中的调查时调用。"""
        raise NotImplementedError

    def _invoke(self, handler: Callable[[Any], Any], survey: Any) -> None:
        """把调查交给 ``handler``，其异常只记日志。"""
        raise NotImplementedError

    # ---- 生命周期 ----

    def _bind(self) -> _Scope:
        """按当前绑定的项目取状态，并接上事件队列。"""
        queue = self._http.analytics
        project_key = self._http.project_key or ""
        identity = (queue.namespace, _normalize(project_key))
        scope = self._scopes.get(identity)
        if scope is None:
            storage = queue._storage if queue._persistence == "device" else self._memory
            scope = _Scope(project_key, queue, _Store(storage, queue._prefix))
            self._scopes[identity] = scope
        scope.queue = queue
        queue.on_track = self.on_track
        return scope

    def rebind(self) -> None:
        """绑定项目变化后切到新项目的状态；已注册的 ``handler`` 保留并重新拉取。"""
        with self._lock:
            scope = self._bind()
            if scope is self._scope:
                return
            self._scope = scope
            self._cancel()
        self.activate()

    def register(
        self,
        handler: Optional[Callable[[Any], Any]],
        *,
        locale: Optional[str] = None,
        version: Optional[str] = None,
    ) -> None:
        """
        注册、替换或取消接收函数。

        :param handler: 接收函数；``None`` 表示取消
        :param locale: 语言偏好；省略则沿用上一次的值
        :param version: 应用版本；省略则沿用上一次的值
        :raises TypeError: ``handler`` 不可调用
        """
        if handler is not None and not callable(handler):
            raise TypeError("on_survey 的 handler 必须可调用，或传 None 取消")
        with self._lock:
            self._set_options(locale, version)
            self._handler = handler
            if handler is None:
                self._pending = None
                self._jobs.clear()
        self.activate()

    def activate(self) -> None:
        """已注册 ``handler`` 且采集激活时，安排一次补发、拉取与启动触发匹配。"""
        with self._lock:
            if self._handler is None or self._context() is None:
                return
            self._jobs.append(_Job(None, {}))
        self._wake()

    def _match_startup(self, listing: Optional[_Listing]) -> None:
        """清单已就绪而启动触发还没匹配过时，安排一次匹配。"""
        with self._lock:
            if listing is None or self._scope.startup_done:
                return
        self.activate()

    def deactivate(self) -> None:
        """退出采集后清掉本地调查数据、等待中的调查与未处理的工作。"""
        with self._lock:
            self._cancel()
            self._scope.submitted.clear()
            for key in SURVEY_KEYS:
                self._scope.store.remove(key)

    def reset_identity(self) -> None:
        """换标识后清掉清单缓存与待补发答卷；已展示、已关闭的记录保留。"""
        with self._lock:
            self._listing = None
            self._scope.store.remove(_CACHE)
            self._scope.store.remove(_OUTBOX)

    def discard_answers(self, queue: "BaseEventQueue") -> None:
        """
        删掉待补发的答卷。

        :param queue: 答卷所属项目的事件队列
        """
        with self._lock:
            for scope in self._scopes.values():
                if scope.queue is queue:
                    scope.store.remove(_OUTBOX)

    def _cancel(self) -> None:
        """清掉内存里的清单、等待中的调查与未处理的工作。"""
        self._listing = None
        self._failure = None
        self._pending = None
        self._jobs.clear()

    # ---- 清单 ----

    def _set_options(self, locale: Optional[str], version: Optional[str]) -> None:
        """更新语言与版本；``None`` 表示沿用上一次的值。"""
        with self._lock:
            if locale is not None:
                self._locale = locale
            if version is not None:
                self._version = version

    def _context(self) -> Optional[_Context]:
        """当前上下文；未采集、未绑定项目或已关闭时为 ``None``。"""
        if self._closed or not self._scope.project_key:
            return None
        distinct_id = self._scope.queue.current_distinct_id()
        if not distinct_id:
            return None
        return _Context(
            self._scope.project_key,
            distinct_id,
            self._version or self._http.app_version,
            self._locale,
            self._http.platform or None,
        )

    def _lookup(self, context: _Context) -> Tuple[Optional[_Listing], bool]:
        """
        取当前可用的清单。

        :param context: 当前上下文
        :return: ``(清单, 是否需要拉取)``；没有适用的缓存时清单为 ``None``
        """
        listing = self._listing
        if listing is not None and listing.context != context:
            listing = None
        if listing is None or not listing.fresh():
            stored = self._parse_cache(self._scope.store.read(_CACHE))
            if stored is not None and stored.context == context:
                listing = stored
            self._listing = listing
        if listing is not None and listing.fresh():
            return listing, False
        failed = self._failure
        if failed is not None and failed[0] == context and _monotonic() < failed[1]:
            return listing, False
        return listing, True

    def _will_fetch(self) -> bool:
        """此刻取清单是否会发起请求。"""
        with self._lock:
            context = self._context()
            return context is not None and self._lookup(context)[1]

    def _list_request(self, context: _Context) -> Any:
        """发起一次拉取。同步下返回响应体，异步下返回协程。"""
        return self._http.request(
            "GET",
            "/public/{projectKey}/surveys",
            path_params={"projectKey": context.project_key},
            query={
                "distinct_id": context.distinct_id,
                "version": context.version,
                "locale": context.locale,
            },
        )

    def _fetched(self, context: _Context, response: Any) -> None:
        """
        存下拉取结果；期间上下文已变化时丢弃。

        :param context: 发起拉取时的上下文
        :param response: 响应体
        :raises ValueError: 响应格式不正确
        """
        if not isinstance(response, dict) or not isinstance(response.get("data"), list):
            raise ValueError("调查清单的响应格式不正确")
        now = _now()
        ttl = min(max(_as_int(response.get("ttl_seconds"), DEFAULT_TTL), MIN_TTL), MAX_TTL)
        listing = _Listing(
            context,
            now,
            now + ttl,
            _as_int(response.get("cooldown_seconds"), 0),
            _valid_surveys(response["data"]),
        )
        with self._lock:
            if context != self._context():
                return
            self._listing = listing
            self._failure = None
            cache = {**listing._asdict(), "context": context._asdict()}
            self._scope.store.write(_CACHE, cache)

            state = self._scope.state()
            known = {item["id"] for item in listing.surveys}
            kept = {key: value for key, value in state.counts.items() if key in known}
            if kept != state.counts:
                state.counts = kept
                self._scope.save_state(state)

    def _fetch_failed(self, context: _Context, error: BaseException) -> None:
        """记一次拉取失败，静默期内同一上下文不再请求。"""
        logger.debug("verhub: 拉取调查清单失败：%s", error)
        with self._lock:
            self._failure = (context, _monotonic() + FAILURE_BACKOFF)

    @staticmethod
    def _parse_cache(raw: Any) -> Optional[_Listing]:
        """还原本地缓存的清单；内容不完整时返回 ``None``。"""
        try:
            return _Listing(
                _Context(**raw["context"]),
                int(raw["fetched_at"]),
                int(raw["expires_at"]),
                int(raw["cooldown"]),
                _valid_surveys(raw["surveys"]),
            )
        except (KeyError, TypeError, ValueError):
            return None

    # ---- 触发与展示 ----

    def on_track(self, name: str, properties: Optional[Dict[str, Any]]) -> None:
        """
        业务事件入队后调用，安排触发匹配后立即返回，不发起网络请求，不抛错。

        :param name: 事件名
        :param properties: 事件属性
        """
        try:
            if self._accept_event(_normalize(name), dict(properties or {})):
                self._wake()
        except Exception:  # noqa: BLE001
            logger.exception("verhub: 调查触发匹配失败")

    def _accept_event(self, event: str, properties: Dict[str, Any]) -> bool:
        """把事件排进后台工作；确定与任何调查无关时跳过并返回 ``False``。"""
        if event in SURVEY_EVENTS:
            return False
        with self._lock:
            context = self._context() if self._handler is not None else None
            if context is None:
                return False
            listing, stale = self._lookup(context)
            settled = not stale and not self._jobs and self._fetching is None
            if settled and (listing is None or self._scope.startup_done):
                surveys = listing.surveys if listing is not None else []
                if not any(_event_matches(item, event, properties) for item in surveys):
                    return False
            self._jobs.append(_Job(event, properties))
        return True

    def _match(self, job: _Job, listing: Optional[_Listing]) -> None:
        """
        按清单匹配启动触发与事件触发，命中且可展示时开始等待延迟。

        :param job: 当前工作
        :param listing: 可用的清单；``None`` 表示没有
        """
        with self._lock:
            scope = self._scope
            if listing is None or self._handler is None or listing.context != self._context():
                return
            state = scope.state()
            hits: Set[str] = set()
            if not scope.startup_done:
                scope.startup_done = True
                hits.update(
                    i["id"] for i in listing.surveys if _trigger(i).get("type") == "startup"
                )
            if job.event is not None:
                counted = False
                for item in listing.surveys:
                    survey_id = item["id"]
                    if state.finished(survey_id) or not _event_matches(
                        item, job.event, job.properties
                    ):
                        continue
                    counted = True
                    state.counts[survey_id] = state.counts.get(survey_id, 0) + 1
                    if state.counts[survey_id] >= _as_int(_trigger(item).get("count"), 1):
                        hits.add(survey_id)
                if counted:
                    scope.save_state(state)

            if self._pending is not None or state.cooling(listing.cooldown):
                return
            for item in listing.surveys:
                if item["id"] in hits and not state.finished(item["id"]):
                    delay = _trigger(item).get("delay_seconds")
                    seconds = float(delay) if isinstance(delay, (int, float)) else 0.0
                    self._pending = _Pending(item, listing, _monotonic() + max(0.0, seconds))
                    return

    def _fire(self) -> None:
        """延迟结束后再判定一次，通过则记下展示、上报并调用 ``handler``。"""
        with self._lock:
            pending, self._pending = self._pending, None
            handler = self._handler
            if pending is None or handler is None or self._context() is None:
                return
            scope = self._scope
            survey_id = pending.survey["id"]
            state = scope.state()
            if state.finished(survey_id) or state.cooling(pending.listing.cooldown):
                return
            state.shown.append(survey_id)
            state.last_shown_at = _now()
            scope.save_state(state)
            survey = self._make_survey(pending.survey, pending.listing.context)
        self._report(survey, SURVEY_SHOWN)
        self._invoke(handler, survey)

    def _make_survey(self, data: Dict[str, Any], context: _Context) -> Any:
        """由清单条目建调查对象。"""
        return self._survey_class(self, self._scope, data, context)

    def _pick(self, listing: Optional[_Listing], key: str) -> Any:
        """按 key 取一条未关闭的调查；没有时返回 ``None``。"""
        wanted = _normalize(key)
        with self._lock:
            if listing is None or listing.context != self._context():
                return None
            closed = self._scope.state().closed
            for item in listing.surveys:
                if item["key"] == wanted and item["id"] not in closed:
                    return self._make_survey(item, listing.context)
        return None

    def _report(self, survey: BaseSurvey, name: str) -> None:
        """上报一条调查事件；调查所属项目已不是当前绑定项目时跳过。"""
        if survey._scope is not self._scope:
            logger.debug("verhub: 绑定项目已变，跳过 %s", name)
            return
        properties = {"survey_id": survey.id, "survey_key": survey.key}
        survey._scope.queue.report(name, properties, survey._scope.project_key)

    # ---- 提交与关闭 ----

    @staticmethod
    def _mark_shown(survey: BaseSurvey, state: _State) -> bool:
        """把调查记为已展示，返回是否首次。"""
        if survey.id in state.shown:
            return False
        state.shown.append(survey.id)
        return True

    def dismiss(self, survey: BaseSurvey) -> None:
        """记录一次关闭，见 :meth:`BaseSurvey.dismiss`。"""
        with self._lock:
            scope = survey._scope
            if not scope.queue.active():
                return
            if survey.id in scope.submitting:
                scope.closing.add(survey.id)
                return
            state = scope.state()
            if survey.id in state.closed:
                return
            newly_shown = self._mark_shown(survey, state)
            state.closed.append(survey.id)
            scope.save_state(state)
        if newly_shown:
            self._report(survey, SURVEY_SHOWN)
        self._report(survey, SURVEY_DISMISSED)

    def _begin_submit(
        self, survey: BaseSurvey, answers: Dict[str, Any]
    ) -> Optional[Dict[str, Any]]:
        """
        准备一份答卷。

        :param survey: 所属调查
        :param answers: 答案
        :return: 待发送的答卷；``None`` 表示本次调用是空操作
        """
        body: Dict[str, Any] = {"distinct_id": "", "answers": dict(answers)}
        app_version = self._http.app_version or survey._context.version
        if app_version:
            body["app_version"] = app_version
        if survey._context.locale:
            body["locale"] = survey._context.locale

        with self._lock:
            scope = survey._scope
            distinct_id = scope.queue.current_distinct_id()
            if not distinct_id or survey.id in scope.submitted:
                return None
            body["distinct_id"] = distinct_id
            state = scope.state()
            newly_shown = self._mark_shown(survey, state)
            if newly_shown:
                scope.save_state(state)
            scope.submitting.add(survey.id)
        if newly_shown:
            self._report(survey, SURVEY_SHOWN)
        return {"project_key": scope.project_key, "survey_id": survey.id, "body": body}

    def _finish_submit(
        self, survey: BaseSurvey, entry: Dict[str, Any], result: Any, error: Optional[Exception]
    ) -> None:
        """
        按结果更新本地状态；待补发的答卷存入本地。

        :param survey: 所属调查
        :param entry: 发出的答卷
        :param result: 响应体
        :param error: 请求抛出的异常
        :raises Exception: 不该补发的错误，原样抛出
        """
        outcome = self._classify(result, error)
        if outcome == _FATAL and error is not None:
            self._abort_submit(survey)
            raise error
        with self._lock:
            scope = survey._scope
            scope.submitting.discard(survey.id)
            scope.closing.discard(survey.id)
            if not scope.queue.active() or survey.id in scope.submitted:
                return
            if outcome == _RETRY:
                logger.debug("verhub: 答卷暂未送达，稍后补发：%s", error)
                if entry["body"]["distinct_id"] == scope.queue.current_distinct_id():
                    others = [e for e in scope.outbox() if not _same_entry(e, entry)]
                    scope.save_outbox([*others, entry])
            scope.submitted.add(survey.id)
            state = scope.state()
            if survey.id not in state.closed:
                state.closed.append(survey.id)
                scope.save_state(state)
        self._report(survey, SURVEY_SUBMITTED)

    def _abort_submit(self, survey: BaseSurvey) -> None:
        """提交被拒或中断后解除「正在提交」标记，并补记途中收到的关闭。"""
        with self._lock:
            scope = survey._scope
            scope.submitting.discard(survey.id)
            closing = survey.id in scope.closing
            scope.closing.discard(survey.id)
        if closing:
            survey.dismiss()

    def _classify(self, result: Any, error: Optional[BaseException]) -> str:
        """同 :func:`_outcome`；客户端关闭后连接池不可用的错误算待补发。"""
        if self._closed and isinstance(error, RuntimeError):
            return _RETRY
        return _outcome(result, error)

    def _submit_request(self, entry: Dict[str, Any]) -> Any:
        """发出一份答卷。同步下返回响应体，异步下返回协程。"""
        return self._http.request(
            "POST",
            "/public/{projectKey}/surveys/{surveyId}/responses",
            path_params={"projectKey": entry["project_key"], "surveyId": entry["survey_id"]},
            body=entry["body"],
        )

    # ---- 补发 ----

    def _begin_resend(self) -> Tuple[_Scope, List[Dict[str, Any]]]:
        """取出待补发的答卷；未采集或已有补发在进行时为空。非空时调用方须复位 ``_resending``。"""
        with self._lock:
            if self._resending or self._paused or not self._scope.queue.active():
                return self._scope, []
            entries = self._scope.outbox()
            self._resending = bool(entries)
            return self._scope, entries

    def _still_queued(self, scope: _Scope, entry: Dict[str, Any]) -> bool:
        """答卷是否仍待补发。退出采集、重置标识或暂停补发后为 ``False``。"""
        with self._lock:
            return (
                not self._paused
                and scope.queue.active()
                and any(_same_entry(e, entry) for e in scope.outbox())
            )

    def _settle_resend(
        self, scope: _Scope, entry: Dict[str, Any], result: Any, error: Optional[Exception]
    ) -> bool:
        """
        处理一份补发的结果。

        :param scope: 答卷所在的状态
        :param entry: 补发的答卷
        :param result: 响应体
        :param error: 请求抛出的异常
        :return: 是否继续补发下一份
        """
        if self._classify(result, error) == _RETRY:
            return False
        if error is not None:
            logger.debug("verhub: 补发的答卷被拒绝，已丢弃：%s", error)
        with self._lock:
            scope.save_outbox([e for e in scope.outbox() if not _same_entry(e, entry)])
        return True


class SyncSurveys(BaseSurveys):
    """
    同步客户端的调查。

    匹配、延迟与 ``handler`` 都在同一个守护线程 ``verhub-survey`` 上执行；没有工作时
    线程自行结束，下次需要时再启动。
    """

    _survey_class = Survey

    def __init__(self, http: "BaseHttpClient") -> None:
        """
        :param http: 同步 HTTP 客户端
        """
        self._fetching: Optional[threading.Event] = None
        self._thread: Optional[threading.Thread] = None
        super().__init__(http)
        self._wakeup = threading.Condition(self._lock)

    def get(self, key: str, *, locale: Optional[str], version: Optional[str]) -> Optional[Survey]:
        """按 key 取调查，必要时在当前线程上拉取清单。不抛网络错误。"""
        self._set_options(locale, version)
        try:
            listing = self._ensure()
            self._match_startup(listing)
            return self._pick(listing, key)
        except Exception:  # noqa: BLE001
            logger.exception("verhub: 获取调查失败")
            return None

    def submit(self, survey: BaseSurvey, answers: Dict[str, Any]) -> None:
        """提交一份答卷，见 :meth:`Survey.submit`。"""
        entry = self._begin_submit(survey, answers)
        if entry is None:
            return
        result: Any = None
        error: Optional[Exception] = None
        try:
            result = self._submit_request(entry)
        except Exception as exc:  # noqa: BLE001
            error = exc
        except BaseException:
            self._abort_submit(survey)
            raise
        self._finish_submit(survey, entry, result, error)

    def flush(self) -> None:
        """发送队列里的事件与待补发的答卷。"""
        self._scope.queue.flush()
        self.resend()

    def resend(self) -> None:
        """补发本地的答卷，遇到网络类失败即停。"""
        scope, entries = self._begin_resend()
        if not entries:
            return
        try:
            for entry in entries:
                if not self._still_queued(scope, entry):
                    continue
                result: Any = None
                error: Optional[Exception] = None
                try:
                    result = self._submit_request(entry)
                except Exception as exc:  # noqa: BLE001
                    error = exc
                if not self._settle_resend(scope, entry, result, error):
                    return
        finally:
            with self._lock:
                self._resending = False
                self._wakeup.notify_all()

    @contextlib.contextmanager
    def pause_resend(self) -> Iterator[None]:
        """期间不补发答卷；进入前等正在发送的那一份结束。"""
        with self._lock:
            self._paused += 1
        try:
            with self._lock:
                while self._resending:
                    self._wakeup.wait()
            yield
        finally:
            with self._lock:
                self._paused -= 1

    def close(self) -> None:
        """停止后台工作。不等待正在执行的 ``handler``；此后提交的答卷留待下次启动补发。"""
        with self._lock:
            self._closed = True
            self._cancel()
            self._wakeup.notify_all()

    def _ensure(self) -> Optional[_Listing]:
        """取可用的清单，缺失或过期时拉取。并发调用共用同一次请求。"""
        while True:
            with self._lock:
                context = self._context()
                if context is None:
                    return None
                listing, stale = self._lookup(context)
                if not stale:
                    return listing
                in_flight = self._fetching
                if in_flight is None:
                    done = self._fetching = threading.Event()
            if in_flight is not None:
                in_flight.wait()
                continue
            try:
                self.resend()
                self._fetched(context, self._list_request(context))
                self.resend()
            except Exception as exc:  # noqa: BLE001
                self._fetch_failed(context, exc)
            finally:
                with self._lock:
                    self._fetching = None
                done.set()

    def _wake(self) -> None:
        with self._lock:
            self._wakeup.notify_all()
            if self._closed or (self._thread is not None and self._thread.is_alive()):
                return
            thread = threading.Thread(target=self._run, name="verhub-survey", daemon=True)
            self._thread = thread
            try:
                thread.start()
            except RuntimeError as exc:
                self._thread = None
                logger.debug("verhub: 无法启动调查线程：%s", exc)

    def _run(self) -> None:
        """后台线程主体：依次处理到期的延迟与排队的工作，都没有时结束。"""
        while True:
            job: Optional[_Job] = None
            with self._lock:
                pending = self._pending
                remaining = None if pending is None else pending.due - _monotonic()
                if remaining is None or remaining > 0:
                    if self._jobs:
                        job = self._jobs.popleft()
                    elif remaining is None:
                        self._thread = None
                        return
                    else:
                        self._wakeup.wait(min(remaining, threading.TIMEOUT_MAX))
                        continue
            try:
                if job is None:
                    self._fire()
                    continue
                if job.event is None and not self._will_fetch():
                    self.resend()
                self._match(job, self._ensure())
            except Exception:  # noqa: BLE001
                logger.exception("verhub: 调查后台处理失败")

    def _invoke(self, handler: Callable[[Any], Any], survey: Any) -> None:
        try:
            handler(survey)
        except BaseException:  # noqa: BLE001
            logger.exception("verhub: 调查 handler 执行失败")


class AsyncSurveys(BaseSurveys):
    """
    异步客户端的调查。

    后台工作与 ``handler`` 跑在注册时所在的事件循环上；注册时没有运行中的循环，则等到
    第一次在循环里调用 ``track`` / ``flush`` / ``get_survey`` 时开始。
    """

    _survey_class = AsyncSurvey

    def __init__(self, http: "BaseHttpClient") -> None:
        """
        :param http: 异步 HTTP 客户端
        """
        self._loop: Optional[asyncio.AbstractEventLoop] = None
        self._tasks: "Set[asyncio.Task[Any]]" = set()
        self._pump: "Optional[asyncio.Task[Any]]" = None
        self._fetching: "Optional[asyncio.Task[Any]]" = None
        self._timer: Optional[asyncio.TimerHandle] = None
        super().__init__(http)

    def register(
        self,
        handler: Optional[Callable[[Any], Any]],
        *,
        locale: Optional[str] = None,
        version: Optional[str] = None,
    ) -> None:
        """注册、替换或取消接收函数，并记下当前运行的事件循环。参数同基类。"""
        super().register(handler, locale=locale, version=version)
        self._wake()

    async def get(
        self, key: str, *, locale: Optional[str], version: Optional[str]
    ) -> Optional[AsyncSurvey]:
        """按 key 取调查，必要时拉取清单。不抛网络错误。"""
        self._set_options(locale, version)
        try:
            self._wake()
            listing = await self._ensure()
            self._match_startup(listing)
            return self._pick(listing, key)
        except Exception:  # noqa: BLE001
            logger.exception("verhub: 获取调查失败")
            return None

    async def submit(self, survey: BaseSurvey, answers: Dict[str, Any]) -> None:
        """提交一份答卷，见 :meth:`AsyncSurvey.submit`。"""
        entry = self._begin_submit(survey, answers)
        if entry is None:
            return
        result: Any = None
        error: Optional[Exception] = None
        try:
            result = await self._submit_request(entry)
        except Exception as exc:  # noqa: BLE001
            error = exc
        except BaseException:
            self._abort_submit(survey)
            raise
        self._finish_submit(survey, entry, result, error)

    async def flush(self) -> None:
        """发送队列里的事件与待补发的答卷。"""
        self._wake()
        await self._scope.queue.flush()
        await self.resend()

    async def resend(self) -> None:
        """补发本地的答卷，遇到网络类失败即停。"""
        scope, entries = self._begin_resend()
        if not entries:
            return
        try:
            for entry in entries:
                if not self._still_queued(scope, entry):
                    continue
                result: Any = None
                error: Optional[Exception] = None
                try:
                    result = await self._submit_request(entry)
                except Exception as exc:  # noqa: BLE001
                    error = exc
                if not self._settle_resend(scope, entry, result, error):
                    return
        finally:
            self._resending = False

    @contextlib.asynccontextmanager
    async def pause_resend(self) -> AsyncIterator[None]:
        """期间不补发答卷；进入前等正在发送的那一份结束。"""
        with self._lock:
            self._paused += 1
        try:
            while self._resending:
                await asyncio.sleep(0.02)
            yield
        finally:
            with self._lock:
                self._paused -= 1

    async def close(self) -> None:
        """停止后台工作。不取消正在执行的 ``handler``；此后提交的答卷留待下次启动补发。"""
        with self._lock:
            self._closed = True
            self._cancel()
        if self._timer is not None:
            self._timer.cancel()
            self._timer = None
        running = asyncio.get_running_loop()
        tasks = [
            task
            for task in (self._pump, self._fetching)
            if task is not None and not task.done() and task.get_loop() is running
        ]
        for task in tasks:
            task.cancel()
        if tasks:
            await asyncio.wait(tasks)

    async def _ensure(self) -> Optional[_Listing]:
        """取可用的清单，缺失或过期时拉取。并发调用共用同一次请求。"""
        while True:
            with self._lock:
                context = self._context()
                if context is None:
                    return None
                listing, stale = self._lookup(context)
                if not stale:
                    return listing
                task = self._fetching
                running = asyncio.get_running_loop()
                if task is None or task.done() or task.get_loop() is not running:
                    task = self._fetching = self._spawn(self._fetch(context))
            await asyncio.wait([task])

    async def _fetch(self, context: _Context) -> None:
        """拉取一次清单，前后各补发一轮答卷。"""
        try:
            await self.resend()
            self._fetched(context, await self._list_request(context))
            await self.resend()
        except Exception as exc:  # noqa: BLE001
            self._fetch_failed(context, exc)
        finally:
            self._fetching = None

    def _spawn(self, coroutine: Any) -> "asyncio.Task[Any]":
        """在当前循环上建任务并持有引用，直到它结束。"""
        task = asyncio.get_running_loop().create_task(coroutine)
        self._tasks.add(task)
        task.add_done_callback(self._tasks.discard)
        return task

    def _wake(self) -> None:
        try:
            running: Optional[asyncio.AbstractEventLoop] = asyncio.get_running_loop()
        except RuntimeError:
            running = None
        with self._lock:
            if self._loop is None or self._loop.is_closed():
                if running is None:
                    return
                self._loop = running
                self._pump = self._fetching = self._timer = None
                self._resending = False
            loop = self._loop
        if loop is running:
            self._kick()
            return
        try:
            loop.call_soon_threadsafe(self._kick)
        except RuntimeError as exc:
            logger.debug("verhub: 事件循环已关闭，调查稍后处理：%s", exc)

    def _kick(self) -> None:
        """在所属循环上启动后台任务，并为等待中的调查排定时。"""
        if self._closed:
            return
        if self._jobs and (self._pump is None or self._pump.done()):
            self._pump = self._spawn(self._run())
        if self._timer is not None:
            self._timer.cancel()
            self._timer = None
        pending = self._pending
        if pending is not None:
            delay = max(0.0, pending.due - _monotonic())
            self._timer = asyncio.get_running_loop().call_later(delay, self._on_timer)

    async def _run(self) -> None:
        """依次处理排队的工作，处理完结束。"""
        while True:
            with self._lock:
                if not self._jobs:
                    self._pump = None
                    return
                job = self._jobs.popleft()
            try:
                if job.event is None and not self._will_fetch():
                    await self.resend()
                self._match(job, await self._ensure())
                self._kick()
            except Exception:  # noqa: BLE001
                logger.exception("verhub: 调查后台处理失败")

    def _on_timer(self) -> None:
        """延迟到期的回调。"""
        self._timer = None
        pending = self._pending
        if pending is not None and pending.due > _monotonic():
            self._kick()
            return
        try:
            self._fire()
        except Exception:  # noqa: BLE001
            logger.exception("verhub: 调查展示失败")

    def _invoke(self, handler: Callable[[Any], Any], survey: Any) -> None:
        self._spawn(self._run_handler(handler, survey))

    @staticmethod
    async def _run_handler(handler: Callable[[Any], Any], survey: Any) -> None:
        """执行 ``handler``，返回值可等待时等它结束。"""
        try:
            result = handler(survey)
            if inspect.isawaitable(result):
                await result
        except Exception:  # noqa: BLE001
            logger.exception("verhub: 调查 handler 执行失败")
