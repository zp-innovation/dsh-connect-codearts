//! 会话槽守卫：forward 无论成败，离开时都要把宿主会话槽关掉
//! （宿主在 close 时向上游发 idle 心跳注销；漏关会占着并发位直到心跳超时）。
//! Drop 里不能报错，best effort 静默。
pub struct SessionGuard;

impl SessionGuard {
    pub fn new() -> Self { Self }
}

impl Drop for SessionGuard {
    fn drop(&mut self) {
        let _ = agent2api_wasm_sdk::host("codearts.session.close", agent2api_wasm_sdk::json!({}));
    }
}
