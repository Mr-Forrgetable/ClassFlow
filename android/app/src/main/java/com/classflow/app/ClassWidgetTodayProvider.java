package com.classflow.app;

import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.os.Bundle;
import android.view.View;
import android.widget.RemoteViews;

import org.json.JSONObject;

import java.util.Calendar;
import java.util.List;

public class ClassWidgetTodayProvider extends AppWidgetProvider {

    private static final String[] DAY_NAMES = {"", "周一", "周二", "周三", "周四", "周五", "周六", "周日"};

    /** 小组件里最多预留的行数（与 widget_today.xml 一致） */
    private static final int MAX_ROWS = 8;

    /** 单行高度估算（dp），用于按组件高度计算能放几节 */
    private static final float ROW_HEIGHT_DP = 34f;

    /** header + 内边距 + footer 预留高度（dp） */
    private static final float CHROME_DP = 58f;

    private static final int[] ROW_IDS = {
            R.id.wt_row_1, R.id.wt_row_2, R.id.wt_row_3, R.id.wt_row_4,
            R.id.wt_row_5, R.id.wt_row_6, R.id.wt_row_7, R.id.wt_row_8
    };
    private static final int[] TIME_IDS = {
            R.id.wt_r1_time, R.id.wt_r2_time, R.id.wt_r3_time, R.id.wt_r4_time,
            R.id.wt_r5_time, R.id.wt_r6_time, R.id.wt_r7_time, R.id.wt_r8_time
    };
    private static final int[] NAME_IDS = {
            R.id.wt_r1_name, R.id.wt_r2_name, R.id.wt_r3_name, R.id.wt_r4_name,
            R.id.wt_r5_name, R.id.wt_r6_name, R.id.wt_r7_name, R.id.wt_r8_name
    };
    private static final int[] META_IDS = {
            R.id.wt_r1_meta, R.id.wt_r2_meta, R.id.wt_r3_meta, R.id.wt_r4_meta,
            R.id.wt_r5_meta, R.id.wt_r6_meta, R.id.wt_r7_meta, R.id.wt_r8_meta
    };

    @Override
    public void onUpdate(Context context, AppWidgetManager appWidgetManager, int[] appWidgetIds) {
        for (int id : appWidgetIds) {
            updateSingleWidget(context, appWidgetManager, id);
        }
    }

    @Override
    public void onAppWidgetOptionsChanged(Context context, AppWidgetManager appWidgetManager,
                                          int appWidgetId, Bundle newOptions) {
        super.onAppWidgetOptionsChanged(context, appWidgetManager, appWidgetId, newOptions);
        // 用户拉伸小组件后立刻重排，不用等下一次 30 分钟刷新
        updateSingleWidget(context, appWidgetManager, appWidgetId);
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

    /** 按当前组件高度算出能显示几节（1 ~ MAX_ROWS） */
    private static int rowsForHeight(Context context, AppWidgetManager mgr, int widgetId) {
        int rows = 3;
        try {
            Bundle opts = mgr.getAppWidgetOptions(widgetId);
            int minHeightDp = opts.getInt(AppWidgetManager.OPTION_APPWIDGET_MIN_HEIGHT, 0);
            int maxHeightDp = opts.getInt(AppWidgetManager.OPTION_APPWIDGET_MAX_HEIGHT, 0);
            int h = Math.max(minHeightDp, maxHeightDp);
            if (h <= 0) {
                // 没有 options 时按 4x3 估算
                h = 180;
            }
            rows = (int) Math.floor((h - CHROME_DP) / ROW_HEIGHT_DP);
        } catch (Exception ignored) {
        }
        if (rows < 1) rows = 1;
        if (rows > MAX_ROWS) rows = MAX_ROWS;
        return rows;
    }

    private static int widgetHeightDp(Context context, AppWidgetManager mgr, int widgetId) {
        try {
            Bundle opts = mgr.getAppWidgetOptions(widgetId);
            int minHeightDp = opts.getInt(AppWidgetManager.OPTION_APPWIDGET_MIN_HEIGHT, 0);
            int maxHeightDp = opts.getInt(AppWidgetManager.OPTION_APPWIDGET_MAX_HEIGHT, 0);
            int h = Math.max(minHeightDp, maxHeightDp);
            return h > 0 ? h : 180;
        } catch (Exception e) {
            return 180;
        }
    }

    private static int dp(Context context, float value) {
        return Math.round(value * context.getResources().getDisplayMetrics().density);
    }

    /** 0=玻璃 1=浅色 2=莫兰迪 3=纯深色 */
    static String styleKey() { return "widget_today_style"; }

    static int layoutForStyle(Context context) {
        String s = context.getSharedPreferences("classflow_widget", Context.MODE_PRIVATE)
                .getString(styleKey(), "glass");
        switch (s == null ? "glass" : s) {
            case "light": return R.layout.widget_today_light;
            case "morandi": return R.layout.widget_today_morandi;
            case "dark": return R.layout.widget_today_dark;
            default: return R.layout.widget_today_glass;
        }
    }

    private static void updateSingleWidget(Context context, AppWidgetManager mgr, int widgetId) {
        RemoteViews views = new RemoteViews(context.getPackageName(), layoutForStyle(context));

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
        views.setTextViewText(R.id.wt_header_badge, occs.size() + " 节");

        int visibleRows = rowsForHeight(context, mgr, widgetId);

        if (occs.isEmpty()) {
            views.setViewVisibility(R.id.wt_empty, View.VISIBLE);
            for (int r = 0; r < MAX_ROWS; r++) views.setViewVisibility(ROW_IDS[r], View.GONE);
            views.setViewVisibility(R.id.wt_footer, View.GONE);
            mgr.updateAppWidget(widgetId, views);
            return;
        }

        views.setViewVisibility(R.id.wt_empty, View.GONE);

        // 节数多于可见行时，优先从「还没上完的第一节」开始显示
        long nowMs = System.currentTimeMillis();
        int startIndex = 0;
        if (occs.size() > visibleRows) {
            for (int i = 0; i < occs.size(); i++) {
                if (occs.get(i).endMillis >= nowMs) {
                    startIndex = Math.min(i, occs.size() - visibleRows);
                    break;
                }
            }
        }

        int shown = 0;
        for (int r = 0; r < MAX_ROWS; r++) {
            int idx = startIndex + r;
            if (r < visibleRows && idx < occs.size()) {
                ClassReminderScheduler.ClassOccurrence c = occs.get(idx);
                boolean ongoing = nowMs >= c.startMillis && nowMs <= c.endMillis;
                views.setViewVisibility(ROW_IDS[r], View.VISIBLE);
                views.setTextViewText(TIME_IDS[r], c.startHM);
                views.setTextViewText(NAME_IDS[r], (ongoing ? "▶ " : "") + c.name);
                String room = (c.room != null && !c.room.trim().isEmpty()) ? c.room.trim() : "教室待定";
                views.setTextViewText(META_IDS[r], room + " · 第" + c.startPeriod + "-" + c.endPeriod + "节");
                shown++;
            } else {
                views.setViewVisibility(ROW_IDS[r], View.GONE);
            }
        }

        int remaining = occs.size() - startIndex - shown;
        boolean hasFooter = remaining > 0;
        if (hasFooter) {
            views.setViewVisibility(R.id.wt_footer, View.VISIBLE);
            views.setTextViewText(R.id.wt_footer, "还有 " + remaining + " 节 · 拉高小组件或点开查看");
        } else {
            views.setViewVisibility(R.id.wt_footer, View.GONE);
        }

        // 内容不足时把空白摊开：先给每行加一点间距（上限 6dp），剩下的整体垂直居中
        int heightDp = widgetHeightDp(context, mgr, widgetId);
        float neededDp = CHROME_DP + shown * ROW_HEIGHT_DP + (hasFooter ? 16f : 0f);
        int extraDp = Math.max(0, Math.round(heightDp - neededDp));
        if (extraDp > 0 && shown > 0) {
            int perRowDp = Math.min(6, extraDp / shown / 3);
            if (perRowDp > 0) {
                for (int r = 0; r < shown; r++) {
                    views.setViewPadding(ROW_IDS[r], 0, dp(context, 3.5f + perRowDp), 0, dp(context, 3.5f + perRowDp));
                }
                extraDp -= perRowDp * 2 * shown;
            }
            int topAdd = Math.max(0, Math.round(extraDp * 0.45f));
            views.setViewPadding(
                    R.id.widget_today_root,
                    dp(context, 13f), dp(context, 11f + topAdd),
                    dp(context, 13f), dp(context, 9f)
            );
        }

        mgr.updateAppWidget(widgetId, views);
    }
}
