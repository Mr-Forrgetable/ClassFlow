package com.classflow.app;

import android.annotation.SuppressLint;
import android.app.Activity;
import android.content.Intent;
import android.graphics.Color;
import android.graphics.Typeface;
import android.os.Bundle;
import android.util.TypedValue;
import android.view.Gravity;
import android.view.View;
import android.view.ViewGroup;
import android.webkit.CookieManager;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.Button;
import android.widget.LinearLayout;
import android.widget.ProgressBar;
import android.widget.TextView;
import android.widget.Toast;

import androidx.appcompat.app.AppCompatActivity;
import androidx.core.graphics.Insets;
import androidx.core.view.ViewCompat;
import androidx.core.view.WindowCompat;
import androidx.core.view.WindowInsetsCompat;

import org.json.JSONTokener;

public class EduPortalActivity extends AppCompatActivity {

    public static final String EXTRA_URL = "extra_edu_url";
    public static final String EXTRA_HTML = "extra_edu_html";

    // Static handoff avoids Binder TransactionTooLargeException on large university HTML pages
    private static volatile String capturedHtmlBuffer = null;

    public static String consumeCapturedHtml() {
        String data = capturedHtmlBuffer;
        capturedHtmlBuffer = null;
        return data;
    }

    private WebView webView;
    private ProgressBar progressBar;
    private TextView titleView;

    @SuppressLint("SetJavaScriptEnabled")
    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        WindowCompat.setDecorFitsSystemWindows(getWindow(), false);
        getWindow().setStatusBarColor(Color.parseColor("#0F141E"));

        String url = getIntent().getStringExtra(EXTRA_URL);
        if (url == null || url.trim().isEmpty()) {
            finish();
            return;
        }

        LinearLayout root = new LinearLayout(this);
        root.setOrientation(LinearLayout.VERTICAL);
        root.setBackgroundColor(Color.parseColor("#0F141E"));
        root.setLayoutParams(new ViewGroup.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT,
                ViewGroup.LayoutParams.MATCH_PARENT
        ));

        // Top Toolbar
        LinearLayout toolbar = new LinearLayout(this);
        toolbar.setOrientation(LinearLayout.HORIZONTAL);
        toolbar.setGravity(Gravity.CENTER_VERTICAL);
        toolbar.setBackgroundColor(Color.parseColor("#172030"));
        int padH = dp(12);
        int padV = dp(10);
        toolbar.setPadding(padH, padV, padH, padV);

        Button btnClose = new Button(this);
        btnClose.setText("返回");
        btnClose.setTextColor(Color.parseColor("#E5ECF6"));
        btnClose.setBackgroundColor(Color.TRANSPARENT);
        btnClose.setTextSize(TypedValue.COMPLEX_UNIT_SP, 14);
        btnClose.setMinimumWidth(dp(54));
        btnClose.setOnClickListener(v -> {
            setResult(Activity.RESULT_CANCELED);
            finish();
        });

        titleView = new TextView(this);
        titleView.setText("教务系统登录");
        titleView.setTextColor(Color.WHITE);
        titleView.setTextSize(TypedValue.COMPLEX_UNIT_SP, 15);
        titleView.setTypeface(null, Typeface.BOLD);
        titleView.setSingleLine(true);
        titleView.setGravity(Gravity.CENTER);
        LinearLayout.LayoutParams titleLp = new LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f);
        titleView.setLayoutParams(titleLp);

        Button btnExtract = new Button(this);
        btnExtract.setText("提取课表");
        btnExtract.setTextColor(Color.WHITE);
        btnExtract.setBackgroundColor(Color.parseColor("#638CFF"));
        btnExtract.setTextSize(TypedValue.COMPLEX_UNIT_SP, 13);
        btnExtract.setTypeface(null, Typeface.BOLD);
        btnExtract.setPadding(dp(12), dp(6), dp(12), dp(6));
        btnExtract.setOnClickListener(v -> extractPageHtml());

        toolbar.addView(btnClose);
        toolbar.addView(titleView);
        toolbar.addView(btnExtract);

        progressBar = new ProgressBar(this, null, android.R.attr.progressBarStyleHorizontal);
        progressBar.setLayoutParams(new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, dp(3)));
        progressBar.setMax(100);

        webView = new WebView(this);
        webView.setLayoutParams(new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, 0, 1f
        ));

        WebSettings settings = webView.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);
        settings.setSupportZoom(true);
        settings.setBuiltInZoomControls(true);
        settings.setDisplayZoomControls(false);
        settings.setUseWideViewPort(true);
        settings.setLoadWithOverviewMode(true);
        settings.setMixedContentMode(WebSettings.MIXED_CONTENT_COMPATIBILITY_MODE);

        CookieManager.getInstance().setAcceptCookie(true);
        CookieManager.getInstance().setAcceptThirdPartyCookies(webView, true);

        webView.setWebViewClient(new WebViewClient() {
            @Override
            public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                return false;
            }
        });

        webView.setWebChromeClient(new WebChromeClient() {
            @Override
            public void onProgressChanged(WebView view, int newProgress) {
                progressBar.setProgress(newProgress);
                progressBar.setVisibility(newProgress >= 100 ? View.GONE : View.VISIBLE);
            }

            @Override
            public void onReceivedTitle(WebView view, String title) {
                if (title != null && !title.trim().isEmpty()) {
                    titleView.setText(title.trim());
                }
            }
        });

        root.addView(toolbar);
        root.addView(progressBar);
        root.addView(webView);
        setContentView(root);

        ViewCompat.setOnApplyWindowInsetsListener(root, (v, insets) -> {
            Insets bars = insets.getInsets(WindowInsetsCompat.Type.systemBars());
            v.setPadding(0, bars.top, 0, bars.bottom);
            return insets;
        });

        webView.loadUrl(url);
    }

    private void extractPageHtml() {
        if (webView == null) return;
        String js = "(function(){"
                + "var parts=[document.documentElement?document.documentElement.outerHTML:''];"
                + "try{var frames=document.querySelectorAll('iframe,frame');"
                + "for(var i=0;i<frames.length;i++){try{var d=frames[i].contentDocument;"
                + "if(d&&d.documentElement){parts.push(d.documentElement.outerHTML);}}catch(e){}}"
                + "}catch(e){}"
                + "return parts.join('\\n<!--FRAME-->\\n');"
                + "})()";

        webView.evaluateJavascript(js, value -> {
            if (value == null || "null".equals(value)) {
                Toast.makeText(this, "未能读取页面内容，请等待页面加载完成", Toast.LENGTH_SHORT).show();
                return;
            }
            try {
                Object parsed = new JSONTokener(value).nextValue();
                String html = parsed instanceof String ? (String) parsed : value;
                capturedHtmlBuffer = html;
                Intent data = new Intent();
                data.putExtra(EXTRA_HTML, "");
                setResult(Activity.RESULT_OK, data);
                finish();
            } catch (Exception e) {
                Toast.makeText(this, "提取页面失败：" + e.getMessage(), Toast.LENGTH_SHORT).show();
            }
        });
    }

    @Override
    public void onBackPressed() {
        if (webView != null && webView.canGoBack()) {
            webView.goBack();
        } else {
            setResult(Activity.RESULT_CANCELED);
            super.onBackPressed();
        }
    }

    @Override
    protected void onDestroy() {
        if (webView != null) {
            webView.destroy();
            webView = null;
        }
        super.onDestroy();
    }

    private int dp(int val) {
        return Math.round(TypedValue.applyDimension(
                TypedValue.COMPLEX_UNIT_DIP, val, getResources().getDisplayMetrics()));
    }
}
