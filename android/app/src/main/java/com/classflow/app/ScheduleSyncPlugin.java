package com.classflow.app;

import android.Manifest;
import android.content.Context;
import android.content.SharedPreferences;
import android.content.pm.PackageManager;
import android.os.Build;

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
}
