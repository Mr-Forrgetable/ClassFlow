package com.classflow.app;

import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.widget.RemoteViews;

import org.json.JSONObject;

import java.util.Calendar;
import java.util.List;

public class ClassWidgetNextProvider extends AppWidgetProvider {

    @Override
    public void onUpdate(Context context, AppWidgetManager appWidgetManager, int[] appWidgetIds) {
        for (int id : appWidgetIds) {
            updateSingleWidget(context, appWidgetManager, id);
        }
    }

    public static void updateAllWidgets(Context context) {
        if (context == null) return;
        AppWidgetManager mgr = AppWidgetManager.getInstance(context);
        ComponentName cn = new ComponentName(context, ClassWidgetNextProvider.class);
        int[] ids = mgr.getAppWidgetIds(cn);
        if (ids != null) {
            for (int id : ids) {
                updateSingleWidget(context, mgr, id);
            }
        }
        // 顺带刷新锁屏可见的「下节课」常驻通知
        NextClassNotifier.refresh(context);
    }

    private static void updateSingleWidget(Context context, AppWidgetManager mgr, int widgetId) {
        String style = context.getSharedPreferences("classflow_widget", Context.MODE_PRIVATE)
                .getString(ClassWidgetTodayProvider.styleKey(), "glass");
        int nextLayout;
        switch (style == null ? "glass" : style) {
            case "light": nextLayout = R.layout.widget_next_light; break;
            case "morandi": nextLayout = R.layout.widget_next_morandi; break;
            case "dark": nextLayout = R.layout.widget_next_dark; break;
            default: nextLayout = R.layout.widget_next_glass; break;
        }
        RemoteViews views = new RemoteViews(context.getPackageName(), nextLayout);

        Intent launch = new Intent(context, MainActivity.class);
        PendingIntent pi = PendingIntent.getActivity(
                context, 3002, launch, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE
        );
        views.setOnClickPendingIntent(R.id.widget_next_root, pi);

        Calendar now = Calendar.getInstance();
        long nowMs = now.getTimeInMillis();
        JSONObject root = ClassReminderScheduler.loadSyncedPayload(context);
        List<ClassReminderScheduler.ClassOccurrence> todayList = ClassReminderScheduler.getOccurrencesForDate(root, now);

        ClassReminderScheduler.ClassOccurrence target = null;
        String statusLabel = "下节课";
        boolean isTomorrow = false;

        for (ClassReminderScheduler.ClassOccurrence c : todayList) {
            if (nowMs >= c.startMillis && nowMs <= c.endMillis) {
                target = c;
                statusLabel = "正在上课";
                break;
            }
            if (nowMs < c.startMillis) {
                target = c;
                long diffMin = Math.max(1, (c.startMillis - nowMs) / 60_000L);
                if (diffMin < 60) {
                    statusLabel = diffMin + " 分钟后";
                } else {
                    statusLabel = (diffMin / 60) + "小时" + (diffMin % 60) + "分后";
                }
                break;
            }
        }

        if (target == null) {
            Calendar tomorrow = (Calendar) now.clone();
            tomorrow.add(Calendar.DAY_OF_MONTH, 1);
            List<ClassReminderScheduler.ClassOccurrence> tomList = ClassReminderScheduler.getOccurrencesForDate(root, tomorrow);
            if (!tomList.isEmpty()) {
                target = tomList.get(0);
                statusLabel = "明日首节";
                isTomorrow = true;
            }
        }

        if (target != null) {
            views.setTextViewText(R.id.wn_status, statusLabel);
            views.setTextViewText(R.id.wn_name, target.name);
            String loc = (target.room != null && !target.room.isEmpty()) ? ("@" + target.room) : "待定教室";
            views.setTextViewText(R.id.wn_room, loc);
            views.setTextViewText(R.id.wn_time,
                    (isTomorrow ? "明天 " : "今天 ") + target.startHM + " - " + target.endHM);
        } else {
            views.setTextViewText(R.id.wn_status, "今日无课");
            views.setTextViewText(R.id.wn_name, "暂无后续课程");
            views.setTextViewText(R.id.wn_room, "点击打开 ClassFlow");
            views.setTextViewText(R.id.wn_time, "好好休息");
        }

        mgr.updateAppWidget(widgetId, views);
    }
}
