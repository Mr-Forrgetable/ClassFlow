package com.classflow.app;

import android.content.Context;
import android.graphics.Color;
import android.os.Build;
import android.os.Bundle;
import android.os.SystemClock;
import android.os.VibrationAttributes;
import android.os.VibrationEffect;
import android.os.Vibrator;
import android.os.VibratorManager;
import android.view.HapticFeedbackConstants;
import android.view.Window;
import android.view.WindowManager;
import android.webkit.JavascriptInterface;
import android.webkit.WebView;
import android.widget.Toast;

import androidx.activity.OnBackPressedCallback;
import androidx.core.graphics.Insets;
import androidx.core.view.ViewCompat;
import androidx.core.view.WindowCompat;
import androidx.core.view.WindowInsetsCompat;
import androidx.core.view.WindowInsetsControllerCompat;

import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {

    public static volatile int latestTopInsetDp = 0;
    public static volatile int latestBottomInsetDp = 0;
    public static volatile int latestImeInsetDp = 0;
    private long lastFallbackBackMs = 0L;

    @Override
    public void onCreate(Bundle savedInstanceState) {
        registerPlugin(EduPortalPlugin.class);
        registerPlugin(ScheduleSyncPlugin.class);
        registerPlugin(AiChatPlugin.class);
        super.onCreate(savedInstanceState);
        ClassReminderReceiver.ensureChannel(this);
        NextClassNotifier.refresh(this);

        if (getBridge() != null && getBridge().getWebView() != null) {
            getBridge().getWebView().addJavascriptInterface(new HapticBridge(), "ClassFlowHaptic");
        }

        getOnBackPressedDispatcher().addCallback(this, new OnBackPressedCallback(true) {
            @Override
            public void handleOnBackPressed() {
                WebView webView = getBridge() != null ? getBridge().getWebView() : null;
                if (webView == null) {
                    handleFallbackBackPress();
                    return;
                }
                webView.evaluateJavascript(
                        "(function(){try{return(window.ClassFlowNative&&typeof window.ClassFlowNative.onBackPressed==='function')?window.ClassFlowNative.onBackPressed():'FALLBACK';}catch(e){return'FALLBACK';}})()",
                        result -> {
                            String status = result == null ? "" : result.trim();
                            if (status.length() >= 2 && status.startsWith("\"") && status.endsWith("\"")) {
                                status = status.substring(1, status.length() - 1);
                            }
                            if ("EXIT_NOW".equals(status)) {
                                if (!moveTaskToBack(true)) {
                                    finish();
                                }
                            } else if ("FALLBACK".equals(status)) {
                                handleFallbackBackPress();
                            }
                        }
                );
            }
        });

        Window window = getWindow();
        if (window != null) {
            WindowCompat.setDecorFitsSystemWindows(window, false);
            window.setStatusBarColor(Color.TRANSPARENT);
            window.setNavigationBarColor(Color.TRANSPARENT);
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                window.setNavigationBarContrastEnforced(false);
            }
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
                WindowManager.LayoutParams lp = window.getAttributes();
                lp.layoutInDisplayCutoutMode = WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_SHORT_EDGES;
                window.setAttributes(lp);
            }

            WindowInsetsControllerCompat ctrl = WindowCompat.getInsetsController(window, window.getDecorView());
            if (ctrl != null) {
                ctrl.setAppearanceLightStatusBars(false);
                ctrl.setAppearanceLightNavigationBars(false);
            }

            ViewCompat.setOnApplyWindowInsetsListener(window.getDecorView(), (v, windowInsets) -> {
                Insets bars = windowInsets.getInsets(
                        WindowInsetsCompat.Type.systemBars() | WindowInsetsCompat.Type.displayCutout()
                );
                Insets ime = windowInsets.getInsets(WindowInsetsCompat.Type.ime());
                float density = getResources().getDisplayMetrics().density;
                if (density <= 0f) density = 1f;
                int topDp = Math.round(bars.top / density);
                int bottomDp = Math.round(bars.bottom / density);
                int imeDp = Math.round(Math.max(0, ime.bottom - bars.bottom) / density);
                latestTopInsetDp = topDp;
                latestBottomInsetDp = bottomDp;
                latestImeInsetDp = imeDp;

                if (getBridge() != null && getBridge().getWebView() != null) {
                    WebView webView = getBridge().getWebView();
                    webView.post(() -> applyInsetsToWebView(webView, topDp, bottomDp, imeDp));
                }
                return ViewCompat.onApplyWindowInsets(v, windowInsets);
            });
            ViewCompat.requestApplyInsets(window.getDecorView());
        }
    }

    private void handleFallbackBackPress() {
        long now = SystemClock.elapsedRealtime();
        if (now - lastFallbackBackMs < 2000L) {
            lastFallbackBackMs = 0L;
            if (!moveTaskToBack(true)) {
                finish();
            }
        } else {
            lastFallbackBackMs = now;
            Toast.makeText(this, "再滑一次返回桌面", Toast.LENGTH_SHORT).show();
        }
    }

    public static void applyInsetsToWebView(WebView webView, int topDp, int bottomDp, int imeDp) {
        if (webView == null) return;
        String js = "document.documentElement.style.setProperty('--android-safe-top','" + topDp + "px');"
                + "document.documentElement.style.setProperty('--android-safe-bottom','" + bottomDp + "px');"
                + "document.documentElement.style.setProperty('--android-ime-bottom','" + imeDp + "px');";
        webView.evaluateJavascript(js, null);
    }

    public final class HapticBridge {
        @JavascriptInterface
        public void trigger(final String level) {
            final String mode = level == null ? "tap" : level;
            try {
                Vibrator vibrator = null;
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
                    VibratorManager vm = (VibratorManager) getSystemService(Context.VIBRATOR_MANAGER_SERVICE);
                    if (vm != null) {
                        vibrator = vm.getDefaultVibrator();
                    }
                } else {
                    vibrator = (Vibrator) getSystemService(Context.VIBRATOR_SERVICE);
                }

                if (vibrator != null && vibrator.hasVibrator()) {
                    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                        int effectId = VibrationEffect.EFFECT_CLICK;
                        if ("tick".equals(mode)) {
                            effectId = VibrationEffect.EFFECT_TICK;
                        } else if ("heavy".equals(mode)) {
                            effectId = VibrationEffect.EFFECT_HEAVY_CLICK;
                        }
                        VibrationEffect effect = VibrationEffect.createPredefined(effectId);
                        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
                            vibrator.vibrate(effect, VibrationAttributes.createForUsage(VibrationAttributes.USAGE_TOUCH));
                        } else {
                            vibrator.vibrate(effect);
                        }
                        return;
                    }
                    long ms = "tick".equals(mode) ? 8L : ("heavy".equals(mode) ? 18L : 12L);
                    int amp = "tick".equals(mode) ? 70 : ("heavy".equals(mode) ? 180 : 120);
                    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                        vibrator.vibrate(VibrationEffect.createOneShot(ms, amp));
                    } else {
                        vibrator.vibrate(ms);
                    }
                    return;
                }
            } catch (Exception ignored) {}

            runOnUiThread(() -> {
                Window w = getWindow();
                if (w != null) {
                    w.getDecorView().performHapticFeedback(
                            HapticFeedbackConstants.KEYBOARD_TAP,
                            HapticFeedbackConstants.FLAG_IGNORE_VIEW_SETTING
                    );
                }
            });
        }
    }
}
