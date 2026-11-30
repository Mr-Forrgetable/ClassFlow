package com.classflow.app;

import android.Manifest;
import android.content.Context;
import android.content.Intent;
import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProviderInfo;
import android.content.ComponentName;
import android.content.SharedPreferences;
import android.content.pm.PackageInfo;
import android.content.pm.PackageManager;
import android.content.pm.ResolveInfo;
import android.net.Uri;
import android.os.Build;
import android.os.PowerManager;
import android.provider.Settings;

import java.util.ArrayList;
import java.util.HashSet;
import java.util.List;
import java.util.Set;

import androidx.core.app.ActivityCompat;
import androidx.core.content.ContextCompat;

import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

@CapacitorPlugin(name = "ScheduleSync")
public class ScheduleSyncPlugin extends Plugin {

    public static final String PREFS_NAME = "classflow_native_sync";
    public static final String KEY_PAYLOAD = "schedule_payload_json";

    @PluginMethod
    public void syncSchedule(PluginCall call) {
        String payload = call.getString("payload", "");
        Context ctx = getContext();
        if (ctx == null) {
            call.reject("Context unavailable");
            return;
        }
        SharedPreferences prefs = ctx.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);
        prefs.edit().putString(KEY_PAYLOAD, payload).apply();

        ClassReminderScheduler.rescheduleAll(ctx);
        ClassWidgetTodayProvider.updateAllWidgets(ctx);
        ClassWidgetNextProvider.updateAllWidgets(ctx);

        JSObject ret = new JSObject();
        ret.put("ok", true);
        ret.put("scheduledCount", ClassReminderScheduler.getLastScheduledCount());
        call.resolve(ret);
    }

    @PluginMethod
    public void requestNotificationPermission(PluginCall call) {
        Context ctx = getContext();
        if (ctx == null) {
            call.reject("Context unavailable");
            return;
        }
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            if (ContextCompat.checkSelfPermission(ctx, Manifest.permission.POST_NOTIFICATIONS)
                    != PackageManager.PERMISSION_GRANTED && getActivity() != null) {
                ActivityCompat.requestPermissions(
                        getActivity(),
                        new String[]{Manifest.permission.POST_NOTIFICATIONS},
                        9021
                );
            }
        }
        JSObject ret = new JSObject();
        ret.put("granted", hasNotificationPermission(ctx));
        call.resolve(ret);
    }

    @PluginMethod
    public void sendTestReminder(PluginCall call) {
        Context ctx = getContext();
        if (ctx == null) {
            call.reject("Context unavailable");
            return;
        }
        String courseName = call.getString("name", "高等数学(上)");
        String room = call.getString("room", "南区 教学楼 212");
        String timeRange = call.getString("timeRange", "08:00 - 09:40");
        int minutes = call.getInt("minutes", 20);

        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU
                && ContextCompat.checkSelfPermission(ctx, Manifest.permission.POST_NOTIFICATIONS)
                != PackageManager.PERMISSION_GRANTED
                && getActivity() != null) {
            ActivityCompat.requestPermissions(
                    getActivity(),
                    new String[]{Manifest.permission.POST_NOTIFICATIONS},
                    9021
            );
        }

        ClassReminderReceiver.showHeadsUpNotification(
                ctx,
                999001,
                courseName,
                room,
                timeRange,
                minutes
        );
        JSObject ret = new JSObject();
        ret.put("ok", true);
        call.resolve(ret);
    }

    public static boolean hasNotificationPermission(Context ctx) {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.TIRAMISU) return true;
        return ContextCompat.checkSelfPermission(ctx, Manifest.permission.POST_NOTIFICATIONS)
                == PackageManager.PERMISSION_GRANTED;
    }

    /** 是否已加入「忽略电池优化」白名单 */
    @PluginMethod
    public void getWidgetStyle(PluginCall call) {
        String s = getContext().getSharedPreferences("classflow_widget", Context.MODE_PRIVATE)
                .getString(ClassWidgetTodayProvider.styleKey(), "glass");
        JSObject ret = new JSObject();
        ret.put("style", s == null ? "glass" : s);
        call.resolve(ret);
    }

    @PluginMethod
    public void setWidgetStyle(PluginCall call) {
        String s = call.getString("style", "glass");
        if (!"light".equals(s) && !"morandi".equals(s) && !"dark".equals(s)) s = "glass";
        getContext().getSharedPreferences("classflow_widget", Context.MODE_PRIVATE)
                .edit().putString(ClassWidgetTodayProvider.styleKey(), s).apply();
        ClassWidgetTodayProvider.updateAllWidgets(getContext());
        ClassWidgetNextProvider.updateAllWidgets(getContext());
        JSObject ret = new JSObject();
        ret.put("style", s);
        call.resolve(ret);
    }

    @PluginMethod
    public void isIgnoringBatteryOptimizations(PluginCall call) {
        JSObject ret = new JSObject();
        boolean ignoring = true;
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
            PowerManager pm = (PowerManager) getContext().getSystemService(Context.POWER_SERVICE);
            ignoring = pm != null && pm.isIgnoringBatteryOptimizations(getContext().getPackageName());
        }
        ret.put("ignoring", ignoring);
        call.resolve(ret);
    }

    /** 弹系统对话框申请「忽略电池优化」 */
    @PluginMethod
    public void requestIgnoreBatteryOptimizations(PluginCall call) {
        JSObject ret = new JSObject();
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.M) {
            ret.put("ok", true);
            call.resolve(ret);
            return;
        }
        try {
            Intent intent = new Intent(Settings.ACTION_REQUEST_IGNORE_BATTERY_OPTIMIZATIONS);
            intent.setData(Uri.parse("package:" + getContext().getPackageName()));
            getActivity().startActivity(intent);
            ret.put("ok", true);
        } catch (Exception e) {
            // 部分 ROM 不允许直接弹该对话框，退回到电池优化列表
            try {
                Intent fallback = new Intent(Settings.ACTION_IGNORE_BATTERY_OPTIMIZATION_SETTINGS);
                getActivity().startActivity(fallback);
                ret.put("ok", true);
                ret.put("fallback", true);
            } catch (Exception e2) {
                ret.put("ok", false);
                ret.put("error", e2.getMessage());
            }
        }
        call.resolve(ret);
    }

    @PluginMethod
    public void requestPinWidget(PluginCall call) {
        JSObject ret = new JSObject();
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) {
            ret.put("supported", false);
            ret.put("requested", false);
            ret.put("reason", "android_too_old");
            call.resolve(ret);
            return;
        }
        try {
            AppWidgetManager mgr = AppWidgetManager.getInstance(getContext());
            boolean supported = mgr.isRequestPinAppWidgetSupported();
            boolean requested = false;
            if (supported) {
                ComponentName provider = new ComponentName(getContext(), ClassWidgetTodayProvider.class);
                requested = mgr.requestPinAppWidget(provider, null, null);
            }
            ret.put("supported", supported);
            ret.put("requested", requested);
            call.resolve(ret);
        } catch (Exception e) {
            call.reject("request pin failed: " + e.getMessage());
        }
    }

    // ---- 诊断：把小组件在本机的注册情况整理成纯文本，方便用户复制/分享给开发者 ----
    @PluginMethod
    public void collectWidgetDiagnostics(PluginCall call) {
        StringBuilder sb = new StringBuilder();
        Context ctx = getContext();
        try {
            PackageInfo pi = ctx.getPackageManager().getPackageInfo(ctx.getPackageName(), 0);
            long code = Build.VERSION.SDK_INT >= 28 ? pi.getLongVersionCode() : pi.versionCode;
            sb.append("app=").append(ctx.getPackageName()).append("\n");
            sb.append("version=").append(pi.versionName).append(" (").append(code).append(")\n");
            sb.append("brand=").append(Build.BRAND).append("  manufacturer=").append(Build.MANUFACTURER).append("\n");
            sb.append("model=").append(Build.MODEL).append("\n");
            sb.append("android=").append(Build.VERSION.RELEASE).append(" (sdk ").append(Build.VERSION.SDK_INT).append(")\n");
            sb.append("rom.display=").append(Build.DISPLAY).append("\n");
            sb.append("rom.incremental=").append(Build.VERSION.INCREMENTAL).append("\n");
            try {
                Intent home = new Intent(Intent.ACTION_MAIN);
                home.addCategory(Intent.CATEGORY_HOME);
                ResolveInfo ri = ctx.getPackageManager().resolveActivity(home, PackageManager.MATCH_DEFAULT_ONLY);
                sb.append("launcher=").append(ri != null && ri.activityInfo != null ? ri.activityInfo.packageName : "unknown").append("\n");
            } catch (Exception e) {
                sb.append("launcher=error:").append(e.getMessage()).append("\n");
            }

            boolean pinSupported = false;
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                AppWidgetManager mgr0 = AppWidgetManager.getInstance(ctx);
                pinSupported = mgr0.isRequestPinAppWidgetSupported();
            }
            sb.append("pinSupported=").append(pinSupported).append("\n");

            AppWidgetManager mgr = AppWidgetManager.getInstance(ctx);
            List<AppWidgetProviderInfo> all = mgr.getInstalledProviders();
            int ours = 0;
            Set<String> pkgSet = new HashSet<String>();
            sb.append("\n-- providers of ").append(ctx.getPackageName()).append(" --\n");
            for (AppWidgetProviderInfo info : all) {
                if (info == null || info.provider == null) continue;
                pkgSet.add(info.provider.getPackageName());
                if (!ctx.getPackageName().equals(info.provider.getPackageName())) continue;
                ours++;
                float density = ctx.getResources().getDisplayMetrics().density;
                int minWdp = Math.round(info.minWidth / density);
                int minHdp = Math.round(info.minHeight / density);
                String label;
                try {
                    label = info.loadLabel(ctx.getPackageManager());
                } catch (Exception e) {
                    label = "?";
                }
                sb.append("cmp=").append(info.provider.getShortClassName())
                  .append(" label=").append(label)
                  .append(" min=").append(minWdp).append("x").append(minHdp).append("dp")
                  .append("(").append(info.minWidth).append("x").append(info.minHeight).append("px)")
                  .append(" resize=").append(info.resizeMode)
                  .append(" category=").append(info.widgetCategory)
                  .append(" update=").append(info.updatePeriodMillis)
                  .append("\n");
            }
            sb.append("ours=").append(ours).append("\n");
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                try {
                    List<AppWidgetProviderInfo> forPkg = mgr.getInstalledProvidersForPackage(ctx.getPackageName(), android.os.Process.myUserHandle());
                    sb.append("forPackage=").append(forPkg == null ? -1 : forPkg.size()).append("\n");
                } catch (Exception e) {
                    sb.append("forPackage=error:").append(e.getMessage()).append("\n");
                }
            }
            sb.append("totalProviders=").append(all.size()).append("  distinctPackages=").append(pkgSet.size()).append("\n");
            sb.append("\n-- other apps with widgets (sample) --\n");
            int shown = 0;
            for (String p0 : pkgSet) {
                if (ctx.getPackageName().equals(p0)) continue;
                sb.append(p0).append("\n");
                if (++shown >= 12) break;
            }
            sb.append("\n-- flags --\n");
            String dev = (Build.BRAND + " " + Build.MANUFACTURER + " " + Build.MODEL).toLowerCase();
            boolean miuiLike = dev.contains("xiaomi") || dev.contains("redmi") || dev.contains("poco") || dev.contains("miui");
            sb.append("miuiBrand=").append(miuiLike).append("\n");
        } catch (Exception e) {
            sb.append("ERROR: ").append(e.getClass().getSimpleName()).append(": ").append(e.getMessage()).append("\n");
        }
        JSObject ret = new JSObject();
        ret.put("report", sb.toString());
        call.resolve(ret);
    }

    @PluginMethod
    public void shareText(PluginCall call) {
        String text = call.getString("text", "");
        String title = call.getString("title", "分享");
        try {
            Intent i = new Intent(Intent.ACTION_SEND);
            i.setType("text/plain");
            i.putExtra(Intent.EXTRA_TEXT, text);
            Intent chooser = Intent.createChooser(i, title);
            chooser.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            getContext().startActivity(chooser);
            call.resolve();
        } catch (Exception e) {
            call.reject("share failed: " + e.getMessage());
        }
    }
    @PluginMethod
    public void getAppVersion(PluginCall call) {
        JSObject ret = new JSObject();
        try {
            PackageInfo pi = getContext().getPackageManager().getPackageInfo(getContext().getPackageName(), 0);
            long code = Build.VERSION.SDK_INT >= 28 ? pi.getLongVersionCode() : pi.versionCode;
            ret.put("versionName", pi.versionName);
            ret.put("versionCode", code);
        } catch (Exception e) {
            ret.put("versionName", "?");
            ret.put("versionCode", 0);
        }
        call.resolve(ret);
    }}
