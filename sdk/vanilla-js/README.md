# Verhub SDK (纯 JS)

零依赖、零构建的 [Verhub](https://github.com/IvanHanloth/verhub) SDK，给不走打包器的
场景用：网页里直接 `<script>`，或从 CDN / 本地路径 `import`。

接口面与 Python / TypeScript / Rust 版一一对应。方法清单与跨语言对照见
[《SDK 参考》](https://ivanhanloth.github.io/Verhub/reference/sdk)。

> 需要 npm 包、类型声明或 tree-shaking？用
> [`verhub-sdk`](https://www.npmjs.com/package/verhub-sdk)（TypeScript 版），
> 本目录是它的无构建替代品。

## 两个文件

- `verhub-sdk.js` — ES module，`import` 用
- `verhub-sdk.global.js` — 由前者构建产出的 UMD，`<script>` 引入后挂在全局

改动只写在 `verhub-sdk.js`，然后 `node build.mjs` 重新生成 global 版本。

## import 用法

```js
import { VerhubClient } from "./verhub-sdk.js"

// projectKey 绑定项目，之后项目作用域的方法都不用再传它
const client = new VerhubClient({
  baseUrl: "https://verhub.example.com/api/v1",
  projectKey: "verhub",
})
const latest = await client.public.getLatestVersion()
console.log(latest.version)
```

## script 标签用法

```html
<script src="./verhub-sdk.global.js"></script>
<script>
  const client = VerhubClient.create({
    baseUrl: "https://verhub.example.com/api/v1",
    projectKey: "verhub",
  })
  client.public.getLatestVersion().then((v) => console.log(v.version))
</script>
```

`baseUrl` 要带上 `/api/v1` 前缀，也就是浏览器里能直接打开 `/health` 的那个地址。
绑定的项目可事后用 `client.setProjectKey(key)` 更换。

## 命名空间与鉴权

- `client.public` — 公开接口，不需要凭据
- `client.admin` — 管理接口，需要管理员 JWT 或 API Key

`admin` 命名空间在这里同样提供，但**别把管理凭据放进网页**——任何访客都能从
前端代码里读到它。浏览器里请只用 `client.public`；`admin` 留给 Node / Deno / Bun
这类脚本环境。

```js
const client = new VerhubClient({
  baseUrl: "https://verhub.example.com/api/v1",
  projectKey: "verhub",
  token: "vh_xxx", // 仅在服务端脚本里这么做
})
```

### 条款文档

隐私政策与 SDK 合规性文档是**实例级**的，不作用于绑定项目，因此不需要
`projectKey` 也能读，适合直接渲染到网页的「隐私政策」页：

```js
const { data } = await client.public.listTerms()
const policy = await client.public.getTerms("privacy-policy")
document.querySelector("#policy").textContent = policy.content // Markdown
```

## 事件采集

```js
client.public.track("checkout_clicked", { plan: "pro" })
await client.public.flush() // 手动催发
```

`track()` 入队即返回，不阻塞调用方。事件名无需预先在后台登记，服务端第一次收到就
自动建立定义。

浏览器里状态写在 **`localStorage`**，六个键，前缀 `verhub.analytics.<命名空间>.`：

| 键              | 内容                                        |
| --------------- | ------------------------------------------- |
| `distinct_id`   | 匿名标识，随机 UUIDv4，**不含任何设备特征** |
| `queue`         | 待发送事件                                  |
| `opt_out`       | 退出标记，值为 `"1"`                        |
| `survey_cache`  | 可参与的调查                                |
| `survey_state`  | 哪些调查弹过、答过或关掉过                  |
| `survey_outbox` | 断网时没交上去的答卷                        |

后三个只在用了[快速调查](#快速调查)时才会出现。

命名空间是 `<origin 哈希>-<小写 projectKey>`（origin 只看协议+主机+端口，路径忽略），
所以**同一个 projectKey 部署在两套自部署实例上时互不干扰**——否则共用匿名标识会让统计
串味，共用待发队列更会把事件投递到错误的实例。同一实例同一项目下的两个页面应用如需
各自独立，显式给 `analytics: { namespace: "my-app" }`。

`setProjectKey()` 换绑项目后，旧项目还没发完的事件留在本地，绑定回去时补发，不会错发进
新项目，多个项目共用一个 `namespace` 时也一样。想尽量在换绑前发完，先 `await flush()`。

整个 SDK 里只有事件采集和快速调查会在设备上写入数据。隐私模式下配额为 0，写不进去就静默
退回内存，采集本身不受影响。

攒批规则：满 `batchSize`（默认 20，**上限 50**）或每 `flushIntervalMs`（默认 5000）
发一次，谁先到算谁。想让低频功能少上报几次就把间隔拉长，但**攒够 50 条一定会立即
发**，`batchSize` 拦不住。

关标签页时 `setTimeout` 不会再触发，所以另有 `visibilitychange` / `pagehide` +
`navigator.sendBeacon` 兜底把队列送出去。beacon 设不了请求头，平台声明因此改走
请求体——不带的话服务端会从 User-Agent 推断，把浏览器事件算到宿主系统而不是 `web`。

### 退出与同意

```js
client.public.optOut() // 停采 + 清空队列 + 删除本地标识与调查记录 + 落盘退出标记
client.public.optIn() // 撤销退出，生成【新的】标识
client.public.hasOptedOut()
client.public.resetIdentity() // 继续采集但换新标识

// 面向欧盟用户必须开 requireConsent
new VerhubClient({ baseUrl, projectKey, analytics: { requireConsent: true } })
client.public.grantConsent()
client.public.revokeConsent()
```

退出标记本身要落盘，否则重启即失效——存「用户已拒绝」这个事实是执行用户选择所必需
的，不在需要同意的范围内。

默认尊重 `navigator.globalPrivacyControl` 与 `navigator.doNotTrack`，命中任一即等同
退出（`respectDoNotTrack`，默认开）。

数据主体权利：`client.public.exportMyData()` / `deleteMyData()`。删除范围是事件明细与
调查答卷（含本地还没交上去的），小时汇总不删——它只有计数、不含标识符，回溯不到具体设备。

完整说明（存储位置、`persistence` 三档、服务端兜底闸门）见 TypeScript 版 README 的
「事件采集」一节，行为逐条一致。

## 快速调查

在应用里弹出一到三道题的小调查。题目、投放对象和弹出时机都在后台设置，应用里只写一次
展示代码，以后新建调查不用再发版。

### 三步接入

1. 后台「快速调查」里新建一条调查，选好触发方式，点发布。
2. 登记一个回调，SDK 会在合适的时机把调查交给它：

   ```js
   client.public.onSurvey((survey) => showSurvey(survey), { locale: "zh-CN" })
   ```

3. 在 `showSurvey` 里画出题目；使用者提交时调 `survey.submit(answers)`，关掉时调
   `survey.dismiss()`。

`survey` 上有 `id`、`key`、`title`、`description`、`locale`、`questions` 和上面这两个方法。
`onSurvey` 的第二个参数可省：`locale` 是文案语言，`version` 是应用版本（默认取
`appIdentifier` 里的版本）。不想再接收时调 `client.public.onSurvey(null)`。

### 完整示例

存成 `survey.html`，与 `verhub-sdk.global.js` 放在同一目录，改掉三处带「换成」的注释后用浏览器
打开即可，五种题型都能显示。

```html
<!doctype html>
<html lang="zh-CN">
  <meta charset="utf-8" />
  <title>快速调查示例</title>
  <button id="vote">参与调查</button>
  <script src="./verhub-sdk.global.js"></script>
  <script>
    const client = new VerhubClient({
      baseUrl: "https://verhub.example.com/api/v1", // 换成你的实例地址
      projectKey: "demo", // 换成你的项目标识
      appIdentifier: "MyApp/1.2.0",
    })

    /** 建一个元素：标签名、属性、子节点。 */
    function el(tag, props = {}, ...children) {
      const node = Object.assign(document.createElement(tag), props)
      node.append(...children)
      return node
    }

    /** 画一组单选或多选，read() 返回选中的值（多选是数组，单选没选时为 undefined）。 */
    function choiceGroup(question, type, choices) {
      const inputs = choices.map(() =>
        el("input", {
          type,
          name: question.key,
          required: type === "radio" && question.required,
        }),
      )
      const labels = choices.map((choice, i) => el("label", {}, inputs[i], ` ${choice.label} `))
      const read = () => {
        const picked = choices.filter((_, i) => inputs[i].checked).map((choice) => choice.value)
        return type === "checkbox" ? picked : picked[0]
      }
      return { nodes: labels, read }
    }

    /** 按题型画出输入控件。 */
    function renderInput(question) {
      switch (question.type) {
        case "boolean":
          return choiceGroup(question, "radio", [
            { value: true, label: question.true_label ?? "是" },
            { value: false, label: question.false_label ?? "否" },
          ])
        case "rating": {
          const scores = []
          for (let n = question.min; n <= question.max; n += 1) {
            scores.push({ value: n, label: String(n) })
          }
          const group = choiceGroup(question, "radio", scores)
          return {
            nodes: [question.min_label ?? "", ...group.nodes, question.max_label ?? ""],
            read: group.read,
          }
        }
        case "single_choice":
        case "multiple_choice":
          return choiceGroup(
            question,
            question.type === "single_choice" ? "radio" : "checkbox",
            question.options.map((option) => ({ value: option.key, label: option.label })),
          )
        case "text": {
          const input = el("textarea", {
            maxLength: question.max_length,
            placeholder: question.placeholder ?? "",
            required: question.required,
          })
          return { nodes: [input], read: () => input.value }
        }
        default:
          return { nodes: ["当前版本暂不支持这种题型"], read: () => undefined }
      }
    }

    /** 弹窗展示一条调查。 */
    function showSurvey(survey) {
      const readers = {}
      const fields = survey.questions.map((question) => {
        const { nodes, read } = renderInput(question)
        readers[question.key] = read
        const limit = question.max_selections ? `（最多选 ${question.max_selections} 项）` : ""
        return el(
          "fieldset",
          {},
          el("legend", {}, question.title + limit + (question.required ? " *" : "")),
          el("p", {}, question.description ?? ""),
          ...nodes,
        )
      })

      const error = el("p", { role: "alert" })
      const submitButton = el("button", { type: "submit" }, "提交")
      const closeButton = el("button", { type: "button" }, "关闭")
      const form = el("form", {}, ...fields, error, submitButton, closeButton)
      const dialog = el(
        "dialog",
        {},
        el("h2", {}, survey.title),
        el("p", {}, survey.description ?? ""),
        form,
      )

      form.addEventListener("submit", async (event) => {
        event.preventDefault()
        submitButton.disabled = true
        const answers = {}
        for (const [key, read] of Object.entries(readers)) {
          answers[key] = read()
        }
        try {
          await survey.submit(answers)
          dialog.close()
        } catch (cause) {
          error.textContent = cause.message // 例如必答题没答，改完可以再交
          submitButton.disabled = false
        }
      })
      closeButton.addEventListener("click", () => dialog.close())
      // 关闭按钮、Esc 都会走到这里；已经提交过时 dismiss() 什么都不做。
      dialog.addEventListener("close", () => {
        survey.dismiss()
        dialog.remove()
      })

      document.body.append(dialog)
      dialog.showModal()
    }

    // 自动弹出：满足后台设定的触发条件时调用 showSurvey
    client.public.onSurvey(showSurvey, { locale: navigator.language })

    // 主动入口：使用者点了按钮
    document.querySelector("#vote").addEventListener("click", async () => {
      const survey = await client.public.getSurvey("feature-vote") // 换成你的调查标识
      if (survey) {
        showSurvey(survey)
      } else {
        alert("暂时没有可参与的调查")
      }
    })
  </script>
</html>
```

### 题型与答案

`answers` 是以题目 `key` 为键的对象，如 `{ score: 5, reason: "很好用" }`。没答的题可以不写。

| `type`            | 题目自带的字段                                 | 答案的值                                   |
| ----------------- | ---------------------------------------------- | ------------------------------------------ |
| `boolean`         | `true_label`、`false_label`                    | `true`（是）或 `false`（否）               |
| `rating`          | `min`、`max`、`min_label`、`max_label`         | `min` 到 `max` 之间的整数                  |
| `single_choice`   | `options`（`key` 与 `label`）                  | 选中项的 `key`                             |
| `multiple_choice` | `options`、`max_selections`（`null` 表示不限） | 选中项 `key` 的数组，如 `["dark", "sync"]` |
| `text`            | `max_length`、`placeholder`                    | 字符串                                     |

每道题都有 `key`、`title`、`description`、`required`。各种 `label`、`description` 与
`placeholder` 没填时是 `null`；`boolean` 的两个 `label` 没填时请显示「是」「否」。

### 主动入口

「参与调查」「功能投票」这类按钮用 `getSurvey`，参数是后台填写的调查标识：

```js
const survey = await client.public.getSurvey("feature-vote")
if (survey) showSurvey(survey)
```

任何触发方式的调查都能这样取，不受弹出间隔限制。返回 `null` 表示现在不该展示：已经答过或
关掉过、不在投放范围内，或者暂时连不上服务端。

### 什么时候会弹

| 后台的触发方式 | 弹出时机                                           |
| -------------- | -------------------------------------------------- |
| 主动入口       | 不会自动弹，只能用 `getSurvey` 取                  |
| 启动时         | 登记回调后弹一次，每次打开应用只判断一次           |
| 事件发生时     | `track()` 了指定事件，且属性与次数都达到后台要求时 |

设了延迟的会再等几秒。同一个人对同一条调查最多自动弹一次，关掉也算；两次弹出之间至少隔
「调查间隔」（项目设置里改，默认 7 天，0 为不限）。

调查列表（连同调查间隔）会在本地保存约一小时，刷新页面或重启应用也不会提前更新，所以后台的
改动最多要等约一小时才生效。

**自己测试时**：先在后台把「调查间隔」设为 0，再调 `client.public.optOut()` 和
`client.public.optIn()` 清空本地记录，然后刷新页面，就会拿到最新的列表并当作新使用者重新开始。

**没弹出来时依次检查：**

1. 调查是「进行中」吗？是否还没到开始时间、已过结束时间或已收满？
2. 是不是弹过了，或者离上一条还不到调查间隔？
3. 使用者同意采集了吗？开了 `requireConsent` 要先调 `grantConsent()`；浏览器开了 GPC / DNT
   也不会弹。
4. 调查限定了版本或语言吗？限定版本要设 `appIdentifier`（或传 `version`），限定语言要传
   `locale`，且该语言已在项目里注册。平台、国家、抽样比例也会筛掉一部分人。
5. 刚发布或刚修改？等约一小时，或按上面的测试方法清空本地记录。
6. 触发方式是「事件发生时」的，`track()` 的事件名、属性名和属性类型都对得上吗？数字 `2` 与字符串 `"2"` 不算
   相等。

### 注意事项

- **离线不丢**：提交时断网或服务端暂时不可用，答卷会存在本地稍后自动补发，`submit()` 照常
  成功，直接关掉弹窗即可。
- **`submit()` 要处理错误**：答案不合法时抛出 `VerhubApiError`，`status` 为 400，`message` 可以
  直接显示，改完再交；服务端拒绝接收（如 403）时也会抛出，改答案没有用，提示稍后再试即可。
- **`persistence` 设为 `"session"` 或 `"none"` 时什么都不留在本地**：启动时触发的调查每次打开
  应用都会再弹，没交上去的答卷退出后就丢了。
- **未同意或已退出采集时整个功能不工作**：不联网、不弹出，`getSurvey` 返回 `null`。同意之后
  自动开始，不用重新登记。
- **展示、关闭与提交会自动记成事件** `survey_shown`、`survey_dismissed`、`survey_submitted`，
  不用自己 `track()`。
- 回调里抛出的错误只会打到控制台，不影响应用其他部分。
- 题目文字都是纯文本，请用 `textContent` 或框架的默认转义显示，不要当 HTML 插入。

## 与 TS 版一致的行为

- 客户端绑定 `projectKey`，项目作用域的方法不再逐次传项目参数
- `undefined` 的字段不提交；显式 `null` 提交为 JSON null（更新接口用来置空）
- 默认按环境探测平台**与系统版本**（浏览器记作 `web`、版本留空；Node 里能取到
  Windows `11` / `ubuntu 24.04` 等），经两个 `x-verhub-platform*` 头声明，仅用于统计；
  可用 `setPlatform` / `setPlatformVersion` 事后更新。两项各管各的：显式给了就用给的，
  没给就自己探测；只有 `platform: null` 这个明确的退出声明会连带停掉版本探测。
  两个值都会清洗成能安全进 HTTP 头的形式（非可打印 ASCII 按空白处理、折叠空白、
  按 32 字符截断，洗完为空则不发），免得脏值让 `fetch` 抛 `TypeError` 弄挂请求
- 每个请求默认带 `x-verhub-client-time`（设备本地时间加 UTC 偏移，如
  `2026-09-24T10:00:00.123+08:00`，每次发送前现取），供服务端按用户当地时间统计、
  校正设备时钟偏差；`sendClientTime: false` 关闭。`sendBeacon` 设不了请求头，那一批不带
- 错误分三类：`VerhubAuthError`（缺凭据的本地前置校验，请求没发出去）、
  `VerhubApiError`（非 2xx）、`VerhubConnectionError`（没到服务端），都继承自
  `VerhubError`
- GET / HEAD 在连接失败与 502/503/504 时默认自动重试 3 次；其余方法不重放。用
  `retries` 调整，传 `0` 关闭
- 支持 `timeoutMs`、`retries`、`headers`、`fetch`、`appIdentifier`、`logger` 等可选项。
  `appIdentifier` 写成 `MyApp/1.2`，版本部分随事件上报，供后台按版本对比；它还会追加到
  默认 UA 之后（仅服务端运行时有效，浏览器禁改 UA）

```js
try {
  await client.admin.listProjects()
} catch (error) {
  if (error instanceof VerhubAuthError) {
    console.error("忘了设 token，请求没发出去") // 本地前置校验失败
  } else if (error instanceof VerhubApiError) {
    console.error(error.status, error.message)
  }
}
```

> **升级提示（破坏性变更）**：早期版本在缺 token 时抛的是伪造的 `VerhubApiError`
> （status 401），现在改抛 `VerhubAuthError`。
