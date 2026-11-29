package com.classflow.app;

import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.view.View;
import android.widget.RemoteViews;

import org.json.JSONObject;

import java.util.Calendar;
import java.util.List;

public class ClassWidgetTodayProvider extends AppWidgetProvider {

    private static final String[] DAY_NAMES = {"", "周一", "周二", "周三", "周四", "周五", "周六", "周日"};

    @Override
    public void onUpdate(Context context, AppWidgetManager appWidgetManager, int[] appWidgetIds) {
        for (int id : appWidgetIds) {
            updateSingleWidget(context, appWidgetManager, id);
        }
    }

    public static void updateAllWidgets(Context context) {
        if (context == null) return;
        AppWidgetManager mgr = AppWidgetManager.getInstance(context);
        ComponentName cn = new ComponentName(context, ClassWidgetTodayProvider.class);
        int[] ids = mgr.getAppWidgetIds(cn);
        if (ids != null) {
            for (int id : ids) {
                updateSingleWidget(context, mgr, id);
            }
        }
    }

    private static void updateSingleWidget(Context context, AppWidgetManager mgr, int widgetId) {
        RemoteViews views = new RemoteViews(context.getPackageName(), R.layout.widget_today);

        Intent launch = new Intent(context, MainActivity.class);
        PendingIntent pi = PendingIntent.getActivity(
                context, 3001, launch, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE
        );
        views.setOnClickPendingIntent(R.id.widget_today_root, pi);

        Calendar now = Calendar.getInstance();
        int isoDow = ClassReminderScheduler.getIsoDayOfWeek(now);
        String dateLabel = (now.get(Calendar.MONTH) + 1) + "月" + now.get(Calendar.DAY_OF_MONTH) + "日 " + DAY_NAMES[isoDow];

        JSONObject root = ClassReminderScheduler.loadSyncedPayload(context);
        List<ClassReminderScheduler.ClassOccurrence> occs = ClassReminderScheduler.getOccurrencesForDate(root, now);

        int weekNum = 1;
        if (root != null) {
            int totalWeeks = Math.max(1, root.optInt("totalWeeks", 20));
            Calendar semMon = ClassReminderScheduler.parseMonday(root.optString("semesterStart", ""));
            weekNum = ClassReminderScheduler.computeWeekForDate(now, semMon, totalWeeks);
        }

        views.setTextViewText(R.id.wt_header_title, "第" + weekNum + "周 · " + dateLabel);
        views.setTextViewText(R.id.wt_header_badge, occs.size() + " 门课");

        int[] rowIds = {R.id.wt_row_1, R.id.wt_row_2, R.id.wt_row_3};
        int[] timeIds = {R.id.wt_r1_time, R.id.wt_r2_time, R.id.wt_r3_time};
        int[] nameIds = {R.id.wt_r1_name, R.id.wt_r2_name, R.id.wt_r3_name};
        int[] metaIds = {R.id.wt_r1_meta, R.id.wt_r2_meta, R.id.wt_r3_meta};

        if (occs.isEmpty()) {
            views.setViewVisibility(R.id.wt_empty, View.VISIBLE);
            for (int rowId : rowIds) views.setViewVisibility(rowId, View.GONE);
        } else {
            views.setViewVisibility(R.id.wt_empty, View.GONE);
            // Prioritize upcoming/ongoing courses first if more than 3
            long nowMs = System.currentTimeMillis();
            int startIndex = 0;
            if (occs.size() > 3) {
                for (int i = 0; i < occs.size(); i++) {
                    if (occs.get(i).endMillis >= nowMs) {
                        startIndex = Math.min(i, occs.size() - 3);
                        break;
                    }
                }
            }
            for (int r = 0; r < 3; r++) {
                int idx = startIndex + r;
                if (idx < occs.size()) {
                    ClassReminderScheduler.ClassOccurrence c = occs.get(idx);
                    views.setViewVisibility(rowIds[r], View.VISIBLE);
                    views.setTextViewText(timeIds[r], c.startHM);
                    views.setTextViewText(nameIds[r], c.name);
                    String meta = (c.room != null && !c.room.isEmpty() ? "@" + c.room : "待定教室")
                            + " · 第" + c.startPeriod + "-" + c.endPeriod + "节";
                    views.setTextViewText(metaIds[r], meta);
                } else {
                    views.setViewVisibility(rowIds[r], View.GONE);
                }
            }
        }

        mgr.updateAppWidget(widgetId, views);
    }
}
