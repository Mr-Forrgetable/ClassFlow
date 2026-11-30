package com.classflow.app;

import android.Manifest;
import android.content.Context;
import android.content.Intent;
import android.appwidget.AppWidgetManager;
import android.content.ComponentName;
import android.content.SharedPreferences;
import android.content.pm.PackageManager;
import android.net.Uri;
import android.os.Build;
import android.os.PowerManager;
import android.provider.Settings;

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
}
