package com.classflow.app;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.os.Build;

import androidx.core.app.NotificationCompat;

import org.json.JSONObject;

import java.util.Calendar;
import java.util.List;

/**
 * 锁屏可见的「下节课」常驻通知。
 *
 * 用途：荣耀锁屏小组件需要包名白名单（开发者邮件申请），在未获授权前用常驻通知
 * 达到近似效果——通知在锁屏上默认可见，且用 Chronometer 倒计时无需频繁刷新。
 *
 * 展示规则：
 *  - 正在上课：标题「正在上课 · 课程名」
 *  - 3 小时内有课：标题「课程名 · 教室」，倒计时到开始时间
 *  - 今天已无课但明天有：显示明日首节（避免周末/晚间通知消失）
 *  - 都没有：取消通知
 */
public final class NextClassNotifier {

    private static final String CHANNEL_ID = "classflow_next_class_v1";
    private static final int NOTIFICATION_ID = 4101;
    private static final long VISIBLE_WINDOW_MS = 3L * 60L * 60L * 1000L;

    private NextClassNotifier() {
    }

    public static void refresh(Context context) {
        if (context == null) return;
        NotificationManager nm = (NotificationManager) context.getSystemService(Context.NOTIFICATION_SERVICE);
        if (nm == null) return;
        ensureChannel(context, nm);

        Calendar now = Calendar.getInstance();
        long nowMs = now.getTimeInMillis();
        JSONObject root = ClassReminderScheduler.loadSyncedPayload(context);
        List<ClassReminderScheduler.ClassOccurrence> today =
                ClassReminderScheduler.getOccurrencesForDate(root, now);

        ClassReminderScheduler.ClassOccurrence target = null;
        boolean inClass = false;
        for (ClassReminderScheduler.ClassOccurrence c : today) {
            if (nowMs >= c.startMillis && nowMs <= c.endMillis) {
                target = c;
                inClass = true;
                break;
            }
            if (nowMs < c.startMillis) {
                target = c;
                break;
            }
        }

        boolean tomorrow = false;
        if (target == null) {
            Calendar next = (Calendar) now.clone();
            next.add(Calendar.DAY_OF_MONTH, 1);
            List<ClassReminderScheduler.ClassOccurrence> list =
                    ClassReminderScheduler.getOccurrencesForDate(root, next);
            if (!list.isEmpty()) {
                target = list.get(0);
                tomorrow = true;
            }
        }

        if (target == null) {
            nm.cancel(NOTIFICATION_ID);
            return;
        }

        long deltaMs = target.startMillis - nowMs;
        if (!inClass && !tomorrow && deltaMs > VISIBLE_WINDOW_MS) {
            // 离得太远，先不打扰；等临近再出现
            nm.cancel(NOTIFICATION_ID);
            return;
        }

        String room = (target.room != null && !target.room.trim().isEmpty())
                ? target.room.trim() : "教室待定";
        String timeRange = target.startHM + "–" + target.endHM;

        String title;
        String text;
        if (inClass) {
            title = "正在上课 · " + target.name;
            text = room + " · " + timeRange + " 结束";
        } else if (tomorrow) {
            title = "明天 " + target.startHM + " · " + target.name;
            text = room + " · 明日首节课";
        } else {
            long minutes = Math.max(1L, deltaMs / 60_000L);
            title = target.name + " · " + room;
            text = (minutes < 60
                    ? (minutes + " 分钟后开始")
                    : ((minutes / 60) + " 小时 " + (minutes % 60) + " 分后开始")) + " · " + timeRange;
        }

        Intent open = new Intent(context, MainActivity.class);
        open.setFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP);
        PendingIntent contentPi = PendingIntent.getActivity(
                context, 4101, open, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);

        NotificationCompat.Builder b = new NotificationCompat.Builder(context, CHANNEL_ID)
                .setSmallIcon(R.mipmap.ic_launcher)
                .setContentTitle(title)
                .setContentText(text)
                .setStyle(new NotificationCompat.BigTextStyle().bigText(text))
                .setSubText(tomorrow ? "下节课（明日）" : (inClass ? "下节课（进行中）" : "下节课"))
                .setOngoing(true)
                .setSilent(true)
                .setOnlyAlertOnce(true)
                .setShowWhen(true)
                .setUsesChronometer(!tomorrow && !inClass)
                .setChronometerCountDown(!tomorrow && !inClass)
                .setWhen(tomorrow ? System.currentTimeMillis() : target.startMillis)
                .setCategory(NotificationCompat.CATEGORY_STATUS)
                .setPriority(NotificationCompat.PRIORITY_LOW)
                .setVisibility(NotificationCompat.VISIBILITY_PUBLIC)
                .setContentIntent(contentPi);

        nm.notify(NOTIFICATION_ID, b.build());
    }

    public static void cancel(Context context) {
        if (context == null) return;
        NotificationManager nm = (NotificationManager) context.getSystemService(Context.NOTIFICATION_SERVICE);
        if (nm != null) nm.cancel(NOTIFICATION_ID);
    }

    private static void ensureChannel(Context context, NotificationManager nm) {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return;
        if (nm.getNotificationChannel(CHANNEL_ID) != null) return;
        NotificationChannel channel = new NotificationChannel(
                CHANNEL_ID, "下节课常驻提示", NotificationManager.IMPORTANCE_LOW);
        channel.setDescription("在通知栏与锁屏显示下一节课；可随时关闭");
        channel.setShowBadge(false);
        channel.enableVibration(false);
        channel.setSound(null, null);
        channel.setLockscreenVisibility(Notification.VISIBILITY_PUBLIC);
        nm.createNotificationChannel(channel);
    }
}
