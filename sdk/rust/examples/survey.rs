//! 快速调查的完整示例：在终端里回答调查。
//!
//! ```bash
//! # 等后台设为「启动时」触发的调查弹出
//! VERHUB_BASE_URL=http://localhost:3080/api/v1 cargo run --example survey -- verhub
//! # 按 key 主动取一条
//! VERHUB_BASE_URL=http://localhost:3080/api/v1 cargo run --example survey -- verhub feature-vote
//! ```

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
