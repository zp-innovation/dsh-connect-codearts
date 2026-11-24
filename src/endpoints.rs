//! CodeArts 的全部端点与指纹常量。三台主机分工：
//! snap-access=区域 API（对话/目录/统计/福利），opengw=福利网关（签名带 Host），sts 只由宿主换证使用。
pub const PROVIDER: &str = "codearts";
pub const BASE_URL: &str = "https://snap-access.cn-north-4.myhuaweicloud.com";
pub const BENEFIT_GATEWAY_URL: &str = "https://opengw.developer.huaweicloud.com";
pub const CHAT_PATH: &str = "/api/v2/chat/completions";
pub const STATISTICS_PATH: &str = "/snap-manager/v1/statistics/plugin";
/// 客户端指纹默认档（照参考实现 config 默认值；参与签名，不能随手改）。
pub const PLUGIN_NAME: &str = "snap_vscode";
pub const PLUGIN_VERSION: &str = "26.9.101";
pub const LANGUAGE: &str = "en-us";
/// 上游对 max_tokens 的平台级硬顶（65536 过、65537 起整条拒收 InferHub.001001005.400）。
pub const MAX_OUTPUT_TOKENS: i64 = 65536;
