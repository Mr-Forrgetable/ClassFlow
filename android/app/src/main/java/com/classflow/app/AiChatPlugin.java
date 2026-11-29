package com.classflow.app;

import android.util.Log;

import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.BufferedInputStream;
import java.io.ByteArrayOutputStream;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.ScheduledExecutorService;
import java.util.concurrent.ScheduledFuture;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicBoolean;

/**
 * ClassFlow 本地 AI 桥。
 * WebView 里 fetch 会被 CORS 拦住，所以由原生发请求，逐段把 delta 回抛给页面。
 * 支持两种引擎：本地 Ollama（/api/chat，NDJSON 流）与云端 OpenAI 兼容接口（/v1/chat/completions，SSE 流）。
 * 云端 API Key 用 AndroidKeyStore 加密后存本地，页面永远不拿到明文。
 */
@CapacitorPlugin(name = "AiChat")
public class AiChatPlugin extends Plugin {

    private static final String TAG = "ClassFlowAi";

    private final ExecutorService io = Executors.newCachedThreadPool();
    private final ScheduledExecutorService timer = Executors.newScheduledThreadPool(1);
    private final ConcurrentHashMap<String, HttpURLConnection> active = new ConcurrentHashMap<>();
    private final ConcurrentHashMap<String, Boolean> aborted = new ConcurrentHashMap<>();

    @PluginMethod
    public void streamAiChat(PluginCall call) {
        final String requestId = call.getString("requestId", "");
        final String baseUrl = trimSlash(call.getString("baseUrl", ""));
        final String engine = "cloud".equalsIgnoreCase(call.getString("engine", "local")) ? "cloud" : "local";
                String apiKey = call.getString("apiKey", "");
                if (apiKey == null) apiKey = "";
                apiKey = apiKey.trim();
                if ("cloud".equals(engine) && apiKey.isEmpty()) {
                    try { apiKey = AiKeyStore.load(getContext()); } catch (Exception ignored) {}
                }
                final String cloudKey = apiKey;
                final String model = call.getString("model", "qwen3.5:9b");
        final String messagesJson = call.getString("messagesJson", "[]");
        final int connectTimeoutMs = clamp(call.getInt("connectTimeoutMs", 5000), 2000, 20000);
        final int firstTokenTimeoutMs = clamp(call.getInt("firstTokenTimeoutMs", 45000), 5000, 120000);
        final int totalTimeoutMs = clamp(call.getInt("totalTimeoutMs", 150000), 15000, 300000);
        final int maxTokens = clamp(call.getInt("maxTokens", 400), 64, 2048);

        if (requestId.isEmpty()) {
            call.reject("缺少 requestId");
            return;
        }
        if (baseUrl.isEmpty()) {
            call.reject("缺少 baseUrl");
            return;
        }

        aborted.remove(requestId);

        io.execute(() -> {
            ScheduledFuture<?> watchdog = null;
            final AtomicBoolean totalTimedOut = new AtomicBoolean(false);
            HttpURLConnection conn = null;
            try {
                JSONArray messages = new JSONArray(messagesJson);
                watchdog = timer.schedule(() -> {
                    totalTimedOut.set(true);
                    HttpURLConnection c = active.get(requestId);
                    if (c != null) {
                        try { c.disconnect(); } catch (Exception ignored) {}
                    }
                }, totalTimeoutMs, TimeUnit.MILLISECONDS);

                final boolean cloud = "cloud".equals(engine);
                if (cloud && cloudKey.isEmpty()) {
                    String msg = "还没有配置云端 API Key，请在 AI 设置里填入后重试";
                    emit(requestId, "error", null, null, msg, model);
                    call.resolve(result(false, msg, model, false));
                    return;
                }

                String endpoint = cloud ? openAiChatUrl(baseUrl) : (baseUrl + "/api/chat");
                conn = (HttpURLConnection) new URL(endpoint).openConnection();
                conn.setRequestMethod("POST");
                conn.setConnectTimeout(connectTimeoutMs);
                conn.setReadTimeout(firstTokenTimeoutMs);
                conn.setDoOutput(true);
                conn.setRequestProperty("Content-Type", "application/json");
                conn.setRequestProperty("Accept", cloud ? "text/event-stream" : "application/x-ndjson");
                conn.setRequestProperty("User-Agent", "ClassFlow/1.2 (Android; ai-" + engine + ")");
                if (cloud) conn.setRequestProperty("Authorization", "Bearer " + cloudKey);
                active.put(requestId, conn);

                JSONObject body = new JSONObject();
                body.put("model", model);
                body.put("messages", messages);
                body.put("stream", true);
                if (cloud) {
                    body.put("temperature", 0.4);
                    body.put("max_tokens", maxTokens);
                } else {
                    body.put("think", false);
                    body.put("keep_alive", "30m");
                    JSONObject options = new JSONObject();
                    options.put("temperature", 0.4);
                    options.put("num_ctx", 4096);
                    options.put("num_predict", maxTokens);
                    body.put("options", options);
                }

                byte[] payload = body.toString().getBytes(StandardCharsets.UTF_8);
                try (OutputStream os = conn.getOutputStream()) {
                    os.write(payload);
                }

                int status = conn.getResponseCode();
                if (status != 200) {
                    String errBody = readStreamText(status >= 400 ? conn.getErrorStream() : conn.getInputStream());
                    String msg = "服务返回 HTTP " + status;
                    if (errBody != null && !errBody.isEmpty()) {
                        msg += "：" + errBody.substring(0, Math.min(160, errBody.length()));
                    }
                    emit(requestId, "error", null, null, msg, model);
                    call.resolve(result(false, msg, model, false));
                    return;
                }

                // 首字窗口到达后，把读超时放宽到剩余总时长
                long deadline = System.currentTimeMillis() + totalTimeoutMs;
                boolean firstToken = false;
                StringBuilder acc = new StringBuilder();
                int chunkCount = 0;

                try (InputStream rawStream = conn.getInputStream();
                     BufferedInputStream in = new BufferedInputStream(rawStream)) {
                    java.io.ByteArrayOutputStream line = new java.io.ByteArrayOutputStream();
                    int b;
                    while ((b = in.read()) != -1) {
                        if (aborted.containsKey(requestId)) {
                            emit(requestId, "aborted", null, acc.toString(), null, model);
                            call.resolve(result(false, "已停止", model, true));
                            return;
                        }
                        if (b == '\n') {
                            String text = new String(line.toByteArray(), StandardCharsets.UTF_8).trim();
                                    line.reset();
                                    if (text.isEmpty()) continue;
                                    if (text.startsWith("data:")) text = text.substring(5).trim();
                                    if (text.isEmpty()) continue;
                                    if ("[DONE]".equals(text)) break;
                                    JSONObject obj;
                                    try { obj = new JSONObject(text); } catch (Exception e) { continue; }

                                    String content = null;
                                    boolean done = false;
                                    JSONObject msgObj = obj.optJSONObject("message");
                                    if (msgObj != null) {
                                        content = msgObj.optString("content", "");
                                        done = obj.optBoolean("done", false);
                                    } else {
                                        JSONArray choices = obj.optJSONArray("choices");
                                        if (choices != null && choices.length() > 0) {
                                            JSONObject c0 = choices.optJSONObject(0);
                                            if (c0 != null) {
                                                JSONObject delta = c0.optJSONObject("delta");
                                                if (delta != null) content = delta.optString("content", "");
                                                String fin = c0.optString("finish_reason", "");
                                                done = fin != null && !fin.isEmpty() && !"null".equals(fin);
                                            }
                                        }
                                    }

                            if (content != null && !content.isEmpty()) {
                                if (!firstToken) {
                                    firstToken = true;
                                    int remaining = (int) Math.max(3000L, deadline - System.currentTimeMillis());
                                    try { conn.setReadTimeout(remaining); } catch (Exception ignored) {}
                                }
                                acc.append(content);
                                chunkCount++;
                                emitDelta(requestId, content, model, chunkCount);
                            }
                            if (done) break;
                        } else if (b != '\r') {
                            line.write(b);
                        }
                    }
                }

                if (!firstToken) {
                    String msg = totalTimedOut.get()
                            ? "模型响应超时（" + (totalTimeoutMs / 1000) + " 秒），可能是电脑上 Ollama 未启动或模型正在冷加载"
                            : "模型没有返回内容，请检查电脑上的 Ollama 是否在运行";
                    emit(requestId, "error", null, null, msg, model);
                    call.resolve(result(false, msg, model, false));
                    return;
                }

                emit(requestId, "done", null, acc.toString(), null, model);
                call.resolve(result(true, null, model, false));
            } catch (Exception e) {
                String msg = e.getMessage() != null ? e.getMessage() : e.getClass().getSimpleName();
                if (aborted.containsKey(requestId)) {
                    emit(requestId, "aborted", null, null, null, model);
                    call.resolve(result(false, "已停止", model, true));
                } else {
                    String friendly = msg.contains("timeout") || msg.contains("Timeout")
                            ? "连接超时：请确认电脑开着、Ollama 在运行、网络能到服务器"
                            : "请求失败：" + msg;
                    emit(requestId, "error", null, null, friendly, model);
                    call.resolve(result(false, friendly, model, false));
                }
            } finally {
                if (watchdog != null) watchdog.cancel(false);
                active.remove(requestId);
                aborted.remove(requestId);
                if (conn != null) {
                    try { conn.disconnect(); } catch (Exception ignored) {}
                }
            }
        });
    }

    @PluginMethod
    public void abortAiChat(PluginCall call) {
        String requestId = call.getString("requestId", "");
        if (!requestId.isEmpty()) {
            aborted.put(requestId, Boolean.TRUE);
            HttpURLConnection c = active.get(requestId);
            if (c != null) {
                try { c.disconnect(); } catch (Exception ignored) {}
            }
        }
        call.resolve();
    }

    /** 预热：用极短请求把模型加载进显存，避免首次提问等 20 秒。 */
    @PluginMethod
    public void warmupAi(PluginCall call) {
        final String baseUrl = trimSlash(call.getString("baseUrl", ""));
        final String model = call.getString("model", "qwen3.5:9b");
        if (baseUrl.isEmpty()) { call.reject("缺少 baseUrl"); return; }

        io.execute(() -> {
            HttpURLConnection conn = null;
            try {
                conn = (HttpURLConnection) new URL(baseUrl + "/api/chat").openConnection();
                conn.setRequestMethod("POST");
                conn.setConnectTimeout(5000);
                conn.setReadTimeout(120000);
                conn.setDoOutput(true);
                conn.setRequestProperty("Content-Type", "application/json");
                conn.setRequestProperty("User-Agent", "ClassFlow/1.1 (Android; warmup)");

                JSONObject body = new JSONObject();
                body.put("model", model);
                JSONArray msgs = new JSONArray();
                JSONObject m = new JSONObject();
                m.put("role", "user");
                m.put("content", "hi");
                msgs.put(m);
                body.put("messages", msgs);
                body.put("stream", false);
                body.put("think", false);
                body.put("keep_alive", "24h");
                JSONObject options = new JSONObject();
                options.put("num_predict", 1);
                options.put("num_ctx", 4096);
                body.put("options", options);

                try (OutputStream os = conn.getOutputStream()) {
                    os.write(body.toString().getBytes(StandardCharsets.UTF_8));
                }
                int status = conn.getResponseCode();
                JSObject ret = new JSObject();
                ret.put("ok", status == 200);
                ret.put("status", status);
                call.resolve(ret);
            } catch (Exception e) {
                JSObject ret = new JSObject();
                ret.put("ok", false);
                ret.put("error", e.getMessage() != null ? e.getMessage() : e.getClass().getSimpleName());
                call.resolve(ret);
            } finally {
                if (conn != null) { try { conn.disconnect(); } catch (Exception ignored) {} }
            }
        });
    }

    /** 连通性测试：GET /api/tags。 */
    @PluginMethod
    public void testAiConnection(PluginCall call) {
        final String baseUrl = trimSlash(call.getString("baseUrl", ""));
        final String engineName = "cloud".equalsIgnoreCase(call.getString("engine", "local")) ? "cloud" : "local";
        String apiKeyRaw = call.getString("apiKey", "");
        if (apiKeyRaw == null) apiKeyRaw = "";
        apiKeyRaw = apiKeyRaw.trim();
        if ("cloud".equals(engineName) && apiKeyRaw.isEmpty()) {
            try { apiKeyRaw = AiKeyStore.load(getContext()); } catch (Exception ignored) {}
        }
        final String testKey = apiKeyRaw;
        if ("cloud".equals(engineName) && testKey.isEmpty()) {
            JSObject early = new JSObject();
            early.put("ok", false);
            early.put("error", "还没有填云端 API Key");
            call.resolve(early);
            return;
        }
        if (baseUrl.isEmpty()) { call.reject("缺少 baseUrl"); return; }

        io.execute(() -> {
            HttpURLConnection conn = null;
            JSObject ret = new JSObject();
            try {
                long t0 = System.currentTimeMillis();
                final boolean cloudTest = "cloud".equals(engineName);
                String pingUrl = cloudTest ? (openAiBaseOf(baseUrl) + "/models") : (baseUrl + "/api/tags");
                conn = (HttpURLConnection) new URL(pingUrl).openConnection();
                conn.setRequestMethod("GET");
                conn.setConnectTimeout(6000);
                conn.setReadTimeout(8000);
                conn.setRequestProperty("User-Agent", "ClassFlow/1.2 (Android; ping-" + engineName + ")");
                if (cloudTest) conn.setRequestProperty("Authorization", "Bearer " + testKey);
                int status = conn.getResponseCode();
                String body = readStreamText(status >= 400 ? conn.getErrorStream() : conn.getInputStream());
                ret.put("ok", status == 200);
                ret.put("status", status);
                ret.put("elapsedMs", System.currentTimeMillis() - t0);
                if (status == 200 && body != null) {
                    try {
                        JSONArray models = new JSONObject(body).optJSONArray("models");
                        ret.put("modelCount", models != null ? models.length() : 0);
                        if (models != null && models.length() > 0) {
                            ret.put("firstModel", models.optJSONObject(0) != null
                                    ? models.optJSONObject(0).optString("name", "") : "");
                        }
                    } catch (Exception ignored) {}
                }
                call.resolve(ret);
            } catch (Exception e) {
                ret.put("ok", false);
                ret.put("error", e.getMessage() != null ? e.getMessage() : e.getClass().getSimpleName());
                call.resolve(ret);
            } finally {
                if (conn != null) { try { conn.disconnect(); } catch (Exception ignored) {} }
            }
        });
    }

    /** 保存 / 清除云端 API Key（加密存本地，页面只能拿到掩码）。 */
    @PluginMethod
    public void saveCloudApiKey(PluginCall call) {
        String key = call.getString("apiKey", "");
        if (key == null) key = "";
        key = key.trim();
        try {
            if (key.isEmpty()) AiKeyStore.clear(getContext());
            else AiKeyStore.save(getContext(), key);
            JSObject ret = new JSObject();
            ret.put("ok", true);
            ret.put("hasKey", !key.isEmpty());
            ret.put("masked", maskKey(key));
            call.resolve(ret);
        } catch (Exception e) {
            call.reject("保存 API Key 失败：" + (e.getMessage() != null ? e.getMessage() : e.getClass().getSimpleName()));
        }
    }

    /** 查询云端 Key 状态（只回掩码）。 */
    @PluginMethod
    public void getCloudApiKeyState(PluginCall call) {
        String key = null;
        try { key = AiKeyStore.load(getContext()); } catch (Exception ignored) {}
        JSObject ret = new JSObject();
        ret.put("hasKey", key != null && !key.isEmpty());
        ret.put("masked", maskKey(key));
        call.resolve(ret);
    }

    // ---------- helpers ----------

    private static String maskKey(String key) {
        if (key == null || key.isEmpty()) return "";
        if (key.length() <= 8) return "••••";
        return key.substring(0, 4) + "••••" + key.substring(key.length() - 4);
    }

    private static String openAiBaseOf(String baseUrl) {
        String b = trimSlash(baseUrl);
        if (b.endsWith("/v1")) return b;
        return b + "/v1";
    }

    private static String openAiChatUrl(String baseUrl) {
        return openAiBaseOf(baseUrl) + "/chat/completions";
    }

    private static String cloudErrorText(int code, String body) {
        String snippet = "";
        if (body != null && !body.isEmpty()) {
            snippet = body.replaceAll("\\s+", " ");
            if (snippet.length() > 160) snippet = snippet.substring(0, 160) + "…";
        }
        switch (code) {
            case 401: return "云端拒绝了请求：API Key 无效或已过期（401）";
            case 402: return "云端账户余额不足（402）";
            case 403: return "云端拒绝访问（403），请检查 Key 权限或地区限制";
            case 404: return "云端接口地址不对（404）：请确认 Base URL（一般到 .../v1 为止）";
            case 429: return "云端限流或额度用尽（429），请稍后重试";
            case 500: case 502: case 503: case 504:
                return "云端服务暂时不可用（" + code + "），请稍后重试";
            default:
                return "云端返回 HTTP " + code + (snippet.isEmpty() ? "" : "：" + snippet);
        }
    }

    

    private void emitDelta(String requestId, String delta, String model, int index) {
        JSObject data = new JSObject();
        data.put("requestId", requestId);
        data.put("type", "delta");
        data.put("delta", delta);
        data.put("model", model);
        data.put("index", index);
        notifyListeners("aiStream", data);
    }

    private void emit(String requestId, String type, String delta, String text, String error, String model) {
        JSObject data = new JSObject();
        data.put("requestId", requestId);
        data.put("type", type);
        if (delta != null) data.put("delta", delta);
        if (text != null) data.put("text", text);
        if (error != null) data.put("error", error);
        if (model != null) data.put("model", model);
        notifyListeners("aiStream", data);
    }

    private JSObject result(boolean ok, String error, String model, boolean abortedFlag) {
        JSObject ret = new JSObject();
        ret.put("ok", ok);
        ret.put("model", model);
        if (error != null) ret.put("error", error);
        ret.put("aborted", abortedFlag);
        return ret;
    }

    private static String trimSlash(String url) {
        if (url == null) return "";
        String s = url.trim();
        while (s.endsWith("/")) s = s.substring(0, s.length() - 1);
        return s;
    }

    private static int clamp(int v, int min, int max) {
        return Math.max(min, Math.min(max, v));
    }

    private static String readStreamText(InputStream is) {
        if (is == null) return "";
        try (InputStream in = is; ByteArrayOutputStream bos = new ByteArrayOutputStream()) {
            byte[] buf = new byte[4096];
            int n;
            while ((n = in.read(buf)) != -1) bos.write(buf, 0, n);
            return new String(bos.toByteArray(), StandardCharsets.UTF_8);
        } catch (Exception e) {
            return "";
        }
    }
}
