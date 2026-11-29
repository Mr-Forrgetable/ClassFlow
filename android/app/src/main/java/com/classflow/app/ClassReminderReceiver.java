package com.classflow.app;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.graphics.Color;
import android.media.AudioAttributes;
import android.media.RingtoneManager;
import android.os.Build;

import androidx.core.app.NotificationCompat;

public class ClassReminderReceiver extends BroadcastReceiver {

    public static final String CHANNEL_ID = "classflow_class_reminder_v1";
    public static final String EXTRA_NOTIF_ID = "extra_notif_id";
    public static final String EXTRA_COURSE_NAME = "extra_course_name";
    public static final String EXTRA_ROOM = "extra_room";
    public static final String EXTRA_TIME_RANGE = "extra_time_range";
    public static final String EXTRA_LEAD_MIN = "extra_lead_min";

    @Override
    public void onReceive(Context context, Intent intent) {
        if (context == null || intent == null) return;
        String action = intent.getAction();
        if (Intent.ACTION_BOOT_COMPLETED.equals(action)
                || Intent.ACTION_TIME_CHANGED.equals(action)
                || Intent.ACTION_TIMEZONE_CHANGED.equals(action)) {
            ClassReminderScheduler.rescheduleAll(context);
            ClassWidgetTodayProvider.updateAllWidgets(context);
            ClassWidgetNextProvider.updateAllWidgets(context);
            return;
        }

        int notifId = intent.getIntExtra(EXTRA_NOTIF_ID, 2001);
        String name = intent.getStringExtra(EXTRA_COURSE_NAME);
        String room = intent.getStringExtra(EXTRA_ROOM);
        String timeRange = intent.getStringExtra(EXTRA_TIME_RANGE);
        int leadMin = intent.getIntExtra(EXTRA_LEAD_MIN, 20);

        if (name == null || name.trim().isEmpty()) return;
        showHeadsUpNotification(context, notifId, name, room, timeRange, leadMin);
        // Refresh widgets & schedule next day's reminders
        ClassWidgetTodayProvider.updateAllWidgets(context);
        ClassWidgetNextProvider.updateAllWidgets(context);
    }

    public static void ensureChannel(Context ctx) {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return;
        NotificationManager nm = (NotificationManager) ctx.getSystemService(Context.NOTIFICATION_SERVICE);
        if (nm == null) return;
        NotificationChannel existing = nm.getNotificationChannel(CHANNEL_ID);
        if (existing != null) return;

        NotificationChannel channel = new NotificationChannel(
                CHANNEL_ID,
                "临近上课弹窗提醒",
                NotificationManager.IMPORTANCE_HIGH
        );
        channel.setDescription("上课前 20 分钟弹出横幅提醒（含课程名与上课地点）");
        channel.enableLights(true);
        channel.setLightColor(Color.parseColor("#638CFF"));
        channel.enableVibration(true);
        channel.setVibrationPattern(new long[]{0, 220, 140, 220});
        channel.setLockscreenVisibility(Notification.VISIBILITY_PUBLIC);
        AudioAttributes audioAttrs = new AudioAttributes.Builder()
                .setUsage(AudioAttributes.USAGE_NOTIFICATION_EVENT)
                .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION)
                .build();
        channel.setSound(RingtoneManager.getDefaultUri(RingtoneManager.TYPE_NOTIFICATION), audioAttrs);
        nm.createNotificationChannel(channel);
    }

    public static void showHeadsUpNotification(
            Context ctx,
            int notifId,
            String courseName,
            String room,
            String timeRange,
            int leadMinutes
    ) {
        ensureChannel(ctx);
        NotificationManager nm = (NotificationManager) ctx.getSystemService(Context.NOTIFICATION_SERVICE);
        if (nm == null) return;

        Intent openIntent = new Intent(ctx, MainActivity.class);
        openIntent.setFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP);
        PendingIntent contentPi = PendingIntent.getActivity(
                ctx, notifId, openIntent, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE
        );

        String locationText = (room != null && !room.trim().isEmpty()) ? room.trim() : "待定教室";
        String title = "还有 " + leadMinutes + " 分钟上课 · " + courseName;
        String body = "地点：" + locationText + (timeRange != null && !timeRange.isEmpty() ? ("  |  时间：" + timeRange) : "");

        NotificationCompat.Builder builder = new NotificationCompat.Builder(ctx, CHANNEL_ID)
                .setSmallIcon(R.mipmap.ic_launcher)
                .setContentTitle(title)
                .setContentText(body)
                .setStyle(new NotificationCompat.BigTextStyle().bigText(body))
                .setPriority(NotificationCompat.PRIORITY_HIGH)
                .setCategory(NotificationCompat.CATEGORY_REMINDER)
                .setDefaults(NotificationCompat.DEFAULT_ALL)
                .setVisibility(NotificationCompat.VISIBILITY_PUBLIC)
                .setAutoCancel(true)
                .setContentIntent(contentPi);

        nm.notify(notifId, builder.build());
    }
}
