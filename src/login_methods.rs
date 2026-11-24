//! 登录方式声明与账号归一。登录只有「网页登录」一条（宿主浏览器流）；
//! 手动凭据（AK/SK 粘贴）走 account.normalize，密码/短信/桌面导入均不支持
//! （native 同口径：CodeArts 凭证是 OAuth 换来的临时 AK/SK/STS）。
use agent2api_wasm_sdk::{json, Error, Result, Value};

use crate::account;

pub fn methods(_locale: &str) -> Value {
    // 注意：这里返回的是宿主 auth.methods 的 UI 元数据（methodIndex/type/prompts），
    // 不是 init 握手里 ProviderInfo.login_methods 的 proto 枚举（kind=browser/token）。
    // 两条面形状不同；混用会让前端报「插件返回的登录方式元数据无法解析」。
    json!({ "methods": [
        // manualCallback 必须为 true：回调落在「发起登录的那台机器」的 127.0.0.1 上
        // （宿主 codearts_login 的本机回调端口），网页面板在另一台机器上打开时
        // 浏览器既弹不出授权页、也够不到那个端口，只能把地址栏里的回调地址粘回来。
        // 声明 false 时前端只显示「等待账号登录完成…」，没有任何可粘贴的入口。
        { "methodIndex": 1, "type": "oauth", "label": "网页登录",
          "instructions": "点「打开授权页」完成华为云登录；登录后浏览器会跳到本机 127.0.0.1 的回调（页面打不开是正常的），把地址栏里的完整地址粘贴回来即可添加账号并登记换证槽",
          "prompts": [], "localOnly": false, "manualCallback": true, "callbackInput": "url" },
        { "methodIndex": 2, "type": "api", "label": "登录凭据",
          "instructions": "粘贴 access_key_id / secret_access_key（或整份 auth 文件内容）",
          "prompts": [{ "key": "codeartsCredentialText", "type": "text", "label": "登录凭据",
              "placeholder": "粘贴 access_key_id / secret_access_key（或整份 auth 文件内容）",
              "secret": true, "optional": false }],
          "localOnly": false, "manualCallback": false, "callbackInput": "url" }
    ] })
}

/// 把动态登录方式提交的 inputs 摊平：网关可能把 methodIndex 的输入直接
/// 放在 payload 里（新 scoped runtime），也可能保留 inputs 包裹（兼容旧版）。
fn normalize_payload(value: &Value) -> Value {
    if let Some(inputs) = value.get("inputs").filter(|inputs| inputs.is_object()) {
        let mut merged = inputs.as_object().cloned().unwrap_or_default();
        if let Some(object) = value.as_object() {
            for (key, item) in object {
                if key != "inputs" && merged.get(key).is_none() {
                    merged.insert(key.clone(), item.clone());
                }
            }
        }
        return Value::Object(merged);
    }
    value.clone()
}

/// account.normalize：manual 手动凭据；桌面导入/file 一律拒绝（native 同文案）。
pub fn normalize(params: &Value) -> Result<Value> {
    let source = &params["source"];
    let kind = source["kind"].as_str().unwrap_or("");
    let payload = match kind {
        "manual" => {
            let value = &source["payload"];
            value
        }
        "desktop" => {
            return Err(Error::http(
                400,
                "CodeArts 不支持导入桌面端登录态：它的凭证是 OAuth 换来的临时 AK/SK/STS，请用「网页登录」或粘贴凭据添加账号",
            ));
        }
        "file_text" | "file_base64" => {
            return Err(Error::http(
                400,
                "CodeArts 没有可导入的凭证文件，请粘贴凭据（access_key_id / secret_access_key）或整份 CPA auth 文件的内容",
            ));
        }
        _ => return Err(Error::http(400, "CodeArts 请使用网页登录或手动凭据添加账号")),
    };
    let normalized = normalize_payload(payload);
    let credential = account::Credential::from_payload(&normalized).map_err(|message| Error::http(400, message))?;
    let secret = credential.to_record_value();
    let public = account::view(&secret)?;
    let identity = account::identity_of(&credential);
    Ok(json!({ "identity": identity, "desktop": false, "public": public, "secret": secret }))
}
